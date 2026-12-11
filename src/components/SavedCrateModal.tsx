import { useEffect } from 'react';
import { soundscapeEngine } from '../audio/soundscapeEngine';
import type {
  SavedCrateAlbum,
  SpotifyCrateAlbum,
  TrackItem,
} from '../types/bitdepth';
import { PixelAlbumCover } from './PixelAlbumCover';
import { PixelCloseGlyph, PixelResetGlyph } from './PixelUi';

interface SavedCrateModalProps {
  open: boolean;
  onClose: () => void;
  activeTrack: TrackItem | null;
  carriedAlbum: SpotifyCrateAlbum | null;
  savedAlbums: SavedCrateAlbum[];
  loadingSpotifyAlbums: boolean;
  savingToCrate: boolean;
  needsSpotifyReconnect: boolean;
  spotifyConnected: boolean;
  cratePlaylistExists: boolean;
  onConnectSpotify: () => void;
  onRefreshSpotifyAlbums: () => void;
  onSaveCurrentToCrate: () => void;
  onSpinSavedAlbum: (item: SavedCrateAlbum) => void;
  onRemoveSavedAlbum: (item: SavedCrateAlbum) => void;
}

function PixelHeartGlyph({ filled = true }: { filled?: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 11 10"
      shapeRendering="crispEdges"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      <rect x="2" y="1" width="2" height="1" fill="#36180A" />
      <rect x="7" y="1" width="2" height="1" fill="#36180A" />
      <rect x="1" y="2" width="4" height="1" fill="#36180A" />
      <rect x="6" y="2" width="4" height="1" fill="#36180A" />
      <rect x="1" y="3" width="9" height="2" fill="#36180A" />
      <rect x="2" y="5" width="7" height="1" fill="#36180A" />
      <rect x="3" y="6" width="5" height="1" fill="#36180A" />
      <rect x="4" y="7" width="3" height="1" fill="#36180A" />
      <rect x="5" y="8" width="1" height="1" fill="#36180A" />
      <rect x="2" y="2" width="2" height="2" fill={filled ? '#E05A47' : '#FDE2C4'} />
      <rect x="7" y="2" width="2" height="2" fill={filled ? '#E05A47' : '#FDE2C4'} />
      <rect x="2" y="3" width="7" height="2" fill={filled ? '#E05A47' : '#FDE2C4'} />
      <rect x="3" y="5" width="5" height="1" fill={filled ? '#C94435' : '#E8C5A0'} />
      <rect x="4" y="6" width="3" height="1" fill={filled ? '#C94435' : '#E8C5A0'} />
      <rect x="5" y="7" width="1" height="1" fill={filled ? '#A83328' : '#D6AE84'} />
      {filled && <rect x="2" y="2" width="1" height="1" fill="#FFA696" />}
    </svg>
  );
}

function PixelCrateIcon() {
  return (
    <svg
      width="24"
      height="22"
      viewBox="0 0 16 14"
      shapeRendering="crispEdges"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      {/* Upright colorful vinyl sleeves */}
      <rect x="2" y="1" width="4" height="5" fill="#2A1207" />
      <rect x="3" y="2" width="2" height="4" fill="#5A9AD6" />
      <rect x="6" y="0" width="4" height="6" fill="#2A1207" />
      <rect x="7" y="1" width="2" height="5" fill="#E87D3E" />
      <rect x="10" y="1" width="4" height="5" fill="#2A1207" />
      <rect x="11" y="2" width="2" height="4" fill="#6CC48E" />
      {/* Slatted wooden crate body */}
      <rect x="1" y="5" width="14" height="9" fill="#2A1207" />
      <rect x="2" y="6" width="12" height="2" fill="#C4773D" />
      <rect x="2" y="9" width="12" height="2" fill="#9B5628" />
      <rect x="2" y="12" width="12" height="1" fill="#7C3C18" />
      <rect x="3" y="6" width="1" height="1" fill="#F6C878" />
      <rect x="12" y="6" width="1" height="1" fill="#F6C878" />
    </svg>
  );
}

