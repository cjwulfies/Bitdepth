import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { SpotifyDeviceInfo } from '../hooks/useSpotifyPlayer';
import type {
  PlaylistItem,
  QueuedTrackItem,
  SpotifyStatus,
  TrackItem,
} from '../types/bitdepth';
import { PixelAlbumCover } from './PixelAlbumCover';
import {
  PixelCloseGlyph,
  PixelCrateGlyph,
  PixelHeartGlyph,
  PixelNextGlyph,
  PixelPauseGlyph,
  PixelPlayGlyph,
  PixelPrevGlyph,
  PixelQueueGlyph,
  PixelRecordGlyph,
  PixelResetGlyph,
  PixelSearchGlyph,
  PixelSpeakerGlyph,
} from './PixelUi';
import { VinylDiscArt } from './VinylDiscArt';

type CrateTab = 'search' | 'playlists' | 'liked' | 'originals' | 'queue';

interface VinylCrateDrawerProps {
  open: boolean;
  initialTab?: 'originals' | 'spotify' | 'queue';
  onClose: () => void;
  lofiPlaylists: PlaylistItem[];
  spotifyPlaylists: PlaylistItem[];
  spotifyStatus: SpotifyStatus | null;
  spotifyDevices: SpotifyDeviceInfo[];
  sdkReady: boolean;
  sdkDeviceId: string | null;
  selectedDeviceId: string | null;
  sdkNotice: string | null;
  spotifyLoading: boolean;
  spotifyError: string | null;
  activeTrack: TrackItem | null;
  isPlaying: boolean;
  contextQueue: TrackItem[];
  upNextQueue: QueuedTrackItem[];
  onSelectTrack: (track: TrackItem, queue: TrackItem[]) => void;
  onAddToQueue: (track: TrackItem) => void;
  onAddTracksToQueue: (tracks: TrackItem[], label?: string) => void;
  onPlayFromUpNext: (queueId: string) => void;
  onRemoveFromUpNext: (queueId: string) => void;
  onMoveUpNext: (index: number, direction: -1 | 1) => void;
  onClearUpNext: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onConnectSpotify: () => void;
  onDisconnectSpotify: () => void;
  onSelectDevice: (deviceId: string) => void;
  onRefreshDevices: () => void;
  onLoadSpotifyTracks: (playlistId: string) => Promise<TrackItem[]>;
  onLoadLikedTracks: () => Promise<TrackItem[]>;
  onSearchSpotify: (query: string) => Promise<TrackItem[]>;
  likedTrackIds: Record<string, boolean>;
  likedVersion: number;
  isCurrentInCrate: boolean;
  savingToCrate: boolean;
  onToggleLikeTrack: (track: TrackItem) => void;
  onCheckLikedTracks: (trackIds: string[]) => void;
  onSaveCurrentToCrate: () => void;
  onOpenSavedCrate: () => void;
}

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

