import type { LocationId, TimeOfDay, TrackItem } from '../types/bitdepth';
import { PixelAlbumCover } from './PixelAlbumCover';

export type TurntablePlacementPhase = 'idle' | 'lifting' | 'dropping' | 'needle';

interface PlatterGeometry {
  /** Center X in 16:9 stage percentage coordinates */
  cx: number;
  /** Center Y in 16:9 stage percentage coordinates */
  cy: number;
  /** Width of the vinyl disc ellipse in stage percentage */
  w: number;
  /** Vertical foreshortening ratio (h_px / w_px) for true 3/4 isometric perspective */
  squashY: number;
  /** Slight tilt in degrees to match the cabinet angle */
  tiltDeg: number;
  /** Tonearm pivot position relative to platter box (percentage) */
  armPivotX: number;
  armPivotY: number;
  /** Tonearm angles (degrees): resting off-platter vs dropped onto spinning groove */
  armRestDeg: number;
  armPlayDeg: number;
  /** Tonearm length as percentage of platter width */
  armLengthPct: number;
}

/**
 * Pixel-measured platter ellipses & tonearm pivots matched to each scene's 16:9 artwork.
 */
const SCENE_PLATTER: Record<LocationId, PlatterGeometry> = {
  cityscape: {
    cx: 13.45,
    cy: 78.2,
    w: 10.6,
    squashY: 0.56,
    tiltDeg: -2,
    armPivotX: 82,
    armPivotY: 16,
    armRestDeg: -14,
    armPlayDeg: 14,
    armLengthPct: 48,
  },
  hilltop: {
    cx: 33.25,
    cy: 74.35,
    w: 5.55,
    squashY: 0.61,
    tiltDeg: -2,
    armPivotX: 90,
    armPivotY: 14,
    armRestDeg: -16,
    armPlayDeg: 13,
    armLengthPct: 50,
  },
  'coffee-shop': {
    cx: 87.65,
    cy: 75.3,
    w: 8.85,
    squashY: 0.54,
    tiltDeg: 1.5,
    armPivotX: 96,
    armPivotY: 42,
    armRestDeg: 44,
    armPlayDeg: 70,
    armLengthPct: 50,
  },
  'record-store': {
    cx: 83.9,
    cy: 62.55,
    w: 10.45,
    squashY: 0.55,
    tiltDeg: 2.5,
    armPivotX: 102,
    armPivotY: 66,
    armRestDeg: 72,
    armPlayDeg: 98,
    armLengthPct: 52,
  },
};

export interface TurntableRecordVisual {
  title: string;
  coverUrl: string | null;
  sleeveColor: string;
  labelAccent: string;
}

interface SceneTurntableOverlayProps {
  locationId: LocationId;
  activeTrack: TrackItem | null;
  pendingRecord?: TurntableRecordVisual | null;
  isPlaying: boolean;
  placementPhase: TurntablePlacementPhase;
  timeOfDay: TimeOfDay;
}

/**
 * Perspective-matched 16-bit spinning vinyl LP + animated tonearm overlaid directly onto
 * the physical record player in each of the 4 Bitdepth rooms.
 */
