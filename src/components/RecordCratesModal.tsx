import { useCallback, useEffect, useState } from 'react';
import type { WheelEvent } from 'react';
import { soundscapeEngine } from '../audio/soundscapeEngine';
import type {
  CrateGenreId,
  SpotifyCrateAlbum,
  TrackItem,
} from '../types/bitdepth';
import { PixelAlbumCover } from './PixelAlbumCover';
import { PixelCloseGlyph, PixelHeartGlyph, PixelResetGlyph } from './PixelUi';

interface RecordCratesModalProps {
  open: boolean;
  digSession: number;
  onClose: () => void;
  spotifyConnected: boolean;
  onConnectSpotify: () => void;
  onLoadGenreCrate: (genre: CrateGenreId, seed: number) => Promise<SpotifyCrateAlbum[]>;
  onLoadAlbumTracks: (albumId: string) => Promise<TrackItem[]>;
  onSelectRecord: (
    album: SpotifyCrateAlbum,
    preloadedTracks?: TrackItem[],
    startTrackIndex?: number
  ) => void;
  onAddTrackToQueue?: (track: TrackItem) => void;
  onAddAlbumToQueue?: (tracks: TrackItem[], albumTitle: string) => void;
  onSaveAlbumToCrate?: (album: SpotifyCrateAlbum) => void;
  savedAlbumIds?: Set<string>;
  likedTrackIds?: Record<string, boolean>;
  onToggleLikeTrack?: (track: TrackItem) => void;
  onCheckLikedTracks?: (trackIds: string[]) => void;
}

interface GenreCrateMeta {
  id: CrateGenreId;
  label: string;
  tagline: string;
  woodMain: string;
  woodHi: string;
  woodDark: string;
  tagAccent: string;
  sleeves: [string, string, string, string, string];
}

const GENRE_CRATES: GenreCrateMeta[] = [
  {
    id: 'jazz',
    label: 'Jazz',
    tagline: 'Blue notes & late brass',
    woodMain: '#9B5628',
    woodHi: '#C4773D',
    woodDark: '#6A3514',
    tagAccent: '#3D6D9E',
    sleeves: ['#2C4D75', '#D99B43', '#496B52', '#A8483B', '#E3C996'],
  },
  {
    id: 'rnb',
    label: 'R&B',
    tagline: 'Velvet grooves & soul',
    woodMain: '#8D4927',
    woodHi: '#B86A3B',
    woodDark: '#5E2B14',
    tagAccent: '#8C3F6E',
    sleeves: ['#6E355E', '#D8825C', '#394675', '#B9546B', '#F0C78B'],
  },
  {
    id: 'rap',
    label: 'Rap',
    tagline: 'Dusty breaks & bars',
    woodMain: '#945126',
    woodHi: '#BE733B',
    woodDark: '#633012',
    tagAccent: '#B8422C',
    sleeves: ['#B63E2E', '#E3A947', '#3E4759', '#5A784B', '#DFC6A4'],
  },
  {
    id: 'pop',
    label: 'Pop',
    tagline: 'Bright hooks & synth',
    woodMain: '#A15C2D',
    woodHi: '#CC8044',
    woodDark: '#6E3916',
    tagAccent: '#C95A82',
    sleeves: ['#D9688E', '#5FA8C9', '#F0C35B', '#7B67B0', '#EE8B5E'],
  },
  {
    id: 'country',
    label: 'Country',
    tagline: 'Pinewood & steel string',
    woodMain: '#A65F2C',
    woodHi: '#CF8545',
    woodDark: '#703B16',
    tagAccent: '#A6632E',
    sleeves: ['#A64431', '#486F94', '#D9A757', '#6B7E4E', '#DFB684'],
  },
  {
    id: 'indie',
    label: 'Indie',
    tagline: 'Tape hiss & jangle',
    woodMain: '#8F522A',
    woodHi: '#B8723E',
    woodDark: '#5E3114',
    tagAccent: '#558768',
    sleeves: ['#558569', '#D6A149', '#7B6894', '#C46854', '#799FB8'],
  },
  {
    id: 'rock',
    label: 'Rock',
    tagline: 'Tube amps & overdrive',
    woodMain: '#874623',
    woodHi: '#B16538',
    woodDark: '#572811',
    tagAccent: '#9E372A',
    sleeves: ['#9E332B', '#4A4E5E', '#D98E3D', '#355D75', '#E0CEB2'],
  },
  {
    id: 'metal',
    label: 'Metal',
    tagline: 'Heavy iron pressings',
    woodMain: '#743D22',
    woodHi: '#9C5936',
    woodDark: '#47210E',
    tagAccent: '#4C5266',
    sleeves: ['#343847', '#8F2929', '#646B7D', '#52345E', '#C49A49'],
  },
];

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Top-down looking-into-a-crate 16-bit wooden bin artwork for the 8 genre selector crates.
 */
