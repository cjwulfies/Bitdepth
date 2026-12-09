import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { serviceCredentials, users } from './schema.ts';

export interface ResolvedServiceSecrets {
  spotifyClientId: string;
  spotifyClientSecret: string;
  spotifySoloistApiKey: string;
  nasaApiKey: string;
}

interface CachedSecrets {
  expiresAt: number;
  values: ResolvedServiceSecrets;
}

let cachedSecrets: CachedSecrets | null = null;
const CACHE_TTL_MS = 60_000;

function isPlaceholder(value: string | undefined | null): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  return (
    trimmed.length === 0 ||
    trimmed === 'MY_SPOTIFY_CLIENT_ID' ||
    trimmed === 'MY_SPOTIFY_CLIENT_SECRET' ||
    trimmed === 'MY_NASA_API_KEY'
  );
}

/**
 * Strictly one-way read-only credential loader for backend proxy services.
 * Reads active Spotify and NASA credentials from PostgreSQL first, falling back
 * to server environment variables when database rows are not yet populated.
 * No write, insert, update, or delete operations are exposed to the web player.
 */
export async function getReadOnlyServiceSecrets(): Promise<ResolvedServiceSecrets> {
  if (cachedSecrets && Date.now() < cachedSecrets.expiresAt) {
    return cachedSecrets.values;
  }

  let dbSpotifyClientId = '';
  let dbSpotifyClientSecret = '';
  let dbSpotifySoloistApiKey = '';
  let dbNasaApiKey = '';

  if (process.env.SQL_HOST && process.env.SQL_DB_NAME && process.env.SQL_USER) {
    try {
      const rows = await db
        .select({
          serviceName: serviceCredentials.serviceName,
          credentialKey: serviceCredentials.credentialKey,
          credentialValue: serviceCredentials.credentialValue,
        })
        .from(serviceCredentials)
        .where(eq(serviceCredentials.isActive, true));

      for (const row of rows) {
        const svc = row.serviceName.trim().toLowerCase();
        const key = row.credentialKey.trim().toLowerCase();
        const val = row.credentialValue.trim();
        if (isPlaceholder(val)) continue;

        if (svc === 'spotify' && key === 'client_id') {
          dbSpotifyClientId = val;
        } else if (svc === 'spotify' && key === 'client_secret') {
          dbSpotifyClientSecret = val;
        } else if (svc === 'spotify' && key === 'soloist_api_key') {
          dbSpotifySoloistApiKey = val;
        } else if (svc === 'nasa' && key === 'api_key') {
          dbNasaApiKey = val;
        }
      }
    } catch (error) {
      console.error('Database credential read failed; falling back to server env:', error);
    }
  }

  const envSpotifyId = process.env.SPOTIFY_CLIENT_ID?.trim() || '';
  const envSpotifySecret = process.env.SPOTIFY_CLIENT_SECRET?.trim() || '';
  const envSpotifySoloist = process.env.SPOTIFY_SOLOIST_API_KEY?.trim() || '';
  const envNasaKey = process.env.NASA_API_KEY?.trim() || '';

  const resolved: ResolvedServiceSecrets = {
    spotifyClientId: dbSpotifyClientId || (!isPlaceholder(envSpotifyId) ? envSpotifyId : ''),
    spotifyClientSecret:
      dbSpotifyClientSecret || (!isPlaceholder(envSpotifySecret) ? envSpotifySecret : ''),
    spotifySoloistApiKey:
      dbSpotifySoloistApiKey || (!isPlaceholder(envSpotifySoloist) ? envSpotifySoloist : ''),
    nasaApiKey: dbNasaApiKey || (!isPlaceholder(envNasaKey) ? envNasaKey : 'DEMO_KEY'),
  };

  cachedSecrets = {
    expiresAt: Date.now() + CACHE_TTL_MS,
    values: resolved,
  };

  return resolved;
}

/**
 * Read-only lookup for an authenticated Firebase user record (never creates or mutates rows
 * from public web player traffic).
 */
export async function getReadOnlyUserProfile(uid: string) {
  try {
    const result = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        role: users.role,
      })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    return result[0] ?? null;
  } catch (error) {
    console.error('Database user lookup failed:', error);
    throw new Error('Could not verify account record right now.', { cause: error });
  }
}
