import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lofiSynthEngine } from './audio/lofiSynthEngine';
import { masterAudioBus } from './audio/masterAudioBus';
import { soundscapeEngine } from './audio/soundscapeEngine';
import { BaristaStudioDrawer } from './components/BaristaStudioDrawer';
import { CharacterStudioDrawer } from './components/CharacterStudioDrawer';
import { DioramaStage } from './components/DioramaStage';
import { RecordCratesModal } from './components/RecordCratesModal';
import { SavedCrateModal } from './components/SavedCrateModal';
import { TelescopeModal } from './components/TelescopeModal';
import { TransportBar } from './components/TransportBar';
import { TravelLoadingScreen } from './components/TravelLoadingScreen';
import { TubeAmpEqModal } from './components/TubeAmpEqModal';
import { VinylCrateDrawer } from './components/VinylCrateDrawer';
import { WorldMapModal } from './components/WorldMapModal';
import { DEFAULT_TUBE_AMP_EQ } from './data/eqPresets';
import {
  BUILTIN_LOFI_PLAYLISTS,
  DEFAULT_CHARACTER,
  SCENES,
} from './data/scenes';
import { useSpotifyPlayer } from './hooks/useSpotifyPlayer';
import type {
  AmbientChannelId,
  AmbientLevels,
  CharacterProfile,
  CraftedDrinkRecord,
  EqBandGains,
  EqPresetId,
  HotspotAction,
  LocationId,
  QueuedTrackItem,
  SavedCrateAlbum,
  ScenePropsState,
  SpotifyCrateAlbum,
  TimeOfDay,
  TrackItem,
  TubeAmpEqState,
} from './types/bitdepth';

type ActivePanel =
  | 'vinyl'
  | 'record-crates'
  | 'saved-crate'
  | 'telescope'
  | 'tube-amp-eq'
  | 'barista'
  | 'character'
  | 'soundscape'
  | 'map'
  | null;

const STORAGE_CHAR_KEY = 'bitdepth_character_v1';
const STORAGE_LOC_KEY = 'bitdepth_location_v1';
const STORAGE_TIME_KEY = 'bitdepth_time_v1';
const STORAGE_SAVED_CRATE_KEY = 'bitdepth_saved_crate_v1';
const STORAGE_LIKED_LOCAL_KEY = 'bitdepth_liked_local_v1';
const STORAGE_EQ_KEY = 'bitdepth_tube_amp_eq_v1';
const STORAGE_HELD_DRINK_KEY = 'bitdepth_held_drink_v1';

const VALID_EQ_PRESETS = new Set<EqPresetId>([
  'flat',
  'tube-warm',
  'vinyl-lofi',
  'bass-boost',
  'jazz-club',
  'crisp-hifi',
  'midnight',
  'custom',
]);

function sanitizeEqBands(raw: unknown, fallback: EqBandGains): EqBandGains {
  if (!Array.isArray(raw) || raw.length !== 5) return [...fallback] as EqBandGains;
  const nums = raw.map((v, i) => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback[i];
    return Math.max(-12, Math.min(12, Math.round(n * 2) / 2));
  });
  return [nums[0], nums[1], nums[2], nums[3], nums[4]];
}

function loadSavedTubeAmpEq(): TubeAmpEqState {
  try {
    const raw = localStorage.getItem(STORAGE_EQ_KEY);
    if (!raw) return DEFAULT_TUBE_AMP_EQ;
    const parsed = JSON.parse(raw) as Partial<TubeAmpEqState>;
    const presetId: EqPresetId =
      typeof parsed.presetId === 'string' && VALID_EQ_PRESETS.has(parsed.presetId as EqPresetId)
        ? (parsed.presetId as EqPresetId)
        : DEFAULT_TUBE_AMP_EQ.presetId;
    const bands = sanitizeEqBands(parsed.bands, DEFAULT_TUBE_AMP_EQ.bands);
    const customBands = sanitizeEqBands(parsed.customBands, bands);
    const tubeWarmth =
      typeof parsed.tubeWarmth === 'number' && Number.isFinite(parsed.tubeWarmth)
        ? Math.max(0, Math.min(100, Math.round(parsed.tubeWarmth)))
        : DEFAULT_TUBE_AMP_EQ.tubeWarmth;
    const customTubeWarmth =
      typeof parsed.customTubeWarmth === 'number' && Number.isFinite(parsed.customTubeWarmth)
        ? Math.max(0, Math.min(100, Math.round(parsed.customTubeWarmth)))
        : tubeWarmth;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      presetId,
      bands,
      customBands,
      tubeWarmth,
      customTubeWarmth,
      applyToAmbient:
        typeof parsed.applyToAmbient === 'boolean' ? parsed.applyToAmbient : false,
    };
  } catch {
    return DEFAULT_TUBE_AMP_EQ;
  }
}

function loadSavedCrateAlbums(): SavedCrateAlbum[] {
  try {
    const raw = localStorage.getItem(STORAGE_SAVED_CRATE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedCrateAlbum[]) : [];
  } catch {
    return [];
  }
}