function PixelTopDownCrateThumb({ meta }: { meta: GenreCrateMeta }) {
  const [s0, s1, s2, s3, s4] = meta.sleeves;
  return (
    <svg
      viewBox="0 0 96 80"
      shapeRendering="crispEdges"
      className="w-full h-auto block pixel-art overflow-visible"
      aria-hidden="true"
    >
      {/* Outer dark-cocoa top-down crate outline */}
      <rect x="4" y="4" width="88" height="72" fill="#2A1207" />

      {/* Top wooden crate wall */}
      <rect x="6" y="6" width="84" height="7" fill={meta.woodMain} />
      <rect x="6" y="6" width="84" height="2" fill={meta.woodHi} />
      <rect x="6" y="11" width="84" height="2" fill={meta.woodDark} />

      {/* Left & right wooden side walls */}
      <rect x="6" y="6" width="8" height="68" fill={meta.woodMain} />
      <rect x="6" y="6" width="2" height="68" fill={meta.woodHi} />
      <rect x="12" y="13" width="2" height="44" fill={meta.woodDark} />

      <rect x="82" y="6" width="8" height="68" fill={meta.woodMain} />
      <rect x="88" y="6" width="2" height="68" fill={meta.woodDark} />
      <rect x="82" y="13" width="2" height="44" fill={meta.woodDark} />

      {/* Recessed dark crate interior well */}
      <rect x="14" y="13" width="68" height="44" fill="#231008" />

      {/* Stacked top-down LP vinyl spines packed front-to-back inside the crate */}
      <g>
        {/* Back genre divider tab */}
        <rect x="54" y="10" width="24" height="6" fill="#2A1207" />
        <rect x="55" y="11" width="22" height="4" fill="#FDE2C4" />
        <rect x="56" y="11" width="20" height="2" fill={meta.tagAccent} />

        {/* Vinyl #1 (backmost) */}
        <rect x="16" y="16" width="64" height="5" fill="#1C0E08" />
        <rect x="17" y="17" width="62" height="2" fill="#FFF3DC" />
        <rect x="17" y="19" width="62" height="2" fill={s0} />

        {/* Vinyl #2 */}
        <rect x="16" y="22" width="64" height="5" fill="#1C0E08" />
        <rect x="17" y="23" width="62" height="2" fill="#F3DFC2" />
        <rect x="17" y="25" width="62" height="2" fill={s1} />

        {/* Vinyl #3 (black disc edge peeking) */}
        <rect x="16" y="28" width="64" height="6" fill="#1C0E08" />
        <rect x="28" y="27" width="38" height="2" fill="#1B1624" />
        <rect x="17" y="29" width="62" height="2" fill="#FFF3DC" />
        <rect x="17" y="31" width="62" height="3" fill={s2} />

        {/* Vinyl #4 */}
        <rect x="16" y="35" width="64" height="5" fill="#1C0E08" />
        <rect x="17" y="36" width="62" height="2" fill="#F3DFC2" />
        <rect x="17" y="38" width="62" height="2" fill={s3} />

        {/* Vinyl #5 (front sleeve face tilted back inside crate) */}
        <rect x="16" y="41" width="64" height="15" fill="#1C0E08" />
        <rect x="17" y="42" width="62" height="2" fill="#FFF3DC" />
        <rect x="17" y="44" width="62" height="11" fill={s4} />
        <rect x="22" y="47" width="28" height="2" fill="#2A1308" opacity="0.32" />
        <rect x="22" y="51" width="18" height="2" fill="#FFF5E6" opacity="0.72" />
      </g>

      {/* Front wooden lip + brass corner nails */}
      <rect x="6" y="55" width="84" height="19" fill={meta.woodMain} />
      <rect x="6" y="55" width="84" height="2" fill={meta.woodHi} />
      <rect x="6" y="71" width="84" height="3" fill={meta.woodDark} />

      <rect x="9" y="9" width="2" height="2" fill="#F6C878" />
      <rect x="85" y="9" width="2" height="2" fill="#F6C878" />
      <rect x="9" y="68" width="2" height="2" fill="#F6C878" />
      <rect x="85" y="68" width="2" height="2" fill="#F6C878" />

      {/* Stapled cream genre label card on front lip */}
      <rect x="18" y="57" width="60" height="15" fill="#36180A" />
      <rect x="20" y="59" width="56" height="11" fill="#FDE2C4" />
      <rect x="20" y="59" width="56" height="2" fill={meta.tagAccent} />
      <rect x="22" y="63" width="2" height="2" fill="#7C3C18" />
      <rect x="72" y="63" width="2" height="2" fill="#7C3C18" />
    </svg>
  );
}

/**
 * Tiny 16-bit pointing hand glyph for fingering through the vinyl stack.
 */
function PixelHandGlyph() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      <rect x="4" y="1" width="3" height="5" fill="#36180A" />
      <rect x="5" y="2" width="1" height="4" fill="#F5C69A" />
      <rect x="2" y="5" width="8" height="5" fill="#36180A" />
      <rect x="3" y="6" width="6" height="3" fill="#F5C69A" />
      <rect x="4" y="9" width="4" height="2" fill="#36180A" />
      <rect x="5" y="9" width="2" height="1" fill="#DFAA7B" />
    </svg>
  );
}

