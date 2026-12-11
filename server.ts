import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import { getReadOnlyServiceSecrets } from './src/db/credentials.ts';
import { db, isDatabaseConfigured, pool } from './src/db/index.ts';
import { spotifySessionsTable } from './src/db/schema.ts';
import { eq } from 'drizzle-orm';


dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const SPOTIFY_SCOPES = [
  'streaming',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-private',
  'user-library-read',
  'user-library-modify',
  'user-read-recently-played',
  'playlist-read-private',
  'playlist-read-collaborative',
  'playlist-modify-private',
  'playlist-modify-public',
].join(' ');

interface SpotifyUserProfile {
  id: string;
  displayName: string;
  product: string;
  imageUrl: string | null;
}

interface SpotifySession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: SpotifyUserProfile;
}

interface OAuthStateEntry {
  createdAt: number;
  redirectUri: string;
  nonceHash: string;
}

type ApodVideoKind = 'youtube' | 'vimeo' | 'direct' | 'external';

interface ApodEntry {
  date: string;
  title: string;
  explanation: string;
  url: string;
  embedUrl?: string;
  externalUrl?: string;
  thumbnailUrl?: string;
  hdurl?: string;
  media_type: 'image' | 'video' | 'other';
  videoKind?: ApodVideoKind;
  copyright?: string;
  source: 'nasa-live' | 'archive-fallback';
}

const STATE_COOKIE_NAME = 'bitdepth_spotify_oauth_nonce';
const SESSION_COOKIE_NAME = 'bitdepth_spotify_sid';
const MAX_OAUTH_STATES = 1000;
const MAX_SPOTIFY_SESSIONS = 5000;

const globalOAuthStore = globalThis as typeof globalThis & {
  __bitdepthOAuthStates?: Map<string, OAuthStateEntry>;
  __bitdepthSpotifySessions?: Map<string, SpotifySession>;
};

const oauthStates = (globalOAuthStore.__bitdepthOAuthStates ??= new Map<string, OAuthStateEntry>());
const spotifySessions = (globalOAuthStore.__bitdepthSpotifySessions ??= new Map<string, SpotifySession>());

let spotifySessionsTableReady: Promise<boolean> | null = null;

async function ensureSpotifySessionsTable(): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  if (!spotifySessionsTableReady) {
    spotifySessionsTableReady = pool
      .query(`
        CREATE TABLE IF NOT EXISTS spotify_sessions (
          id TEXT PRIMARY KEY,
          access_token TEXT NOT NULL,
          refresh_token TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          user_id TEXT NOT NULL,
          display_name TEXT NOT NULL,
          product TEXT NOT NULL,
          image_url TEXT,
          created_at TIMESTAMP DEFAULT NOW() NOT NULL,
          updated_at TIMESTAMP DEFAULT NOW() NOT NULL
        );
      `)
      .then(() => true)
      .catch(() => {
        spotifySessionsTableReady = null;
        return false;
      });
  }
  return spotifySessionsTableReady;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function isHttpsRequest(req: Request): boolean {
  const fwdProto = (req.headers['x-forwarded-proto'] as string | undefined) || '';
  if (fwdProto.split(',')[0].trim().toLowerCase() === 'https') return true;
  if (req.secure) return true;
  return getBaseAppUrl(req).startsWith('https://');
}

