import { useCallback, useEffect, useRef, useState } from 'react';
import { masterAudioBus } from '../audio/masterAudioBus';
import type {
  CrateGenreId,
  PlaylistItem,
  SavedCrateAlbum,
  SpotifyCrateAlbum,
  SpotifyStatus,
  TrackItem,
} from '../types/bitdepth';

export interface SpotifyDeviceInfo {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
}

export interface SpotifyLivePlaybackState {
  paused: boolean;
  positionMs: number;
  durationMs: number;
  trackUri: string | null;
}

interface SpotifySdkPlayer {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  activateElement?: () => Promise<void>;
  togglePlay: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  seek: (positionMs: number) => Promise<void>;
  setVolume: (volume: number) => Promise<void>;
  addListener: (event: string, cb: (payload: unknown) => void) => void;
}

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (config: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifySdkPlayer;
    };
  }
}

interface RawTrackResponse {
  id: string;
  uri: string;
  title: string;
  artist: string;
  album: string;
  albumId?: string | null;
  durationMs: number;
  coverUrl: string | null;
  previewUrl: string | null;
}

function mapRawTracks(rawTracks: RawTrackResponse[]): TrackItem[] {
  return (rawTracks || []).map((t) => ({
    id: t.id,
    source: 'spotify',
    title: t.title,
    artist: t.artist,
    album: t.album,
    albumId: t.albumId ?? null,
    durationMs: t.durationMs,
    bpm: 78,
    sleeveColor: '#2F3D58',
    labelAccent: '#E89B4C',
    coverUrl: t.coverUrl,
    uri: t.uri,
    previewUrl: t.previewUrl,
  }));
}