function loadLocalLikedTracks(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_LIKED_LOCAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function loadSavedCharacter(): CharacterProfile {
  try {
    const raw = localStorage.getItem(STORAGE_CHAR_KEY);
    if (!raw) return DEFAULT_CHARACTER;
    const parsed = JSON.parse(raw) as Partial<CharacterProfile>;
    return { ...DEFAULT_CHARACTER, ...parsed };
  } catch {
    return DEFAULT_CHARACTER;
  }
}

function loadSavedLocation(): LocationId {
  try {
    const raw = localStorage.getItem(STORAGE_LOC_KEY);
    if (raw && raw in SCENES) return raw as LocationId;
  } catch {
    // ignore
  }
  return 'cityscape';
}

function loadSavedTimeOfDay(): TimeOfDay {
  try {
    const raw = localStorage.getItem(STORAGE_TIME_KEY);
    if (raw === 'day' || raw === 'sunset' || raw === 'midnight') return raw;
    if (raw === 'twilight') return 'sunset';
    if (raw === 'night') return 'midnight';
  } catch {
    // ignore
  }
  return 'sunset';
}

function loadHeldDrink(): CraftedDrinkRecord | null {
  try {
    const raw = localStorage.getItem(STORAGE_HELD_DRINK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CraftedDrinkRecord>;
    if (!parsed || typeof parsed.name !== 'string' || typeof parsed.base !== 'string') {
      return null;
    }
    return {
      id: typeof parsed.id === 'string' ? parsed.id : `drink-${Date.now()}`,
      name: parsed.name,
      base:
        parsed.base === 'espresso' || parsed.base === 'tea' || parsed.base === 'hot-chocolate'
          ? parsed.base
          : 'espresso',
      teaVariety: parsed.teaVariety,
      espressoShots: typeof parsed.espressoShots === 'number' ? parsed.espressoShots : 1,
      milk: parsed.milk ?? 'whole',
      milkSteamed: Boolean(parsed.milkSteamed),
      iced: Boolean(parsed.iced),
      vessel: parsed.vessel === 'cafe-glass' ? 'cafe-glass' : 'ceramic-mug',
      latteArt: parsed.latteArt ?? 'none',
      toppings: Array.isArray(parsed.toppings) ? parsed.toppings : [],
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export default function App() {
  const [locationId, setLocationId] = useState<LocationId>(loadSavedLocation);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(loadSavedTimeOfDay);
  const [character, setCharacter] = useState<CharacterProfile>(loadSavedCharacter);
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [travelDestination, setTravelDestination] = useState<LocationId | null>(null);
  const [vinylInitialTab, setVinylInitialTab] = useState<'originals' | 'spotify' | 'queue'>(
    'originals'
  );
  const [crateDigSession, setCrateDigSession] = useState(0);
  const [carriedRecord, setCarriedRecord] = useState<{
    album: SpotifyCrateAlbum;
    tracks?: TrackItem[];
  } | null>(null);
  const [carryToTurntableRequest, setCarryToTurntableRequest] = useState<{
    id: number;
    album: SpotifyCrateAlbum;
    tracks?: TrackItem[];
    startTrackIndex?: number;
  } | null>(null);
  const [localSavedCrate, setLocalSavedCrate] = useState<SavedCrateAlbum[]>(loadSavedCrateAlbums);
  const [localLikedTracks, setLocalLikedTracks] =
    useState<Record<string, boolean>>(loadLocalLikedTracks);
  const [savingToCrate, setSavingToCrate] = useState(false);
  const [needsSpotifyScopeReconnect, setNeedsSpotifyScopeReconnect] = useState(false);
  const [heldDrink, setHeldDrink] = useState<CraftedDrinkRecord | null>(loadHeldDrink);

  useEffect(() => {
    try {
      if (heldDrink) {
        localStorage.setItem(STORAGE_HELD_DRINK_KEY, JSON.stringify(heldDrink));
      } else {
        localStorage.removeItem(STORAGE_HELD_DRINK_KEY);
      }
    } catch {
      // ignore
    }
  }, [heldDrink]);

  const scene = SCENES[locationId];

  const [ambientLevels, setAmbientLevels] = useState<AmbientLevels>(scene.defaultAmbient);
  const [ambientMaster, setAmbientMaster] = useState(0.55);
  const [ambientMuted, setAmbientMuted] = useState(false);
  const [ambientStarted, setAmbientStarted] = useState(false);

  const [tubeAmpEq, setTubeAmpEq] = useState<TubeAmpEqState>(loadSavedTubeAmpEq);

  const [sceneProps, setSceneProps] = useState<ScenePropsState>({
    rainActive: false,
    lightsWarm: true,
    espressoBrewing: false,
    lanternLit: true,
    ampWarm: true,
    trainBoost: 0,
  });

  // Sync Tube Amp EQ state directly to the unified application MasterAudioBus & localStorage
  useEffect(() => {
    masterAudioBus.applyEqState(tubeAmpEq);
    setSceneProps((prev) =>
      prev.ampWarm === tubeAmpEq.enabled ? prev : { ...prev, ampWarm: tubeAmpEq.enabled }
    );
    try {
      localStorage.setItem(STORAGE_EQ_KEY, JSON.stringify(tubeAmpEq));
    } catch {
      // ignore storage quota errors
    }
  }, [tubeAmpEq]);

  const initialQueue = BUILTIN_LOFI_PLAYLISTS[0].tracks ?? [];
  const [queue, setQueue] = useState<TrackItem[]>(initialQueue);
  const [upNextQueue, setUpNextQueue] = useState<QueuedTrackItem[]>([]);
  const [activeTrack, setActiveTrack] = useState<TrackItem | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progressMs, setProgressMs] = useState(0);
  const [musicVolume, setMusicVolume] = useState(0.7);
  const [musicMuted, setMusicMuted] = useState(false);
  const [beatPulse, setBeatPulse] = useState(0);
  const [sceneNotice, setSceneNotice] = useState<string | null>(null);
  const [recordPlaceRequest, setRecordPlaceRequest] = useState<{
    id: number;
    track: TrackItem;
    nextQueue?: TrackItem[];
    playOnNeedleDrop?: boolean;
  } | null>(null);

  const noticeTimeoutRef = useRef<number | null>(null);
  const queueRef = useRef<TrackItem[]>(queue);
  const upNextQueueRef = useRef<QueuedTrackItem[]>(upNextQueue);
  const activeTrackRef = useRef<TrackItem | null>(activeTrack);
  const handleNextTrackRef = useRef<() => void>(() => {});
  const lastSpotifyStateRef = useRef<{
    paused: boolean;
    positionMs: number;
    durationMs: number;
    trackUri: string | null;
  }>({ paused: true, positionMs: 0, durationMs: 0, trackUri: null });
  const autoAdvanceGuardRef = useRef(0);

  queueRef.current = queue;
  upNextQueueRef.current = upNextQueue;
  activeTrackRef.current = activeTrack;

  const spotify = useSpotifyPlayer((liveState) => {
    const prev = lastSpotifyStateRef.current;
    lastSpotifyStateRef.current = liveState;

    const currentActive = activeTrackRef.current;
    if (!currentActive || currentActive.source !== 'spotify') {
      return;
    }

    setIsPlaying(!liveState.paused);
    setProgressMs(liveState.positionMs);

    const now = Date.now();
    // Detect natural track end (Spotify SDK pauses at 0ms right after finishing a song)
    const finishedNaturally =
      liveState.paused &&
      !prev.paused &&
      liveState.positionMs === 0 &&
      prev.durationMs > 2000 &&
      prev.positionMs >= prev.durationMs - 3500;

    if (finishedNaturally && now - autoAdvanceGuardRef.current > 1200) {
      autoAdvanceGuardRef.current = now;
      handleNextTrackRef.current();
      return;
    }

    // Detect Spotify advancing to another track URI
    if (
      liveState.trackUri &&
      currentActive.uri &&
      liveState.trackUri !== currentActive.uri &&
      now - autoAdvanceGuardRef.current > 1200
    ) {
      const firstQueued = upNextQueueRef.current[0];
      if (firstQueued) {
        if (firstQueued.track.source === 'spotify' && firstQueued.track.uri === liveState.trackUri) {
          // Spotify naturally advanced to our queued Spotify song — consume it cleanly
          setUpNextQueue((list) => list.slice(1));
          setActiveTrack(firstQueued.track);
          setProgressMs(liveState.positionMs);
          return;
        }
        // User queued a different song (or a Bitdepth Original) while playing — play it now
        autoAdvanceGuardRef.current = now;
        handleNextTrackRef.current();
        return;
      }

      // Otherwise sync activeTrack if Spotify moved to another track in our current crate/album
      const matched = queueRef.current.find((t) => t.uri === liveState.trackUri);
      if (matched) {
        setActiveTrack(matched);
      }
    }
  });

  const flashNotice = useCallback((msg: string) => {
    setSceneNotice(msg);
    if (noticeTimeoutRef.current !== null) {
      window.clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = window.setTimeout(() => {
      setSceneNotice(null);
    }, 2600);
  }, []);

  // Persist cozy local preferences
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CHAR_KEY, JSON.stringify(character));
    } catch {
      // ignore storage quota errors
    }
  }, [character]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LOC_KEY, locationId);
    } catch {
      // ignore
    }
  }, [locationId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TIME_KEY, timeOfDay);
    } catch {
      // ignore
    }
  }, [timeOfDay]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SAVED_CRATE_KEY, JSON.stringify(localSavedCrate));
    } catch {
      // ignore
    }
  }, [localSavedCrate]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LIKED_LOCAL_KEY, JSON.stringify(localLikedTracks));
    } catch {
      // ignore
    }
  }, [localLikedTracks]);

  // Automatically check if the currently spinning Spotify song is already in the user's Liked Songs
  useEffect(() => {
    if (spotify.status?.connected && activeTrack?.source === 'spotify' && activeTrack.id) {
      void spotify.checkLikedTracks([activeTrack.id]);
    }
  }, [spotify.status?.connected, activeTrack?.id, activeTrack?.source, spotify.checkLikedTracks]);

  // Reset reconnect banner once Spotify reconnects with updated scopes
  useEffect(() => {
    if (spotify.status?.connected) {
      setNeedsSpotifyScopeReconnect(false);
    }
  }, [spotify.status?.connected, spotify.savedAlbums.length]);

  const mergedSavedCrate = useMemo<SavedCrateAlbum[]>(() => {
    const out: SavedCrateAlbum[] = [];
    const seenAlbumIds = new Set<string>();
    const seenKeys = new Set<string>();

    // Local crate entries first (most recently added by the user in Bitdepth)
    for (const item of localSavedCrate) {
      const key = `${item.title.toLowerCase()}::${item.artist.toLowerCase()}`;
      if (item.albumId) seenAlbumIds.add(item.albumId);
      seenKeys.add(key);
      out.push(item);
    }

    // Merge real Spotify library saved albums
    for (const spItem of spotify.savedAlbums) {
      if (spItem.albumId && seenAlbumIds.has(spItem.albumId)) {
        // Mark matching local entry as Spotify-synced
        const existingIdx = out.findIndex((x) => x.albumId === spItem.albumId);
        if (existingIdx >= 0 && !out[existingIdx].savedToSpotify) {
          out[existingIdx] = { ...out[existingIdx], savedToSpotify: true };
        }
        continue;
      }
      const key = `${spItem.title.toLowerCase()}::${spItem.artist.toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      if (spItem.albumId) seenAlbumIds.add(spItem.albumId);
      seenKeys.add(key);
      out.push(spItem);
    }

    return out;
  }, [localSavedCrate, spotify.savedAlbums]);

  const savedAlbumIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of mergedSavedCrate) {
      if (item.albumId) set.add(item.albumId);
    }
    return set;
  }, [mergedSavedCrate]);

  const likedTrackIds = useMemo<Record<string, boolean>>(
    () => ({
      ...localLikedTracks,
      ...spotify.likedTrackMap,
    }),
    [localLikedTracks, spotify.likedTrackMap]
  );

  const isCurrentInCrate = useMemo(() => {
    if (!activeTrack) return false;
    const targetTitle = (activeTrack.album || activeTrack.title).toLowerCase();
    const targetArtist = activeTrack.artist.toLowerCase();
    const targetAlbumId = activeTrack.source === 'spotify' ? activeTrack.albumId ?? null : null;
    const targetTrackId = activeTrack.source === 'spotify' ? activeTrack.id : null;
    const requireSpotifySync =
      activeTrack.source === 'spotify' && Boolean(spotify.status?.connected);

    return mergedSavedCrate.some((item) => {
      if (requireSpotifySync && !item.savedToSpotify) return false;
      if (targetAlbumId && item.albumId) return item.albumId === targetAlbumId;
      if (targetTrackId && item.trackId) return item.trackId === targetTrackId;
      return (
        item.title.toLowerCase() === targetTitle && item.artist.toLowerCase() === targetArtist
      );
    });
  }, [activeTrack, mergedSavedCrate, spotify.status?.connected]);

  const handleToggleLikeTrack = useCallback(
    async (track: TrackItem) => {
      soundscapeEngine.playLampClickSfx();
      const currentlyLiked = Boolean(likedTrackIds[track.id]);

      if (track.source === 'spotify') {
        if (!spotify.status?.connected) {
          flashNotice('Connect Spotify to like songs on your Spotify account');
          if (spotify.status?.configured) {
            void spotify.connect();
          }
          return;
        }
        const result = await spotify.toggleLikeSpotifyTrack(track.id, currentlyLiked);
        if (result.ok) {
          flashNotice(
            result.liked
              ? `Liked "${track.title}" on Spotify`
              : `Removed "${track.title}" from Liked Songs`
          );
        } else if (result.needsReconnect) {
          setNeedsSpotifyScopeReconnect(true);
          flashNotice('Reconnect Spotify once to like or unlike songs');
        } else if (result.error) {
          flashNotice(result.error);
        }
        return;
      }

      setLocalLikedTracks((prev) => ({
        ...prev,
        [track.id]: !currentlyLiked,
      }));
      flashNotice(
        !currentlyLiked
          ? `Liked "${track.title}"`
          : `Removed "${track.title}" from Liked Songs`
      );
    },
    [flashNotice, likedTrackIds, spotify]
  );

  const ensureAmbientStarted = useCallback(
    (levelsToUse: AmbientLevels) => {
      soundscapeEngine.initAndStart(levelsToUse, ambientMuted ? 0 : ambientMaster);
      if (!ambientStarted) {
        setAmbientStarted(true);
      }
    },
    [ambientMaster, ambientMuted, ambientStarted]
  );

  // Commit destination scene & crossfade ambient soundscape cleanly during travel loading screen
  const commitLocationChange = useCallback(
    (nextLoc: LocationId) => {
      setLocationId(nextLoc);
      setCarriedRecord(null);
      const nextScene = SCENES[nextLoc];
      setAmbientLevels(nextScene.defaultAmbient);
      if (ambientStarted) {
        soundscapeEngine.applyLevels(nextScene.defaultAmbient);
      }
    },
    [ambientStarted]
  );

  // Start 16-bit travelling loading screen when user clicks a location on the interactive map
  const handleTravelToLocation = useCallback(
    (nextLoc: LocationId) => {
      setActivePanel(null);
      soundscapeEngine.playLampClickSfx();
      if (nextLoc === locationId) {
        flashNotice(`Already at ${SCENES[nextLoc].name}`);
        return;
      }
      setTravelDestination(nextLoc);
    },
    [locationId, flashNotice]
  );

  // Start playing a chosen track (Bitdepth Originals Synth or Spotify)
  const startTrack = useCallback(
    async (track: TrackItem, nextQueue?: TrackItem[]) => {
      if (nextQueue) {
        setQueue(nextQueue);
      }
      setActiveTrack(track);
      setProgressMs(0);
      soundscapeEngine.playVinylDropSfx();
      ensureAmbientStarted(ambientLevels);

      const effectiveVol = musicMuted ? 0 : musicVolume;

      if (track.source === 'lofi') {
        spotify.pauseSpotify();
        lofiSynthEngine.setVolume(effectiveVol);
        lofiSynthEngine.play(track, true);
        setIsPlaying(true);
        flashNotice(`Spinning ${track.title}`);
      } else {
        lofiSynthEngine.pause();
        const activeQueue = nextQueue ?? queueRef.current;
        // Build seamless Spotify playback list: active track + any leading queued Spotify tracks
        const pending = upNextQueueRef.current;
        const hasNonSpotifyQueued = pending.some((q) => q.track.source !== 'spotify');
        let playbackList: TrackItem[];
        if (hasNonSpotifyQueued) {
          // Stop Spotify after current track so natural track-end advances cleanly into Bitdepth Originals
          playbackList = [track];
        } else if (pending.length > 0) {
          const pendingTracks = pending.map((q) => q.track);
          const idxInContext = activeQueue.findIndex((t) => t.id === track.id);
          const trailingContext =
            idxInContext >= 0 ? activeQueue.slice(idxInContext + 1) : activeQueue;
          playbackList = [track, ...pendingTracks, ...trailingContext];
        } else {
          playbackList = activeQueue;
        }

        const result = await spotify.playSpotifyTrack(track, playbackList, effectiveVol);
        if (result.played) {
          setIsPlaying(true);
          flashNotice(result.notice || `Spinning ${track.title}`);
        } else {
          setIsPlaying(false);
          flashNotice(result.notice || 'Could not start Spotify track');
        }
      }
    },
    [ambientLevels, ensureAmbientStarted, flashNotice, musicMuted, musicVolume, spotify]
  );

  const handleAddToQueue = useCallback(
    (track: TrackItem) => {
      soundscapeEngine.playLampClickSfx();
      const entry: QueuedTrackItem = {
        queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        track,
      };
      setUpNextQueue((prev) => [...prev, entry]);
      flashNotice(`Added "${track.title}" to queue`);
    },
    [flashNotice]
  );

  const handleAddTracksToQueue = useCallback(
    (tracks: TrackItem[], label?: string) => {
      if (!tracks.length) return;
      soundscapeEngine.playLampClickSfx();
      const now = Date.now();
      const entries: QueuedTrackItem[] = tracks.map((track, idx) => ({
        queueId: `q-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        track,
      }));
      setUpNextQueue((prev) => [...prev, ...entries]);
      flashNotice(
        label
          ? `Added ${tracks.length} tracks from "${label}" to queue`
          : `Added ${tracks.length} tracks to queue`
      );
    },
    [flashNotice]
  );

  const handleSelectTrackWithAnimation = useCallback(
    (track: TrackItem, nextQueue?: TrackItem[]) => {
      soundscapeEngine.playLampClickSfx();
      ensureAmbientStarted(ambientLevels);
      setActivePanel(null);
      setRecordPlaceRequest({
        id: Date.now() + Math.random(),
        track,
        nextQueue,
        playOnNeedleDrop: true,
      });
    },
    [ambientLevels, ensureAmbientStarted]
  );

  const handlePlayFromUpNext = useCallback(
    (queueId: string) => {
      const target = upNextQueueRef.current.find((item) => item.queueId === queueId);
      if (!target) return;
      const remaining = upNextQueueRef.current.filter((item) => item.queueId !== queueId);
      upNextQueueRef.current = remaining;
      setUpNextQueue(remaining);
      handleSelectTrackWithAnimation(target.track);
    },
    [handleSelectTrackWithAnimation]
  );

  const handleRemoveFromUpNext = useCallback((queueId: string) => {
    soundscapeEngine.playLampClickSfx();
    setUpNextQueue((prev) => prev.filter((item) => item.queueId !== queueId));
  }, []);

  const handleMoveUpNext = useCallback((index: number, direction: -1 | 1) => {
    soundscapeEngine.playLampClickSfx();
    setUpNextQueue((prev) => {
      const targetIdx = index + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  }, []);

  const handleClearUpNext = useCallback(() => {
    soundscapeEngine.playLampClickSfx();
    setUpNextQueue([]);
    flashNotice('Cleared Up Next queue');
  }, [flashNotice]);

  // Spin a picked Spotify album from the Record Store crates on the Listening Turntable
  const spinCrateAlbum = useCallback(
    async (
      album: SpotifyCrateAlbum,
      preloadedTracks?: TrackItem[],
      startTrackIndex = 0
    ) => {
      setCarriedRecord(null);
      try {
        const tracks =
          preloadedTracks && preloadedTracks.length > 0
            ? preloadedTracks
            : await spotify.loadAlbumTracks(album.id);

        if (!tracks.length) {
          flashNotice(`No playable tracks found on "${album.title}"`);
          return;
        }

        const safeIdx = Math.max(0, Math.min(tracks.length - 1, startTrackIndex));
        const chosenTrack = tracks[safeIdx];

        if (!spotify.status?.connected) {
          setQueue(tracks);
          setActiveTrack(chosenTrack);
          setProgressMs(0);
          soundscapeEngine.playVinylDropSfx();
          flashNotice(`Loaded "${album.title}" — Connect Spotify to spin`);
          if (spotify.status?.configured) {
            void spotify.connect();
          }
          return;
        }

        await startTrack(chosenTrack, tracks);
        flashNotice(`Spinning "${album.title}" by ${album.artist}`);
      } catch {
        flashNotice(`Could not load "${album.title}" from Spotify`);
      }
    },
    [flashNotice, spotify, startTrack]
  );

  const handleBringAlbumToPlayer = useCallback(
    (album: SpotifyCrateAlbum, preloadedTracks?: TrackItem[], startTrackIndex = 0) => {
      soundscapeEngine.playLampClickSfx();
      setCarriedRecord({ album, tracks: preloadedTracks });
      setActivePanel(null);
      setCarryToTurntableRequest({
        id: Date.now() + Math.random(),
        album,
        tracks: preloadedTracks,
        startTrackIndex,
      });
    },
    []
  );

  const saveEntryToCrateAndSpotify = useCallback(
    async (entry: {
      albumId: string | null;
      trackId: string | null;
      title: string;
      artist: string;
      coverUrl: string | null;
      releaseYear?: string;
      totalTracks?: number;
      sleeveColor?: string;
      labelAccent?: string;
      isSpotify: boolean;
      track?: TrackItem;
    }) => {
      setSavingToCrate(true);
      let syncedToSpotify = false;
      let createdPlaylist = false;
      let tracksAdded = 0;
      let alreadyPresent = false;
      let resolvedAlbumId = entry.albumId;

      if (entry.isSpotify && spotify.status?.connected && (entry.albumId || entry.trackId)) {
        const result = await spotify.saveToSpotifyLibrary({
          albumId: entry.albumId,
          trackId: entry.trackId,
        });
        if (result.saved) {
          syncedToSpotify = true;
          createdPlaylist = Boolean(result.createdPlaylist);
          tracksAdded = result.tracksAdded ?? 0;
          alreadyPresent = Boolean(result.alreadyPresent);
          if (result.albumId) {
            resolvedAlbumId = result.albumId;
          }
          setNeedsSpotifyScopeReconnect(false);
        } else if (result.needsReconnect) {
          setNeedsSpotifyScopeReconnect(true);
          flashNotice('Added to crate — reconnect Spotify once to save to Bitdepth Vinyl Crate');
        } else if (result.error) {
          flashNotice(result.error);
        }
      }

      const nextRecord: SavedCrateAlbum = {
        id: resolvedAlbumId
          ? `crate-alb-${resolvedAlbumId}`
          : entry.trackId
            ? `crate-trk-${entry.trackId}`
            : `crate-local-${Date.now()}`,
        albumId: resolvedAlbumId,
        trackId: entry.trackId,
        title: entry.title,
        artist: entry.artist,
        coverUrl: entry.coverUrl,
        releaseYear: entry.releaseYear,
        totalTracks: entry.totalTracks,
        sleeveColor: entry.sleeveColor,
        labelAccent: entry.labelAccent,
        savedToSpotify: syncedToSpotify,
        addedAt: Date.now(),
        track: entry.track,
      };

      setLocalSavedCrate((prev) => {
        const filtered = prev.filter((item) => {
          if (resolvedAlbumId && item.albumId === resolvedAlbumId) return false;
          if (item.id === nextRecord.id) return false;
          return !(
            item.title.toLowerCase() === entry.title.toLowerCase() &&
            item.artist.toLowerCase() === entry.artist.toLowerCase()
          );
        });
        return [nextRecord, ...filtered].slice(0, 60);
      });

      setSavingToCrate(false);
      if (syncedToSpotify) {
        if (createdPlaylist) {
          flashNotice(
            `Created "Bitdepth Vinyl Crate" on Spotify & saved "${entry.title}" (${tracksAdded} tracks)`
          );
        } else if (alreadyPresent) {
          flashNotice(`"${entry.title}" is already in Bitdepth Vinyl Crate`);
        } else {
          flashNotice(
            `Saved full album "${entry.title}" (${tracksAdded} tracks) to Bitdepth Vinyl Crate`
          );
        }
      } else if (!entry.isSpotify) {
        flashNotice(`Added "${entry.title}" to your Saved Crate`);
      } else if (!spotify.status?.connected) {
        flashNotice(`Added "${entry.title}" to crate — connect Spotify to sync`);
      }
    },
    [flashNotice, spotify]
  );

  const handleSaveCurrentToCrate = useCallback(() => {
    if (carriedRecord) {
      const alb = carriedRecord.album;
      void saveEntryToCrateAndSpotify({
        albumId: alb.id,
        trackId: null,
        title: alb.title,
        artist: alb.artist,
        coverUrl: alb.coverUrl,
        releaseYear: alb.releaseYear,
        totalTracks: alb.totalTracks,
        isSpotify: true,
      });
      return;
    }
    if (activeTrack) {
      void saveEntryToCrateAndSpotify({
        albumId: activeTrack.source === 'spotify' ? activeTrack.albumId ?? null : null,
        trackId: activeTrack.source === 'spotify' ? activeTrack.id : null,
        title: activeTrack.album || activeTrack.title,
        artist: activeTrack.artist,
        coverUrl: activeTrack.coverUrl,
        sleeveColor: activeTrack.sleeveColor,
        labelAccent: activeTrack.labelAccent,
        isSpotify: activeTrack.source === 'spotify',
        track: activeTrack.source === 'lofi' ? activeTrack : undefined,
      });
    }
  }, [activeTrack, carriedRecord, saveEntryToCrateAndSpotify]);

  const handleSaveDiscoveredAlbumToCrate = useCallback(
    (album: SpotifyCrateAlbum) => {
      void saveEntryToCrateAndSpotify({
        albumId: album.id,
        trackId: null,
        title: album.title,
        artist: album.artist,
        coverUrl: album.coverUrl,
        releaseYear: album.releaseYear,
        totalTracks: album.totalTracks,
        isSpotify: true,
      });
    },
    [saveEntryToCrateAndSpotify]
  );

  const handleSpinSavedCrateAlbum = useCallback(
    (item: SavedCrateAlbum) => {
      if (item.albumId) {
        const albumObj: SpotifyCrateAlbum = {
          id: item.albumId,
          uri: `spotify:album:${item.albumId}`,
          title: item.title,
          artist: item.artist,
          coverUrl: item.coverUrl,
          releaseYear: item.releaseYear || '',
          totalTracks: item.totalTracks || 0,
          genre: 'jazz',
        };
        handleBringAlbumToPlayer(albumObj);
        return;
      }
      if (item.track) {
        handleSelectTrackWithAnimation(item.track);
      }
    },
    [handleBringAlbumToPlayer, handleSelectTrackWithAnimation]
  );

  const handleRemoveSavedCrateAlbum = useCallback(
    async (item: SavedCrateAlbum) => {
      setLocalSavedCrate((prev) =>
        prev.filter((x) => {
          if (item.albumId && x.albumId === item.albumId) return false;
          return x.id !== item.id;
        })
      );
      if (item.savedToSpotify && spotify.status?.connected && (item.albumId || item.trackId)) {
        const res = await spotify.removeFromSpotifyLibrary({
          albumId: item.albumId,
          trackId: item.trackId,
        });
        if (res.needsReconnect) {
          setNeedsSpotifyScopeReconnect(true);
        }
      }
      flashNotice(`Removed "${item.title}" from crate`);
    },
    [flashNotice, spotify]
  );

  const handleNextTrack = useCallback(() => {
    if (upNextQueueRef.current.length > 0) {
      const [nextQueued, ...rest] = upNextQueueRef.current;
      upNextQueueRef.current = rest;
      setUpNextQueue(rest);
      void startTrack(nextQueued.track);
      setRecordPlaceRequest({
        id: Date.now() + Math.random(),
        track: nextQueued.track,
        playOnNeedleDrop: false,
      });
      return;
    }

    const activeList = queueRef.current;
    if (!activeList.length) return;
    const current = activeTrackRef.current;
    const idx = current ? activeList.findIndex((t) => t.id === current.id) : -1;
    const next = activeList[(idx + 1) % activeList.length];
    if (next) {
      void startTrack(next);
      setRecordPlaceRequest({
        id: Date.now() + Math.random(),
        track: next,
        playOnNeedleDrop: false,
      });
    }
  }, [startTrack]);

  handleNextTrackRef.current = handleNextTrack;

  const handlePrevTrack = useCallback(() => {
    const activeList = queueRef.current;
    if (!activeList.length) return;
    const current = activeTrackRef.current;
    const idx = current ? activeList.findIndex((t) => t.id === current.id) : 0;
    const prev = activeList[(idx - 1 + activeList.length) % activeList.length];
    if (prev) {
      void startTrack(prev);
      setRecordPlaceRequest({
        id: Date.now() + Math.random(),
        track: prev,
        playOnNeedleDrop: false,
      });
    }
  }, [startTrack]);

  // Register synth callbacks for beat pulse + auto-advance
  useEffect(() => {
    lofiSynthEngine.setCallbacks(
      () => setBeatPulse((b) => b + 1),
      () => handleNextTrack()
    );
  }, [handleNextTrack]);

  // Progress bar ticker
  useEffect(() => {
    if (!isPlaying || !activeTrack) return;
    const timer = window.setInterval(() => {
      if (activeTrack.source === 'lofi') {
        setProgressMs(lofiSynthEngine.getProgressMs());
      } else {
        setProgressMs((prev) => {
          const next = prev + 250;
          return next >= activeTrack.durationMs ? activeTrack.durationMs : next;
        });
        setBeatPulse((b) => b + 1);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeTrack]);

  const handleTogglePlay = useCallback(() => {
    if (!activeTrack) {
      const first = queue[0];
      if (first) {
        handleSelectTrackWithAnimation(first, queue);
      }
      return;
    }

    ensureAmbientStarted(ambientLevels);

    if (isPlaying) {
      if (activeTrack.source === 'lofi') {
        lofiSynthEngine.pause();
      } else {
        spotify.pauseSpotify();
      }
      setIsPlaying(false);
    } else {
      if (activeTrack.source === 'lofi') {
        lofiSynthEngine.setVolume(musicMuted ? 0 : musicVolume);
        lofiSynthEngine.resume();
        setIsPlaying(true);
      } else {
        spotify.resumeSpotify();
        setIsPlaying(true);
      }
    }
  }, [
    activeTrack,
    ambientLevels,
    ensureAmbientStarted,
    handleSelectTrackWithAnimation,
    isPlaying,
    musicMuted,
    musicVolume,
    queue,
    spotify,
  ]);

  const handleEjectRecord = useCallback(() => {
    soundscapeEngine.playLampClickSfx();
    lofiSynthEngine.pause();
    spotify.pauseSpotify();
    setIsPlaying(false);
    setActiveTrack(null);
    setProgressMs(0);
    flashNotice('Removed record from platter');
  }, [flashNotice, spotify]);

  const handleSeek = useCallback(
    (ms: number) => {
      setProgressMs(ms);
      if (activeTrack?.source === 'lofi') {
        lofiSynthEngine.seek(ms);
      } else if (activeTrack?.source === 'spotify') {
        spotify.seekSpotify(ms);
      }
    },
    [activeTrack, spotify]
  );

  const handleMusicVolumeChange = useCallback(
    (vol: number) => {
      setMusicVolume(vol);
      if (vol > 0 && musicMuted) setMusicMuted(false);
      lofiSynthEngine.setVolume(vol);
      spotify.setSpotifyVolume(vol);
    },
    [musicMuted, spotify]
  );

  const handleToggleMusicMute = useCallback(() => {
    const nextMuted = !musicMuted;
    setMusicMuted(nextMuted);
    const vol = nextMuted ? 0 : musicVolume;
    lofiSynthEngine.setVolume(vol);
    spotify.setSpotifyVolume(vol);
  }, [musicMuted, musicVolume, spotify]);

  // Ambient mixer handlers
  const handleChangeAmbientChannel = useCallback(
    (channel: AmbientChannelId, value: number) => {
      const next = { ...ambientLevels, [channel]: value };
      setAmbientLevels(next);
      ensureAmbientStarted(next);
      soundscapeEngine.applyLevels(next);
    },
    [ambientLevels, ensureAmbientStarted]
  );

  const handleChangeAmbientMaster = useCallback(
    (vol: number) => {
      setAmbientMaster(vol);
      if (vol > 0 && ambientMuted) {
        setAmbientMuted(false);
        soundscapeEngine.setMuted(false);
      }
      ensureAmbientStarted(ambientLevels);
      soundscapeEngine.setMasterVolume(vol);
    },
    [ambientLevels, ambientMuted, ensureAmbientStarted]
  );

  const handleToggleAmbientMute = useCallback(() => {
    const nextMuted = !ambientMuted;
    setAmbientMuted(nextMuted);
    soundscapeEngine.setMuted(nextMuted);
  }, [ambientMuted]);

  const handleResetAmbient = useCallback(() => {
    setAmbientLevels(scene.defaultAmbient);
    ensureAmbientStarted(scene.defaultAmbient);
    soundscapeEngine.applyLevels(scene.defaultAmbient);
    flashNotice(`Restored ${scene.shortName} soundscape`);
  }, [scene, ensureAmbientStarted, flashNotice]);

  // Interactive Scene Hotspot Dispatcher
  const handleHotspotAction = useCallback(
    (action: HotspotAction) => {
      switch (action) {
        case 'open-telescope':
          soundscapeEngine.playTelescopeClickSfx();
          setActivePanel('telescope');
          break;
        case 'open-turntable':
          if (locationId === 'record-store' && carriedRecord) {
            void spinCrateAlbum(carriedRecord.album, carriedRecord.tracks, 0);
            break;
          }
          soundscapeEngine.playLampClickSfx();
          setVinylInitialTab('originals');
          setActivePanel('vinyl');
          break;
        case 'open-crates':
          soundscapeEngine.playLampClickSfx();
          setCrateDigSession((n) => n + 1);
          setActivePanel('record-crates');
          break;
        case 'open-saved-crate':
          soundscapeEngine.playCrateFlipSfx();
          if (spotify.status?.connected) {
            void spotify.fetchSavedAlbums();
          }
          setActivePanel('saved-crate');
          break;
        case 'toggle-lights':
          soundscapeEngine.playLampClickSfx();
          setSceneProps((prev) => {
            const next = !prev.lightsWarm;
            flashNotice(next ? 'Warm lights switched on' : 'Lights dimmed');
            return { ...prev, lightsWarm: next };
          });
          break;
        case 'toggle-lantern':
          soundscapeEngine.playLampClickSfx();
          setSceneProps((prev) => {
            const next = !prev.lanternLit;
            flashNotice(next ? 'Camp lantern glowing' : 'Camp lantern dimmed');
            return { ...prev, lanternLit: next };
          });
          break;
        case 'brew-espresso':
          soundscapeEngine.playLampClickSfx();
          setActivePanel('barista');
          break;
        case 'sit-booth':
          soundscapeEngine.playLampClickSfx();
          flashNotice(`${character.name} settled into the cedar booth`);
          break;
        case 'toggle-rain': {
          soundscapeEngine.playLampClickSfx();
          const nextRain = ambientLevels.rain > 0.2 ? 0 : 0.62;
          const nextLevels = { ...ambientLevels, rain: nextRain };
          setAmbientLevels(nextLevels);
          ensureAmbientStarted(nextLevels);
          soundscapeEngine.applyLevels(nextLevels);
          setSceneProps((prev) => ({ ...prev, rainActive: nextRain > 0 }));
          flashNotice(nextRain > 0 ? 'Window rain pattering softly' : 'Rain cleared outside');
          break;
        }
        case 'trigger-train':
          soundscapeEngine.playTrainRumbleSfx();
          setSceneProps((prev) => ({ ...prev, trainBoost: prev.trainBoost + 1 }));
          flashNotice('Evening commuter train passing by');
          window.setTimeout(() => {
            setSceneProps((prev) => ({ ...prev, trainBoost: 0 }));
          }, 3200);
          break;
        case 'toggle-amp':
          soundscapeEngine.playLampClickSfx();
          setActivePanel('tube-amp-eq');
          break;
      }
    },
    [
      ambientLevels,
      carriedRecord,
      character.name,
      ensureAmbientStarted,
      flashNotice,
      locationId,
      spinCrateAlbum,
      spotify,
    ]
  );

  // Global keyboard shortcuts (Space to play/pause, Escape to close overlays)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape' && activePanel && activePanel !== 'record-crates') {
        setActivePanel(null);
      } else if (e.code === 'Space' && !isTyping && activePanel !== 'telescope') {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePanel, handleTogglePlay]);

  const handleCycleTimeOfDay = useCallback(() => {
    setTimeOfDay((prev) => {
      const next: TimeOfDay =
        prev === 'day' ? 'sunset' : prev === 'sunset' ? 'midnight' : 'day';
      const label = next === 'day' ? 'Daytime' : next === 'sunset' ? 'Golden Sunset' : 'Midnight';
      flashNotice(`Switched to ${label}`);
      return next;
    });
  }, [flashNotice]);

  const handleOpenSpotify = useCallback(() => {
    setVinylInitialTab('spotify');
    setActivePanel('vinyl');
    if (!spotify.status?.connected && spotify.status?.configured) {
      void spotify.connect();
    }
  }, [spotify]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#171320] text-[#F5EFE6]">
      {/* Borderless Full-Screen 16-Bit Interactive Diorama & Floating 16-Bit HUD Controls */}
      <DioramaStage
        scene={scene}
        mapOpen={activePanel === 'map'}
        onOpenMap={() => setActivePanel((prev) => (prev === 'map' ? null : 'map'))}
        timeOfDay={timeOfDay}
        onCycleTimeOfDay={handleCycleTimeOfDay}
        character={character}
        activeTrack={activeTrack}
        isPlaying={isPlaying}
        beatPulse={beatPulse}
        ambientLevels={ambientLevels}
        ambientMaster={ambientMaster}
        ambientMuted={ambientMuted}
        musicVolume={musicVolume}
        musicMuted={musicMuted}
        onChangeMusicVolume={handleMusicVolumeChange}
        onToggleMusicMute={handleToggleMusicMute}
        onChangeAmbientChannel={handleChangeAmbientChannel}
        onChangeAmbientMaster={handleChangeAmbientMaster}
        onToggleAmbientMute={handleToggleAmbientMute}
        onResetAmbient={handleResetAmbient}
        soundscapeOpen={activePanel === 'soundscape'}
        onToggleSoundscape={() =>
          setActivePanel((prev) => (prev === 'soundscape' ? null : 'soundscape'))
        }
        onCloseSoundscape={() =>
          setActivePanel((prev) => (prev === 'soundscape' ? null : prev))
        }
        sceneProps={sceneProps}
        onHotspotAction={handleHotspotAction}
        onOpenCharacterStudio={() => {
          soundscapeEngine.playLampClickSfx();
          setActivePanel('character');
        }}
        spotifyConnected={Boolean(spotify.status?.connected)}
        spotifyDisplayName={spotify.status?.user?.displayName}
        onOpenSpotify={handleOpenSpotify}
        sceneNotice={sceneNotice}
        carriedAlbum={carriedRecord?.album ?? null}
        carryToTurntableRequest={carryToTurntableRequest}
        recordPlaceRequest={recordPlaceRequest}
        onDeliverCarriedAlbum={(album, tracks, startIdx) =>
          void spinCrateAlbum(album, tracks, startIdx)
        }
        onCommitPlacedTrack={(track, nextQueue) => void startTrack(track, nextQueue)}
        onDropCarriedAlbum={() => {
          soundscapeEngine.playLampClickSfx();
          setCarriedRecord(null);
          flashNotice('Put the record back in the crate');
        }}
        onQuickPlayCarriedAlbum={() => {
          if (carriedRecord) {
            handleBringAlbumToPlayer(carriedRecord.album, carriedRecord.tracks, 0);
          }
        }}
        heldDrink={heldDrink}
      />

      {/* Floating Bottom-Center 16-Bit Media Player */}
      <TransportBar
        track={activeTrack}
        isPlaying={isPlaying}
        progressMs={progressMs}
        queueCount={upNextQueue.length}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrevTrack}
        onNext={handleNextTrack}
        onEject={handleEjectRecord}
        onSeek={handleSeek}
        onOpenVinylCrate={() => {
          setVinylInitialTab(spotify.status?.connected ? 'spotify' : 'originals');
          setActivePanel('vinyl');
        }}
        onOpenQueue={() => {
          setVinylInitialTab('queue');
          setActivePanel('vinyl');
        }}
      />

      {/* Interactive Drawers & Modals (One Active at a Time) */}
      <VinylCrateDrawer
        open={activePanel === 'vinyl'}
        initialTab={vinylInitialTab}
        onClose={() => setActivePanel(null)}
        lofiPlaylists={BUILTIN_LOFI_PLAYLISTS}
        spotifyPlaylists={spotify.playlists}
        spotifyStatus={spotify.status}
        spotifyDevices={spotify.devices}
        sdkReady={spotify.sdkReady}
        sdkDeviceId={spotify.sdkDeviceId}
        selectedDeviceId={spotify.selectedDeviceId}
        sdkNotice={spotify.sdkNotice}
        spotifyLoading={spotify.loading}
        spotifyError={spotify.error}
        activeTrack={activeTrack}
        isPlaying={isPlaying}
        contextQueue={queue}
        upNextQueue={upNextQueue}
        onSelectTrack={(track, nextQueue) => handleSelectTrackWithAnimation(track, nextQueue)}
        onAddToQueue={handleAddToQueue}
        onAddTracksToQueue={handleAddTracksToQueue}
        onPlayFromUpNext={handlePlayFromUpNext}
        onRemoveFromUpNext={handleRemoveFromUpNext}
        onMoveUpNext={handleMoveUpNext}
        onClearUpNext={handleClearUpNext}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrevTrack}
        onNext={handleNextTrack}
        onConnectSpotify={() => void spotify.connect()}
        onDisconnectSpotify={() => void spotify.disconnect()}
        onSelectDevice={spotify.selectDevice}
        onRefreshDevices={() => void spotify.refreshDevices()}
        onLoadSpotifyTracks={spotify.loadPlaylistTracks}
        onLoadLikedTracks={spotify.loadLikedTracks}
        onSearchSpotify={spotify.searchTracks}
        likedTrackIds={likedTrackIds}
        likedVersion={spotify.likedVersion}
        isCurrentInCrate={isCurrentInCrate}
        savingToCrate={savingToCrate}
        onToggleLikeTrack={(track) => void handleToggleLikeTrack(track)}
        onCheckLikedTracks={(ids) => void spotify.checkLikedTracks(ids)}
        onSaveCurrentToCrate={() => {
          soundscapeEngine.playLampClickSfx();
          handleSaveCurrentToCrate();
        }}
        onOpenSavedCrate={() => {
          soundscapeEngine.playCrateFlipSfx();
          if (spotify.status?.connected) {
            void spotify.fetchSavedAlbums();
          }
          setActivePanel('saved-crate');
        }}
      />

      <RecordCratesModal
        open={activePanel === 'record-crates'}
        digSession={crateDigSession}
        onClose={() => setActivePanel(null)}
        spotifyConnected={Boolean(spotify.status?.connected)}
        onConnectSpotify={() => void spotify.connect()}
        onLoadGenreCrate={spotify.loadGenreCrateAlbums}
        onLoadAlbumTracks={spotify.loadAlbumTracks}
        onSelectRecord={handleBringAlbumToPlayer}
        onAddTrackToQueue={handleAddToQueue}
        onAddAlbumToQueue={handleAddTracksToQueue}
        onSaveAlbumToCrate={handleSaveDiscoveredAlbumToCrate}
        savedAlbumIds={savedAlbumIdSet}
        likedTrackIds={likedTrackIds}
        onToggleLikeTrack={(track) => void handleToggleLikeTrack(track)}
        onCheckLikedTracks={(ids) => void spotify.checkLikedTracks(ids)}
      />

      <SavedCrateModal
        open={activePanel === 'saved-crate'}
        onClose={() => setActivePanel(null)}
        activeTrack={activeTrack}
        carriedAlbum={carriedRecord?.album ?? null}
        savedAlbums={mergedSavedCrate}
        loadingSpotifyAlbums={spotify.savedAlbumsLoading}
        savingToCrate={savingToCrate}
        needsSpotifyReconnect={needsSpotifyScopeReconnect}
        spotifyConnected={Boolean(spotify.status?.connected)}
        cratePlaylistExists={spotify.cratePlaylistExists}
        onConnectSpotify={() => void spotify.connect()}
        onRefreshSpotifyAlbums={() => void spotify.fetchSavedAlbums()}
        onSaveCurrentToCrate={handleSaveCurrentToCrate}
        onSpinSavedAlbum={handleSpinSavedCrateAlbum}
        onRemoveSavedAlbum={(item) => void handleRemoveSavedCrateAlbum(item)}
      />

      <TelescopeModal
        open={activePanel === 'telescope'}
        onClose={() => setActivePanel(null)}
      />

      <TubeAmpEqModal
        open={activePanel === 'tube-amp-eq'}
        onClose={() => setActivePanel(null)}
        eqState={tubeAmpEq}
        onChangeEq={setTubeAmpEq}
        activeSource={activeTrack?.source ?? null}
        isPlaying={isPlaying}
      />

      <CharacterStudioDrawer
        open={activePanel === 'character'}
        onClose={() => setActivePanel(null)}
        profile={character}
        onChange={setCharacter}
        isPlaying={isPlaying}
        beatPulse={beatPulse}
      />

      <BaristaStudioDrawer
        open={activePanel === 'barista'}
        onClose={() => setActivePanel(null)}
        heldDrink={heldDrink}
        onClearHeldDrink={() => {
          soundscapeEngine.playLampClickSfx();
          setHeldDrink(null);
          flashNotice(`${character.name} finished their drink`);
        }}
        onServeDrink={(drink) => {
          setHeldDrink(drink);
          setActivePanel(null);
          setSceneProps((prev) => ({ ...prev, espressoBrewing: true }));
          flashNotice(`${character.name} is now holding ${drink.name}!`);
          window.setTimeout(() => {
            setSceneProps((prev) => ({ ...prev, espressoBrewing: false }));
          }, 9000);
        }}
        profile={character}
        isPlaying={isPlaying}
        beatPulse={beatPulse}
      />

      <WorldMapModal
        open={activePanel === 'map'}
        onClose={() => setActivePanel(null)}
        currentLocationId={locationId}
        timeOfDay={timeOfDay}
        character={character}
        onSelectDestination={handleTravelToLocation}
      />

      <TravelLoadingScreen
        destination={travelDestination ? SCENES[travelDestination] : null}
        timeOfDay={timeOfDay}
        character={character}
        activeTrack={activeTrack}
        isPlaying={isPlaying}
        onCommitDestination={() => {
          if (travelDestination) {
            commitLocationChange(travelDestination);
          }
        }}
        onComplete={() => {
          const arrived = travelDestination ? SCENES[travelDestination] : null;
          setTravelDestination(null);
          if (arrived) {
            flashNotice(`Arrived at ${arrived.name}`);
          }
        }}
      />
    </div>
  );
}