export function SavedCrateModal({
  open,
  onClose,
  activeTrack,
  carriedAlbum,
  savedAlbums,
  loadingSpotifyAlbums,
  savingToCrate,
  needsSpotifyReconnect,
  spotifyConnected,
  cratePlaylistExists,
  onConnectSpotify,
  onRefreshSpotifyAlbums,
  onSaveCurrentToCrate,
  onSpinSavedAlbum,
  onRemoveSavedAlbum,
}: SavedCrateModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const candidateTitle = carriedAlbum
    ? carriedAlbum.title
    : activeTrack
      ? activeTrack.album || activeTrack.title
      : null;
  const candidateArtist = carriedAlbum
    ? carriedAlbum.artist
    : activeTrack
      ? activeTrack.artist
      : null;
  const candidateCover = carriedAlbum
    ? carriedAlbum.coverUrl
    : activeTrack?.coverUrl ?? null;
  const candidateAlbumId = carriedAlbum
    ? carriedAlbum.id
    : activeTrack?.source === 'spotify'
      ? activeTrack.albumId ?? null
      : null;
  const candidateTrackId = !carriedAlbum && activeTrack?.source === 'spotify' ? activeTrack.id : null;
  const candidateIsSpotify = Boolean(carriedAlbum || activeTrack?.source === 'spotify');

  const requireSpotifySync = candidateIsSpotify && spotifyConnected;
  const alreadySaved = Boolean(
    candidateTitle &&
      savedAlbums.some((item) => {
        if (requireSpotifySync && !item.savedToSpotify) return false;
        if (candidateAlbumId && item.albumId) return item.albumId === candidateAlbumId;
        if (candidateTrackId && item.trackId) return item.trackId === candidateTrackId;
        return (
          item.title.toLowerCase() === candidateTitle.toLowerCase() &&
          item.artist.toLowerCase() === (candidateArtist || '').toLowerCase()
        );
      })
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Saved Vinyl Crate"
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-[#0F0916]/82 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[920px] max-h-[92vh] flex flex-col pixel-panel pt-7 pb-4 px-4 sm:px-6 select-none"
      >
        {/* Perched 16-bit Header Tab */}
        <div className="absolute -top-5 left-1/2 -translate-x-1/2 px-6 py-1.5 pixel-header-tab font-pixel text-xs sm:text-sm font-bold tracking-[0.14em] uppercase whitespace-nowrap flex items-center gap-2">
          <PixelCrateIcon />
          <span>Bitdepth Vinyl Crate</span>
        </div>

        {/* Stepped Pixel Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close saved vinyl crate"
          className="absolute -top-4 -right-3 w-9 h-9 flex items-center justify-center cursor-pointer transition-transform active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
          style={{
            backgroundColor: '#D97B48',
            border: '3px solid #36180A',
            boxShadow:
              'inset 0 2px 0 0 #F5A375, inset 0 -2px 0 0 #9D4822, 0 3px 0 0 rgba(36,14,5,0.45)',
          }}
        >
          <PixelCloseGlyph />
        </button>

        {/* Top Spotlight: Add Currently Spinning or Carried Album directly to Crate + Spotify Library */}
        <div
          className="p-3.5 mb-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: '#F3D2AB',
            border: '3px solid #5C2A11',
            boxShadow: 'inset 0 2px 0 0 #FFE6C7, inset 0 -2px 0 0 #D8A772',
          }}
        >
          {candidateTitle ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="relative w-14 h-14 shrink-0 overflow-hidden bg-[#2A1810]"
                  style={{ border: '3px solid #36180A' }}
                >
                  {candidateCover ? (
                    <PixelAlbumCover
                      src={candidateCover}
                      alt={candidateTitle}
                      resolution={36}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center"
                      style={{
                        backgroundColor: activeTrack?.sleeveColor || '#8A4F2B',
                      }}
                    >
                      <div
                        className="w-7 h-7"
                        style={{
                          borderRadius: '9999px',
                          backgroundColor: '#1B1624',
                          border: `3px solid ${activeTrack?.labelAccent || '#F3B25B'}`,
                        }}
                      />
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <span className="font-pixel text-[9px] font-bold uppercase tracking-wider text-[#7C3C18] block">
                    {carriedAlbum ? 'Holding Record' : 'Now on Turntable'}
                  </span>
                  <p className="font-pixel text-xs sm:text-sm font-bold text-[#2A1308] truncate">
                    {candidateTitle}
                  </p>
                  <p className="text-xs font-semibold text-[#5C2A11] truncate">
                    {candidateArtist}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={savingToCrate || alreadySaved}
                  onClick={() => {
                    soundscapeEngine.playLampClickSfx();
                    onSaveCurrentToCrate();
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 font-pixel text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer disabled:cursor-default transition-transform active:translate-y-0.5"
                  style={{
                    backgroundColor: alreadySaved
                      ? '#6CC48E'
                      : candidateIsSpotify && spotifyConnected
                        ? '#6CC48E'
                        : '#F3B25B',
                    color: '#2A1308',
                    border: '3px solid #36180A',
                    boxShadow: alreadySaved
                      ? 'inset 0 2px 0 0 #9AE5B6, inset 0 -2px 0 0 #459666'
                      : 'inset 0 2px 0 0 rgba(255,255,255,0.45), inset 0 -2px 0 0 rgba(54,24,10,0.32), 0 3px 0 0 rgba(36,14,5,0.4)',
                  }}
                >
                  <PixelHeartGlyph filled />
                  <span>
                    {savingToCrate
                      ? 'Saving Full LP…'
                      : alreadySaved
                        ? 'In Bitdepth Crate ✓'
                        : candidateIsSpotify && spotifyConnected
                          ? 'Save Full Album to Crate'
                          : 'Add to Saved Crate'}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2.5">
                <PixelCrateIcon />
                <p className="font-pixel text-[10px] sm:text-xs text-[#5C2A11] leading-snug">
                  Spin any album or dig in the crates — saving creates a Spotify playlist called &ldquo;Bitdepth Vinyl Crate&rdquo; once and saves every track of each album into it.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Spotify Connection / Scope Reconnect Notice */}
        {(!spotifyConnected || needsSpotifyReconnect) && (
          <div
            className="mb-3 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: '#FDE8C8',
              border: '2px solid #8E4A1E',
            }}
          >
            <span className="font-pixel text-[10px] text-[#5C2A11]">
              {needsSpotifyReconnect
                ? 'Reconnect Spotify once to allow creating and saving full albums into "Bitdepth Vinyl Crate".'
                : 'Connect Spotify to automatically create "Bitdepth Vinyl Crate" and save full albums into it.'}
            </span>
            <button
              type="button"
              onClick={onConnectSpotify}
              className="px-3 py-1 font-pixel text-[10px] font-bold uppercase shrink-0 cursor-pointer active:translate-y-0.5"
              style={{
                backgroundColor: '#6CC48E',
                color: '#2A1308',
                border: '2px solid #36180A',
                boxShadow: 'inset 0 2px 0 0 #9AE5B6, inset 0 -2px 0 0 #459666',
              }}
            >
              {needsSpotifyReconnect ? 'Reconnect Spotify' : 'Connect Spotify'}
            </button>
          </div>
        )}

        {/* Wooden Tabletop Crate Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-pixel text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#5C2A11]">
              Saved Albums ({savedAlbums.length})
            </span>
            {spotifyConnected && (
              <span
                className="px-2 py-0.5 font-pixel text-[9px] font-bold uppercase"
                style={{
                  backgroundColor: cratePlaylistExists ? '#6CC48E' : '#F3D2AB',
                  color: '#2A1308',
                  border: '2px solid #36180A',
                }}
              >
                {cratePlaylistExists
                  ? 'Spotify: Bitdepth Vinyl Crate ✓'
                  : 'Creates "Bitdepth Vinyl Crate" on first save'}
              </span>
            )}
          </div>
          {spotifyConnected && (
            <button
              type="button"
              disabled={loadingSpotifyAlbums}
              onClick={() => {
                soundscapeEngine.playLampClickSfx();
                onRefreshSpotifyAlbums();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 pixel-chip-btn font-pixel text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
            >
              <PixelResetGlyph />
              <span>{loadingSpotifyAlbums ? 'Syncing…' : 'Sync Crate'}</span>
            </button>
          )}
        </div>

        {/* Recessed 16-Bit Wooden Crate Well */}
        <div
          className="flex-1 min-h-[260px] overflow-y-auto p-3.5 sm:p-4"
          style={{
            backgroundColor: '#4E2510',
            border: '4px solid #2A1207',
            boxShadow:
              'inset 0 6px 0 0 #371809, inset 0 -4px 0 0 #6B361A, inset 0 12px 20px rgba(10,4,2,0.55)',
          }}
        >
          {loadingSpotifyAlbums && savedAlbums.length === 0 ? (
            <div className="h-full min-h-[220px] flex flex-col items-center justify-center gap-3 text-center">
              <p className="font-pixel text-xs text-[#FDE2C4] uppercase tracking-wider">
                Loading your Spotify library crate…
              </p>
            </div>
          ) : savedAlbums.length === 0 ? (
            <div className="h-full min-h-[220px] flex flex-col items-center justify-center gap-3 text-center px-6">
              <PixelCrateIcon />
              <p className="font-pixel text-xs text-[#FDE2C4] uppercase">
                Your Counter Crate Is Empty
              </p>
              <p className="text-xs text-[#E8C59B] max-w-md leading-relaxed">
                Dig through the Record Store bins or spin a record on the turntable, then add albums you love here to keep them saved in your Spotify library.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {savedAlbums.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col p-2 transition-transform"
                  style={{
                    backgroundColor: '#3B1A0A',
                    border: '3px solid #240D04',
                    boxShadow: 'inset 0 2px 0 0 #5C2C14, 0 4px 0 0 rgba(18,7,3,0.45)',
                  }}
                >
                  {/* Cardboard Top Spine Edge */}
                  <div
                    aria-hidden="true"
                    className="h-[4px] w-full mb-0.5"
                    style={{
                      backgroundColor: '#E6CFAF',
                      borderBottom: '1px solid #2A1207',
                    }}
                  />

                  {/* Square 16-Bit Pixelated Album Cover */}
                  <button
                    type="button"
                    onClick={() => {
                      soundscapeEngine.playCrateFlipSfx();
                      onSpinSavedAlbum(item);
                    }}
                    title={`Spin "${item.title}" on the turntable`}
                    className="relative w-full aspect-square overflow-hidden bg-[#24120A] cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F7C072]"
                    style={{ border: '2px solid #1C0D06' }}
                  >
                    {item.coverUrl ? (
                      <PixelAlbumCover
                        src={item.coverUrl}
                        alt={`${item.title} by ${item.artist}`}
                        resolution={48}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-150"
                      />
                    ) : (
                      <div
                        className="w-full h-full flex items-center justify-center"
                        style={{ backgroundColor: item.sleeveColor || '#5C3926' }}
                      >
                        <div
                          className="w-12 h-12"
                          style={{
                            borderRadius: '9999px',
                            backgroundColor: '#1B1624',
                            border: `4px solid ${item.labelAccent || '#F3B25B'}`,
                          }}
                        />
                      </div>
                    )}

                    {/* Spotify Synced Badge */}
                    {item.savedToSpotify && (
                      <span
                        className="absolute top-1.5 right-1.5 px-1.5 py-0.5 font-pixel text-[8px] font-bold uppercase leading-none"
                        style={{
                          backgroundColor: '#6CC48E',
                          color: '#1E1108',
                          border: '1px solid #240D04',
                        }}
                      >
                        Spotify ✓
                      </span>
                    )}
                  </button>

                  {/* Album Title & Artist */}
                  <div className="mt-2 min-w-0 flex-1">
                    <p className="font-pixel text-[10px] font-bold text-[#FFF3DC] truncate">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-[#E6BE91] truncate mt-0.5">
                      {item.artist}
                    </p>
                  </div>

                  {/* Spin / Remove Actions */}
                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundscapeEngine.playCrateFlipSfx();
                        onSpinSavedAlbum(item);
                      }}
                      className="flex-1 py-1.5 font-pixel text-[9px] font-bold uppercase cursor-pointer active:translate-y-0.5"
                      style={{
                        backgroundColor: '#F3B25B',
                        color: '#2A1308',
                        border: '2px solid #240D04',
                        boxShadow: 'inset 0 2px 0 0 #FFD79A, inset 0 -2px 0 0 #C87F2D',
                      }}
                    >
                      ▶ Spin
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundscapeEngine.playLampClickSfx();
                        onRemoveSavedAlbum(item);
                      }}
                      title="Remove from crate"
                      aria-label={`Remove ${item.title} from crate`}
                      className="px-2 py-1.5 font-pixel text-[9px] font-bold uppercase cursor-pointer active:translate-y-0.5"
                      style={{
                        backgroundColor: '#7C3C18',
                        color: '#FDE2C4',
                        border: '2px solid #240D04',
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