export function useSpotifyPlayer(
  onLiveStateChange?: (state: SpotifyLivePlaybackState) => void
) {
  const [status, setStatus] = useState<SpotifyStatus | null>(null);
  const [playlists, setPlaylists] = useState<PlaylistItem[]>([]);
  const [savedAlbums, setSavedAlbums] = useState<SavedCrateAlbum[]>([]);
  const [savedAlbumsLoading, setSavedAlbumsLoading] = useState(false);
  const [cratePlaylistExists, setCratePlaylistExists] = useState(false);
  const [cratePlaylistUrl, setCratePlaylistUrl] = useState<string | null>(null);
  const [likedTrackMap, setLikedTrackMap] = useState<Record<string, boolean>>({});
  const [likedVersion, setLikedVersion] = useState(0);
  const [devices, setDevices] = useState<SpotifyDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sdkDeviceId, setSdkDeviceId] = useState<string | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [sdkNotice, setSdkNotice] = useState<string | null>(null);

  const sdkPlayerRef = useRef<SpotifySdkPlayer | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const popupRef = useRef<Window | null>(null);
  const popupPollRef = useRef<number | null>(null);
  const onLiveStateRef = useRef(onLiveStateChange);
  onLiveStateRef.current = onLiveStateChange;

  const stopPopupPolling = useCallback(() => {
    if (popupPollRef.current !== null) {
      window.clearInterval(popupPollRef.current);
      popupPollRef.current = null;
    }
  }, []);

  const authHeaders = useCallback((): HeadersInit => ({}), []);

  const refreshDevices = useCallback(async () => {
    try {
      const res = await fetch('/api/spotify/devices', {
        headers: authHeaders(),
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { devices?: SpotifyDeviceInfo[] };
      setDevices(data.devices || []);
    } catch {
      // ignore transient errors
    }
  }, [authHeaders]);

  const fetchPlaylists = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/spotify/playlists', {
        headers: authHeaders(),
        credentials: 'include',
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Could not load Spotify playlists.');
      }
      const data = (await res.json()) as {
        playlists: Array<{
          id: string;
          name: string;
          description: string;
          trackCount: number;
          coverUrl: string | null;
        }>;
      };
      setPlaylists(
        (data.playlists || []).map((p) => ({
          id: p.id,
          source: 'spotify',
          name: p.name,
          description: p.description,
          coverUrl: p.coverUrl,
          trackCount: p.trackCount,
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Spotify library.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  const fetchSavedAlbums = useCallback(async (): Promise<SavedCrateAlbum[]> => {
    setSavedAlbumsLoading(true);
    try {
      const res = await fetch('/api/spotify/library/albums', {
        headers: authHeaders(),
        credentials: 'include',
      });
      if (!res.ok) return [];
      const data = (await res.json()) as {
        albums?: SavedCrateAlbum[];
        playlistExists?: boolean;
        playlistUrl?: string | null;
      };
      const list = data.albums || [];
      setSavedAlbums(list);
      setCratePlaylistExists(Boolean(data.playlistExists));
      setCratePlaylistUrl(data.playlistUrl ?? null);
      return list;
    } catch {
      return [];
    } finally {
      setSavedAlbumsLoading(false);
    }
  }, [authHeaders]);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/spotify/status', {
        headers: authHeaders(),
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = (await res.json()) as SpotifyStatus;
      setStatus(data);
      if (data.connected) {
        void fetchPlaylists();
        void fetchSavedAlbums();
        void refreshDevices();
      } else {
        setPlaylists([]);
        setSavedAlbums([]);
        setCratePlaylistExists(false);
        setCratePlaylistUrl(null);
        setLikedTrackMap({});
        setDevices([]);
      }
    } catch {
      // ignore transient errors on boot
    }
  }, [authHeaders, fetchPlaylists, fetchSavedAlbums, refreshDevices]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  // Listen for OAuth popup completion via same-origin postMessage (works on Render, custom domains, and AI Studio)
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) {
        return;
      }
      if (popupRef.current && event.source !== popupRef.current) {
        return;
      }
      if (event.data?.type === 'SPOTIFY_AUTH_SUCCESS') {
        stopPopupPolling();
        popupRef.current = null;
        setError(null);
        void refreshStatus();
      } else if (event.data?.type === 'SPOTIFY_AUTH_ERROR') {
        stopPopupPolling();
        popupRef.current = null;
        setError(
          typeof event.data.error === 'string'
            ? event.data.error
            : 'Spotify sign-in could not be completed.'
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPopupPolling();
    };
  }, [refreshStatus, stopPopupPolling]);

  // Always initialize Spotify Web Playback SDK whenever connected (works with 2026 /me changes!)
  useEffect(() => {
    if (!status?.connected) {
      return;
    }

    const initPlayer = () => {
      if (!window.Spotify || sdkPlayerRef.current) return;
      setSdkNotice('Connecting Bitdepth Web Turntable…');

      const player = new window.Spotify.Player({
        name: 'Bitdepth 16-Bit Turntable',
        volume: 0.72,
        getOAuthToken: (cb) => {
          fetch('/api/spotify/token', {
            headers: authHeaders(),
            credentials: 'include',
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((data: { accessToken?: string } | null) => {
              if (data?.accessToken) cb(data.accessToken);
            })
            .catch(() => {});
        },
      });

      player.addListener('ready', (payload) => {
        const info = payload as { device_id?: string };
        if (info?.device_id) {
          setSdkDeviceId(info.device_id);
          setSelectedDeviceId((prev) => prev || info.device_id!);
          setSdkReady(true);
          setSdkNotice(null);
          void refreshDevices();
        }
      });

      player.addListener('not_ready', () => {
        setSdkReady(false);
      });

      player.addListener('initialization_error', (payload) => {
        const info = payload as { message?: string };
        setSdkReady(false);
        setSdkNotice(
          info?.message
            ? `Browser DRM unavailable (${info.message}). Select any open Spotify device below for full-song playback.`
            : 'Browser DRM unavailable in this iframe. Select an open Spotify app device below for full-song playback.'
        );
        void refreshDevices();
      });

      player.addListener('authentication_error', () => {
        setSdkReady(false);
        setSdkNotice('Spotify session expired. Click Reconnect Spotify.');
      });

      player.addListener('account_error', () => {
        setSdkReady(false);
        setSdkNotice('Spotify Premium is required for full in-browser playback.');
      });

      player.addListener('player_state_changed', (payload) => {
        const state = payload as {
          paused?: boolean;
          position?: number;
          duration?: number;
          track_window?: { current_track?: { uri?: string } };
        } | null;
        if (!state || !onLiveStateRef.current) return;
        onLiveStateRef.current({
          paused: Boolean(state.paused),
          positionMs: state.position ?? 0,
          durationMs: state.duration ?? 0,
          trackUri: state.track_window?.current_track?.uri ?? null,
        });
      });

      void player.connect();
      sdkPlayerRef.current = player;
    };

    if (window.Spotify) {
      initPlayer();
    } else {
      window.onSpotifyWebPlaybackSDKReady = initPlayer;
      if (!document.getElementById('spotify-sdk-script')) {
        const script = document.createElement('script');
        script.id = 'spotify-sdk-script';
        script.src = 'https://sdk.scdn.co/spotify-player.js';
        script.async = true;
        document.body.appendChild(script);
      }
    }

    return () => {
      if (sdkPlayerRef.current) {
        sdkPlayerRef.current.disconnect();
        sdkPlayerRef.current = null;
      }
    };
  }, [status?.connected, authHeaders, refreshDevices]);

  const connect = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/spotify/auth-url', { credentials: 'include' });
      if (!res.ok) {
        setError('Unable to reach the server to start Spotify sign-in.');
        return;
      }
      const data = (await res.json()) as {
        configured: boolean;
        url?: string;
        message?: string;
      };

      if (!data.configured || !data.url) {
        setError(
          data.message ||
            'Spotify OAuth Client ID and Client Secret are needed on the server before the Spotify popup can open.'
        );
        return;
      }

      const popup = window.open(data.url, 'bitdepth_spotify_oauth', 'width=540,height=680');
      if (!popup) {
        setError('Please allow popups for this site so Spotify sign-in can open.');
        return;
      }

      popupRef.current = popup;
      stopPopupPolling();
      popupPollRef.current = window.setInterval(() => {
        if (!popup.closed) return;
        stopPopupPolling();
        popupRef.current = null;
        void refreshStatus();
      }, 500);
    } catch {
      setError('Unable to start Spotify sign-in right now.');
    }
  }, [refreshStatus, stopPopupPolling]);

  const disconnect = useCallback(async () => {
    if (sdkPlayerRef.current) {
      sdkPlayerRef.current.disconnect();
      sdkPlayerRef.current = null;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    await fetch('/api/spotify/disconnect', {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'include',
    }).catch(() => {});
    setSdkDeviceId(null);
    setSelectedDeviceId(null);
    setSdkReady(false);
    setSdkNotice(null);
    setPlaylists([]);
    setSavedAlbums([]);
    setCratePlaylistExists(false);
    setCratePlaylistUrl(null);
    setLikedTrackMap({});
    setDevices([]);
    setStatus((prev) => (prev ? { ...prev, connected: false, user: null } : null));
  }, [authHeaders]);

  const loadPlaylistTracks = useCallback(
    async (playlistId: string): Promise<TrackItem[]> => {
      const res = await fetch(`/api/spotify/playlists/${encodeURIComponent(playlistId)}/tracks`, {
        headers: authHeaders(),
        credentials: 'include',
      });
      const data = (await res.json().catch(() => ({}))) as {
        tracks?: RawTrackResponse[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Could not load tracks for this playlist.');
      }
      return mapRawTracks(data.tracks || []);
    },
    [authHeaders]
  );

  const loadLikedTracks = useCallback(async (): Promise<TrackItem[]> => {
    const res = await fetch('/api/spotify/liked', {
      headers: authHeaders(),
      credentials: 'include',
    });
    const data = (await res.json().catch(() => ({}))) as {
      tracks?: RawTrackResponse[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'Could not load Liked Songs.');
    }
    const mapped = mapRawTracks(data.tracks || []);
    setLikedTrackMap((prev) => {
      const next = { ...prev };
      for (const trk of mapped) {
        next[trk.id] = true;
      }
      return next;
    });
    return mapped;
  }, [authHeaders]);

  const checkLikedTracks = useCallback(
    async (trackIds: string[]): Promise<void> => {
      const unique = Array.from(new Set(trackIds.filter(Boolean)));
      if (unique.length === 0) return;

      for (let i = 0; i < unique.length; i += 40) {
        const batch = unique.slice(i, i + 40);
        try {
          const res = await fetch(
            `/api/spotify/liked/contains?ids=${encodeURIComponent(batch.join(','))}`,
            {
              headers: authHeaders(),
              credentials: 'include',
            }
          );
          if (!res.ok) continue;
          const data = (await res.json()) as { liked?: Record<string, boolean> };
          if (data.liked) {
            setLikedTrackMap((prev) => ({ ...prev, ...data.liked }));
          }
        } catch {
          // ignore transient checks
        }
      }
    },
    [authHeaders]
  );

  const toggleLikeSpotifyTrack = useCallback(
    async (
      trackId: string,
      currentlyLiked: boolean
    ): Promise<{
      ok: boolean;
      liked: boolean;
      needsReconnect?: boolean;
      error?: string;
    }> => {
      const targetLiked = !currentlyLiked;
      setLikedTrackMap((prev) => ({ ...prev, [trackId]: targetLiked }));

      try {
        const res = await fetch('/api/spotify/liked', {
          method: targetLiked ? 'PUT' : 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders(),
          },
          credentials: 'include',
          body: JSON.stringify({ trackId }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          liked?: boolean;
          needsReconnect?: boolean;
          error?: string;
        };

        if (!res.ok) {
          setLikedTrackMap((prev) => ({ ...prev, [trackId]: currentlyLiked }));
          return {
            ok: false,
            liked: currentlyLiked,
            needsReconnect: Boolean(data.needsReconnect),
            error: data.error || 'Could not update your Spotify Liked Songs.',
          };
        }

        setLikedVersion((v) => v + 1);
        return { ok: true, liked: targetLiked };
      } catch {
        setLikedTrackMap((prev) => ({ ...prev, [trackId]: currentlyLiked }));
        return {
          ok: false,
          liked: currentlyLiked,
          error: 'Could not reach Spotify right now.',
        };
      }
    },
    [authHeaders]
  );

  const searchTracks = useCallback(
    async (query: string): Promise<TrackItem[]> => {
      const trimmed = query.trim();
      if (!trimmed) return [];
      const res = await fetch(`/api/spotify/search?q=${encodeURIComponent(trimmed)}`, {
        headers: authHeaders(),
        credentials: 'include',
      });
      const data = (await res.json().catch(() => ({}))) as {
        tracks?: RawTrackResponse[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Spotify search failed.');
      }
      return mapRawTracks(data.tracks || []);
    },
    [authHeaders]
  );

  const loadGenreCrateAlbums = useCallback(
    async (genre: CrateGenreId, seed: number): Promise<SpotifyCrateAlbum[]> => {
      const params = new URLSearchParams({
        genre,
        seed: `${seed}-${Date.now()}`,
      });
      const res = await fetch(`/api/spotify/genre-crate?${params.toString()}`, {
        headers: authHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => ({}))) as {
        albums?: SpotifyCrateAlbum[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Could not stock this record crate from Spotify.');
      }
      return data.albums || [];
    },
    [authHeaders]
  );

  const loadAlbumTracks = useCallback(
    async (albumId: string): Promise<TrackItem[]> => {
      const res = await fetch(`/api/spotify/albums/${encodeURIComponent(albumId)}/tracks`, {
        headers: authHeaders(),
        credentials: 'include',
      });
      const data = (await res.json().catch(() => ({}))) as {
        tracks?: RawTrackResponse[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Could not load tracks for this album.');
      }
      return mapRawTracks(data.tracks || []);
    },
    [authHeaders]
  );

  const saveToSpotifyLibrary = useCallback(
    async (payload: {
      albumId?: string | null;
      trackId?: string | null;
    }): Promise<{
      saved: boolean;
      target?: 'album' | 'track';
      albumId?: string | null;
      createdPlaylist?: boolean;
      playlistName?: string;
      playlistUrl?: string | null;
      tracksAdded?: number;
      alreadyPresent?: boolean;
      needsReconnect?: boolean;
      error?: string;
    }> => {
      try {
        const res = await fetch('/api/spotify/library/save', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders(),
          },
          credentials: 'include',
          body: JSON.stringify({
            albumId: payload.albumId || '',
            trackId: payload.trackId || '',
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          saved?: boolean;
          target?: 'album' | 'track';
          albumId?: string | null;
          createdPlaylist?: boolean;
          playlistName?: string;
          playlistUrl?: string | null;
          tracksAdded?: number;
          alreadyPresent?: boolean;
          needsReconnect?: boolean;
          error?: string;
        };
        if (!res.ok) {
          return {
            saved: false,
            needsReconnect: Boolean(data.needsReconnect),
            error: data.error || 'Could not save to Bitdepth Vinyl Crate on Spotify.',
          };
        }
        setCratePlaylistExists(true);
        if (data.playlistUrl) {
          setCratePlaylistUrl(data.playlistUrl);
        }
        if (data.createdPlaylist) {
          void fetchPlaylists();
        }
        void fetchSavedAlbums();
        return {
          saved: true,
          target: data.target,
          albumId: data.albumId ?? payload.albumId ?? null,
          createdPlaylist: Boolean(data.createdPlaylist),
          playlistName: data.playlistName,
          playlistUrl: data.playlistUrl ?? null,
          tracksAdded: data.tracksAdded ?? 0,
          alreadyPresent: Boolean(data.alreadyPresent),
        };
      } catch {
        return {
          saved: false,
          error: 'Could not reach Spotify right now.',
        };
      }
    },
    [authHeaders, fetchPlaylists, fetchSavedAlbums]
  );

  const removeFromSpotifyLibrary = useCallback(
    async (payload: {
      albumId?: string | null;
      trackId?: string | null;
    }): Promise<{ removed: boolean; needsReconnect?: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/spotify/library/save', {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders(),
          },
          credentials: 'include',
          body: JSON.stringify({
            albumId: payload.albumId || '',
            trackId: payload.trackId || '',
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          removed?: boolean;
          needsReconnect?: boolean;
          error?: string;
        };
        if (!res.ok) {
          return {
            removed: false,
            needsReconnect: Boolean(data.needsReconnect),
            error: data.error || 'Could not remove from your Spotify library.',
          };
        }
        if (payload.albumId) {
          setSavedAlbums((prev) => prev.filter((item) => item.albumId !== payload.albumId));
        }
        return { removed: true };
      } catch {
        return { removed: false, error: 'Could not reach Spotify right now.' };
      }
    },
    [authHeaders]
  );

  const resolveActiveDeviceId = useCallback((): string | null => {
    if (selectedDeviceId) return selectedDeviceId;
    if (sdkReady && sdkDeviceId) return sdkDeviceId;
    const activeExternal = devices.find((d) => d.isActive) || devices[0];
    return activeExternal?.id ?? null;
  }, [selectedDeviceId, sdkReady, sdkDeviceId, devices]);

  const playSpotifyTrack = useCallback(
    async (
      track: TrackItem,
      queue: TrackItem[],
      volume: number
    ): Promise<{ played: boolean; notice?: string }> => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }

      // Unlock browser audio element on direct user click before triggering Web Playback SDK
      if (sdkPlayerRef.current?.activateElement) {
        await sdkPlayerRef.current.activateElement().catch(() => {});
      }

      let targetDevice = resolveActiveDeviceId();
      if (!targetDevice) {
        // Refresh available Spotify Connect devices just in case user opened Spotify
        const devRes = await fetch('/api/spotify/devices', {
          headers: authHeaders(),
          credentials: 'include',
        }).catch(() => null);
        if (devRes && devRes.ok) {
          const devData = (await devRes.json()) as { devices?: SpotifyDeviceInfo[] };
          const list = devData.devices || [];
          setDevices(list);
          targetDevice = list.find((d) => d.isActive)?.id || list[0]?.id || null;
        }
      }

      if (track.uri) {
        const queueUris = queue
          .filter((t) => t.source === 'spotify' && t.uri)
          .map((t) => t.uri!);

        const res = await fetch('/api/spotify/play', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders(),
          },
          credentials: 'include',
          body: JSON.stringify({
            deviceId: targetDevice || '',
            trackUri: track.uri,
            uris: queueUris,
          }),
        });

        if (res.ok) {
          if (sdkPlayerRef.current && targetDevice === sdkDeviceId) {
            await sdkPlayerRef.current.setVolume(volume).catch(() => {});
          }
          return { played: true };
        }

        const errData = (await res.json().catch(() => ({}))) as { error?: string };

        // Only fall back to 30s preview if full-song Spotify Connect/SDK playback failed
        if (track.previewUrl) {
          const playPreview = async (attachToBus: boolean): Promise<boolean> => {
            const audio = new Audio();
            if (attachToBus) {
              audio.crossOrigin = 'anonymous';
            }
            audio.src = track.previewUrl!;
            audio.volume = volume;
            if (attachToBus) {
              masterAudioBus.connectMediaElement(audio);
            }
            previewAudioRef.current = audio;
            try {
              await audio.play();
              return true;
            } catch {
              audio.pause();
              return false;
            }
          };

          if ((await playPreview(true)) || (await playPreview(false))) {
            return {
              played: true,
              notice: 'Playing preview — open Spotify or select a device for full song',
            };
          }
        }

        return {
          played: false,
          notice:
            errData.error ||
            'Open Spotify on any device or allow protected media in your browser to play full songs.',
        };
      }

      return { played: false, notice: 'Track is missing a Spotify URI.' };
    },
    [resolveActiveDeviceId, authHeaders, sdkDeviceId]
  );

  const pauseSpotify = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    const targetDevice = resolveActiveDeviceId();
    if (sdkPlayerRef.current && sdkReady && targetDevice === sdkDeviceId) {
      void sdkPlayerRef.current.pause().catch(() => {});
    } else if (status?.connected) {
      void fetch('/api/spotify/pause', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({ deviceId: targetDevice || '' }),
      }).catch(() => {});
    }
  }, [resolveActiveDeviceId, sdkReady, sdkDeviceId, status?.connected, authHeaders]);

  const resumeSpotify = useCallback(() => {
    if (previewAudioRef.current) {
      void previewAudioRef.current.play().catch(() => {});
      return;
    }
    if (sdkPlayerRef.current?.activateElement) {
      void sdkPlayerRef.current.activateElement().catch(() => {});
    }
    const targetDevice = resolveActiveDeviceId();
    if (sdkPlayerRef.current && sdkReady && targetDevice === sdkDeviceId) {
      void sdkPlayerRef.current.resume().catch(() => {});
    } else if (status?.connected) {
      void fetch('/api/spotify/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({ deviceId: targetDevice || '' }),
      }).catch(() => {});
    }
  }, [resolveActiveDeviceId, sdkReady, sdkDeviceId, status?.connected, authHeaders]);

  const seekSpotify = useCallback(
    (ms: number) => {
      if (previewAudioRef.current) {
        previewAudioRef.current.currentTime = ms / 1000;
        return;
      }
      const targetDevice = resolveActiveDeviceId();
      if (sdkPlayerRef.current && sdkReady && targetDevice === sdkDeviceId) {
        void sdkPlayerRef.current.seek(ms).catch(() => {});
      } else if (status?.connected) {
        void fetch('/api/spotify/seek', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          credentials: 'include',
          body: JSON.stringify({ positionMs: ms, deviceId: targetDevice || '' }),
        }).catch(() => {});
      }
    },
    [resolveActiveDeviceId, sdkReady, sdkDeviceId, status?.connected, authHeaders]
  );

  const setSpotifyVolume = useCallback(
    (volume: number) => {
      if (previewAudioRef.current) {
        previewAudioRef.current.volume = volume;
      }
      const targetDevice = resolveActiveDeviceId();
      if (sdkPlayerRef.current && sdkReady && targetDevice === sdkDeviceId) {
        void sdkPlayerRef.current.setVolume(volume).catch(() => {});
      } else if (status?.connected) {
        void fetch('/api/spotify/volume', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          credentials: 'include',
          body: JSON.stringify({
            volumePercent: Math.round(volume * 100),
            deviceId: targetDevice || '',
          }),
        }).catch(() => {});
      }
    },
    [resolveActiveDeviceId, sdkReady, sdkDeviceId, status?.connected, authHeaders]
  );

  return {
    status,
    playlists,
    savedAlbums,
    savedAlbumsLoading,
    cratePlaylistExists,
    cratePlaylistUrl,
    likedTrackMap,
    likedVersion,
    devices,
    sdkReady,
    sdkDeviceId,
    selectedDeviceId: resolveActiveDeviceId(),
    selectDevice: setSelectedDeviceId,
    refreshDevices,
    sdkNotice,
    loading,
    error,
    connect,
    disconnect,
    loadPlaylistTracks,
    loadLikedTracks,
    checkLikedTracks,
    toggleLikeSpotifyTrack,
    searchTracks,
    loadGenreCrateAlbums,
    loadAlbumTracks,
    fetchSavedAlbums,
    saveToSpotifyLibrary,
    removeFromSpotifyLibrary,
    playSpotifyTrack,
    pauseSpotify,
    resumeSpotify,
    seekSpotify,
    setSpotifyVolume,
  };
}