function formatCookie(
  name: string,
  value: string,
  opts: { maxAge: number; path: string; secure: boolean }
): string {
  const parts = [`${name}=${value}`, 'HttpOnly', `Path=${opts.path}`, `Max-Age=${opts.maxAge}`];
  if (opts.secure) {
    parts.push('Secure', 'SameSite=None');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function getBaseAppUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${PORT}`;
  return `${proto.split(',')[0].trim()}://${host.split(',')[0].trim()}`;
}

function getSpotifyRedirectUri(req: Request): string {
  return `${getBaseAppUrl(req)}/auth/spotify/callback`;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

function extractSessionId(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies[SESSION_COOKIE_NAME];
  if (sid && /^[a-f0-9]{64}$/.test(sid)) {
    return sid;
  }
  return null;
}

function setBoundedSession(sid: string, session: SpotifySession): void {
  while (spotifySessions.size >= MAX_SPOTIFY_SESSIONS) {
    const oldestKey = spotifySessions.keys().next().value;
    if (!oldestKey) break;
    spotifySessions.delete(oldestKey);
  }
  spotifySessions.set(sid, session);
}

async function getValidSpotifySession(req: Request): Promise<{ sid: string; session: SpotifySession } | null> {
  const sid = extractSessionId(req);
  if (!sid) return null;
  let session = spotifySessions.get(sid);
  if (!session && (await ensureSpotifySessionsTable())) {
    try {
      const rows = await db
        .select()
        .from(spotifySessionsTable)
        .where(eq(spotifySessionsTable.id, sid))
        .limit(1);
      if (rows.length > 0) {
        const row = rows[0];
        session = {
          accessToken: row.accessToken,
          refreshToken: row.refreshToken,
          expiresAt: Number(row.expiresAt),
          user: {
            id: row.userId,
            displayName: row.displayName,
            product: row.product,
            imageUrl: row.imageUrl,
          },
        };
        setBoundedSession(sid, session);
      }
    } catch {
      // ignore db error
    }
  }

  if (!session) return null;

  if (Date.now() > session.expiresAt - 60_000 && session.refreshToken) {
    const secrets = await getReadOnlyServiceSecrets();
    if (secrets.spotifyClientId && secrets.spotifyClientSecret) {
      try {
        const credentials = Buffer.from(
          `${secrets.spotifyClientId}:${secrets.spotifyClientSecret}`
        ).toString('base64');

        const refreshRes = await fetch('https://accounts.spotify.com/api/token', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${credentials}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            grant_type: 'refresh_token',
            refresh_token: session.refreshToken,
          }),
        });

        if (refreshRes.ok) {
          const refreshed = (await refreshRes.json()) as {
            access_token: string;
            expires_in: number;
            refresh_token?: string;
          };
          session.accessToken = refreshed.access_token;
          session.expiresAt = Date.now() + refreshed.expires_in * 1000;
          if (refreshed.refresh_token) {
            session.refreshToken = refreshed.refresh_token;
          }
          setBoundedSession(sid, session);
          if (await ensureSpotifySessionsTable()) {
            try {
              await db
                .insert(spotifySessionsTable)
                .values({
                  id: sid,
                  accessToken: session.accessToken,
                  refreshToken: session.refreshToken,
                  expiresAt: String(session.expiresAt),
                  userId: session.user.id,
                  displayName: session.user.displayName,
                  product: session.user.product,
                  imageUrl: session.user.imageUrl,
                  updatedAt: new Date(),
                })
                .onConflictDoUpdate({
                  target: spotifySessionsTable.id,
                  set: {
                    accessToken: session.accessToken,
                    refreshToken: session.refreshToken,
                    expiresAt: String(session.expiresAt),
                    updatedAt: new Date(),
                  },
                });
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // Retain current token until next refresh attempt
      }
    }
  }

  return { sid, session };
}

let spotifyAppTokenCache: { accessToken: string; expiresAt: number } | null = null;

async function getSpotifyAppAccessToken(): Promise<string | null> {
  if (spotifyAppTokenCache && Date.now() < spotifyAppTokenCache.expiresAt - 60_000) {
    return spotifyAppTokenCache.accessToken;
  }
  const secrets = await getReadOnlyServiceSecrets();
  if (!secrets.spotifyClientId || !secrets.spotifyClientSecret) {
    return null;
  }
  try {
    const credentials = Buffer.from(
      `${secrets.spotifyClientId}:${secrets.spotifyClientSecret}`
    ).toString('base64');

    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
      }),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;

    spotifyAppTokenCache = {
      accessToken: data.access_token,
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
    };
    return spotifyAppTokenCache.accessToken;
  } catch {
    return null;
  }
}

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function cleanupExpiredStates(): void {
  const now = Date.now();
  for (const [key, entry] of oauthStates.entries()) {
    if (now - entry.createdAt > 10 * 60_000) {
      oauthStates.delete(key);
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  // --- Spotify OAuth & API Routes (One-Way Server-Side Secret Access) ---

  app.get('/api/spotify/status', async (req: Request, res: Response) => {
    const secrets = await getReadOnlyServiceSecrets();
    const configured = Boolean(secrets.spotifyClientId && secrets.spotifyClientSecret);
    const redirectUri = getSpotifyRedirectUri(req);
    const active = await getValidSpotifySession(req);

    if (!active) {
      res.json({
        configured,
        connected: false,
        user: null,
        redirectUri,
      });
      return;
    }

    res.json({
      configured,
      connected: true,
      user: active.session.user,
      redirectUri,
    });
  });

  app.get('/api/spotify/auth-url', async (req: Request, res: Response) => {
    cleanupExpiredStates();
    const redirectUri = getSpotifyRedirectUri(req);
    const secrets = await getReadOnlyServiceSecrets();

    if (!secrets.spotifyClientId || !secrets.spotifyClientSecret) {
      res.status(200).json({
        configured: false,
        redirectUri,
        message: 'Spotify credentials are not configured yet on the server.',
      });
      return;
    }

    while (oauthStates.size >= MAX_OAUTH_STATES) {
      const oldestKey = oauthStates.keys().next().value;
      if (!oldestKey) break;
      oauthStates.delete(oldestKey);
    }

    const state = crypto.randomBytes(32).toString('hex');
    const nonce = crypto.randomBytes(32).toString('hex');
    oauthStates.set(state, {
      createdAt: Date.now(),
      redirectUri,
      nonceHash: sha256Hex(nonce),
    });

    const secureCookie = isHttpsRequest(req);
    res.setHeader(
      'Set-Cookie',
      formatCookie(STATE_COOKIE_NAME, nonce, {
        maxAge: 600,
        path: '/auth/spotify/callback',
        secure: secureCookie,
      })
    );

    const params = new URLSearchParams({
      client_id: secrets.spotifyClientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      scope: SPOTIFY_SCOPES,
      state,
      show_dialog: 'true',
    });

    res.json({
      configured: true,
      url: `https://accounts.spotify.com/authorize?${params.toString()}`,
      redirectUri,
    });
  });

  const handleSpotifyCallback = async (req: Request, res: Response): Promise<void> => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
    const secureCookie = isHttpsRequest(req);
    const cookiesToSet: string[] = [
      formatCookie(STATE_COOKIE_NAME, '', {
        maxAge: 0,
        path: '/auth/spotify/callback',
        secure: secureCookie,
      }),
    ];

    const sendPopupResult = (
      payload: { type: string; error?: string },
      statusCode = 200
    ) => {
      const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
      res.setHeader('Set-Cookie', cookiesToSet);
      res.status(statusCode);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(`<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Bitdepth — Spotify</title></head>
  <body style="background:#171320;color:#F5EFE6;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
    <p>Returning to Bitdepth…</p>
    <script>
      (function() {
        var data = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(data, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`);
    };

    if (oauthError) {
      sendPopupResult(
        { type: 'SPOTIFY_AUTH_ERROR', error: 'Spotify authorization was cancelled.' },
        400
      );
      return;
    }

    const storedState = oauthStates.get(state);
    if (state) oauthStates.delete(state);

    const cookies = parseCookies(req.headers.cookie);
    const cookieNonce = cookies[STATE_COOKIE_NAME];
    let nonceMatches = false;
    if (storedState && cookieNonce) {
      const expectedBuf = Buffer.from(storedState.nonceHash, 'utf8');
      const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
      nonceMatches =
        expectedBuf.length === actualBuf.length &&
        crypto.timingSafeEqual(expectedBuf, actualBuf);
    }

    if (
      !code ||
      !state ||
      !storedState ||
      Date.now() - storedState.createdAt > 10 * 60_000 ||
      !nonceMatches
    ) {
      sendPopupResult(
        { type: 'SPOTIFY_AUTH_ERROR', error: 'Invalid or expired authorization session. Please try signing in again.' },
        400
      );
      return;
    }

    const secrets = await getReadOnlyServiceSecrets();
    if (!secrets.spotifyClientId || !secrets.spotifyClientSecret) {
      sendPopupResult(
        { type: 'SPOTIFY_AUTH_ERROR', error: 'Spotify credentials are missing on the server.' },
        500
      );
      return;
    }

    try {
      const credentials = Buffer.from(
        `${secrets.spotifyClientId}:${secrets.spotifyClientSecret}`
      ).toString('base64');

      const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${credentials}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: storedState.redirectUri,
        }),
      });

      if (!tokenRes.ok) {
        const errBody = await tokenRes.text().catch(() => '');
        console.error('Spotify token exchange failed:', tokenRes.status, errBody);
        sendPopupResult(
          {
            type: 'SPOTIFY_AUTH_ERROR',
            error: 'Could not exchange Spotify authorization code. Verify your redirect URI and Client Secret.',
          },
          400
        );
        return;
      }

      const tokenData = (await tokenRes.json()) as {
        access_token: string;
        refresh_token?: string;
        expires_in: number;
      };

      const meRes = await fetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });

      let user: SpotifyUserProfile = {
        id: 'spotify-user',
        displayName: 'Spotify Listener',
        product: 'premium',
        imageUrl: null,
      };

      if (meRes.ok) {
        const meJson = (await meRes.json()) as {
          id?: string;
          display_name?: string;
          product?: string;
          images?: Array<{ url?: string }>;
        };
        user = {
          id: meJson.id || 'spotify-user',
          displayName: meJson.display_name || 'Spotify Listener',
          // Spotify's 2026 /v1/me response may omit `product`; default to premium so
          // Web Playback SDK always initializes and lets Spotify validate the account directly.
          product: meJson.product || 'premium',
          imageUrl: isSafeHttpsUrl(meJson.images?.[0]?.url) ? meJson.images![0].url! : null,
        };
      } else {
        console.error('Spotify /v1/me failed:', meRes.status);
      }

      const sessionId = crypto.randomBytes(32).toString('hex');
      const newSession: SpotifySession = {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || '',
        expiresAt: Date.now() + tokenData.expires_in * 1000,
        user,
      };
      setBoundedSession(sessionId, newSession);
      if (await ensureSpotifySessionsTable()) {
        try {
          await db
            .insert(spotifySessionsTable)
            .values({
              id: sessionId,
              accessToken: newSession.accessToken,
              refreshToken: newSession.refreshToken,
              expiresAt: String(newSession.expiresAt),
              userId: user.id,
              displayName: user.displayName,
              product: user.product,
              imageUrl: user.imageUrl,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: spotifySessionsTable.id,
              set: {
                accessToken: newSession.accessToken,
                refreshToken: newSession.refreshToken,
                expiresAt: String(newSession.expiresAt),
                updatedAt: new Date(),
              },
            });
        } catch {
          // ignore db error
        }
      }

      cookiesToSet.push(
        formatCookie(SESSION_COOKIE_NAME, sessionId, {
          maxAge: 2592000,
          path: '/',
          secure: secureCookie,
        })
      );
      sendPopupResult({ type: 'SPOTIFY_AUTH_SUCCESS' });
    } catch (err) {
      console.error('Spotify OAuth callback error:', err);
      sendPopupResult(
        { type: 'SPOTIFY_AUTH_ERROR', error: 'Unexpected error connecting to Spotify.' },
        500
      );
    }
  };

  app.get(['/auth/spotify/callback', '/auth/spotify/callback/'], handleSpotifyCallback);

  app.get('/api/spotify/token', async (req: Request, res: Response) => {
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }
    res.json({
      accessToken: active.session.accessToken,
      expiresAt: active.session.expiresAt,
      isPremium: active.session.user.product === 'premium',
    });
  });

  app.get('/api/spotify/playlists', async (req: Request, res: Response) => {
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }

    try {
      const spRes = await fetch('https://api.spotify.com/v1/me/playlists?limit=30', {
        headers: { Authorization: `Bearer ${active.session.accessToken}` },
      });

      if (!spRes.ok) {
        const msg =
          spRes.status === 403
            ? 'Spotify returned 403 Forbidden. Make sure your Spotify email is added under User Management in your Spotify Developer Dashboard.'
            : 'Failed to load Spotify playlists.';
        res.status(spRes.status).json({ error: msg });
        return;
      }

      const data = (await spRes.json()) as {
        items?: Array<{
          id: string;
          name: string;
          description?: string;
          tracks?: { total?: number };
          items?: { total?: number };
          images?: Array<{ url?: string }>;
          owner?: { display_name?: string };
        }>;
      };

      const playlists = (data.items || [])
        .filter((item) => item && typeof item.id === 'string')
        .map((item) => ({
          id: item.id,
          name: item.name || 'Untitled Playlist',
          description: item.description || '',
          trackCount: item.items?.total ?? item.tracks?.total ?? 0,
          coverUrl: isSafeHttpsUrl(item.images?.[0]?.url) ? item.images![0].url! : null,
          owner: item.owner?.display_name || 'Spotify',
        }));

      res.json({ playlists });
    } catch {
      res.status(502).json({ error: 'Could not reach Spotify API.' });
    }
  });

  type RawSpotifyTrack = {
    id?: string;
    uri?: string;
    name?: string;
    duration_ms?: number;
    preview_url?: string | null;
    artists?: Array<{ name?: string }>;
    album?: { id?: string; name?: string; images?: Array<{ url?: string }> };
  };

  const normalizeSpotifyTrack = (track: RawSpotifyTrack | null | undefined) => {
    if (!track || !track.id || !track.uri) return null;
    if (!track.uri.startsWith('spotify:track:')) return null;
    const images = track.album?.images || [];
    const bestImg = images[1]?.url || images[0]?.url;
    return {
      id: track.id,
      uri: track.uri,
      title: track.name || 'Untitled Track',
      artist: (track.artists || []).map((a) => a.name).filter(Boolean).join(', ') || 'Unknown Artist',
      album: track.album?.name || 'Single',
      albumId:
        typeof track.album?.id === 'string' && /^[a-zA-Z0-9]{10,40}$/.test(track.album.id)
          ? track.album.id
          : null,
      durationMs: track.duration_ms || 180_000,
      coverUrl: isSafeHttpsUrl(bestImg) ? bestImg : isSafeHttpsUrl(images[0]?.url) ? images[0]!.url! : null,
      previewUrl: isSafeHttpsUrl(track.preview_url) ? track.preview_url : null,
    };
  };

  app.get('/api/spotify/playlists/:id/tracks', async (req: Request, res: Response) => {
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }

    const playlistId = req.params.id;
    if (!/^[a-zA-Z0-9]{10,40}$/.test(playlistId)) {
      res.status(400).json({ error: 'Invalid playlist ID.' });
      return;
    }

    try {
      // Spotify 2026 Web API renamed /playlists/{id}/tracks to /playlists/{id}/items
      let spRes = await fetch(
        `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/items?limit=50&additional_types=track`,
        {
          headers: { Authorization: `Bearer ${active.session.accessToken}` },
        }
      );

      if (spRes.status === 404) {
        spRes = await fetch(
          `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/tracks?limit=50&additional_types=track`,
          {
            headers: { Authorization: `Bearer ${active.session.accessToken}` },
          }
        );
      }

      if (!spRes.ok) {
        const errorMsg =
          spRes.status === 403
            ? 'Spotify blocks access to Spotify-owned editorial playlists in Development Mode. Try one of your own playlists, Liked Songs, or Search.'
            : `Could not load tracks for this playlist (Spotify HTTP ${spRes.status}).`;
        res.status(spRes.status).json({ error: errorMsg });
        return;
      }

      const data = (await spRes.json()) as {
        items?: Array<{
          item?: RawSpotifyTrack | null;
          track?: RawSpotifyTrack | null;
        }>;
      };

      const tracks = (data.items || [])
        .map((entry) => normalizeSpotifyTrack(entry.item || entry.track))
        .filter((t): t is NonNullable<typeof t> => t !== null);

      res.json({ tracks });
    } catch {
      res.status(502).json({ error: 'Could not reach Spotify API.' });
    }
  });

  app.get('/api/spotify/liked', async (req: Request, res: Response) => {
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }

    try {
      const spRes = await fetch('https://api.spotify.com/v1/me/tracks?limit=50', {
        headers: { Authorization: `Bearer ${active.session.accessToken}` },
      });

      if (!spRes.ok) {
        const msg =
          spRes.status === 403
            ? 'Please reconnect Spotify to grant access to your Liked Songs.'
            : 'Could not load Liked Songs from Spotify.';
        res.status(spRes.status).json({ error: msg });
        return;
      }

      const data = (await spRes.json()) as {
        items?: Array<{ track?: RawSpotifyTrack | null }>;
      };

      const tracks = (data.items || [])
        .map((entry) => normalizeSpotifyTrack(entry.track))
        .filter((t): t is NonNullable<typeof t> => t !== null);

      res.json({ tracks });
    } catch {
      res.status(502).json({ error: 'Could not reach Spotify API.' });
    }
  });

  app.get('/api/spotify/search', async (req: Request, res: Response) => {
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length > 120) {
      res.status(400).json({ error: 'Enter a search term (1–120 characters).' });
      return;
    }

    try {
      // Spotify 2026 Development Mode caps search limit at 10 items per query
      const params = new URLSearchParams({
        q,
        type: 'track',
        limit: '10',
      });

      const spRes = await fetch(`https://api.spotify.com/v1/search?${params.toString()}`, {
        headers: { Authorization: `Bearer ${active.session.accessToken}` },
      });

      if (!spRes.ok) {
        res.status(spRes.status).json({ error: 'Spotify search failed.' });
        return;
      }

      const data = (await spRes.json()) as {
        tracks?: { items?: RawSpotifyTrack[] };
      };

      const tracks = (data.tracks?.items || [])
        .map((item) => normalizeSpotifyTrack(item))
        .filter((t): t is NonNullable<typeof t> => t !== null);

      res.json({ tracks });
    } catch {
      res.status(502).json({ error: 'Could not reach Spotify Search API.' });
    }
  });

  // --- Record Store Wooden Crates: 8 Spotify Genres (Verified Human Artists Only — Zero AI Slop) ---
  const GENRE_CRATE_ARTISTS = {
    jazz: [
      'Miles Davis',
      'John Coltrane',
      'Bill Evans',
      'Herbie Hancock',
      'Art Blakey',
      'Charles Mingus',
      'Thelonious Monk',
      'Chet Baker',
      'Ahmad Jamal',
      'Grant Green',
      'Wes Montgomery',
      'Sonny Rollins',
      'Cannonball Adderley',
      'Wayne Shorter',
      'Dave Brubeck',
      'Horace Silver',
      'Lee Morgan',
      'Hank Mobley',
      'Freddie Hubbard',
      'Dexter Gordon',
      'Stan Getz',
      'Oscar Peterson',
      'Keith Jarrett',
      'Chick Corea',
      'Weather Report',
      'Pat Metheny',
      'Robert Glasper',
      'Kamasi Washington',
      'Yussef Dayes',
      'BADBADNOTGOOD',
      'Alfa Mist',
      'Nubya Garcia',
      'Esperanza Spalding',
      'Roy Hargrove',
      'Brad Mehldau',
      'Hiromi',
      'McCoy Tyner',
      'Alice Coltrane',
      'Pharoah Sanders',
      'Joe Henderson',
      'Kenny Burrell',
      'Paul Desmond',
      'Ella Fitzgerald',
      'Nina Simone',
      'Sarah Vaughan',
      'Billie Holiday',
      'Duke Ellington',
      'Count Basie',
    ],
    rnb: [
      'Marvin Gaye',
      'Stevie Wonder',
      'Aretha Franklin',
      'Otis Redding',
      'Al Green',
      'Bill Withers',
      'Curtis Mayfield',
      'Donny Hathaway',
      'Sade',
      'Anita Baker',
      'Luther Vandross',
      'Prince',
      'Erykah Badu',
      "D'Angelo",
      'Ms. Lauryn Hill',
      'Maxwell',
      'Jill Scott',
      'Alicia Keys',
      'Usher',
      'Mary J. Blige',
      'Mariah Carey',
      'Janet Jackson',
      'TLC',
      'Brandy',
      'Aaliyah',
      "Destiny's Child",
      'Ne-Yo',
      'John Legend',
      'Frank Ocean',
      'SZA',
      'Daniel Caesar',
      'H.E.R.',
      'Anderson .Paak',
      'Solange',
      'Miguel',
      'The Weeknd',
      'Brent Faiyaz',
      'Summer Walker',
      'Lucky Daye',
      'Cleo Sol',
      'Snoh Aalegra',
      'Leon Bridges',
      'Sampha',
      'Ari Lennox',
      'Victoria Monét',
      'Kali Uchis',
      'Jorja Smith',
      'Giveon',
    ],
    rap: [
      'Nas',
      'A Tribe Called Quest',
      'Wu-Tang Clan',
      'Outkast',
      'MF DOOM',
      'Madlib',
      'J Dilla',
      'Kendrick Lamar',
      'Tyler, The Creator',
      'J. Cole',
      'Freddie Gibbs',
      'Joey Bada$$',
      'Mac Miller',
      'Little Simz',
      'Saba',
      'Noname',
      'Vince Staples',
      'Earl Sweatshirt',
      'Danny Brown',
      'Run The Jewels',
      'Killer Mike',
      'De La Soul',
      'Public Enemy',
      'Eric B. & Rakim',
      'Gang Starr',
      'Mobb Deep',
      'Common',
      'Mos Def',
      'The Roots',
      'Slum Village',
      'Cypress Hill',
      'Beastie Boys',
      'Dr. Dre',
      'Snoop Dogg',
      '2Pac',
      'The Notorious B.I.G.',
      'JAY-Z',
      'Lil Wayne',
      'Kid Cudi',
      'Pusha T',
      'Denzel Curry',
      'JID',
      'EARTHGANG',
      'ScHoolboy Q',
      'Action Bronson',
      'Westside Gunn',
      'Lupe Fiasco',
      'Big K.R.I.T.',
    ],
    pop: [
      'Michael Jackson',
      'Madonna',
      'Whitney Houston',
      'Fleetwood Mac',
      'ABBA',
      'Kate Bush',
      'Tears For Fears',
      'Pet Shop Boys',
      'George Michael',
      'Phil Collins',
      'Cyndi Lauper',
      'Daryl Hall & John Oates',
      'Talking Heads',
      'Blondie',
      'Bee Gees',
      'Elton John',
      'Billy Joel',
      'Dua Lipa',
      'Carly Rae Jepsen',
      'Charli xcx',
      'Lorde',
      'Billie Eilish',
      'Olivia Rodrigo',
      'Taylor Swift',
      'Sabrina Carpenter',
      'Chappell Roan',
      'Harry Styles',
      'Bruno Mars',
      'Adele',
      'Lady Gaga',
      'Beyoncé',
      'Rihanna',
      'Ariana Grande',
      'Robyn',
      'Kylie Minogue',
      'Sia',
      'Lana Del Rey',
      'Troye Sivan',
      'Magdalena Bay',
      'Caroline Polachek',
      'Jessie Ware',
      'Rina Sawayama',
      'MARINA',
      'Disclosure',
      'Daft Punk',
      'KAYTRANADA',
      'Jungle',
      'Parcels',
    ],
    country: [
      'Johnny Cash',
      'Willie Nelson',
      'Dolly Parton',
      'Waylon Jennings',
      'Merle Haggard',
      'Patsy Cline',
      'Hank Williams',
      'George Jones',
      'Loretta Lynn',
      'Emmylou Harris',
      'Townes Van Zandt',
      'Kris Kristofferson',
      'Gram Parsons',
      'John Prine',
      'Buck Owens',
      'Tammy Wynette',
      'Glen Campbell',
      'Kenny Rogers',
      'George Strait',
      'Randy Travis',
      'Alan Jackson',
      'Shania Twain',
      'Reba McEntire',
      'Dwight Yoakam',
      'Vince Gill',
      'Alison Krauss',
      'Gillian Welch',
      'Jason Isbell',
      'Sturgill Simpson',
      'Tyler Childers',
      'Chris Stapleton',
      'Kacey Musgraves',
      'Zach Bryan',
      'Colter Wall',
      'Charley Crockett',
      'Sierra Ferrell',
      'Billy Strings',
      'Margo Price',
      'Turnpike Troubadours',
      'Lukas Nelson',
      'Orville Peck',
      'Brandi Carlile',
      'Waxahatchee',
      'Lucinda Williams',
      'Steve Earle',
      'Marty Robbins',
      'Toby Keith',
      'Tim McGraw',
    ],
    indie: [
      'Radiohead',
      'Arcade Fire',
      'Vampire Weekend',
      'Tame Impala',
      'Beach House',
      'Mac DeMarco',
      'Men I Trust',
      'Clairo',
      'Phoebe Bridgers',
      'Mitski',
      'Japanese Breakfast',
      'Alvvays',
      'Khruangbin',
      'Crumb',
      'Faye Webster',
      'Alex G',
      'Bon Iver',
      'Fleet Foxes',
      'Sufjan Stevens',
      'Elliott Smith',
      'Grizzly Bear',
      'Animal Collective',
      'Dirty Projectors',
      'The National',
      'Interpol',
      'The Strokes',
      'Arctic Monkeys',
      'Foster The People',
      'MGMT',
      'Phoenix',
      'Two Door Cinema Club',
      'Metronomy',
      'Real Estate',
      'DIIV',
      'Slowdive',
      'my bloody valentine',
      'Cocteau Twins',
      'Neutral Milk Hotel',
      'Pavement',
      'Modest Mouse',
      'Death Cab for Cutie',
      'The Shins',
      'Belle and Sebastian',
      'Yo La Tengo',
      'Big Thief',
      'Wet Leg',
      'Fontaines D.C.',
      'Soccer Mommy',
    ],
    rock: [
      'Pink Floyd',
      'Led Zeppelin',
      'The Beatles',
      'The Rolling Stones',
      'David Bowie',
      'Queen',
      'Jimi Hendrix',
      'Dire Straits',
      'Steely Dan',
      'Rush',
      'Tom Petty',
      'Bruce Springsteen',
      'Neil Young',
      'Creedence Clearwater Revival',
      'The Doors',
      'The Who',
      'Santana',
      'Lynyrd Skynyrd',
      'Aerosmith',
      'AC/DC',
      'Van Halen',
      "Guns N' Roses",
      'Nirvana',
      'Pearl Jam',
      'Soundgarden',
      'Alice In Chains',
      'The Smashing Pumpkins',
      'Foo Fighters',
      'Red Hot Chili Peppers',
      'Weezer',
      'Green Day',
      'Rage Against The Machine',
      'Oasis',
      'Blur',
      'R.E.M.',
      'U2',
      'The Cure',
      'The Smiths',
      'Pixies',
      'Sonic Youth',
      'Queens of the Stone Age',
      'The White Stripes',
      'The Black Keys',
      'King Gizzard & The Lizard Wizard',
      'Paramore',
      'Muse',
      'Royal Blood',
      'Cage The Elephant',
    ],
    metal: [
      'Black Sabbath',
      'Metallica',
      'Iron Maiden',
      'Judas Priest',
      'Megadeth',
      'Slayer',
      'Anthrax',
      'Pantera',
      'TOOL',
      'Deftones',
      'System Of A Down',
      'Slipknot',
      'Korn',
      'Mastodon',
      'Gojira',
      'Opeth',
      'Meshuggah',
      'Lamb of God',
      'Trivium',
      'Avenged Sevenfold',
      'Killswitch Engage',
      'Parkway Drive',
      'Architects',
      'Spiritbox',
      'Bring Me The Horizon',
      'Sleep',
      'Electric Wizard',
      'Kyuss',
      'Baroness',
      'High on Fire',
      'Deafheaven',
      'Alcest',
      'Agalloch',
      'Katatonia',
      'Porcupine Tree',
      'Dream Theater',
      'Symphony X',
      'Helloween',
      'Blind Guardian',
      'Nightwish',
      'Epica',
      'In Flames',
      'Dark Tranquillity',
      'At The Gates',
      'Death',
      'Sepultura',
      'Ghost',
      'Motörhead',
    ],
  } as const;

  type CrateGenreKey = keyof typeof GENRE_CRATE_ARTISTS;

  const NON_HUMAN_OR_FILLER_PATTERN =
    /\b(ai generated|karaoke|tribute|lullaby|8-bit|ringtone|instrumental version|backing track|sleep music|study beats|background music|made famous by|in the style of)\b/i;

  function normalizeArtistName(name: string): string {
    return name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }

  interface RawSpotifyAlbumItem {
    id?: string;
    uri?: string;
    name?: string;
    album_type?: string;
    release_date?: string;
    total_tracks?: number;
    artists?: Array<{ name?: string }>;
    images?: Array<{ url?: string; width?: number }>;
  }

  function shuffleArray<T>(items: T[]): T[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  async function resolveCatalogAccessToken(req: Request): Promise<string | null> {
    const active = await getValidSpotifySession(req);
    if (active?.session.accessToken) {
      return active.session.accessToken;
    }
    return getSpotifyAppAccessToken();
  }

  app.get('/api/spotify/genre-crate', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawGenre = typeof req.query.genre === 'string' ? req.query.genre.trim().toLowerCase() : '';
    if (!Object.prototype.hasOwnProperty.call(GENRE_CRATE_ARTISTS, rawGenre)) {
      res.status(400).json({ error: 'Unsupported crate genre.' });
      return;
    }
    const genre = rawGenre as CrateGenreKey;

    const accessToken = await resolveCatalogAccessToken(req);
    if (!accessToken) {
      res.status(503).json({
        error: 'Spotify credentials are not configured on the server yet.',
      });
      return;
    }

    const fetchVerifiedArtistAlbum = async (
      artistName: string,
      token: string
    ): Promise<{
      id: string;
      uri: string;
      title: string;
      artist: string;
      coverUrl: string | null;
      releaseYear: string;
      totalTracks: number;
      genre: CrateGenreKey;
    } | null> => {
      const targetNorm = normalizeArtistName(artistName);
      const params = new URLSearchParams({
        q: `artist:"${artistName}"`,
        type: 'album',
        limit: '10',
        market: 'US',
      });

      let spRes = await fetch(`https://api.spotify.com/v1/search?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (spRes.status === 401) {
        const appToken = await getSpotifyAppAccessToken();
        if (appToken && appToken !== token) {
          spRes = await fetch(`https://api.spotify.com/v1/search?${params.toString()}`, {
            headers: { Authorization: `Bearer ${appToken}` },
          });
        }
      }
      if (!spRes.ok) return null;

      const data = (await spRes.json()) as {
        albums?: { items?: Array<RawSpotifyAlbumItem | null> };
      };
      const items = (data.albums?.items || []).filter(
        (it): it is RawSpotifyAlbumItem => Boolean(it && it.id && it.uri)
      );

      // Keep only genuine albums credited directly to this real human artist
      const verified = items.filter((item) => {
        if (!item.uri?.startsWith('spotify:album:')) return false;
        const title = (item.name || '').trim();
        if (!title || NON_HUMAN_OR_FILLER_PATTERN.test(title)) return false;

        const albumArtists = (item.artists || []).map((a) => a.name || '').filter(Boolean);
        if (!albumArtists.length) return false;
        if (albumArtists.some((a) => NON_HUMAN_OR_FILLER_PATTERN.test(a))) return false;

        const matchesTarget = albumArtists.some((a) => {
          const norm = normalizeArtistName(a);
          return norm === targetNorm || norm.includes(targetNorm) || targetNorm.includes(norm);
        });
        return matchesTarget;
      });

      if (!verified.length) return null;

      // Prefer real full-length LP albums (5+ tracks) over singles/compilations
      const fullLps = verified.filter(
        (it) => it.album_type === 'album' && (it.total_tracks ?? 0) >= 5
      );
      const candidates = fullLps.length > 0 ? fullLps : verified;
      const chosen = candidates[crypto.randomInt(0, candidates.length)];

      const images = chosen.images || [];
      const preferredImg = images[1]?.url || images[0]?.url;
      const coverUrl = isSafeHttpsUrl(preferredImg)
        ? preferredImg
        : isSafeHttpsUrl(images[0]?.url)
          ? images[0]!.url!
          : null;
      const releaseYear =
        typeof chosen.release_date === 'string' && chosen.release_date.length >= 4
          ? chosen.release_date.slice(0, 4)
          : '';

      return {
        id: chosen.id!,
        uri: chosen.uri!,
        title: (chosen.name || 'Untitled Album').trim(),
        artist:
          (chosen.artists || [])
            .map((a) => a.name)
            .filter(Boolean)
            .join(', ') || artistName,
        coverUrl,
        releaseYear,
        totalTracks: typeof chosen.total_tracks === 'number' ? chosen.total_tracks : 0,
        genre,
      };
    };

    try {
      const artistPool = shuffleArray([...GENRE_CRATE_ARTISTS[genre]]);
      const firstWave = artistPool.slice(0, 12);

      const firstResults = await Promise.all(
        firstWave.map((name) => fetchVerifiedArtistAlbum(name, accessToken))
      );

      const seenIds = new Set<string>();
      const collected: Array<NonNullable<(typeof firstResults)[number]>> = [];

      for (const album of firstResults) {
        if (album && !seenIds.has(album.id)) {
          seenIds.add(album.id);
          collected.push(album);
        }
      }

      // Top up to 10 if any artist search missed
      if (collected.length < 10) {
        const extraWave = artistPool.slice(12, 18);
        const extraResults = await Promise.all(
          extraWave.map((name) => fetchVerifiedArtistAlbum(name, accessToken))
        );
        for (const album of extraResults) {
          if (album && !seenIds.has(album.id)) {
            seenIds.add(album.id);
            collected.push(album);
          }
        }
      }

      const selected = shuffleArray(collected).slice(0, 10);
      res.json({ genre, albums: selected });
    } catch {
      res.status(502).json({ error: 'Could not reach Spotify to stock this crate.' });
    }
  });

  app.get('/api/spotify/albums/:id/tracks', async (req: Request, res: Response) => {
    const albumId = req.params.id;
    if (!/^[a-zA-Z0-9]{10,40}$/.test(albumId)) {
      res.status(400).json({ error: 'Invalid Spotify album ID.' });
      return;
    }

    const accessToken = await resolveCatalogAccessToken(req);
    if (!accessToken) {
      res.status(503).json({ error: 'Spotify credentials are not configured on the server yet.' });
      return;
    }

    try {
      let spRes = await fetch(
        `https://api.spotify.com/v1/albums/${encodeURIComponent(albumId)}?market=US`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );

      if (spRes.status === 401) {
        const appToken = await getSpotifyAppAccessToken();
        if (appToken && appToken !== accessToken) {
          spRes = await fetch(
            `https://api.spotify.com/v1/albums/${encodeURIComponent(albumId)}?market=US`,
            {
              headers: { Authorization: `Bearer ${appToken}` },
            }
          );
        }
      }

      if (!spRes.ok) {
        res.status(spRes.status).json({ error: 'Could not load tracks for this album.' });
        return;
      }

      const albumData = (await spRes.json()) as {
        name?: string;
        images?: Array<{ url?: string }>;
        tracks?: {
          items?: Array<{
            id?: string;
            uri?: string;
            name?: string;
            duration_ms?: number;
            preview_url?: string | null;
            artists?: Array<{ name?: string }>;
          }>;
        };
      };

      const images = albumData.images || [];
      const bestImg = images[1]?.url || images[0]?.url;
      const coverUrl = isSafeHttpsUrl(bestImg)
        ? bestImg
        : isSafeHttpsUrl(images[0]?.url)
          ? images[0]!.url!
          : null;
      const albumName = albumData.name || 'Album';

      const tracks = (albumData.tracks?.items || [])
        .map((item) => {
          if (!item?.id || !item?.uri || !item.uri.startsWith('spotify:track:')) return null;
          return {
            id: item.id,
            uri: item.uri,
            title: item.name || 'Untitled Track',
            artist:
              (item.artists || [])
                .map((a) => a.name)
                .filter(Boolean)
                .join(', ') || 'Unknown Artist',
            album: albumName,
            albumId,
            durationMs: item.duration_ms || 180_000,
            coverUrl,
            previewUrl: isSafeHttpsUrl(item.preview_url) ? item.preview_url : null,
          };
        })
        .filter((t): t is NonNullable<typeof t> => t !== null);

      res.json({ album: albumName, albumId, coverUrl, tracks });
    } catch {
      res.status(502).json({ error: 'Could not reach Spotify Album API.' });
    }
  });

  // --- Dedicated "Bitdepth Vinyl Crate" Spotify Playlist (Create Once + Save Whole Albums) ---

  const SPOTIFY_ID_RE = /^[a-zA-Z0-9]{10,40}$/;
  const BITDEPTH_CRATE_PLAYLIST_NAME = 'Bitdepth Vinyl Crate';

  function verifySameOriginMutation(req: Request): boolean {
    const origin = req.headers.origin;
    if (!origin) return false;
    try {
      const incomingOrigin = new URL(origin).origin.toLowerCase();
      const expectedOrigin = new URL(getBaseAppUrl(req)).origin.toLowerCase();
      if (incomingOrigin === expectedOrigin) return true;
      const proto = ((req.headers['x-forwarded-proto'] as string) || req.protocol || 'http')
        .split(',')[0]
        .trim();
      const host = ((req.headers['x-forwarded-host'] as string) || req.get('host') || '')
        .split(',')[0]
        .trim();
      if (host) {
        const reqOrigin = new URL(`${proto}://${host}`).origin.toLowerCase();
        if (incomingOrigin === reqOrigin) return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  interface CratePlaylistInfo {
    id: string;
    name: string;
    url: string | null;
  }

  async function findBitdepthCratePlaylist(
    accessToken: string,
    userId: string
  ): Promise<CratePlaylistInfo | null> {
    const targetLower = BITDEPTH_CRATE_PLAYLIST_NAME.toLowerCase();
    let fallbackMatch: CratePlaylistInfo | null = null;

    // Scan up to 200 user playlists (4 pages x 50) so we never create a duplicate
    for (let offset = 0; offset < 200; offset += 50) {
      const res = await fetch(
        `https://api.spotify.com/v1/me/playlists?limit=50&offset=${offset}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!res.ok) break;
      const data = (await res.json()) as {
        items?: Array<{
          id?: string;
          name?: string;
          owner?: { id?: string };
          external_urls?: { spotify?: string };
        } | null>;
        next?: string | null;
      };

      for (const pl of data.items || []) {
        if (!pl?.id || !SPOTIFY_ID_RE.test(pl.id)) continue;
        if ((pl.name || '').trim().toLowerCase() !== targetLower) continue;
        const info: CratePlaylistInfo = {
          id: pl.id,
          name: pl.name || BITDEPTH_CRATE_PLAYLIST_NAME,
          url: isSafeHttpsUrl(pl.external_urls?.spotify) ? pl.external_urls!.spotify! : null,
        };
        if (pl.owner?.id === userId) {
          return info;
        }
        if (!fallbackMatch) {
          fallbackMatch = info;
        }
      }

      if (!data.next || !(data.items && data.items.length === 50)) {
        break;
      }
    }

    return fallbackMatch;
  }

  async function findOrCreateBitdepthCratePlaylist(
    accessToken: string,
    userId: string
  ): Promise<
    | { ok: true; playlist: CratePlaylistInfo; created: boolean }
    | { ok: false; status: number; error: string; needsReconnect: boolean }
  > {
    const existing = await findBitdepthCratePlaylist(accessToken, userId);
    if (existing) {
      return { ok: true, playlist: existing, created: false };
    }

    const createPayload = JSON.stringify({
      name: BITDEPTH_CRATE_PLAYLIST_NAME,
      description: 'Full albums collected from the Bitdepth Vinyl Crate.',
      public: false,
    });

    // Spotify 2026 primary endpoint: POST /v1/me/playlists (fallback to /v1/users/{id}/playlists)
    let createRes = await fetch('https://api.spotify.com/v1/me/playlists', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: createPayload,
    });

    if ((createRes.status === 404 || createRes.status === 405) && userId && userId !== 'spotify-user') {
      createRes = await fetch(
        `https://api.spotify.com/v1/users/${encodeURIComponent(userId)}/playlists`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: createPayload,
        }
      );
    }

    if (!createRes.ok) {
      const errText = await createRes.text().catch(() => '');
      const isScopeErr =
        createRes.status === 403 ||
        createRes.status === 401 ||
        /scope|insufficient/i.test(errText);
      return {
        ok: false,
        status: createRes.status,
        error: isScopeErr
          ? 'Reconnect Spotify once to allow creating and updating your Bitdepth Vinyl Crate.'
          : 'Could not create the Bitdepth Vinyl Crate on Spotify.',
        needsReconnect: isScopeErr,
      };
    }

    const createdData = (await createRes.json()) as {
      id?: string;
      name?: string;
      external_urls?: { spotify?: string };
    };
    if (!createdData.id || !SPOTIFY_ID_RE.test(createdData.id)) {
      return {
        ok: false,
        status: 502,
        error: 'Spotify did not return a valid playlist ID for Bitdepth Vinyl Crate.',
        needsReconnect: false,
      };
    }

    return {
      ok: true,
      created: true,
      playlist: {
        id: createdData.id,
        name: createdData.name || BITDEPTH_CRATE_PLAYLIST_NAME,
        url: isSafeHttpsUrl(createdData.external_urls?.spotify)
          ? createdData.external_urls!.spotify!
          : null,
      },
    };
  }

  interface PlaylistTrackRow {
    addedAt: number;
    uri: string;
    trackId: string;
    albumId: string | null;
    albumName: string;
    artist: string;
    coverUrl: string | null;
    releaseYear: string;
    totalTracks: number;
  }

  async function fetchBitdepthCrateEntries(
    accessToken: string,
    playlistId: string
  ): Promise<PlaylistTrackRow[]> {
    const rows: PlaylistTrackRow[] = [];
    let useLegacyTracks = false;

    for (let offset = 0; offset < 500; offset += 100) {
      const segment = useLegacyTracks ? 'tracks' : 'items';
      let spRes = await fetch(
        `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/${segment}?limit=100&offset=${offset}&additional_types=track`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );

      if (spRes.status === 404 && !useLegacyTracks) {
        useLegacyTracks = true;
        spRes = await fetch(
          `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/tracks?limit=100&offset=${offset}&additional_types=track`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
      }

      if (!spRes.ok) break;

      const data = (await spRes.json()) as {
        items?: Array<{
          added_at?: string;
          item?: (RawSpotifyTrack & {
            album?: {
              id?: string;
              name?: string;
              images?: Array<{ url?: string }>;
              release_date?: string;
              total_tracks?: number;
            };
          }) | null;
          track?: (RawSpotifyTrack & {
            album?: {
              id?: string;
              name?: string;
              images?: Array<{ url?: string }>;
              release_date?: string;
              total_tracks?: number;
            };
          }) | null;
        }>;
        next?: string | null;
      };

      const list = data.items || [];
      for (const entry of list) {
        const trk = entry.item || entry.track;
        if (!trk?.id || !trk?.uri || !trk.uri.startsWith('spotify:track:')) continue;
        const images = trk.album?.images || [];
        const preferredImg = images[1]?.url || images[0]?.url;
        const coverUrl = isSafeHttpsUrl(preferredImg)
          ? preferredImg
          : isSafeHttpsUrl(images[0]?.url)
            ? images[0]!.url!
            : null;
        const albId =
          typeof trk.album?.id === 'string' && SPOTIFY_ID_RE.test(trk.album.id)
            ? trk.album.id
            : null;
        rows.push({
          addedAt: entry.added_at ? Date.parse(entry.added_at) || Date.now() : Date.now(),
          uri: trk.uri,
          trackId: trk.id,
          albumId: albId,
          albumName: (trk.album?.name || trk.name || 'Untitled Album').trim(),
          artist:
            (trk.artists || [])
              .map((a) => a.name)
              .filter(Boolean)
              .join(', ') || 'Unknown Artist',
          coverUrl,
          releaseYear:
            typeof trk.album?.release_date === 'string' && trk.album.release_date.length >= 4
              ? trk.album.release_date.slice(0, 4)
              : '',
          totalTracks: typeof trk.album?.total_tracks === 'number' ? trk.album.total_tracks : 0,
        });
      }

      if (!data.next || list.length < 100) break;
    }

    return rows;
  }

  async function fetchFullAlbumTrackUris(
    accessToken: string,
    albumId: string
  ): Promise<string[]> {
    const uris: string[] = [];
    for (let offset = 0; offset < 250; offset += 50) {
      const res = await fetch(
        `https://api.spotify.com/v1/albums/${encodeURIComponent(albumId)}/tracks?limit=50&offset=${offset}&market=US`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!res.ok) break;
      const data = (await res.json()) as {
        items?: Array<{ uri?: string }>;
        next?: string | null;
      };
      const items = data.items || [];
      for (const item of items) {
        if (item?.uri && /^spotify:track:[a-zA-Z0-9]{10,40}$/.test(item.uri)) {
          uris.push(item.uri);
        }
      }
      if (!data.next || items.length < 50) break;
    }
    return uris;
  }

  app.get('/api/spotify/library/albums', async (req: Request, res: Response) => {
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }

    try {
      const cratePlaylist = await findBitdepthCratePlaylist(
        active.session.accessToken,
        active.session.user.id
      );

      if (!cratePlaylist) {
        res.json({
          albums: [],
          playlistExists: false,
          playlistId: null,
          playlistName: BITDEPTH_CRATE_PLAYLIST_NAME,
          playlistUrl: null,
        });
        return;
      }

      const entries = await fetchBitdepthCrateEntries(
        active.session.accessToken,
        cratePlaylist.id
      );

      // Group playlist tracks by album so each saved full album appears as one LP in the crate
      const albumMap = new Map<
        string,
        {
          id: string;
          albumId: string | null;
          trackId: string | null;
          title: string;
          artist: string;
          coverUrl: string | null;
          releaseYear: string;
          totalTracks: number;
          savedToSpotify: boolean;
          addedAt: number;
        }
      >();

      for (const row of entries) {
        const key = row.albumId
          ? `alb:${row.albumId}`
          : `trk:${row.albumName.toLowerCase()}::${row.artist.toLowerCase()}`;
        const existing = albumMap.get(key);
        if (!existing) {
          albumMap.set(key, {
            id: row.albumId ? `crate-alb-${row.albumId}` : `crate-trk-${row.trackId}`,
            albumId: row.albumId,
            trackId: row.albumId ? null : row.trackId,
            title: row.albumName,
            artist: row.artist,
            coverUrl: row.coverUrl,
            releaseYear: row.releaseYear,
            totalTracks: row.totalTracks || 1,
            savedToSpotify: true,
            addedAt: row.addedAt,
          });
        } else if (row.addedAt > existing.addedAt) {
          existing.addedAt = row.addedAt;
        }
      }

      const albums = Array.from(albumMap.values()).sort((a, b) => b.addedAt - a.addedAt);

      res.json({
        albums,
        playlistExists: true,
        playlistId: cratePlaylist.id,
        playlistName: cratePlaylist.name,
        playlistUrl: cratePlaylist.url,
      });
    } catch {
      res.status(502).json({ error: 'Could not reach Spotify to load Bitdepth Vinyl Crate.' });
    }
  });

  app.put('/api/spotify/library/save', async (req: Request, res: Response) => {
    if (!verifySameOriginMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request blocked.' });
      return;
    }
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Connect Spotify to save albums to Bitdepth Vinyl Crate.' });
      return;
    }

    const rawAlbumId = typeof req.body?.albumId === 'string' ? req.body.albumId.trim() : '';
    const rawTrackId = typeof req.body?.trackId === 'string' ? req.body.trackId.trim() : '';

    if (rawAlbumId && !SPOTIFY_ID_RE.test(rawAlbumId)) {
      res.status(400).json({ error: 'Invalid Spotify album ID.' });
      return;
    }
    if (rawTrackId && !SPOTIFY_ID_RE.test(rawTrackId)) {
      res.status(400).json({ error: 'Invalid Spotify track ID.' });
      return;
    }
    if (!rawAlbumId && !rawTrackId) {
      res.status(400).json({ error: 'Provide a Spotify albumId or trackId to save.' });
      return;
    }

    try {
      let resolvedAlbumId = rawAlbumId;

      // Resolve parent album ID when saving from a single spinning track so the WHOLE album is saved!
      if (!resolvedAlbumId && rawTrackId) {
        const trackRes = await fetch(
          `https://api.spotify.com/v1/tracks/${encodeURIComponent(rawTrackId)}`,
          {
            headers: { Authorization: `Bearer ${active.session.accessToken}` },
          }
        );
        if (trackRes.ok) {
          const trackData = (await trackRes.json()) as { album?: { id?: string } };
          if (trackData.album?.id && SPOTIFY_ID_RE.test(trackData.album.id)) {
            resolvedAlbumId = trackData.album.id;
          }
        }
      }

      // Find existing "Bitdepth Vinyl Crate" playlist or create it once
      const crateResult = await findOrCreateBitdepthCratePlaylist(
        active.session.accessToken,
        active.session.user.id
      );

      if (!crateResult.ok) {
        res.status(crateResult.status).json({
          error: crateResult.error,
          needsReconnect: crateResult.needsReconnect,
        });
        return;
      }

      const { playlist, created } = crateResult;

      // Gather all track URIs for the whole album (or single track fallback)
      const albumTrackUris = resolvedAlbumId
        ? await fetchFullAlbumTrackUris(active.session.accessToken, resolvedAlbumId)
        : rawTrackId
          ? [`spotify:track:${rawTrackId}`]
          : [];

      if (albumTrackUris.length === 0) {
        res.status(404).json({ error: 'Could not find tracks for this album on Spotify.' });
        return;
      }

      // Skip tracks already inside Bitdepth Vinyl Crate so saving the same album twice won't duplicate it
      const existingEntries = created
        ? []
        : await fetchBitdepthCrateEntries(active.session.accessToken, playlist.id);
      const existingUriSet = new Set(existingEntries.map((row) => row.uri));
      const urisToAdd = albumTrackUris.filter((uri) => !existingUriSet.has(uri));

      // Add in chunks of 100 (Spotify API max per call) using 2026 /items with /tracks fallback
      let useLegacyTracks = false;
      for (let i = 0; i < urisToAdd.length; i += 100) {
        const batch = urisToAdd.slice(i, i + 100);
        const endpointSegment = useLegacyTracks ? 'tracks' : 'items';
        let addRes = await fetch(
          `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlist.id)}/${endpointSegment}`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${active.session.accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ uris: batch }),
          }
        );

        if ((addRes.status === 404 || addRes.status === 410) && !useLegacyTracks) {
          useLegacyTracks = true;
          addRes = await fetch(
            `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlist.id)}/tracks`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${active.session.accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ uris: batch }),
            }
          );
        }

        if (!addRes.ok) {
          const errText = await addRes.text().catch(() => '');
          const isScopeErr =
            addRes.status === 403 ||
            addRes.status === 401 ||
            /scope|insufficient/i.test(errText);
          res.status(addRes.status).json({
            error: isScopeErr
              ? 'Reconnect Spotify once to grant permission to save albums into Bitdepth Vinyl Crate.'
              : 'Could not add this album to Bitdepth Vinyl Crate on Spotify.',
            needsReconnect: isScopeErr,
          });
          return;
        }
      }

      res.json({
        saved: true,
        target: resolvedAlbumId ? 'album' : 'track',
        albumId: resolvedAlbumId || null,
        createdPlaylist: created,
        playlistId: playlist.id,
        playlistName: playlist.name,
        playlistUrl: playlist.url,
        tracksAdded: urisToAdd.length,
        alreadyPresent: urisToAdd.length === 0,
      });
    } catch {
      res.status(502).json({ error: 'Could not reach Spotify API.' });
    }
  });

  app.delete('/api/spotify/library/save', async (req: Request, res: Response) => {
    if (!verifySameOriginMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request blocked.' });
      return;
    }
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }

    const rawAlbumId = typeof req.body?.albumId === 'string' ? req.body.albumId.trim() : '';
    const rawTrackId = typeof req.body?.trackId === 'string' ? req.body.trackId.trim() : '';

    if (rawAlbumId && !SPOTIFY_ID_RE.test(rawAlbumId)) {
      res.status(400).json({ error: 'Invalid Spotify album ID.' });
      return;
    }
    if (rawTrackId && !SPOTIFY_ID_RE.test(rawTrackId)) {
      res.status(400).json({ error: 'Invalid Spotify track ID.' });
      return;
    }
    if (!rawAlbumId && !rawTrackId) {
      res.status(400).json({ error: 'Provide a Spotify albumId or trackId to remove.' });
      return;
    }

    try {
      const cratePlaylist = await findBitdepthCratePlaylist(
        active.session.accessToken,
        active.session.user.id
      );
      if (!cratePlaylist) {
        res.json({ removed: true });
        return;
      }

      const entries = await fetchBitdepthCrateEntries(
        active.session.accessToken,
        cratePlaylist.id
      );

      const urisToRemove = Array.from(
        new Set(
          entries
            .filter((row) =>
              rawAlbumId ? row.albumId === rawAlbumId : row.trackId === rawTrackId
            )
            .map((row) => row.uri)
        )
      );

      let useLegacyTracks = false;
      for (let i = 0; i < urisToRemove.length; i += 100) {
        const batch = urisToRemove.slice(i, i + 100).map((uri) => ({ uri }));
        const endpointSegment = useLegacyTracks ? 'tracks' : 'items';
        let delRes = await fetch(
          `https://api.spotify.com/v1/playlists/${encodeURIComponent(cratePlaylist.id)}/${endpointSegment}`,
          {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${active.session.accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(useLegacyTracks ? { tracks: batch } : { items: batch }),
          }
        );

        if ((delRes.status === 404 || delRes.status === 410) && !useLegacyTracks) {
          useLegacyTracks = true;
          delRes = await fetch(
            `https://api.spotify.com/v1/playlists/${encodeURIComponent(cratePlaylist.id)}/tracks`,
            {
              method: 'DELETE',
              headers: {
                Authorization: `Bearer ${active.session.accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ tracks: batch }),
            }
          );
        }

        if (!delRes.ok && delRes.status !== 204) {
          const isScopeErr = delRes.status === 403 || delRes.status === 401;
          res.status(delRes.status).json({
            error: isScopeErr
              ? 'Reconnect Spotify once to remove albums from Bitdepth Vinyl Crate.'
              : 'Could not remove album from Bitdepth Vinyl Crate.',
            needsReconnect: isScopeErr,
          });
          return;
        }
      }

      res.json({ removed: true });
    } catch {
      res.status(502).json({ error: 'Could not reach Spotify API.' });
    }
  });

  // --- Spotify Liked Songs (Check / Like / Unlike via 2026 /v1/me/library + legacy /v1/me/tracks fallback) ---

  app.get('/api/spotify/liked/contains', async (req: Request, res: Response) => {
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }

    const rawIds = typeof req.query.ids === 'string' ? req.query.ids : '';
    const trackIds = Array.from(
      new Set(
        rawIds
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
      )
    ).slice(0, 40);

    if (trackIds.length === 0) {
      res.json({ liked: {} });
      return;
    }

    if (trackIds.some((id) => !SPOTIFY_ID_RE.test(id))) {
      res.status(400).json({ error: 'Invalid Spotify track ID.' });
      return;
    }

    try {
      const urisParam = trackIds.map((id) => `spotify:track:${id}`).join(',');
      let spRes = await fetch(
        `https://api.spotify.com/v1/me/library/contains?uris=${encodeURIComponent(urisParam)}`,
        {
          headers: { Authorization: `Bearer ${active.session.accessToken}` },
        }
      );

      if (spRes.status === 404 || spRes.status === 405 || spRes.status === 410) {
        spRes = await fetch(
          `https://api.spotify.com/v1/me/tracks/contains?ids=${encodeURIComponent(trackIds.join(','))}`,
          {
            headers: { Authorization: `Bearer ${active.session.accessToken}` },
          }
        );
      }

      if (!spRes.ok) {
        const isScopeErr = spRes.status === 401 || spRes.status === 403;
        res.status(spRes.status).json({
          error: isScopeErr
            ? 'Reconnect Spotify to check your Liked Songs.'
            : 'Could not check liked status on Spotify.',
          needsReconnect: isScopeErr,
        });
        return;
      }

      const flags = (await spRes.json()) as unknown;
      const liked: Record<string, boolean> = {};
      if (Array.isArray(flags)) {
        trackIds.forEach((id, idx) => {
          liked[id] = Boolean(flags[idx]);
        });
      }
      res.json({ liked });
    } catch {
      res.status(502).json({ error: 'Could not reach Spotify API.' });
    }
  });

  app.put('/api/spotify/liked', async (req: Request, res: Response) => {
    if (!verifySameOriginMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request blocked.' });
      return;
    }
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Connect Spotify to like songs.' });
      return;
    }

    const trackId = typeof req.body?.trackId === 'string' ? req.body.trackId.trim() : '';
    if (!trackId || !SPOTIFY_ID_RE.test(trackId)) {
      res.status(400).json({ error: 'Invalid Spotify track ID.' });
      return;
    }

    try {
      const trackUri = `spotify:track:${trackId}`;
      let spRes = await fetch(
        `https://api.spotify.com/v1/me/library?uris=${encodeURIComponent(trackUri)}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${active.session.accessToken}`,
          },
        }
      );

      if (spRes.status === 404 || spRes.status === 405 || spRes.status === 410) {
        spRes = await fetch(
          `https://api.spotify.com/v1/me/tracks?ids=${encodeURIComponent(trackId)}`,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${active.session.accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ ids: [trackId] }),
          }
        );
      }

      if (!spRes.ok && spRes.status !== 204) {
        const errText = await spRes.text().catch(() => '');
        const isScopeErr =
          spRes.status === 401 ||
          spRes.status === 403 ||
          /scope|insufficient/i.test(errText);
        res.status(spRes.status).json({
          error: isScopeErr
            ? 'Reconnect Spotify once to grant permission to like songs.'
            : 'Could not save this song to your Spotify Liked Songs.',
          needsReconnect: isScopeErr,
        });
        return;
      }

      res.json({ liked: true, trackId });
    } catch {
      res.status(502).json({ error: 'Could not reach Spotify API.' });
    }
  });

  app.delete('/api/spotify/liked', async (req: Request, res: Response) => {
    if (!verifySameOriginMutation(req)) {
      res.status(403).json({ error: 'Cross-origin request blocked.' });
      return;
    }
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Connect Spotify to update Liked Songs.' });
      return;
    }

    const trackId = typeof req.body?.trackId === 'string' ? req.body.trackId.trim() : '';
    if (!trackId || !SPOTIFY_ID_RE.test(trackId)) {
      res.status(400).json({ error: 'Invalid Spotify track ID.' });
      return;
    }

    try {
      const trackUri = `spotify:track:${trackId}`;
      let spRes = await fetch(
        `https://api.spotify.com/v1/me/library?uris=${encodeURIComponent(trackUri)}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${active.session.accessToken}`,
          },
        }
      );

      if (spRes.status === 404 || spRes.status === 405 || spRes.status === 410) {
        spRes = await fetch(
          `https://api.spotify.com/v1/me/tracks?ids=${encodeURIComponent(trackId)}`,
          {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${active.session.accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ ids: [trackId] }),
          }
        );
      }

      if (!spRes.ok && spRes.status !== 204) {
        const errText = await spRes.text().catch(() => '');
        const isScopeErr =
          spRes.status === 401 ||
          spRes.status === 403 ||
          /scope|insufficient/i.test(errText);
        res.status(spRes.status).json({
          error: isScopeErr
            ? 'Reconnect Spotify once to grant permission to update Liked Songs.'
            : 'Could not remove this song from your Spotify Liked Songs.',
          needsReconnect: isScopeErr,
        });
        return;
      }

      res.json({ liked: false, trackId });
    } catch {
      res.status(502).json({ error: 'Could not reach Spotify API.' });
    }
  });

  app.get('/api/spotify/devices', async (req: Request, res: Response) => {
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }

    try {
      const spRes = await fetch('https://api.spotify.com/v1/me/player/devices', {
        headers: { Authorization: `Bearer ${active.session.accessToken}` },
      });

      if (!spRes.ok) {
        res.json({ devices: [] });
        return;
      }

      const data = (await spRes.json()) as {
        devices?: Array<{
          id: string | null;
          name: string;
          type: string;
          is_active: boolean;
          volume_percent?: number;
        }>;
      };

      const devices = (data.devices || [])
        .filter((d) => Boolean(d.id))
        .map((d) => ({
          id: d.id!,
          name: d.name,
          type: d.type,
          isActive: d.is_active,
        }));

      res.json({ devices });
    } catch {
      res.json({ devices: [] });
    }
  });

  app.post('/api/spotify/play', async (req: Request, res: Response) => {
    if (!verifySameOriginMutation(req)) {
      res.status(403).json({ error: 'Forbidden origin.' });
      return;
    }
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }

    const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId.trim() : '';
    const trackUri = typeof req.body?.trackUri === 'string' ? req.body.trackUri.trim() : '';
    const rawUris = Array.isArray(req.body?.uris) ? req.body.uris : [];

    if (!/^spotify:track:[a-zA-Z0-9]{10,40}$/.test(trackUri)) {
      res.status(400).json({ error: 'Invalid Spotify track URI.' });
      return;
    }

    if (deviceId && !/^[a-zA-Z0-9_-]{8,80}$/.test(deviceId)) {
      res.status(400).json({ error: 'Invalid playback device ID.' });
      return;
    }

    const validUris = rawUris
      .filter((u: unknown): u is string => typeof u === 'string' && /^spotify:track:[a-zA-Z0-9]{10,40}$/.test(u))
      .slice(0, 50);

    const playBody =
      validUris.length > 0 && validUris.includes(trackUri)
        ? { uris: validUris, offset: { uri: trackUri } }
        : { uris: [trackUri] };

    const executePlay = async (targetDeviceId: string) => {
      const endpoint = targetDeviceId
        ? `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(targetDeviceId)}`
        : 'https://api.spotify.com/v1/me/player/play';

      return fetch(endpoint, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${active.session.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(playBody),
      });
    };

    try {
      let spRes = await executePlay(deviceId);

      // If browser device just registered, transfer playback explicitly and retry once
      if (spRes.status === 404 && deviceId) {
        await fetch('https://api.spotify.com/v1/me/player', {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${active.session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ device_ids: [deviceId], play: false }),
        });
        await new Promise((r) => setTimeout(r, 350));
        spRes = await executePlay(deviceId);
      }

      if (!spRes.ok && spRes.status !== 204) {
        const text = await spRes.text();
        res.status(spRes.status).json({
          error:
            spRes.status === 404
              ? 'No active Spotify playback device found. Keep Bitdepth open or open Spotify on any device.'
              : spRes.status === 403
                ? 'Spotify Premium is required to stream full tracks.'
                : text || 'Could not start Spotify playback.',
        });
        return;
      }

      res.json({ ok: true });
    } catch {
      res.status(502).json({ error: 'Failed to communicate with Spotify playback API.' });
    }
  });

  app.post('/api/spotify/pause', async (req: Request, res: Response) => {
    if (!verifySameOriginMutation(req)) {
      res.status(403).json({ error: 'Forbidden origin.' });
      return;
    }
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }
    const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId.trim() : '';
    const qs = deviceId && /^[a-zA-Z0-9_-]{8,80}$/.test(deviceId) ? `?device_id=${encodeURIComponent(deviceId)}` : '';
    await fetch(`https://api.spotify.com/v1/me/player/pause${qs}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${active.session.accessToken}` },
    }).catch(() => {});
    res.json({ ok: true });
  });

  app.post('/api/spotify/resume', async (req: Request, res: Response) => {
    if (!verifySameOriginMutation(req)) {
      res.status(403).json({ error: 'Forbidden origin.' });
      return;
    }
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }
    const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId.trim() : '';
    const qs = deviceId && /^[a-zA-Z0-9_-]{8,80}$/.test(deviceId) ? `?device_id=${encodeURIComponent(deviceId)}` : '';
    await fetch(`https://api.spotify.com/v1/me/player/play${qs}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${active.session.accessToken}` },
    }).catch(() => {});
    res.json({ ok: true });
  });

  app.post('/api/spotify/seek', async (req: Request, res: Response) => {
    if (!verifySameOriginMutation(req)) {
      res.status(403).json({ error: 'Forbidden origin.' });
      return;
    }
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }
    const positionMs = Math.max(0, Math.floor(Number(req.body?.positionMs) || 0));
    const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId.trim() : '';
    const params = new URLSearchParams({ position_ms: String(positionMs) });
    if (deviceId && /^[a-zA-Z0-9_-]{8,80}$/.test(deviceId)) {
      params.set('device_id', deviceId);
    }
    await fetch(`https://api.spotify.com/v1/me/player/seek?${params.toString()}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${active.session.accessToken}` },
    }).catch(() => {});
    res.json({ ok: true });
  });

  app.post('/api/spotify/volume', async (req: Request, res: Response) => {
    if (!verifySameOriginMutation(req)) {
      res.status(403).json({ error: 'Forbidden origin.' });
      return;
    }
    const active = await getValidSpotifySession(req);
    if (!active) {
      res.status(401).json({ error: 'Not connected to Spotify.' });
      return;
    }
    const volumePercent = Math.max(0, Math.min(100, Math.round(Number(req.body?.volumePercent) || 70)));
    const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId.trim() : '';
    const params = new URLSearchParams({ volume_percent: String(volumePercent) });
    if (deviceId && /^[a-zA-Z0-9_-]{8,80}$/.test(deviceId)) {
      params.set('device_id', deviceId);
    }
    await fetch(`https://api.spotify.com/v1/me/player/volume?${params.toString()}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${active.session.accessToken}` },
    }).catch(() => {});
    res.json({ ok: true });
  });

  app.post('/api/spotify/disconnect', async (req: Request, res: Response) => {
    if (!verifySameOriginMutation(req)) {
      res.status(403).json({ error: 'Forbidden origin.' });
      return;
    }
    const sid = extractSessionId(req);
    if (sid) {
      spotifySessions.delete(sid);
      if (await ensureSpotifySessionsTable()) {
        try {
          await db.delete(spotifySessionsTable).where(eq(spotifySessionsTable.id, sid));
        } catch {
          // ignore
        }
      }
    }
    res.setHeader(
      'Set-Cookie',
      formatCookie(SESSION_COOKIE_NAME, '', {
        maxAge: 0,
        path: '/',
        secure: isHttpsRequest(req),
      })
    );
    res.json({ ok: true });
  });

  // --- NASA APOD Proxy Route (One-Way Server-Side Key Read + Official NASA Science Live APOD) ---

  function decodeHtmlEntities(input: string): string {
    return input
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;|&#8217;/g, "'")
      .replace(/&#8216;/g, "'")
      .replace(/&#8220;|&#8221;/g, '"')
      .replace(/&#8211;|&ndash;/g, '–')
      .replace(/&#8212;|&mdash;/g, '—')
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)));
  }

  function stripHtmlTags(input: string): string {
    return decodeHtmlEntities(input.replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .replace(/\s+([.,;:!?)])/g, '$1')
      .replace(/\(\s+/g, '(')
      .replace(/\s+('s|’s)\b/g, "$1")
      .trim();
  }

  function formatIsoFromHumanDate(raw: string): string {
    const parsed = new Date(raw.trim());
    if (!Number.isNaN(parsed.getTime())) {
      const y = parsed.getUTCFullYear();
      const m = String(parsed.getUTCMonth() + 1).padStart(2, '0');
      const d = String(parsed.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    return new Date().toISOString().slice(0, 10);
  }

  const DIRECT_VIDEO_HOST_SUFFIXES = [
    'nasa.gov',
    'esa.int',
    'eso.org',
    'stsci.edu',
    'wikimedia.org',
  ];

  function upgradeToHttpsUrl(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const candidate = trimmed.startsWith('//')
      ? `https:${trimmed}`
      : trimmed.startsWith('http://')
        ? `https://${trimmed.slice('http://'.length)}`
        : trimmed;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:') return null;
      return parsed.toString();
    } catch {
      return null;
    }
  }

  function isTrustedDirectVideoHost(hostname: string): boolean {
    const lower = hostname.toLowerCase();
    return DIRECT_VIDEO_HOST_SUFFIXES.some(
      (suffix) => lower === suffix || lower.endsWith(`.${suffix}`)
    );
  }

  function buildApodPermalink(isoDate: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
    if (!match) return 'https://apod.nasa.gov/apod/astropix.html';
    const yy = match[1].slice(2);
    return `https://apod.nasa.gov/apod/ap${yy}${match[2]}${match[3]}.html`;
  }

  function normalizeApodVideoUrl(rawUrl: string): {
    url: string;
    embedUrl?: string;
    externalUrl: string;
    thumbnailUrl?: string;
    videoKind: ApodVideoKind;
  } | null {
    const safeUrl = upgradeToHttpsUrl(rawUrl);
    if (!safeUrl) return null;
    let parsed: URL;
    try {
      parsed = new URL(safeUrl);
    } catch {
      return null;
    }

    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname;

    // 1. YouTube (watch, embed, shorts, live, youtu.be)
    if (
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com' ||
      host === 'www.youtube-nocookie.com' ||
      host === 'youtu.be'
    ) {
      let videoId: string | null = null;
      if (host === 'youtu.be') {
        videoId = pathname.replace(/^\/+/, '').split('/')[0] || null;
      } else if (pathname.startsWith('/embed/')) {
        videoId = pathname.slice('/embed/'.length).split('/')[0] || null;
      } else if (pathname.startsWith('/shorts/')) {
        videoId = pathname.slice('/shorts/'.length).split('/')[0] || null;
      } else if (pathname.startsWith('/live/')) {
        videoId = pathname.slice('/live/'.length).split('/')[0] || null;
      } else {
        videoId = parsed.searchParams.get('v');
      }

      if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`;
        return {
          url: embedUrl,
          embedUrl,
          externalUrl: `https://www.youtube.com/watch?v=${videoId}`,
          thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          videoKind: 'youtube',
        };
      }
    }

    // 2. Vimeo (vimeo.com/{id} or player.vimeo.com/video/{id})
    if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
      const vimeoMatch =
        pathname.match(/^\/video\/(\d{5,15})(?:\/|$)/) ||
        pathname.match(/^\/(\d{5,15})(?:\/|$)/);
      if (vimeoMatch && vimeoMatch[1]) {
        const videoId = vimeoMatch[1];
        const embedUrl = `https://player.vimeo.com/video/${videoId}`;
        return {
          url: embedUrl,
          embedUrl,
          externalUrl: `https://vimeo.com/${videoId}`,
          videoKind: 'vimeo',
        };
      }
    }

    // 3. Direct HTML5 video on trusted astronomy/NASA hosts
    if (
      /\.(mp4|webm|mov|m4v|ogv)$/i.test(pathname) &&
      isTrustedDirectVideoHost(host)
    ) {
      return {
        url: safeUrl,
        embedUrl: safeUrl,
        externalUrl: safeUrl,
        videoKind: 'direct',
      };
    }

    // 4. Safe external HTTPS link (never placed in an iframe)
    return {
      url: safeUrl,
      externalUrl: safeUrl,
      videoKind: 'external',
    };
  }

  function looksLikeVideoUrl(rawUrl: string): boolean {
    const safeUrl = upgradeToHttpsUrl(rawUrl);
    if (!safeUrl) return false;
    try {
      const parsed = new URL(safeUrl);
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'youtube.com' ||
        host === 'www.youtube.com' ||
        host === 'm.youtube.com' ||
        host === 'youtube-nocookie.com' ||
        host === 'www.youtube-nocookie.com' ||
        host === 'youtu.be' ||
        host === 'vimeo.com' ||
        host === 'www.vimeo.com' ||
        host === 'player.vimeo.com'
      ) {
        return true;
      }
      return /\.(mp4|webm|mov|m4v|ogv)$/i.test(parsed.pathname);
    } catch {
      return false;
    }
  }

  function buildApodEntryFromApiItem(
    item: Record<string, unknown>,
    fallbackDate: string
  ): ApodEntry | null {
    if (!item || typeof item.title !== 'string') return null;

    const date = typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
      ? item.date
      : fallbackDate;
    const explanation = typeof item.explanation === 'string' ? item.explanation.trim() : '';
    const copyright = typeof item.copyright === 'string' ? item.copyright.trim() : undefined;
    const rawThumbnail = upgradeToHttpsUrl(item.thumbnail_url) || undefined;
    const rawUrl = upgradeToHttpsUrl(item.url);
    const rawMediaType = typeof item.media_type === 'string' ? item.media_type.toLowerCase() : 'image';
    const permalink = buildApodPermalink(date);

    if (rawMediaType === 'video' || (rawUrl && looksLikeVideoUrl(rawUrl))) {
      const normalized = rawUrl ? normalizeApodVideoUrl(rawUrl) : null;
      return {
        date,
        title: item.title.trim(),
        explanation,
        url: normalized?.url || permalink,
        embedUrl: normalized?.embedUrl,
        externalUrl: normalized?.externalUrl || permalink,
        thumbnailUrl: rawThumbnail || normalized?.thumbnailUrl,
        media_type: 'video',
        videoKind: normalized?.videoKind || 'external',
        copyright: copyright || undefined,
        source: 'nasa-live',
      };
    }

    if (rawMediaType === 'image' && rawUrl) {
      const hdurl = upgradeToHttpsUrl(item.hdurl) || undefined;
      return {
        date,
        title: item.title.trim(),
        explanation,
        url: rawUrl,
        hdurl,
        externalUrl: permalink,
        media_type: 'image',
        copyright: copyright || undefined,
        source: 'nasa-live',
      };
    }

    return {
      date,
      title: item.title.trim(),
      explanation,
      url: rawUrl || permalink,
      externalUrl: rawUrl || permalink,
      thumbnailUrl: rawThumbnail,
      media_type: 'other',
      copyright: copyright || undefined,
      source: 'nasa-live',
    };
  }

  function resolveRelativeApodAssetUrl(raw: string, base: string): string | null {
    const decoded = decodeHtmlEntities(raw).trim();
    if (!decoded) return null;
    try {
      const resolved = new URL(decoded, base);
      if (resolved.protocol === 'http:') {
        resolved.protocol = 'https:';
      }
      if (resolved.protocol !== 'https:') return null;
      return resolved.toString();
    } catch {
      return null;
    }
  }

  async function fetchLiveNasaScienceApod(): Promise<ApodEntry> {
    const baseUrl = 'https://science.nasa.gov/apod/';
    const pageRes = await fetch(baseUrl, {
      headers: {
        'User-Agent': 'BitdepthObservatory/1.0 (+https://science.nasa.gov/apod/)',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(9000),
    });

    if (!pageRes.ok) {
      throw new Error(`NASA Science APOD HTTP ${pageRes.status}`);
    }

    const html = await pageRes.text();
    const contentStart = html.lastIndexOf('smd-embed-post__content');
    const block = contentStart !== -1 ? html.slice(contentStart, contentStart + 24000) : html;

    // Extract title
    const titleMatch = block.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
    const title = titleMatch ? stripHtmlTags(titleMatch[1]) : 'Astronomy Picture of the Day';

    // Extract date and credit from the official meta table
    const dateRowMatch = block.match(
      /<th[^>]*>\s*Date\s*<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/i
    );
    const date = dateRowMatch
      ? formatIsoFromHumanDate(stripHtmlTags(dateRowMatch[1]))
      : new Date().toISOString().slice(0, 10);

    const creditRowMatch = block.match(
      /<th[^>]*>\s*Credit\s*<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/i
    );
    const copyright = creditRowMatch ? stripHtmlTags(creditRowMatch[1]) : undefined;

    // Extract astronomer explanation (removing leading "Explanation:" and trailing "Tomorrow: ...")
    const descMatch = block.match(
      /media-detail-hero__description[^>]*>([\s\S]*?)<\/p>/i
    );
    let explanation = descMatch ? stripHtmlTags(descMatch[1]) : '';
    explanation = explanation
      .replace(/^Explanation:\s*/i, '')
      .replace(/\s*Tomorrow:\s*[\s\S]*$/i, '')
      .trim();

    // Extract media: check video embeds & <video> BEFORE <img> so video APODs are never misread as images!
    const mediaSectionMatch = block.match(
      /media-detail-hero__media[\s\S]*?<h2/i
    );
    const mediaSection = mediaSectionMatch ? mediaSectionMatch[0] : block;

    const iframeSrcMatch =
      mediaSection.match(/<iframe[^>]+(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i);
    const videoSourceMatch =
      mediaSection.match(/<source[^>]+src=["']([^"']+\.(?:mp4|webm|mov|m4v|ogv)(?:\?[^"']*)?)["']/i) ||
      mediaSection.match(/<video[^>]+src=["']([^"']+\.(?:mp4|webm|mov|m4v|ogv)(?:\?[^"']*)?)["']/i);
    const videoPosterMatch = mediaSection.match(/<video[^>]+poster=["']([^"']+)["']/i);
    const videoLinkMatch = mediaSection.match(
      /<a[^>]+href=["'](https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be|vimeo\.com)[^"']+)["']/i
    );
    const imgMatch = mediaSection.match(/<img[^>]+src=["']([^"']+)["']/i);

    const thumbnailCandidate =
      (videoPosterMatch?.[1] && resolveRelativeApodAssetUrl(videoPosterMatch[1], baseUrl)) ||
      (imgMatch?.[1] && resolveRelativeApodAssetUrl(imgMatch[1], baseUrl)) ||
      undefined;

    const permalink = buildApodPermalink(date);

    // Priority 1: Embedded iframe video (YouTube/Vimeo/etc.)
    if (iframeSrcMatch && iframeSrcMatch[1]) {
      const resolvedIframe = resolveRelativeApodAssetUrl(iframeSrcMatch[1], baseUrl);
      const normalized = resolvedIframe ? normalizeApodVideoUrl(resolvedIframe) : null;
      if (normalized) {
        return {
          date,
          title,
          explanation,
          url: normalized.url,
          embedUrl: normalized.embedUrl,
          externalUrl: normalized.externalUrl,
          thumbnailUrl: thumbnailCandidate || normalized.thumbnailUrl,
          media_type: 'video',
          videoKind: normalized.videoKind,
          copyright: copyright || undefined,
          source: 'nasa-live',
        };
      }
    }

    // Priority 2: Direct HTML5 <video> / <source>
    if (videoSourceMatch && videoSourceMatch[1]) {
      const resolvedVideo = resolveRelativeApodAssetUrl(videoSourceMatch[1], baseUrl);
      const normalized = resolvedVideo ? normalizeApodVideoUrl(resolvedVideo) : null;
      if (normalized) {
        return {
          date,
          title,
          explanation,
          url: normalized.url,
          embedUrl: normalized.embedUrl,
          externalUrl: normalized.externalUrl,
          thumbnailUrl: thumbnailCandidate || normalized.thumbnailUrl,
          media_type: 'video',
          videoKind: normalized.videoKind,
          copyright: copyright || undefined,
          source: 'nasa-live',
        };
      }
    }

    // Priority 3: Linked YouTube/Vimeo video inside the hero media block
    if (videoLinkMatch && videoLinkMatch[1]) {
      const normalized = normalizeApodVideoUrl(decodeHtmlEntities(videoLinkMatch[1]));
      if (normalized) {
        return {
          date,
          title,
          explanation,
          url: normalized.url,
          embedUrl: normalized.embedUrl,
          externalUrl: normalized.externalUrl,
          thumbnailUrl: thumbnailCandidate || normalized.thumbnailUrl,
          media_type: 'video',
          videoKind: normalized.videoKind,
          copyright: copyright || undefined,
          source: 'nasa-live',
        };
      }
    }

    // Priority 4: Standard NASA APOD photograph
    if (imgMatch && imgMatch[1]) {
      const resolvedImg = resolveRelativeApodAssetUrl(imgMatch[1], baseUrl);
      if (resolvedImg) {
        const baseClean = resolvedImg.split('?')[0];
        const hdUrl = isSafeHttpsUrl(baseClean) ? baseClean : undefined;
        return {
          date,
          title,
          explanation,
          url: resolvedImg,
          hdurl: hdUrl,
          externalUrl: permalink,
          media_type: 'image',
          copyright: copyright || undefined,
          source: 'nasa-live',
        };
      }
    }

    throw new Error('Could not locate APOD media URL on NASA Science page.');
  }

  async function fetchClassicApodHtml(): Promise<ApodEntry> {
    const baseUrl = 'https://apod.nasa.gov/apod/astropix.html';
    const pageRes = await fetch(baseUrl, {
      headers: {
        'User-Agent': 'BitdepthObservatory/1.0 (+https://apod.nasa.gov/apod/)',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!pageRes.ok) {
      throw new Error(`Classic NASA APOD HTTP ${pageRes.status}`);
    }

    const html = await pageRes.text();
    const todayKey = new Date().toISOString().slice(0, 10);

    // Date usually sits right below the opening heading
    const dateMatch = html.match(/<p>\s*(\d{4}\s+[A-Za-z]+\s+\d{1,2})\s*<br/i);
    const date = dateMatch ? formatIsoFromHumanDate(dateMatch[1]) : todayKey;
    const permalink = buildApodPermalink(date);

    // Title sits in the first centered <b>...</b> after the media block
    const titleMatch = html.match(/<center>[\s\S]*?<\/center>\s*<center>\s*<b>([\s\S]*?)<\/b>/i);
    const title = titleMatch ? stripHtmlTags(titleMatch[1]) : 'Astronomy Picture of the Day';

    // Explanation sits between "Explanation:" and "<p> <center>"
    const expMatch = html.match(/<b>\s*Explanation:\s*<\/b>([\s\S]*?)<p>\s*<center>/i);
    const explanation = expMatch ? stripHtmlTags(expMatch[1]) : '';

    // Check video iframe / <video> first
    const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
    const videoSourceMatch =
      html.match(/<source[^>]+src=["']([^"']+\.(?:mp4|webm|mov|m4v|ogv)(?:\?[^"']*)?)["']/i) ||
      html.match(/<video[^>]+src=["']([^"']+\.(?:mp4|webm|mov|m4v|ogv)(?:\?[^"']*)?)["']/i);
    const imgMatch = html.match(/<img[^>]+src=["'](image\/[^"']+)["']/i);

    if (iframeMatch && iframeMatch[1]) {
      const resolved = resolveRelativeApodAssetUrl(iframeMatch[1], baseUrl);
      const normalized = resolved ? normalizeApodVideoUrl(resolved) : null;
      if (normalized) {
        return {
          date,
          title,
          explanation,
          url: normalized.url,
          embedUrl: normalized.embedUrl,
          externalUrl: normalized.externalUrl,
          thumbnailUrl: normalized.thumbnailUrl,
          media_type: 'video',
          videoKind: normalized.videoKind,
          source: 'nasa-live',
        };
      }
    }

    if (videoSourceMatch && videoSourceMatch[1]) {
      const resolved = resolveRelativeApodAssetUrl(videoSourceMatch[1], baseUrl);
      const normalized = resolved ? normalizeApodVideoUrl(resolved) : null;
      if (normalized) {
        return {
          date,
          title,
          explanation,
          url: normalized.url,
          embedUrl: normalized.embedUrl,
          externalUrl: normalized.externalUrl,
          thumbnailUrl: normalized.thumbnailUrl,
          media_type: 'video',
          videoKind: normalized.videoKind,
          source: 'nasa-live',
        };
      }
    }

    if (imgMatch && imgMatch[1]) {
      const resolvedImg = resolveRelativeApodAssetUrl(imgMatch[1], baseUrl);
      if (resolvedImg) {
        return {
          date,
          title,
          explanation,
          url: resolvedImg,
          hdurl: resolvedImg,
          externalUrl: permalink,
          media_type: 'image',
          source: 'nasa-live',
        };
      }
    }

    throw new Error('Could not parse classic NASA APOD media.');
  }

  let todayApodCache: { fetchedAt: number; dayKey: string; entry: ApodEntry } | null = null;

  app.get('/api/nasa/apod', async (req: Request, res: Response) => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const forceRefresh = req.query.refresh === '1';
    if (
      !forceRefresh &&
      todayApodCache &&
      todayApodCache.dayKey === todayKey &&
      Date.now() - todayApodCache.fetchedAt < 30 * 60_000
    ) {
      res.json(todayApodCache.entry);
      return;
    }

    const secrets = await getReadOnlyServiceSecrets();
    const apiKey = secrets.nasaApiKey || 'DEMO_KEY';

    // 1. Try api.nasa.gov first when a personal NASA API key is configured (with thumbs=true for video posters)
    if (apiKey && apiKey !== 'DEMO_KEY') {
      try {
        const params = new URLSearchParams({ api_key: apiKey, thumbs: 'true' });
        const nasaRes = await fetch(`https://api.nasa.gov/planetary/apod?${params.toString()}`, {
          signal: AbortSignal.timeout(7000),
        });

        if (nasaRes.ok) {
          const item = (await nasaRes.json()) as Record<string, unknown>;
          const entry = buildApodEntryFromApiItem(item, todayKey);
          if (entry) {
            todayApodCache = { fetchedAt: Date.now(), dayKey: todayKey, entry };
            res.json(entry);
            return;
          }
        }
      } catch {
        // Fall through to official NASA Science APOD live feed
      }
    }

    // 2. Fetch today's official NASA APOD directly from science.nasa.gov/apod/
    //    (immune to DEMO_KEY's shared-IP 429 rate limits, checks videos before images)
    try {
      const entry = await fetchLiveNasaScienceApod();
      todayApodCache = { fetchedAt: Date.now(), dayKey: todayKey, entry };
      res.json(entry);
      return;
    } catch {
      // 3. Fallback to classic apod.nasa.gov/apod/astropix.html
      try {
        const entry = await fetchClassicApodHtml();
        todayApodCache = { fetchedAt: Date.now(), dayKey: todayKey, entry };
        res.json(entry);
        return;
      } catch {
        // 4. Final attempt with api.nasa.gov DEMO_KEY & thumbs=true
        try {
          const nasaRes = await fetch(
            'https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY&thumbs=true',
            {
              signal: AbortSignal.timeout(6000),
            }
          );
          if (nasaRes.ok) {
            const item = (await nasaRes.json()) as Record<string, unknown>;
            const entry = buildApodEntryFromApiItem(item, todayKey);
            if (entry) {
              todayApodCache = { fetchedAt: Date.now(), dayKey: todayKey, entry };
              res.json(entry);
              return;
            }
          }
        } catch {
          // ignore
        }
        res.status(503).json({
          error:
            'Could not reach NASA Astronomy Picture of the Day right now. Please try again in a moment.',
        });
      }
    }
  });

  // --- Vite Dev Middleware or Static Production Build ---

  if (!IS_PROD) {
    // Serve a WebSocket-free @vite/client shim in dev middleware mode so CSS injection
    // works cleanly while preventing @vite/client from opening failing HMR WebSockets.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bitdepth server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Bitdepth server:', err);
  process.exit(1);
});