export function SceneTurntableOverlay({
  locationId,
  activeTrack,
  pendingRecord = null,
  isPlaying,
  placementPhase,
  timeOfDay,
}: SceneTurntableOverlayProps) {
  const geom = SCENE_PLATTER[locationId];

  const visual: TurntableRecordVisual =
    pendingRecord && placementPhase !== 'idle'
      ? pendingRecord
      : activeTrack
        ? {
            title: activeTrack.title,
            coverUrl: activeTrack.coverUrl,
            sleeveColor: activeTrack.sleeveColor,
            labelAccent: activeTrack.labelAccent,
          }
        : {
            title: 'Bitdepth Vinyl',
            coverUrl: null,
            sleeveColor: '#C96D4B',
            labelAccent: '#F3B25B',
          };

  const isDropping = placementPhase === 'dropping';
  const isLifting = placementPhase === 'lifting';
  const isNeedleDropping = placementPhase === 'needle';

  // Spin whenever music is playing (or during needle touchdown), pause cleanly when paused or swapping discs
  const shouldSpin = (isPlaying || isNeedleDropping) && !isLifting && !isDropping;
  const armOnRecord = (isPlaying || isNeedleDropping) && !isLifting && !isDropping;

  // Height in stage % (stage is 16:9, so a square of width `w%` has height `w * 16 / 9 %`)
  const squareHeightPct = geom.w * (16 / 9);
  const ambientDim = timeOfDay === 'midnight' ? 0.88 : timeOfDay === 'sunset' ? 0.94 : 1;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-[16]"
      style={{
        left: `${geom.cx}%`,
        top: `${geom.cy}%`,
        width: `${geom.w}%`,
        height: `${squareHeightPct}%`,
        transform: `translate(-50%, -50%) rotate(${geom.tiltDeg}deg)`,
        filter: `brightness(${ambientDim})`,
      }}
    >
      {/* Foreshortened 3/4 isometric platter plane */}
      <div
        className="relative w-full h-full flex items-center justify-center"
        style={{
          transform: `scaleY(${geom.squashY})`,
        }}
      >
        {/* Subtle platter recess rim beneath the LP (visible briefly while swapping records) */}
        <div
          className="absolute inset-[4%] rounded-full"
          style={{
            background:
              'radial-gradient(circle, #2A2430 0%, #191520 72%, #0E0B12 100%)',
            boxShadow: 'inset 0 0 0 2px rgba(255, 224, 178, 0.14)',
          }}
        />

        {/* Animated Vinyl Record Disc (drops straight down onto the spindle during placement, then spins!) */}
        <div
          className={`relative w-full h-full transition-all duration-350 ease-out ${
            isDropping ? 'animate-record-drop-on-platter' : ''
          }`}
          style={{
            opacity: isLifting ? 0.25 : 1,
            transform: isLifting ? 'translateY(-48%) scale(0.92)' : undefined,
          }}
        >
          {/* Rotating 16-bit Vinyl Disc + Pixel Grooves + Current Album Center Label */}
          <div
            className={`relative w-full h-full rounded-full flex items-center justify-center overflow-hidden ${
              shouldSpin ? 'animate-turntable-spin' : 'animate-turntable-paused'
            }`}
            style={{
              background:
                'radial-gradient(circle, #18131E 0%, #18131E 30%, #262030 33%, #14101A 38%, #211B2B 48%, #120E18 56%, #282134 68%, #15111C 78%, #2B2436 88%, #0E0B13 100%)',
              boxShadow:
                'inset 0 0 0 2px rgba(10, 7, 14, 0.92), 0 3px 6px rgba(0, 0, 0, 0.55)',
            }}
          >
            {/* Asymmetric 16-bit spinning groove shimmer streaks so rotation is unmistakable */}
            <div
              className="absolute inset-0 rounded-full"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(255, 232, 196, 0.22) 0deg 26deg, transparent 26deg 155deg, rgba(255, 226, 182, 0.16) 155deg 188deg, transparent 188deg 310deg, rgba(255, 238, 210, 0.1) 310deg 332deg, transparent 332deg 360deg)',
              }}
            />

            {/* Crisp rotating pixel groove marker pips */}
            <span
              className="absolute top-[11%] left-[48%] w-[9%] h-[4%] bg-[#F6D5A6]/45"
              style={{ imageRendering: 'pixelated' }}
            />
            <span
              className="absolute bottom-[13%] right-[36%] w-[7%] h-[4%] bg-[#E8B882]/35"
              style={{ imageRendering: 'pixelated' }}
            />

            {/* Current Record Center Label (Actual Pixelated Cover Art OR Bitdepth Originals Label) */}
            <div
              className="relative w-[36%] h-[36%] rounded-full overflow-hidden flex items-center justify-center"
              style={{
                backgroundColor: visual.sleeveColor,
                border: '2px solid #140F1A',
                boxShadow: `inset 0 0 0 2px ${visual.labelAccent}`,
              }}
            >
              {visual.coverUrl ? (
                <PixelAlbumCover
                  src={visual.coverUrl}
                  alt=""
                  resolution={20}
                  className="w-full h-full object-cover"
                />
              ) : (
                <>
                  {/* Distinct 2-tone 16-bit record label with rotating stripe & accent dot */}
                  <div
                    className="absolute top-0 left-0 right-0 h-[44%]"
                    style={{ backgroundColor: visual.labelAccent }}
                  />
                  <div
                    className="absolute bottom-[18%] left-[18%] right-[18%] h-[14%]"
                    style={{ backgroundColor: '#FFF3DF', opacity: 0.85 }}
                  />
                  <div
                    className="absolute top-[14%] right-[22%] w-[18%] h-[18%]"
                    style={{ backgroundColor: '#36180A', opacity: 0.65 }}
                  />
                </>
              )}
            </div>
          </div>

          {/* Static warm top-left specular sheen across the vinyl (doesn't rotate, adds realistic depth) */}
          <div
            className="pointer-events-none absolute inset-[2%] rounded-full"
            style={{
              background:
                'linear-gradient(135deg, rgba(255, 238, 206, 0.18) 0%, rgba(255, 238, 206, 0.04) 28%, transparent 52%, rgba(0, 0, 0, 0.24) 100%)',
            }}
          />

          {/* Static Brass Center Spindle Pin */}
          <div
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[9%] h-[9%] rounded-full"
            style={{
              backgroundColor: '#F7D28B',
              border: '1.5px solid #2A1308',
              boxShadow: 'inset 0 1px 0 0 #FFF7E0',
            }}
          />
        </div>

        {/* Crisp 16-bit golden landing ring sparkle right as the dropped vinyl hits the platter */}
        {isNeedleDropping && (
          <div
            className="pointer-events-none absolute -inset-[6%] rounded-full animate-ping"
            style={{
              border: '2px solid rgba(247, 192, 114, 0.72)',
              animationDuration: '680ms',
              animationIterationCount: 1,
            }}
          />
        )}
      </div>

      {/* Animated 16-Bit Pixel Tonearm (swings cleanly off platter when swapping, drops onto grooves to spin!) */}
      <div
        className="pointer-events-none absolute origin-top transition-transform duration-300 ease-out"
        style={{
          left: `${geom.armPivotX}%`,
          top: `${geom.armPivotY}%`,
          width: '10%',
          height: `${geom.armLengthPct}%`,
          transform: `translate(-50%, 0) rotate(${armOnRecord ? geom.armPlayDeg : geom.armRestDeg}deg)`,
        }}
      >
        {/* Tonearm pivot post */}
        <div
          className="w-[95%] aspect-square mx-auto"
          style={{
            backgroundColor: '#D6C4A8',
            border: '1.5px solid #2A1207',
            boxShadow: 'inset 0 1px 0 0 #FFF6E6',
          }}
        />
        {/* Metallic tonearm wand */}
        <div
          className="w-[34%] h-[76%] mx-auto -mt-[8%]"
          style={{
            backgroundColor: '#EBDCC4',
            borderLeft: '1px solid #2A1207',
            borderRight: '1px solid #2A1207',
          }}
        />
        {/* Cartridge headshell + tiny glowing stylus indicator */}
        <div
          className="w-[74%] h-[24%] mx-auto -mt-[4%] flex items-end justify-center"
          style={{
            backgroundColor: '#36180A',
            border: '1px solid #F3B25B',
          }}
        >
          {armOnRecord && (
            <span className="block w-[45%] h-[40%] bg-[#FFE39A]" />
          )}
        </div>
      </div>
    </div>
  );
}