export function VinylCrateDrawer({
  open,
  initialTab = 'originals',
  onClose,
  lofiPlaylists,
  spotifyPlaylists,
  spotifyStatus,
  spotifyDevices,
  sdkReady,
  sdkDeviceId,
  selectedDeviceId,
  sdkNotice,
  spotifyLoading,
  spotifyError,
  activeTrack,
  isPlaying,
  contextQueue,
  upNextQueue,
  onSelectTrack,
  onAddToQueue,
  onAddTracksToQueue,
  onPlayFromUpNext,
  onRemoveFromUpNext,
  onMoveUpNext,
  onClearUpNext,
  onTogglePlay,
  onPrev,
  onNext,
  onConnectSpotify,
  onDisconnectSpotify,
  onSelectDevice,
  onRefreshDevices,
  onLoadSpotifyTracks,
  onLoadLikedTracks,
  onSearchSpotify,
  likedTrackIds,
  likedVersion,
  isCurrentInCrate,
  savingToCrate,
  onToggleLikeTrack,
  onCheckLikedTracks,
  onSaveCurrentToCrate,
  onOpenSavedCrate,
}: VinylCrateDrawerProps) {
  const [activeTab, setActiveTab] = useState<CrateTab>(
    initialTab === 'queue'
      ? 'queue'
      : initialTab === 'spotify'
        ? 'playlists'
        : 'originals'
  );
  const [selectedOriginalsId, setSelectedOriginalsId] = useState<string>(
    lofiPlaylists[0]?.id ?? ''
  );
  const [selectedPlaylist, setSelectedPlaylist] = useState<PlaylistItem | null>(null);
  const [playlistTracksMap, setPlaylistTracksMap] = useState<Record<string, TrackItem[]>>({});
  const [loadingPlaylistId, setLoadingPlaylistId] = useState<string | null>(null);
  const [playlistError, setPlaylistError] = useState<string | null>(null);
  const [playlistFilter, setPlaylistFilter] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<TrackItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const [likedTracks, setLikedTracks] = useState<TrackItem[] | null>(null);
  const [likedLoading, setLikedLoading] = useState(false);
  const [likedError, setLikedError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialTab === 'queue') {
      setActiveTab('queue');
    } else if (initialTab === 'spotify') {
      setActiveTab((prev) =>
        prev === 'search' || prev === 'liked' || prev === 'playlists' ? prev : 'playlists'
      );
    } else if (spotifyStatus?.connected) {
      setActiveTab((prev) => (prev === 'originals' ? 'originals' : prev));
    } else {
      setActiveTab('originals');
    }
  }, [open, initialTab, spotifyStatus?.connected]);

  useEffect(() => {
    if (
      open &&
      activeTab === 'liked' &&
      spotifyStatus?.connected &&
      likedTracks === null &&
      !likedLoading
    ) {
      setLikedLoading(true);
      setLikedError(null);
      onLoadLikedTracks()
        .then((tracks) => setLikedTracks(tracks))
        .catch((err) =>
          setLikedError(err instanceof Error ? err.message : 'Could not load Liked Songs.')
        )
        .finally(() => setLikedLoading(false));
    }
  }, [open, activeTab, spotifyStatus?.connected, likedTracks, likedLoading, onLoadLikedTracks]);

  // Reload Liked Songs tab whenever the user likes or unlikes a song anywhere in Bitdepth
  useEffect(() => {
    if (likedVersion > 0 && likedTracks !== null) {
      setLikedTracks(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [likedVersion]);

  if (!open) return null;

  const selectedOriginalsPlaylist =
    lofiPlaylists.find((p) => p.id === selectedOriginalsId) ?? lofiPlaylists[0];

  const handleOpenSpotifyPlaylist = async (pl: PlaylistItem) => {
    setSelectedPlaylist(pl);
    setPlaylistFilter('');
    setPlaylistError(null);
    if (playlistTracksMap[pl.id]) return;

    setLoadingPlaylistId(pl.id);
    try {
      const tracks = await onLoadSpotifyTracks(pl.id);
      setPlaylistTracksMap((prev) => ({ ...prev, [pl.id]: tracks }));
      if (spotifyStatus?.connected) {
        onCheckLikedTracks(tracks.filter((t) => t.source === 'spotify').map((t) => t.id));
      }
    } catch (err) {
      setPlaylistError(err instanceof Error ? err.message : 'Failed to load playlist tracks.');
    } finally {
      setLoadingPlaylistId(null);
    }
  };

  const handleSearchSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    setSearchLoading(true);
    setSearchError(null);
    setHasSearched(true);
    try {
      const results = await onSearchSpotify(trimmed);
      setSearchResults(results);
      if (spotifyStatus?.connected) {
        onCheckLikedTracks(results.filter((t) => t.source === 'spotify').map((t) => t.id));
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Spotify search failed.');
    } finally {
      setSearchLoading(false);
    }
  };

  // Compute remaining tracks in the active crate/album after the currently playing song
  const activeContextIdx = activeTrack
    ? contextQueue.findIndex((t) => t.id === activeTrack.id)
    : -1;
  const upcomingContextTracks =
    activeContextIdx >= 0
      ? contextQueue.slice(activeContextIdx + 1)
      : contextQueue.filter((t) => t.id !== activeTrack?.id);

  const renderVinylRecordRow = (track: TrackItem, queueList: TrackItem[]) => {
    const isCurrent = activeTrack?.id === track.id;
    const isSpinning = isCurrent && isPlaying;

    return (
      <div
        key={track.id}
        className="group flex items-stretch gap-2"
      >
        <button
          type="button"
          onClick={() => onSelectTrack(track, queueList)}
          className="flex-1 min-w-0 flex items-center gap-3.5 p-2 text-left cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#36180A]"
          style={{
            backgroundColor: isCurrent ? '#F7C072' : '#F3D2AB',
            border: '3px solid #36180A',
            boxShadow: isCurrent
              ? 'inset 0 2px 0 0 #FFD79A, inset 0 -2px 0 0 #D18C3C, 0 3px 0 0 rgba(54, 24, 10, 0.35)'
              : 'inset 0 2px 0 0 #FFEBD0, inset 0 -2px 0 0 #D8A772, 0 3px 0 0 rgba(54, 24, 10, 0.25)',
          }}
        >
          {/* 16-Bit Square Pixelated Sleeve + Vinyl Disc sliding out */}
          <div className="relative w-[74px] h-[52px] shrink-0 flex items-center">
            <div
              className="relative z-10 w-[50px] h-[50px] overflow-hidden shrink-0 flex items-center justify-center"
              style={{
                backgroundColor: track.sleeveColor,
                border: '2px solid #36180A',
                boxShadow: '2px 2px 0 0 rgba(36, 14, 5, 0.4)',
              }}
            >
              {track.coverUrl ? (
                <PixelAlbumCover
                  src={track.coverUrl}
                  alt={track.title}
                  resolution={40}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full p-1.5 flex flex-col justify-between">
                  <span className="w-5 h-1 bg-[#FFF2E0]/55" />
                  <span className="w-7 h-1.5 bg-[#241008]/45" />
                </div>
              )}
            </div>

            <div
              className={`absolute right-0 transition-transform duration-150 ${
                isCurrent ? 'translate-x-1' : 'group-hover:translate-x-1'
              }`}
            >
              <VinylDiscArt
                coverUrl={track.coverUrl}
                title={track.title}
                accentColor={track.labelAccent}
                sleeveColor={track.sleeveColor}
                size="md"
                spinning={isSpinning}
              />
            </div>
          </div>

          {/* Track Info */}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#2A1308] truncate leading-snug">
              {track.title}
            </p>
            <p className="text-xs font-medium text-[#5C2A11] truncate mt-0.5">
              {track.artist} · {track.album}
            </p>
          </div>

          <span className="font-pixel text-[10px] font-bold tabular-nums text-[#5C2A11] shrink-0 pr-1">
            {formatMs(track.durationMs)}
          </span>
        </button>

        {/* Crisp 16-bit Like Song button */}
        <button
          type="button"
          onClick={() => onToggleLikeTrack(track)}
          title={
            likedTrackIds[track.id]
              ? `Remove "${track.title}" from Liked Songs`
              : `Like "${track.title}"`
          }
          aria-label={
            likedTrackIds[track.id] ? `Unlike ${track.title}` : `Like ${track.title}`
          }
          aria-pressed={Boolean(likedTrackIds[track.id])}
          className="w-10 flex items-center justify-center shrink-0 cursor-pointer active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#36180A]"
          style={{
            backgroundColor: likedTrackIds[track.id] ? '#F7C072' : '#FDE2C4',
            border: '3px solid #36180A',
            boxShadow: likedTrackIds[track.id]
              ? 'inset 0 2px 0 0 #FFD79A, inset 0 -2px 0 0 #C87F2D, 0 3px 0 0 rgba(54, 24, 10, 0.28)'
              : 'inset 0 2px 0 0 #FFF2E0, inset 0 -2px 0 0 #DFB484, 0 3px 0 0 rgba(54, 24, 10, 0.28)',
          }}
        >
          <PixelHeartGlyph filled={Boolean(likedTrackIds[track.id])} size={16} />
        </button>

        {/* Crisp 16-bit Add to Queue button */}
        <button
          type="button"
          onClick={() => onAddToQueue(track)}
          title={`Add "${track.title}" to queue`}
          aria-label={`Add ${track.title} to queue`}
          className="px-2.5 flex flex-col items-center justify-center gap-0.5 font-pixel text-[9px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#36180A]"
          style={{
            backgroundColor: '#FDE2C4',
            color: '#36180A',
            border: '3px solid #36180A',
            boxShadow:
              'inset 0 2px 0 0 #FFF2E0, inset 0 -2px 0 0 #DFB484, 0 3px 0 0 rgba(54, 24, 10, 0.28)',
          }}
        >
          <span>+Q</span>
        </button>
      </div>
    );
  };

  const renderConnectCards = () => (
    <div className="space-y-4">
      <div
        className="p-4 space-y-3"
        style={{
          backgroundColor: '#F3D2AB',
          border: '3px solid #36180A',
          boxShadow: 'inset 0 2px 0 0 #FFEBD0, inset 0 -2px 0 0 #D8A772',
        }}
      >
        <h3 className="font-pixel text-xs font-bold uppercase text-[#2A1308]">
          Link Your Spotify Account
        </h3>
        <p className="text-xs leading-relaxed text-[#5C2A11]">
          Sign in with Spotify to search Spotify, browse playlists &amp; Liked Songs, queue tracks,
          and spin full-length records.
        </p>
        {spotifyError && <p className="text-xs font-bold text-[#A6341E]">{spotifyError}</p>}
        <button
          type="button"
          onClick={onConnectSpotify}
          className="w-full py-2.5 px-4 font-pixel text-[11px] font-bold uppercase cursor-pointer active:translate-y-0.5"
          style={{
            backgroundColor: '#6CC48E',
            color: '#2A1308',
            border: '3px solid #36180A',
            boxShadow:
              'inset 0 2px 0 0 #9AE5B6, inset 0 -2px 0 0 #459666, 0 3px 0 0 rgba(54,24,10,0.35)',
          }}
        >
          Sign In with Spotify
        </button>
      </div>
    </div>
  );

  const selectedPlaylistTracks = selectedPlaylist
    ? playlistTracksMap[selectedPlaylist.id] ?? []
    : [];

  const filteredPlaylistTracks = playlistFilter.trim()
    ? selectedPlaylistTracks.filter((t) => {
        const needle = playlistFilter.toLowerCase();
        return (
          t.title.toLowerCase().includes(needle) ||
          t.artist.toLowerCase().includes(needle) ||
          t.album.toLowerCase().includes(needle)
        );
      })
    : selectedPlaylistTracks;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-[#120A07]/70 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-label="Record Crate and Turntable"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-full flex flex-col select-none"
        style={{
          backgroundColor: '#FDE2C4',
          color: '#36180A',
          borderLeft: '4px solid #36180A',
          boxShadow:
            'inset 3px 0 0 0 #FFF2E0, -4px 0 0 0 #7C3C18, -8px 0 0 0 #36180A, -16px 0 36px rgba(10, 4, 2, 0.55)',
        }}
      >
        {/* Warm 16-Bit Wooden Header Bar */}
        <div
          className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 shrink-0"
          style={{
            backgroundColor: '#6B3515',
            borderBottom: '4px solid #36180A',
            boxShadow: 'inset 0 3px 0 0 #8E4A1E, inset 0 -3px 0 0 #4D220B',
          }}
        >
          <div className="min-w-0">
            <h2
              className="font-pixel text-xs sm:text-sm font-bold tracking-[0.08em] uppercase text-[#FFF6EA]"
              style={{ textShadow: '0 2px 0 #36180A' }}
            >
              Record Crate &amp; Turntable
            </h2>
            <p className="text-xs text-[#FDE2C4] mt-0.5 truncate">
              {spotifyStatus?.connected
                ? `Connected as ${spotifyStatus.user?.displayName || 'Spotify Listener'} · Search, queue & spin`
                : 'Search Spotify, dig playlists, or spin Bitdepth Originals'}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {spotifyStatus?.connected && (
              <button
                type="button"
                onClick={onDisconnectSpotify}
                className="px-2.5 py-1.5 font-pixel text-[10px] font-bold uppercase whitespace-nowrap cursor-pointer active:translate-y-0.5"
                style={{
                  backgroundColor: '#F3D2AB',
                  color: '#36180A',
                  border: '2px solid #36180A',
                  boxShadow:
                    'inset 0 2px 0 0 #FFF2E0, inset 0 -2px 0 0 #D4A16D, 0 2px 0 0 rgba(24,10,4,0.45)',
                }}
              >
                Disconnect
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close record crate"
              className="w-9 h-9 flex items-center justify-center cursor-pointer active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F7C072]"
              style={{
                backgroundColor: '#D97B48',
                border: '3px solid #36180A',
                boxShadow:
                  'inset 0 2px 0 0 #F5A375, inset 0 -2px 0 0 #9D4822, 0 2px 0 0 rgba(24,10,4,0.45)',
              }}
            >
              <PixelCloseGlyph />
            </button>
          </div>
        </div>

        {/* 16-Bit Walnut Turntable Deck */}
        <div
          className="px-4 sm:px-5 py-3.5 shrink-0 space-y-3"
          style={{
            backgroundColor: '#F3D2AB',
            borderBottom: '3px solid #36180A',
            boxShadow: 'inset 0 2px 0 0 #FFEBD0, inset 0 -3px 0 0 #D8A772',
          }}
        >
          <div className="flex items-center gap-4">
            {/* Recessed Wooden Turntable Platter */}
            <div
              className="relative w-[124px] h-[124px] shrink-0 p-2 flex items-center justify-center"
              style={{
                backgroundColor: '#562912',
                border: '3px solid #36180A',
                boxShadow:
                  'inset 0 3px 0 0 #7D411E, inset 0 -3px 0 0 #371708, 0 3px 0 0 rgba(36, 14, 5, 0.35)',
              }}
            >
              <VinylDiscArt
                coverUrl={activeTrack?.coverUrl}
                title={activeTrack?.title}
                accentColor={activeTrack?.labelAccent}
                sleeveColor={activeTrack?.sleeveColor}
                size="lg"
                spinning={isPlaying}
              />
              {/* 16-Bit Articulated Brass Tonearm */}
              <div
                className={`pointer-events-none absolute top-2 right-2 w-1.5 h-20 bg-[#F3D2AB] border border-[#36180A] origin-top transition-transform duration-300 ${
                  isPlaying ? 'rotate-[22deg]' : 'rotate-0'
                }`}
              >
                <span className="block w-3 h-3 -ml-[4px] -mt-[2px] bg-[#F3B25B] border-2 border-[#36180A]" />
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <p className="font-pixel text-[10px] font-bold uppercase tracking-wide text-[#7C3C18]">
                {isPlaying ? 'Now Spinning' : 'Turntable Ready'} ·{' '}
                {activeTrack?.source === 'spotify' ? 'Spotify Full Track' : 'Bitdepth Originals'}
              </p>
              <p className="text-lg font-bold text-[#2A1308] truncate mt-0.5 leading-tight">
                {activeTrack?.title ?? 'Drop any vinyl record to play'}
              </p>
              <p className="text-xs font-medium text-[#5C2A11] truncate mt-0.5">
                {activeTrack
                  ? `${activeTrack.artist} · ${activeTrack.album}`
                  : 'Bitdepth Record Crate'}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Previous track"
                  className="w-9 h-9 flex items-center justify-center cursor-pointer active:translate-y-0.5"
                  style={{
                    backgroundColor: '#FDE2C4',
                    border: '2px solid #36180A',
                    boxShadow:
                      'inset 0 2px 0 0 #FFF2E0, inset 0 -2px 0 0 #DFB484, 0 2px 0 0 rgba(54,24,10,0.35)',
                  }}
                >
                  <PixelPrevGlyph />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="inline-flex items-center gap-2 px-3.5 h-9 font-pixel text-[11px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer active:translate-y-0.5"
                  style={{
                    backgroundColor: '#F3B25B',
                    color: '#2A1308',
                    border: '2px solid #36180A',
                    boxShadow:
                      'inset 0 2px 0 0 #FFD79A, inset 0 -2px 0 0 #C87F2D, 0 2px 0 0 rgba(54,24,10,0.38)',
                  }}
                >
                  {isPlaying ? (
                    <>
                      <PixelPauseGlyph />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <PixelPlayGlyph />
                      <span>Spin Record</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next track"
                  className="w-9 h-9 flex items-center justify-center cursor-pointer active:translate-y-0.5"
                  style={{
                    backgroundColor: '#FDE2C4',
                    border: '2px solid #36180A',
                    boxShadow:
                      'inset 0 2px 0 0 #FFF2E0, inset 0 -2px 0 0 #DFB484, 0 2px 0 0 rgba(54,24,10,0.35)',
                  }}
                >
                  <PixelNextGlyph />
                </button>
                {activeTrack && (
                  <>
                    <button
                      type="button"
                      onClick={() => onToggleLikeTrack(activeTrack)}
                      title={
                        likedTrackIds[activeTrack.id]
                          ? `Remove "${activeTrack.title}" from Liked Songs`
                          : `Like "${activeTrack.title}"`
                      }
                      aria-label={
                        likedTrackIds[activeTrack.id]
                          ? `Unlike ${activeTrack.title}`
                          : `Like ${activeTrack.title}`
                      }
                      aria-pressed={Boolean(likedTrackIds[activeTrack.id])}
                      className="w-9 h-9 flex items-center justify-center cursor-pointer active:translate-y-0.5"
                      style={{
                        backgroundColor: likedTrackIds[activeTrack.id] ? '#F7C072' : '#FDE2C4',
                        border: '2px solid #36180A',
                        boxShadow: likedTrackIds[activeTrack.id]
                          ? 'inset 0 2px 0 0 #FFD79A, inset 0 -2px 0 0 #C87F2D, 0 2px 0 0 rgba(54,24,10,0.35)'
                          : 'inset 0 2px 0 0 #FFF2E0, inset 0 -2px 0 0 #DFB484, 0 2px 0 0 rgba(54,24,10,0.35)',
                      }}
                    >
                      <PixelHeartGlyph
                        filled={Boolean(likedTrackIds[activeTrack.id])}
                        size={16}
                      />
                    </button>

                    <button
                      type="button"
                      disabled={savingToCrate}
                      onClick={() => {
                        if (isCurrentInCrate) {
                          onOpenSavedCrate();
                        } else {
                          onSaveCurrentToCrate();
                        }
                      }}
                      title={
                        isCurrentInCrate
                          ? `"${activeTrack.album || activeTrack.title}" is in Bitdepth Vinyl Crate (click to open)`
                          : `Save full album "${activeTrack.album || activeTrack.title}" to Bitdepth Vinyl Crate`
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 h-9 font-pixel text-[9px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer active:translate-y-0.5 disabled:opacity-60"
                      style={{
                        backgroundColor: isCurrentInCrate ? '#6CC48E' : '#E88B63',
                        color: '#2A1308',
                        border: '2px solid #36180A',
                        boxShadow: isCurrentInCrate
                          ? 'inset 0 2px 0 0 #9AE5B6, inset 0 -2px 0 0 #459666, 0 2px 0 0 rgba(54,24,10,0.35)'
                          : 'inset 0 2px 0 0 #FFB494, inset 0 -2px 0 0 #B55632, 0 2px 0 0 rgba(54,24,10,0.35)',
                      }}
                    >
                      <PixelCrateGlyph saved={isCurrentInCrate} size={16} />
                      <span>
                        {savingToCrate
                          ? 'Saving…'
                          : isCurrentInCrate
                            ? 'In Crate ✓'
                            : '+ Vinyl Crate'}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Spotify Output Device Row */}
          {spotifyStatus?.connected && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 pt-2.5 text-xs"
              style={{ borderTop: '2px solid #C99866' }}
            >
              <div className="flex items-center gap-2 text-[#5C2A11] min-w-0">
                <PixelSpeakerGlyph muted={false} />
                <label
                  htmlFor="spotify-device-select"
                  className="font-pixel text-[10px] font-bold uppercase shrink-0"
                >
                  Output:
                </label>
                <select
                  id="spotify-device-select"
                  value={selectedDeviceId || ''}
                  onChange={(e) => onSelectDevice(e.target.value)}
                  className="px-2 py-1 text-xs font-semibold text-[#2A1308] max-w-[230px] truncate focus:outline-none"
                  style={{
                    backgroundColor: '#FDE2C4',
                    border: '2px solid #36180A',
                  }}
                >
                  {sdkReady && sdkDeviceId && (
                    <option value={sdkDeviceId}>Bitdepth Web Turntable (This Browser)</option>
                  )}
                  {spotifyDevices
                    .filter((d) => d.id !== sdkDeviceId)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.type})
                      </option>
                    ))}
                  {!sdkReady && spotifyDevices.length === 0 && (
                    <option value="">Connecting player…</option>
                  )}
                </select>
              </div>
              <button
                type="button"
                onClick={onRefreshDevices}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 font-pixel text-[9px] font-bold uppercase cursor-pointer active:translate-y-0.5"
                style={{
                  backgroundColor: '#7C3C18',
                  color: '#FFF6EA',
                  border: '2px solid #36180A',
                  boxShadow: 'inset 0 1px 0 0 #A65828',
                }}
              >
                <PixelResetGlyph />
                <span>Refresh</span>
              </button>
              {sdkNotice && (
                <p className="w-full text-xs font-semibold text-[#8E2D1E] leading-snug">
                  {sdkNotice}
                </p>
              )}
            </div>
          )}
        </div>

        {/* 5-Tab 16-Bit Wooden Navigation Strip */}
        <div className="px-4 sm:px-5 pt-3 pb-2 shrink-0">
          <div
            className="flex flex-wrap sm:flex-nowrap items-stretch gap-1 p-1"
            style={{
              backgroundColor: '#5C2A11',
              border: '3px solid #36180A',
              boxShadow: 'inset 0 2px 0 0 #3E1A09',
            }}
          >
            {(
              [
                { id: 'search', label: 'Search' },
                { id: 'playlists', label: 'Playlists' },
                { id: 'liked', label: 'Liked' },
                { id: 'originals', label: 'Bitdepth Originals' },
                {
                  id: 'queue',
                  label: upNextQueue.length > 0 ? `Queue (${upNextQueue.length})` : 'Queue',
                },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="flex-auto px-2 py-1.5 font-pixel text-[9px] sm:text-[10px] font-bold uppercase leading-tight text-center whitespace-nowrap cursor-pointer transition-colors"
                  style={
                    active
                      ? {
                          backgroundColor: '#F7C072',
                          color: '#2A1308',
                          border: '2px solid #36180A',
                          boxShadow: 'inset 0 2px 0 0 #FFD79A, inset 0 -2px 0 0 #C87F2D',
                        }
                      : {
                          backgroundColor: '#7C3C18',
                          color: '#FDE2C4',
                          border: '2px solid #4A200B',
                        }
                  }
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Crate Scrollable Area */}
        <div className="flex-1 overflow-y-auto pixel-scroll px-4 sm:px-5 py-3 space-y-4">
          {activeTab === 'queue' ? (
            /* Up Next Queue Tab */
            <div className="space-y-4">
              {/* Now Spinning Card */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <PixelQueueGlyph />
                  <h3 className="font-pixel text-[11px] font-bold uppercase text-[#5C2A11]">
                    Now Spinning
                  </h3>
                </div>
                {activeTrack ? (
                  <div
                    className="flex items-center gap-3 p-2.5"
                    style={{
                      backgroundColor: '#F7C072',
                      border: '3px solid #36180A',
                      boxShadow: 'inset 0 2px 0 0 #FFD79A, inset 0 -2px 0 0 #D18C3C',
                    }}
                  >
                    <div
                      className="w-11 h-11 shrink-0 overflow-hidden"
                      style={{
                        backgroundColor: activeTrack.sleeveColor,
                        border: '2px solid #36180A',
                      }}
                    >
                      {activeTrack.coverUrl ? (
                        <PixelAlbumCover
                          src={activeTrack.coverUrl}
                          alt={activeTrack.title}
                          resolution={36}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <PixelRecordGlyph size={24} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#2A1308] truncate">
                        {activeTrack.title}
                      </p>
                      <p className="text-xs font-medium text-[#5C2A11] truncate">
                        {activeTrack.artist} · {activeTrack.album}
                      </p>
                    </div>
                    <span className="font-pixel text-[10px] font-bold uppercase text-[#36180A] shrink-0">
                      {isPlaying ? 'Playing' : 'Paused'}
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-[#5C2A11]">No record on the platter yet.</p>
                )}
              </div>

              {/* User Up Next Priority Queue */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-pixel text-[11px] font-bold uppercase text-[#5C2A11]">
                    Up Next ({upNextQueue.length})
                  </h3>
                  {upNextQueue.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearUpNext}
                      className="px-2.5 py-1 font-pixel text-[9px] font-bold uppercase cursor-pointer active:translate-y-0.5"
                      style={{
                        backgroundColor: '#D97B48',
                        color: '#FFF6EA',
                        border: '2px solid #36180A',
                        boxShadow: 'inset 0 1px 0 0 #F5A375',
                      }}
                    >
                      Clear Queue
                    </button>
                  )}
                </div>

                {upNextQueue.length === 0 ? (
                  <div
                    className="p-4 text-center space-y-1.5"
                    style={{
                      backgroundColor: '#F3D2AB',
                      border: '3px solid #5C2A11',
                      boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                    }}
                  >
                    <p className="font-pixel text-[11px] font-bold uppercase text-[#36180A]">
                      Your Queue Is Empty
                    </p>
                    <p className="text-xs text-[#5C2A11] leading-relaxed">
                      Click <strong className="text-[#2A1308]">+Q</strong> next to any song in
                      Search, Playlists, Liked Songs, Bitdepth Originals, or the Record Store
                      crates to line it up next.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {upNextQueue.map((item, idx) => (
                      <div
                        key={item.queueId}
                        className="flex items-center gap-2.5 p-2"
                        style={{
                          backgroundColor: '#F3D2AB',
                          border: '3px solid #36180A',
                          boxShadow: 'inset 0 2px 0 0 #FFEBD0, inset 0 -2px 0 0 #D8A772',
                        }}
                      >
                        <span className="font-pixel text-[10px] font-bold text-[#7C3C18] w-6 text-center shrink-0">
                          {idx + 1}
                        </span>

                        <div
                          className="w-10 h-10 shrink-0 overflow-hidden"
                          style={{
                            backgroundColor: item.track.sleeveColor,
                            border: '2px solid #36180A',
                          }}
                        >
                          {item.track.coverUrl ? (
                            <PixelAlbumCover
                              src={item.track.coverUrl}
                              alt={item.track.title}
                              resolution={32}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <PixelRecordGlyph size={20} />
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onPlayFromUpNext(item.queueId)}
                          title={`Play "${item.track.title}" now`}
                          className="min-w-0 flex-1 text-left cursor-pointer hover:opacity-80"
                        >
                          <p className="text-sm font-bold text-[#2A1308] truncate">
                            {item.track.title}
                          </p>
                          <p className="text-xs font-medium text-[#5C2A11] truncate">
                            {item.track.artist} · {formatMs(item.track.durationMs)}
                          </p>
                        </button>

                        {/* Reorder & Remove Controls */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveUpNext(idx, -1)}
                            aria-label={`Move ${item.track.title} up`}
                            title="Move up"
                            className="w-7 h-7 flex items-center justify-center font-pixel text-[10px] font-bold disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                            style={{
                              backgroundColor: '#FDE2C4',
                              color: '#36180A',
                              border: '2px solid #36180A',
                            }}
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            disabled={idx === upNextQueue.length - 1}
                            onClick={() => onMoveUpNext(idx, 1)}
                            aria-label={`Move ${item.track.title} down`}
                            title="Move down"
                            className="w-7 h-7 flex items-center justify-center font-pixel text-[10px] font-bold disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                            style={{
                              backgroundColor: '#FDE2C4',
                              color: '#36180A',
                              border: '2px solid #36180A',
                            }}
                          >
                            ▼
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveFromUpNext(item.queueId)}
                            aria-label={`Remove ${item.track.title} from queue`}
                            title="Remove from queue"
                            className="w-7 h-7 flex items-center justify-center font-pixel text-[11px] font-bold cursor-pointer"
                            style={{
                              backgroundColor: '#D97B48',
                              color: '#FFF6EA',
                              border: '2px solid #36180A',
                            }}
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Coming Up From Current Album / Crate */}
              {upcomingContextTracks.length > 0 && (
                <div className="space-y-2 pt-2" style={{ borderTop: '2px solid #C99866' }}>
                  <h3 className="font-pixel text-[11px] font-bold uppercase text-[#5C2A11]">
                    Next From Current Crate ({upcomingContextTracks.length})
                  </h3>
                  <div className="space-y-2">
                    {upcomingContextTracks.slice(0, 12).map((track) =>
                      renderVinylRecordRow(track, contextQueue)
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'originals' ? (
            /* Bitdepth Originals Tab */
            <>
              <div className="grid grid-cols-2 gap-2.5">
                {lofiPlaylists.map((crate) => {
                  const active = crate.id === selectedOriginalsPlaylist?.id;
                  return (
                    <button
                      key={crate.id}
                      type="button"
                      onClick={() => setSelectedOriginalsId(crate.id)}
                      className="text-left p-3 cursor-pointer transition-colors"
                      style={
                        active
                          ? {
                              backgroundColor: '#F7C072',
                              color: '#2A1308',
                              border: '3px solid #36180A',
                              boxShadow:
                                'inset 0 2px 0 0 #FFD79A, inset 0 -2px 0 0 #C87F2D, 0 3px 0 0 rgba(54,24,10,0.35)',
                            }
                          : {
                              backgroundColor: '#F3D2AB',
                              color: '#36180A',
                              border: '3px solid #5C2A11',
                              boxShadow: 'inset 0 2px 0 0 #FFEBD0, inset 0 -2px 0 0 #D8A772',
                            }
                      }
                    >
                      <p className="font-pixel text-[11px] font-bold uppercase truncate">
                        {crate.name}
                      </p>
                      <p className="text-xs font-medium text-[#5C2A11] mt-1 truncate">
                        {crate.trackCount} original records
                      </p>
                    </button>
                  );
                })}
              </div>

              {selectedOriginalsPlaylist && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#5C2A11]">
                      {selectedOriginalsPlaylist.description}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onAddTracksToQueue(
                          selectedOriginalsPlaylist.tracks ?? [],
                          selectedOriginalsPlaylist.name
                        )
                      }
                      className="px-2.5 py-1 font-pixel text-[9px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer active:translate-y-0.5"
                      style={{
                        backgroundColor: '#F3D2AB',
                        color: '#36180A',
                        border: '2px solid #36180A',
                      }}
                    >
                      + Queue Crate
                    </button>
                  </div>
                  <div className="space-y-2">
                    {(selectedOriginalsPlaylist.tracks ?? []).map((track) =>
                      renderVinylRecordRow(track, selectedOriginalsPlaylist.tracks ?? [])
                    )}
                  </div>
                </div>
              )}
            </>
          ) : !spotifyStatus?.connected ? (
            renderConnectCards()
          ) : activeTab === 'search' ? (
            /* Full Spotify Search Tab */
            <div className="space-y-4">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                <div
                  className="relative flex-1 flex items-center px-2.5"
                  style={{
                    backgroundColor: '#FFF2E0',
                    border: '3px solid #36180A',
                    boxShadow: 'inset 0 2px 0 0 #E5C49E',
                  }}
                >
                  <PixelSearchGlyph />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search any song, artist, or album on Spotify…"
                    aria-label="Search Spotify songs"
                    className="w-full pl-2.5 pr-1 py-2 bg-transparent text-sm font-medium text-[#2A1308] placeholder:text-[#8E5B37] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searchLoading || !searchQuery.trim()}
                  className="px-4 py-2.5 font-pixel text-[11px] font-bold uppercase whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer active:translate-y-0.5"
                  style={{
                    backgroundColor: '#F3B25B',
                    color: '#2A1308',
                    border: '3px solid #36180A',
                    boxShadow:
                      'inset 0 2px 0 0 #FFD79A, inset 0 -2px 0 0 #C87F2D, 0 2px 0 0 rgba(54,24,10,0.35)',
                  }}
                >
                  {searchLoading ? 'Digging…' : 'Search'}
                </button>
              </form>

              {searchError && <p className="text-xs font-bold text-[#A6341E]">{searchError}</p>}

              {searchLoading ? (
                <p className="font-pixel text-[11px] text-[#5C2A11] py-8 text-center uppercase">
                  Digging through Spotify catalog…
                </p>
              ) : searchResults.length > 0 ? (
                <div className="space-y-2">
                  {searchResults.map((track) => renderVinylRecordRow(track, searchResults))}
                </div>
              ) : hasSearched ? (
                <p className="text-xs font-medium text-[#5C2A11] py-6 text-center">
                  No matching tracks found. Try another song title or artist.
                </p>
              ) : (
                <div
                  className="p-6 text-center space-y-2"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '3px solid #5C2A11',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <p className="font-pixel text-xs font-bold uppercase text-[#2A1308]">
                    Search Spotify as Vinyl
                  </p>
                  <p className="text-xs text-[#5C2A11]">
                    Type any track, artist, or album above to spin or queue pixelated album-cover
                    vinyl discs.
                  </p>
                </div>
              )}
            </div>
          ) : activeTab === 'liked' ? (
            /* Liked Songs Crate */
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PixelHeartGlyph />
                  <h3 className="font-pixel text-xs font-bold uppercase text-[#2A1308]">
                    Your Liked Songs
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setLikedTracks(null)}
                  className="px-2.5 py-1 font-pixel text-[9px] font-bold uppercase cursor-pointer active:translate-y-0.5"
                  style={{
                    backgroundColor: '#F3D2AB',
                    color: '#36180A',
                    border: '2px solid #36180A',
                  }}
                >
                  Refresh
                </button>
              </div>

              {likedLoading ? (
                <p className="font-pixel text-[11px] text-[#5C2A11] py-8 text-center uppercase">
                  Loading your Liked Songs…
                </p>
              ) : likedError ? (
                <div
                  className="p-4 space-y-2.5"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '3px solid #36180A',
                  }}
                >
                  <p className="text-xs font-bold text-[#A6341E] leading-relaxed">{likedError}</p>
                  <button
                    type="button"
                    onClick={onConnectSpotify}
                    className="px-3.5 py-1.5 font-pixel text-[10px] font-bold uppercase cursor-pointer"
                    style={{
                      backgroundColor: '#6CC48E',
                      color: '#2A1308',
                      border: '2px solid #36180A',
                    }}
                  >
                    Reconnect Spotify
                  </button>
                </div>
              ) : likedTracks && likedTracks.length > 0 ? (
                <div className="space-y-2">
                  {likedTracks.map((track) => renderVinylRecordRow(track, likedTracks))}
                </div>
              ) : (
                <p className="text-xs font-medium text-[#5C2A11] py-8 text-center">
                  No Liked Songs found in your Spotify library yet.
                </p>
              )}
            </div>
          ) : (
            /* Spotify Playlists Crate */
            <div className="space-y-4">
              {selectedPlaylist ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedPlaylist(null)}
                      className="px-3 py-1.5 pixel-chip-btn font-pixel text-[10px] font-bold uppercase cursor-pointer shrink-0"
                    >
                      ← All Playlists
                    </button>
                    <p className="font-pixel text-[11px] font-bold text-[#2A1308] truncate">
                      {selectedPlaylist.name}
                    </p>
                    {filteredPlaylistTracks.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onAddTracksToQueue(filteredPlaylistTracks, selectedPlaylist.name)
                        }
                        className="px-2.5 py-1 font-pixel text-[9px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer"
                        style={{
                          backgroundColor: '#F3D2AB',
                          color: '#36180A',
                          border: '2px solid #36180A',
                        }}
                      >
                        + Queue All
                      </button>
                    )}
                  </div>

                  {selectedPlaylistTracks.length > 4 && (
                    <input
                      type="text"
                      value={playlistFilter}
                      onChange={(e) => setPlaylistFilter(e.target.value)}
                      placeholder="Filter songs in this crate…"
                      aria-label="Filter playlist tracks"
                      className="w-full px-3 py-2 text-xs font-medium text-[#2A1308] placeholder:text-[#8E5B37] focus:outline-none"
                      style={{
                        backgroundColor: '#FFF2E0',
                        border: '3px solid #36180A',
                        boxShadow: 'inset 0 2px 0 0 #E5C49E',
                      }}
                    />
                  )}

                  {loadingPlaylistId === selectedPlaylist.id ? (
                    <p className="font-pixel text-[11px] text-[#5C2A11] py-8 text-center uppercase">
                      Pulling vinyl records from playlist…
                    </p>
                  ) : playlistError ? (
                    <div
                      className="p-4 space-y-2"
                      style={{
                        backgroundColor: '#F3D2AB',
                        border: '3px solid #36180A',
                      }}
                    >
                      <p className="text-xs font-bold text-[#A6341E] leading-relaxed">
                        {playlistError}
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('search')}
                        className="font-pixel text-[10px] font-bold uppercase text-[#36180A] underline cursor-pointer"
                      >
                        Search Spotify catalog instead
                      </button>
                    </div>
                  ) : filteredPlaylistTracks.length === 0 ? (
                    <p className="text-xs font-medium text-[#5C2A11] py-8 text-center">
                      No tracks found in this playlist.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {filteredPlaylistTracks.map((track) =>
                        renderVinylRecordRow(track, filteredPlaylistTracks)
                      )}
                    </div>
                  )}
                </>
              ) : spotifyLoading ? (
                <p className="font-pixel text-[11px] text-[#5C2A11] py-8 text-center uppercase">
                  Loading your Spotify playlists…
                </p>
              ) : spotifyPlaylists.length === 0 ? (
                <p className="text-xs font-medium text-[#5C2A11] py-8 text-center">
                  No playlists found in this Spotify account yet. Use the Search tab to spin any
                  song on Spotify.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {spotifyPlaylists.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => void handleOpenSpotifyPlaylist(pl)}
                      className="flex items-center gap-3 p-2.5 text-left cursor-pointer active:translate-y-0.5 transition-colors hover:bg-[#FFE9CE]"
                      style={{
                        backgroundColor: '#F3D2AB',
                        border: '3px solid #36180A',
                        boxShadow:
                          'inset 0 2px 0 0 #FFEBD0, inset 0 -2px 0 0 #D8A772, 0 3px 0 0 rgba(54,24,10,0.28)',
                      }}
                    >
                      {pl.coverUrl ? (
                        <div
                          className="w-12 h-12 shrink-0 overflow-hidden bg-[#2A1810]"
                          style={{ border: '2px solid #36180A' }}
                        >
                          <PixelAlbumCover
                            src={pl.coverUrl}
                            alt={pl.name}
                            resolution={38}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div
                          className="w-12 h-12 flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: '#7C3C18',
                            border: '2px solid #36180A',
                          }}
                        >
                          <PixelRecordGlyph size={24} />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-[#2A1308] truncate">{pl.name}</p>
                        <p className="font-pixel text-[9px] font-bold uppercase text-[#5C2A11] mt-0.5">
                          {pl.trackCount > 0 ? `${pl.trackCount} records` : 'Open crate'}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