export function RecordCratesModal({
  open,
  digSession,
  onClose,
  spotifyConnected,
  onConnectSpotify,
  onLoadGenreCrate,
  onLoadAlbumTracks,
  onSelectRecord,
  onAddTrackToQueue,
  onAddAlbumToQueue,
  onSaveAlbumToCrate,
  savedAlbumIds,
  likedTrackIds,
  onToggleLikeTrack,
  onCheckLikedTracks,
}: RecordCratesModalProps) {
  const [selectedGenre, setSelectedGenre] = useState<CrateGenreId | null>(null);
  const [crateCache, setCrateCache] = useState<Partial<Record<CrateGenreId, SpotifyCrateAlbum[]>>>(
    {}
  );
  const [loadingGenre, setLoadingGenre] = useState<CrateGenreId | null>(null);
  const [crateError, setCrateError] = useState<string | null>(null);
  const [reshuffleCount, setReshuffleCount] = useState(0);

  // Crate digging interaction states (click & one-by-one flipping only — zero hover behavior):
  // - fingerIndex: which vinyl in the 10-record stack is currently open under your fingers (0 = frontmost)
  // - clickedAlbum: the vinyl the user clicked on to inspect its tracklist & select
  const [fingerIndex, setFingerIndex] = useState(0);
  const [clickedAlbum, setClickedAlbum] = useState<SpotifyCrateAlbum | null>(null);

  const [trackCache, setTrackCache] = useState<Record<string, TrackItem[]>>({});
  const [loadingTracks, setLoadingTracks] = useState(false);
  const [tracksError, setTracksError] = useState<string | null>(null);

  // Every time the user clicks "Dig Vinyl Crates" in the Record Store,
  // digSession increments and clears cached crates so all 8 crates stock brand-new random albums.
  useEffect(() => {
    setSelectedGenre(null);
    setCrateCache({});
    setFingerIndex(0);
    setClickedAlbum(null);
    setTrackCache({});
    setCrateError(null);
    setTracksError(null);
    setLoadingGenre(null);
    setLoadingTracks(false);
  }, [digSession]);

  const currentAlbums = selectedGenre ? crateCache[selectedGenre] ?? [] : [];

  const stepFinger = useCallback(
    (delta: number) => {
      if (currentAlbums.length === 0) return;
      setFingerIndex((prev) => {
        const next = Math.max(0, Math.min(currentAlbums.length - 1, prev + delta));
        if (next !== prev) {
          soundscapeEngine.playCrateFlipSfx();
        }
        return next;
      });
    },
    [currentAlbums.length]
  );

  // Keyboard support: Escape steps back or closes, Up/Down/Left/Right fingers through vinyls
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (clickedAlbum) {
          setClickedAlbum(null);
        } else if (selectedGenre) {
          setSelectedGenre(null);
          setCrateError(null);
        } else {
          onClose();
        }
      } else if (selectedGenre && currentAlbums.length > 0) {
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
          e.preventDefault();
          stepFinger(1);
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
          e.preventDefault();
          stepFinger(-1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, selectedGenre, clickedAlbum, currentAlbums.length, stepFinger, onClose]);

  const fetchGenreAlbums = useCallback(
    async (genre: CrateGenreId, seedNonce: number) => {
      setLoadingGenre(genre);
      setCrateError(null);
      setFingerIndex(0);
      setClickedAlbum(null);
      setTracksError(null);
      try {
        const albums = await onLoadGenreCrate(genre, seedNonce);
        setCrateCache((prev) => ({ ...prev, [genre]: albums }));
        if (albums.length === 0) {
          setCrateError('No albums came back for this crate. Try digging 10 new records!');
        }
      } catch (err) {
        setCrateError(
          err instanceof Error ? err.message : 'Could not pull albums from Spotify right now.'
        );
      } finally {
        setLoadingGenre(null);
      }
    },
    [onLoadGenreCrate]
  );

  // Load real Spotify tracklist when user clicks on a vinyl
  useEffect(() => {
    if (!open || !clickedAlbum) return;
    const albumId = clickedAlbum.id;
    if (trackCache[albumId]) {
      setTracksError(null);
      return;
    }

    let cancelled = false;
    setLoadingTracks(true);
    setTracksError(null);

    onLoadAlbumTracks(albumId)
      .then((tracks) => {
        if (cancelled) return;
        setTrackCache((prev) => ({ ...prev, [albumId]: tracks }));
        if (spotifyConnected && onCheckLikedTracks) {
          onCheckLikedTracks(tracks.filter((t) => t.source === 'spotify').map((t) => t.id));
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setTracksError(
          err instanceof Error ? err.message : 'Could not read the sleeve tracklist.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingTracks(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, clickedAlbum, trackCache, onLoadAlbumTracks, spotifyConnected, onCheckLikedTracks]);

  const handleOpenCrate = (genre: CrateGenreId) => {
    soundscapeEngine.playLampClickSfx();
    setSelectedGenre(genre);
    setFingerIndex(0);
    setClickedAlbum(null);
    setCrateError(null);
    const existing = crateCache[genre];
    if (!existing || existing.length === 0) {
      void fetchGenreAlbums(genre, digSession * 100 + reshuffleCount);
    }
  };

  const handleShuffleCurrentCrate = () => {
    if (!selectedGenre || loadingGenre) return;
    soundscapeEngine.playLampClickSfx();
    const nextCount = reshuffleCount + 1;
    setReshuffleCount(nextCount);
    void fetchGenreAlbums(selectedGenre, digSession * 100 + nextCount);
  };

  const handleCrateWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (currentAlbums.length === 0) return;
    if (Math.abs(e.deltaY) < 6) return;
    e.preventDefault();
    stepFinger(e.deltaY > 0 ? 1 : -1);
  };

  if (!open) return null;

  const activeCrateMeta = selectedGenre
    ? GENRE_CRATES.find((g) => g.id === selectedGenre) ?? null
    : null;
  const activeTracks = clickedAlbum ? trackCache[clickedAlbum.id] ?? [] : [];
  const activeFingerAlbum = currentAlbums[fingerIndex] ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Record Store Vinyl Crates"
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-[#0F0916]/82 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[1160px] max-h-[94vh] flex flex-col pixel-panel pt-7 pb-4 px-4 sm:px-6 select-none"
      >
        {/* Perched 16-bit Header Tab */}
        <div className="absolute -top-5 left-1/2 -translate-x-1/2 px-6 py-1.5 pixel-header-tab font-pixel text-xs sm:text-sm font-bold tracking-[0.14em] uppercase whitespace-nowrap">
          {activeCrateMeta ? `${activeCrateMeta.label} Crate` : 'Record Store Crates'}
        </div>

        {/* Stepped Pixel Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close record crates"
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

        {/* VIEW 1: Looking Down at the 8 Large Wooden Genre Crates */}
        {!selectedGenre ? (
          <div className="flex flex-col min-h-0 flex-1 overflow-y-auto pr-0.5">
            <p className="font-pixel text-xs text-[#5C2A11] tracking-wide uppercase mb-3">
              Choose a wooden crate to flip through 10 fresh human-made albums from Spotify
            </p>

            {/* Wooden Shop Floor Bin Frame */}
            <div
              className="p-3.5 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-5"
              style={{
                backgroundColor: '#4E2510',
                border: '4px solid #36180A',
                boxShadow: 'inset 0 5px 0 0 #371809, inset 0 -4px 0 0 #6B361A',
              }}
            >
              {GENRE_CRATES.map((meta) => (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => handleOpenCrate(meta.id)}
                  className="relative flex flex-col items-center p-2.5 pb-3 cursor-pointer active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F7C072]"
                  style={{
                    backgroundColor: '#3B1A0A',
                    border: '3px solid #240D04',
                    boxShadow: 'inset 0 2px 0 0 #5C2C14, 0 4px 0 0 rgba(18, 7, 3, 0.5)',
                  }}
                >
                  <div className="relative w-full">
                    <PixelTopDownCrateThumb meta={meta} />
                    <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[13%] font-pixel text-xs font-bold tracking-wider uppercase text-[#36180A] whitespace-nowrap">
                      {meta.label}
                    </span>
                  </div>
                  <span className="mt-2 font-pixel text-[9px] sm:text-[10px] tracking-wide uppercase text-[#F5CFA2] text-center leading-tight">
                    {meta.tagline}
                  </span>
                </button>
              ))}
            </div>

            <div
              className="mt-3.5 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: '#F3D2AB',
                border: '2px solid #5C2A11',
                boxShadow: 'inset 0 2px 0 0 #E0B27F',
              }}
            >
              <span className="font-pixel text-[10px] text-[#5C2A11] uppercase">
                Fresh real albums are restocked every time you dig in the store
              </span>
              {!spotifyConnected && (
                <button
                  type="button"
                  onClick={onConnectSpotify}
                  className="px-3 py-1 font-pixel text-[10px] font-bold uppercase cursor-pointer transition-transform active:translate-y-0.5"
                  style={{
                    backgroundColor: '#6CC48E',
                    color: '#2A1308',
                    border: '2px solid #36180A',
                    boxShadow: 'inset 0 2px 0 0 #9AE5B6, inset 0 -2px 0 0 #459666',
                  }}
                >
                  Connect Spotify to Play
                </button>
              )}
            </div>
          </div>
        ) : (
          /* VIEW 2: Enlarged Top-Down Open Wooden Vinyl Crate + Click-to-View Tracklist Panel */
          <div className="flex flex-col min-h-0 flex-1">
            {/* Top Crate Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    soundscapeEngine.playLampClickSfx();
                    setSelectedGenre(null);
                    setClickedAlbum(null);
                    setCrateError(null);
                  }}
                  className="px-3.5 py-1.5 pixel-chip-btn font-pixel text-[11px] font-bold uppercase cursor-pointer"
                >
                  ← All Crates
                </button>

                <span
                  className="px-3 py-1 font-pixel text-[11px] font-bold uppercase text-[#FFF6EA]"
                  style={{
                    backgroundColor: activeCrateMeta?.tagAccent || '#7C3C18',
                    border: '2px solid #36180A',
                  }}
                >
                  {activeCrateMeta?.label} · {currentAlbums.length || 10} Vinyls
                </span>
              </div>

              <button
                type="button"
                disabled={loadingGenre !== null}
                onClick={handleShuffleCurrentCrate}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-pixel text-[11px] font-bold uppercase cursor-pointer disabled:opacity-50 transition-transform active:translate-y-0.5"
                style={{
                  backgroundColor: '#7C3C18',
                  color: '#FFF6EA',
                  border: '2px solid #36180A',
                  boxShadow: 'inset 0 2px 0 0 #A65828, inset 0 -2px 0 0 #52230C',
                }}
              >
                <PixelResetGlyph />
                <span>Dig 10 New</span>
              </button>
            </div>

            {/* Main Split: Large Top-Down Wooden Crate (7 cols) | Tracklist & Record Selection (5 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
              {/* LEFT: Enlarged Looking-Down Wooden Vinyl Crate */}
              <div className="lg:col-span-7 flex flex-col justify-between min-h-[510px]">
                {loadingGenre ? (
                  <div
                    className="w-full flex-1 min-h-[470px] flex flex-col items-center justify-center gap-3 p-6"
                    style={{
                      backgroundColor: '#4E2510',
                      border: '4px solid #36180A',
                      boxShadow: 'inset 0 6px 0 0 #371809, inset 0 -4px 0 0 #6B361A',
                    }}
                  >
                    <svg
                      width="60"
                      height="60"
                      viewBox="0 0 16 16"
                      shapeRendering="crispEdges"
                      className="pixel-art animate-vinyl-spin"
                      aria-hidden="true"
                    >
                      <rect x="4" y="1" width="8" height="14" fill="#1C1724" />
                      <rect x="2" y="2" width="12" height="12" fill="#1C1724" />
                      <rect x="1" y="4" width="14" height="8" fill="#1C1724" />
                      <rect x="3" y="4" width="1" height="4" fill="#3B324A" />
                      <rect x="12" y="8" width="1" height="4" fill="#3B324A" />
                      <rect x="6" y="6" width="4" height="4" fill="#F3B25B" />
                      <rect x="7" y="7" width="2" height="2" fill="#36180A" />
                    </svg>
                    <p className="font-pixel text-xs text-[#FDE2C4] uppercase tracking-wider text-center">
                      Stocking the {activeCrateMeta?.label} crate…
                    </p>
                  </div>
                ) : crateError ? (
                  <div
                    className="w-full flex-1 min-h-[440px] flex flex-col items-center justify-center gap-3 text-center px-6"
                    style={{
                      backgroundColor: '#4E2510',
                      border: '4px solid #36180A',
                    }}
                  >
                    <p className="font-pixel text-xs text-[#FFD79A]">{crateError}</p>
                    <button
                      type="button"
                      onClick={handleShuffleCurrentCrate}
                      className="px-4 py-2 pixel-chip-btn font-pixel text-xs font-bold uppercase cursor-pointer"
                    >
                      Try Again
                    </button>
                  </div>
                ) : (
                  <div className="w-full flex flex-col flex-1">
                    {/* Active Fingered Record Nameplate right above the crate */}
                    <div
                      className="mb-2.5 px-3.5 py-2 flex items-center justify-between gap-2 min-h-[48px]"
                      style={{
                        backgroundColor: '#F3D2AB',
                        border: '3px solid #36180A',
                        boxShadow: 'inset 0 2px 0 0 rgba(255,246,232,0.75)',
                      }}
                    >
                      {activeFingerAlbum ? (
                        <>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="px-2 py-0.5 font-pixel text-[10px] font-bold shrink-0"
                              style={{
                                backgroundColor: '#36180A',
                                color: '#FDE2C4',
                              }}
                            >
                              #{String(fingerIndex + 1).padStart(2, '0')}
                            </span>
                            <div className="min-w-0">
                              <p className="font-pixel text-xs font-bold text-[#2A1308] truncate">
                                {activeFingerAlbum.title}
                              </p>
                              <p className="text-xs font-semibold text-[#5C2A11] truncate">
                                {activeFingerAlbum.artist}
                                {activeFingerAlbum.releaseYear
                                  ? ` · ${activeFingerAlbum.releaseYear}`
                                  : ''}
                              </p>
                            </div>
                          </div>
                          <span className="font-pixel text-[9px] font-bold uppercase text-[#5C2A11] shrink-0 hidden sm:inline">
                            Click Sleeve for Tracklist
                          </span>
                        </>
                      ) : (
                        <span className="font-pixel text-[11px] text-[#5C2A11] uppercase">
                          Flip through the vinyls one at a time
                        </span>
                      )}
                    </div>

                    {/* LARGE TOP-DOWN 16-BIT WOODEN CRATE BOX */}
                    <div
                      onWheel={handleCrateWheel}
                      className="relative w-full flex-1 min-h-[430px] sm:min-h-[470px] flex flex-col overflow-hidden"
                      style={{
                        backgroundColor: activeCrateMeta?.woodMain || '#8E4E24',
                        border: '4px solid #2A1207',
                        boxShadow:
                          'inset 0 3px 0 0 rgba(255, 210, 155, 0.35), inset 0 -4px 0 0 rgba(36, 14, 5, 0.55)',
                      }}
                    >
                      {/* Top wooden rim + brass rivets */}
                      <div
                        className="relative h-6 shrink-0 flex items-center justify-between px-3"
                        style={{
                          backgroundColor: activeCrateMeta?.woodHi || '#B8723E',
                          borderBottom: '3px solid #2A1207',
                        }}
                      >
                        <span className="w-2.5 h-2.5 bg-[#F6C878] border border-[#36180A]" />
                        <span className="font-pixel text-[9px] font-bold tracking-[0.18em] uppercase text-[#36180A]">
                          Scroll or Use Arrows to Flip · Click Vinyl to View Tracklist
                        </span>
                        <span className="w-2.5 h-2.5 bg-[#F6C878] border border-[#36180A]" />
                      </div>

                      {/* Middle Row: Left Wooden Wall | Deep Recessed Crate Well | Right Wooden Wall */}
                      <div className="relative flex-1 flex min-h-[360px] sm:min-h-[396px]">
                        {/* Left Wood Rail */}
                        <div
                          aria-hidden="true"
                          className="w-5 sm:w-6 shrink-0"
                          style={{
                            backgroundColor: activeCrateMeta?.woodMain || '#8E4E24',
                            borderRight: '3px solid #2A1207',
                            boxShadow: 'inset 2px 0 0 0 rgba(255,212,162,0.28)',
                          }}
                        />

                        {/* Recessed Dark Wooden Crate Well */}
                        <div
                          className="relative flex-1 overflow-hidden"
                          style={{
                            background:
                              'linear-gradient(180deg, #1C0C05 0%, #2C150B 48%, #1E0D06 100%)',
                            boxShadow:
                              'inset 0 12px 18px rgba(10,4,2,0.78), inset 12px 0 16px rgba(10,4,2,0.52), inset -12px 0 16px rgba(10,4,2,0.52)',
                          }}
                        >
                          {/* Subtle inner wooden slat texture */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-0 h-20 opacity-25"
                            style={{
                              backgroundImage:
                                'repeating-linear-gradient(180deg, transparent, transparent 14px, #0F0602 14px, #0F0602 16px)',
                            }}
                          />

                          {/* 10 Large Stacked 16/32-Bit Pixelated Vinyl LP Sleeves */}
                          {currentAlbums.map((album, idx) => {
                            const isFlippedForward = idx < fingerIndex;
                            const isFingerActive = idx === fingerIndex;
                            const isClicked = clickedAlbum?.id === album.id;

                            // Natural physical depth: idx=0 is frontmost (z=20), idx=9 is backmost (z=11)
                            const zIndex = 20 - idx;

                            let topPx: number;
                            let widthPct: number;
                            let transformStr: string;

                            if (!isFlippedForward) {
                              // Upright stack behind (and including) the active record under your fingers
                              const distBehind = idx - fingerIndex; // 0 = active front upright record
                              topPx = 104 - distBehind * 10;
                              widthPct = Math.max(72, 86 - distBehind * 1.4);
                              const liftY = isClicked && isFingerActive ? -10 : 0;
                              transformStr = `translateX(-50%) translateY(${liftY}px)`;
                            } else {
                              // Flipped-forward records leaning neatly against the front wooden crate wall
                              const distInFront = fingerIndex - idx;
                              topPx = 322 + (distInFront - 1) * 7;
                              widthPct = Math.min(90, 86 + distInFront * 0.4);
                              transformStr = 'translateX(-50%) perspective(460px) rotateX(24deg)';
                            }

                            const showDiscPeek = isClicked && isFingerActive;

                            return (
                              <button
                                key={album.id}
                                type="button"
                                onClick={() => {
                                  soundscapeEngine.playLampClickSfx();
                                  setFingerIndex(idx);
                                  setClickedAlbum(album);
                                }}
                                aria-label={`Inspect ${album.title} by ${album.artist}`}
                                style={{
                                  top: `${topPx}px`,
                                  width: `${widthPct}%`,
                                  maxWidth: '330px',
                                  zIndex,
                                  transform: transformStr,
                                }}
                                className="absolute left-1/2 cursor-pointer transition-[top,transform,width] duration-150 ease-out focus:outline-none"
                              >
                                {/* Peeking 16-Bit Black Vinyl Disc when this record is selected/clicked */}
                                <div
                                  aria-hidden="true"
                                  className="pointer-events-none mx-auto transition-all duration-150"
                                  style={{
                                    width: '74%',
                                    height: showDiscPeek ? '18px' : '0px',
                                    overflow: 'hidden',
                                  }}
                                >
                                  <div
                                    className="w-full h-28 mx-auto"
                                    style={{
                                      borderRadius: '9999px',
                                      background:
                                        'radial-gradient(circle, #F3B25B 0%, #F3B25B 20%, #1B1624 22%, #2B2238 45%, #16111F 66%, #2C2338 80%, #15101D 100%)',
                                      border: '2px solid #0C0912',
                                    }}
                                  />
                                </div>

                                {/* Large Square Cardboard LP Sleeve with 16/32-Bit Pixelated Album Art */}
                                <div
                                  className="relative w-full aspect-square overflow-hidden"
                                  style={{
                                    backgroundColor: '#2A1810',
                                    border: isClicked
                                      ? '3px solid #FFF2DC'
                                      : isFingerActive
                                        ? '3px solid #F7C072'
                                        : '2px solid #1C0D06',
                                    boxShadow: isFingerActive
                                      ? '0 -2px 0 0 rgba(255, 240, 214, 0.55), 0 10px 16px rgba(8, 3, 1, 0.72)'
                                      : '0 -2px 0 0 rgba(255, 240, 214, 0.42), 0 6px 10px rgba(8, 3, 1, 0.65)',
                                  }}
                                >
                                  {/* Crisp 16-bit cardboard top spine edge */}
                                  <div
                                    aria-hidden="true"
                                    className="h-[5px] w-full"
                                    style={{
                                      backgroundColor: isFingerActive ? '#FFF3DC' : '#E6CFAF',
                                      borderBottom: '1px solid #36180A',
                                    }}
                                  />

                                  {/* 16/32-Bit Pixelated Album Cover Art */}
                                  <div className="relative w-full h-full">
                                    <PixelAlbumCover
                                      src={album.coverUrl}
                                      alt={`${album.title} by ${album.artist}`}
                                      resolution={54}
                                      className="w-full h-full object-cover"
                                      style={{
                                        filter:
                                          !isFingerActive && !isClicked
                                            ? 'brightness(0.82)'
                                            : undefined,
                                      }}
                                    />

                                    {/* Sleeve index badge */}
                                    <span
                                      className="absolute top-1.5 left-1.5 px-1.5 py-0.5 font-pixel text-[9px] font-bold leading-none"
                                      style={{
                                        backgroundColor: 'rgba(34, 14, 6, 0.88)',
                                        color: '#FDE2C4',
                                        border: '1px solid #5C2A11',
                                      }}
                                    >
                                      #{String(idx + 1).padStart(2, '0')}
                                    </span>

                                    {/* Bottom title plate on the currently visible upright record */}
                                    {isFingerActive && (
                                      <div
                                        className="absolute inset-x-0 bottom-0 px-2.5 py-1.5 text-left"
                                        style={{
                                          background:
                                            'linear-gradient(180deg, rgba(24,10,4,0) 0%, rgba(24,10,4,0.88) 42%, rgba(24,10,4,0.96) 100%)',
                                        }}
                                      >
                                        <p className="font-pixel text-[11px] font-bold text-[#FFF3DC] truncate">
                                          {album.title}
                                        </p>
                                        <p className="text-xs text-[#F5CFA2] truncate">
                                          {album.artist}
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {/* Right Wood Rail */}
                        <div
                          aria-hidden="true"
                          className="w-5 sm:w-6 shrink-0"
                          style={{
                            backgroundColor: activeCrateMeta?.woodMain || '#8E4E24',
                            borderLeft: '3px solid #2A1207',
                            boxShadow: 'inset -2px 0 0 0 rgba(36,14,5,0.45)',
                          }}
                        />
                      </div>

                      {/* Front Wooden Crate Wall Lip with Stapled Genre Plate */}
                      <div
                        className="relative z-30 h-12 shrink-0 px-3.5 flex items-center justify-between"
                        style={{
                          backgroundColor: activeCrateMeta?.woodMain || '#8E4E24',
                          borderTop: '3px solid #2A1207',
                          boxShadow:
                            'inset 0 2px 0 0 rgba(255, 212, 160, 0.35), inset 0 -3px 0 0 rgba(36, 14, 5, 0.5)',
                        }}
                      >
                        <span className="w-2.5 h-2.5 bg-[#F6C878] border border-[#36180A]" />
                        <div
                          className="px-5 py-1 font-pixel text-xs font-bold tracking-[0.16em] uppercase"
                          style={{
                            backgroundColor: '#FDE2C4',
                            color: '#2A1308',
                            border: '2px solid #36180A',
                            boxShadow: `inset 0 3px 0 0 ${activeCrateMeta?.tagAccent || '#7C3C18'}`,
                          }}
                        >
                          {activeCrateMeta?.label} BIN
                        </div>
                        <span className="w-2.5 h-2.5 bg-[#F6C878] border border-[#36180A]" />
                      </div>
                    </div>

                    {/* Tactile Finger-Through Controls right beneath the crate */}
                    <div
                      className="mt-2.5 px-3 py-2 flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: '#F3D2AB',
                        border: '3px solid #5C2A11',
                        boxShadow: 'inset 0 2px 0 0 #FFE6C7',
                      }}
                    >
                      <button
                        type="button"
                        disabled={fingerIndex <= 0}
                        onClick={() => stepFinger(-1)}
                        className="px-3 py-1.5 pixel-chip-btn font-pixel text-[11px] font-bold uppercase cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        ◀ Prev Vinyl
                      </button>

                      <div className="flex items-center gap-2">
                        <PixelHandGlyph />
                        <span className="font-pixel text-[11px] font-bold text-[#36180A] uppercase">
                          Vinyl {String(fingerIndex + 1).padStart(2, '0')} /{' '}
                          {String(currentAlbums.length || 10).padStart(2, '0')}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={fingerIndex >= currentAlbums.length - 1}
                        onClick={() => stepFinger(1)}
                        className="px-3 py-1.5 pixel-chip-btn font-pixel text-[11px] font-bold uppercase cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Next Vinyl ▶
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT: Clicked Vinyl Tracklist & Select Record Panel */}
              <div
                className="lg:col-span-5 flex flex-col min-h-[380px] lg:min-h-0 p-3.5 overflow-hidden"
                style={{
                  backgroundColor: '#F3D2AB',
                  border: '3px solid #5C2A11',
                  boxShadow: 'inset 0 2px 0 0 #FFE6C7, inset 0 -2px 0 0 #D8A772',
                }}
              >
                {clickedAlbum ? (
                  <>
                    {/* Pulled-Out Pixelated Vinyl Sleeve Header */}
                    <div className="flex gap-3.5 items-start pb-3 border-b-2 border-[#C7935E]">
                      <div className="relative w-28 h-28 shrink-0 pr-4">
                        <div
                          aria-hidden="true"
                          className="absolute top-1/2 -translate-y-1/2 right-0 w-20 h-20 animate-vinyl-spin"
                          style={{
                            borderRadius: '9999px',
                            background:
                              'radial-gradient(circle, #36180A 0%, #36180A 9%, #F3B25B 10%, #F3B25B 28%, #1C1624 30%, #2C2338 55%, #17121F 100%)',
                            border: '2px solid #140E1A',
                          }}
                        />
                        <div
                          className="relative w-24 h-24 overflow-hidden bg-[#2A1810]"
                          style={{ border: '3px solid #36180A' }}
                        >
                          <PixelAlbumCover
                            src={clickedAlbum.coverUrl}
                            alt={clickedAlbum.title}
                            resolution={54}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <span
                          className="inline-block px-2 py-0.5 font-pixel text-[9px] font-bold uppercase text-[#FFF6EA] mb-1"
                          style={{
                            backgroundColor: activeCrateMeta?.tagAccent || '#7C3C18',
                            border: '1px solid #36180A',
                          }}
                        >
                          {activeCrateMeta?.label} LP
                        </span>
                        <h3 className="font-pixel text-sm font-bold text-[#2A1308] leading-snug line-clamp-2">
                          {clickedAlbum.title}
                        </h3>
                        <p className="text-xs font-semibold text-[#6B3515] truncate mt-1">
                          {clickedAlbum.artist}
                        </p>
                        <p className="font-pixel text-[10px] text-[#7C3C18] uppercase mt-1">
                          {clickedAlbum.releaseYear ? `${clickedAlbum.releaseYear} · ` : ''}
                          {activeTracks.length || clickedAlbum.totalTracks} Tracks
                        </p>
                      </div>
                    </div>

                    {/* Album Tracklist */}
                    <div className="flex-1 min-h-[180px] max-h-[310px] lg:max-h-none overflow-y-auto my-3 pr-1">
                      <p className="font-pixel text-[10px] font-bold uppercase tracking-wider text-[#7C3C18] mb-2">
                        Tracklist
                      </p>

                      {loadingTracks ? (
                        <p className="font-pixel text-[11px] text-[#6B3515] py-4">
                          Reading sleeve liner notes…
                        </p>
                      ) : tracksError ? (
                        <p className="text-xs text-[#8E2D1E] py-2">{tracksError}</p>
                      ) : activeTracks.length === 0 ? (
                        <p className="text-xs text-[#6B3515] py-2">
                          No playable tracks listed for this pressing.
                        </p>
                      ) : (
                        <ol className="space-y-1.5">
                          {activeTracks.map((trk, idx) => (
                            <li key={trk.id} className="flex items-stretch gap-1.5">
                              <button
                                type="button"
                                onClick={() => onSelectRecord(clickedAlbum, activeTracks, idx)}
                                title={`Select album starting at "${trk.title}"`}
                                className="flex-1 min-w-0 px-2.5 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer active:translate-y-0.5"
                                style={{
                                  backgroundColor:
                                    idx % 2 === 0
                                      ? 'rgba(255, 244, 228, 0.65)'
                                      : 'rgba(226, 180, 131, 0.38)',
                                  border: '1px solid rgba(92, 42, 17, 0.3)',
                                }}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span className="font-pixel text-[10px] text-[#7C3C18] w-5 shrink-0">
                                    {String(idx + 1).padStart(2, '0')}
                                  </span>
                                  <span className="text-xs font-medium text-[#2A1308] truncate">
                                    {trk.title}
                                  </span>
                                </span>
                                <span className="font-pixel text-[10px] text-[#6B3515] shrink-0">
                                  {formatDuration(trk.durationMs)}
                                </span>
                              </button>
                              {onToggleLikeTrack && (
                                <button
                                  type="button"
                                  onClick={() => onToggleLikeTrack(trk)}
                                  title={
                                    likedTrackIds?.[trk.id]
                                      ? `Remove "${trk.title}" from Liked Songs`
                                      : `Like "${trk.title}"`
                                  }
                                  aria-label={
                                    likedTrackIds?.[trk.id]
                                      ? `Unlike ${trk.title}`
                                      : `Like ${trk.title}`
                                  }
                                  aria-pressed={Boolean(likedTrackIds?.[trk.id])}
                                  className="px-1.5 flex items-center justify-center shrink-0 cursor-pointer active:translate-y-0.5"
                                  style={{
                                    backgroundColor: likedTrackIds?.[trk.id]
                                      ? '#F7C072'
                                      : '#FDE2C4',
                                    border: '2px solid #5C2A11',
                                  }}
                                >
                                  <PixelHeartGlyph
                                    filled={Boolean(likedTrackIds?.[trk.id])}
                                    size={13}
                                  />
                                </button>
                              )}
                              {onAddTrackToQueue && (
                                <button
                                  type="button"
                                  onClick={() => onAddTrackToQueue(trk)}
                                  title={`Add "${trk.title}" to queue`}
                                  aria-label={`Add ${trk.title} to queue`}
                                  className="px-2 font-pixel text-[9px] font-bold uppercase shrink-0 cursor-pointer active:translate-y-0.5"
                                  style={{
                                    backgroundColor: '#FDE2C4',
                                    color: '#36180A',
                                    border: '2px solid #5C2A11',
                                  }}
                                >
                                  +Q
                                </button>
                              )}
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>

                    {/* Spotify Hint if not yet connected */}
                    {!spotifyConnected && (
                      <div
                        className="mb-2.5 px-2.5 py-1.5 flex items-center justify-between gap-2"
                        style={{
                          backgroundColor: '#FDE8C8',
                          border: '2px solid #8E4A1E',
                        }}
                      >
                        <span className="font-pixel text-[9px] text-[#5C2A11] leading-snug">
                          Connect Spotify to play full songs
                        </span>
                        <button
                          type="button"
                          onClick={onConnectSpotify}
                          className="px-2.5 py-1 font-pixel text-[9px] font-bold uppercase shrink-0 cursor-pointer"
                          style={{
                            backgroundColor: '#6CC48E',
                            color: '#2A1308',
                            border: '2px solid #36180A',
                          }}
                        >
                          Connect
                        </button>
                      </div>
                    )}

                    {/* Primary Select Record Button + Save to Crate + Secondary Queue Album Button */}
                    <div className="flex flex-wrap items-stretch gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectRecord(clickedAlbum, activeTracks, 0)}
                        className="flex-1 min-w-[150px] py-3 px-3 font-pixel text-xs font-bold uppercase tracking-wide cursor-pointer transition-transform active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#36180A]"
                        style={{
                          backgroundColor: '#F3B25B',
                          color: '#2A1308',
                          border: '3px solid #36180A',
                          boxShadow:
                            'inset 0 2px 0 0 #FFD79A, inset 0 -3px 0 0 #C87F2D, 0 3px 0 0 rgba(36, 14, 5, 0.45)',
                        }}
                      >
                        Select Record &amp; Play
                      </button>
                      {onSaveAlbumToCrate && (
                        <button
                          type="button"
                          onClick={() => {
                            soundscapeEngine.playLampClickSfx();
                            onSaveAlbumToCrate(clickedAlbum);
                          }}
                          title={
                            savedAlbumIds?.has(clickedAlbum.id)
                              ? `"${clickedAlbum.title}" is saved in your crate`
                              : `Add "${clickedAlbum.title}" to your Saved Crate & Spotify library`
                          }
                          className="px-3 py-3 font-pixel text-[10px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer transition-transform active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#36180A]"
                          style={{
                            backgroundColor: savedAlbumIds?.has(clickedAlbum.id)
                              ? '#6CC48E'
                              : '#E88B63',
                            color: '#2A1308',
                            border: '3px solid #36180A',
                            boxShadow: savedAlbumIds?.has(clickedAlbum.id)
                              ? 'inset 0 2px 0 0 #9AE5B6, inset 0 -3px 0 0 #459666, 0 3px 0 0 rgba(36, 14, 5, 0.45)'
                              : 'inset 0 2px 0 0 #FFB494, inset 0 -3px 0 0 #B55632, 0 3px 0 0 rgba(36, 14, 5, 0.45)',
                          }}
                        >
                          {savedAlbumIds?.has(clickedAlbum.id) ? '♥ In Crate' : '+ Save Crate'}
                        </button>
                      )}
                      {onAddAlbumToQueue && activeTracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onAddAlbumToQueue(activeTracks, clickedAlbum.title)}
                          title={`Add all ${activeTracks.length} tracks from "${clickedAlbum.title}" to queue`}
                          className="px-3 py-3 font-pixel text-[10px] font-bold uppercase whitespace-nowrap shrink-0 cursor-pointer transition-transform active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#36180A]"
                          style={{
                            backgroundColor: '#FDE2C4',
                            color: '#36180A',
                            border: '3px solid #36180A',
                            boxShadow:
                              'inset 0 2px 0 0 #FFF2E0, inset 0 -3px 0 0 #E2B483, 0 3px 0 0 rgba(36, 14, 5, 0.45)',
                          }}
                        >
                          + Queue LP
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  /* Empty Felt Record Mat Prompt before clicking a vinyl */
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-5 py-10 gap-4">
                    <svg
                      width="64"
                      height="64"
                      viewBox="0 0 16 16"
                      shapeRendering="crispEdges"
                      className="pixel-art opacity-85"
                      aria-hidden="true"
                    >
                      <rect x="4" y="1" width="8" height="14" fill="#2A1814" />
                      <rect x="2" y="2" width="12" height="12" fill="#2A1814" />
                      <rect x="1" y="4" width="14" height="8" fill="#2A1814" />
                      <rect x="3" y="4" width="1" height="4" fill="#4D3834" />
                      <rect x="12" y="8" width="1" height="4" fill="#4D3834" />
                      <rect x="6" y="6" width="4" height="4" fill="#F3B25B" />
                      <rect x="7" y="7" width="2" height="2" fill="#36180A" />
                    </svg>
                    <div>
                      <p className="font-pixel text-xs font-bold text-[#36180A] uppercase">
                        Click a Vinyl to Inspect
                      </p>
                      <p className="text-xs text-[#6B3515] mt-2 leading-relaxed">
                        Flip through the crate one record at a time using the arrows or scroll
                        wheel, then click any vinyl sleeve to inspect its tracklist and bring it to
                        the turntable.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
