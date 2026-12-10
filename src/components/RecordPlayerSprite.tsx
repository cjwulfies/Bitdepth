import { useEffect, useRef, useState } from 'react';
import type { LocationId, TimeOfDay, TrackItem } from '../types/bitdepth';

import spriteCityDay from '../assets/images/sprite_turntable_cityscape_day_v2.png';
import spriteCitySunset from '../assets/images/sprite_turntable_cityscape_sunset_v2.png';
import spriteCityMidnight from '../assets/images/sprite_turntable_cityscape_midnight_v2.png';

import spriteHillDay from '../assets/images/sprite_turntable_hilltop_day_v3.png';
import spriteHillSunset from '../assets/images/sprite_turntable_hilltop_sunset_v3.png';
import spriteHillMidnight from '../assets/images/sprite_turntable_hilltop_midnight_v3.png';

import spriteCoffeeDay from '../assets/images/sprite_turntable_coffee_shop_day.png';
import spriteCoffeeSunset from '../assets/images/sprite_turntable_coffee_shop_sunset.png';
import spriteCoffeeMidnight from '../assets/images/sprite_turntable_coffee_shop_midnight.png';

import spriteStoreDay from '../assets/images/sprite_turntable_record_store_day_v3.png';
import spriteStoreSunset from '../assets/images/sprite_turntable_record_store_sunset_v3.png';
import spriteStoreMidnight from '../assets/images/sprite_turntable_record_store_midnight_v3.png';

export type TurntablePlacementPhase = 'idle' | 'lifting' | 'dropping' | 'needle';

export type TurntableAnimState = 'empty' | 'paused' | 'cuing' | 'playing' | 'parking';

export interface TurntableRecordVisual {
  title: string;
  coverUrl: string | null;
  sleeveColor: string;
  labelAccent: string;
}

type Pt = [number, number];
type Rgb = [number, number, number];

interface FullTurntableSpec {
  /** Exact 16:9 stage percentage bounding box (accounting for 1376x768 -> 16:9 object-cover crop) */
  left: number;
  top: number;
  width: number;
  height: number;
  /** Native 16-bit art-pixel canvas dimensions (sw/2 x sh/2 = 2px art pixel parity with room objects) */
  gridW: number;
  gridH: number;
  /** Extracted high-detail full cabinet + 3D dust-cover/suitcase sprite PNGs per time of day */
  cabinetSprites: Record<TimeOfDay, string>;
  /** Flat perspective platter center & radii inside the native 2px art-pixel grid */
  elCx: number;
  elCy: number;
  platterRx: number;
  platterRy: number;
  skirtPx: number;
  /** Tonearm gimbal turret, counterweight, side rest clip, and sweep coordinates */
  gimbal: Pt;
  counterweight: Pt;
  restClip: Pt;
  armTipRest: Pt;
  armTipPlay: Pt;
  armArcBend: Pt;
  /** Size scale for turret & headshell detail (smaller for distant hilltop suitcase) */
  detailScale: number;
  /** Directional lighting angle (radians) for vinyl sheen matching each scene's primary light */
  lightAngle: number;
  /** True when the extracted cabinet PNG already includes a genuine hand-painted bare platter & spindle */
  hasBarePlatterInSprite?: boolean;
}

/**
 * Exact 1376x768 -> 16:9 object-cover conversion helper.
 * At height 768, a 16:9 stage displays 768 * 16/9 = 1365.3333 px horizontally,
 * cropping 5.3333 px symmetrically from left and right edges.
 */
const STAGE_VIS_W = (768 * 16) / 9; // 1365.333333
const STAGE_CROP_X = (1376 - STAGE_VIS_W) / 2; // 5.333333

function boxToStageRect(bx0: number, by0: number, sw: number, sh: number) {
  return {
    left: ((bx0 - STAGE_CROP_X) / STAGE_VIS_W) * 100,
    top: (by0 / 768) * 100,
    width: (sw / STAGE_VIS_W) * 100,
    height: (sh / 768) * 100,
  };
}

/**
 * High-Detail Full 16-Bit Record Player Sprite specs for all 4 locations.
 * Each location pairs its pixel-accurate extracted cabinet/lid transparent PNG
 * (matching exact 16-bit grain, leather stitching, chrome clasp, and 3D acrylic lid
 * across Day, Sunset, and Midnight) with a native 2px-art-pixel animated mechanism canvas
 * for the bare platter, spinning vinyl LP, gimbal turret, side rest clip, and moving tonearm.
 */
const FULL_TURNTABLE_SPECS: Record<LocationId, FullTurntableSpec> = {
  cityscape: {
    ...boxToStageRect(32, 448, 294, 236),
    gridW: 147,
    gridH: 118,
    cabinetSprites: {
      day: spriteCityDay,
      sunset: spriteCitySunset,
      midnight: spriteCityMidnight,
    },
    elCx: 75.5,
    elCy: 76.5,
    platterRx: 36.5,
    platterRy: 13.5,
    skirtPx: 4,
    gimbal: [85, 61],
    counterweight: [77, 57],
    restClip: [114, 64],
    armTipRest: [113, 60],
    armTipPlay: [96, 77],
    armArcBend: [2.2, -4.5],
    detailScale: 1.0,
    lightAngle: -2.35,
  },
  hilltop: {
    ...boxToStageRect(368, 458, 186, 176),
    gridW: 93,
    gridH: 88,
    cabinetSprites: {
      day: spriteHillDay,
      sunset: spriteHillSunset,
      midnight: spriteHillMidnight,
    },
    elCx: 45.0,
    elCy: 55.2,
    platterRx: 19.5,
    platterRy: 6.8,
    skirtPx: 2,
    gimbal: [63.5, 48.5],
    counterweight: [60, 46],
    restClip: [74.5, 57],
    armTipRest: [73.5, 55.5],
    armTipPlay: [58.5, 56],
    armArcBend: [1.6, -1.8],
    detailScale: 0.62,
    lightAngle: -2.15,
    hasBarePlatterInSprite: true,
  },
  'coffee-shop': {
    ...boxToStageRect(1098, 442, 252, 216),
    gridW: 126,
    gridH: 108,
    cabinetSprites: {
      day: spriteCoffeeDay,
      sunset: spriteCoffeeSunset,
      midnight: spriteCoffeeMidnight,
    },
    elCx: 53.5,
    elCy: 67.5,
    platterRx: 28.0,
    platterRy: 8.4,
    skirtPx: 2,
    gimbal: [96, 76.5],
    counterweight: [102, 77],
    restClip: [76.5, 81.5],
    armTipRest: [74.5, 80.0],
    armTipPlay: [72.5, 70.3],
    armArcBend: [0, 0],
    detailScale: 0.7,
    lightAngle: -2.45,
    hasBarePlatterInSprite: true,
  },
  'record-store': {
    ...boxToStageRect(1032, 316, 314, 270),
    gridW: 157,
    gridH: 135,
    cabinetSprites: {
      day: spriteStoreDay,
      sunset: spriteStoreSunset,
      midnight: spriteStoreMidnight,
    },
    elCx: 60.0,
    elCy: 83.0,
    platterRx: 37.0,
    platterRy: 13.0,
    skirtPx: 2,
    gimbal: [116, 97],
    counterweight: [123, 98],
    restClip: [91.5, 102.5],
    armTipRest: [89.5, 100.8],
    armTipPlay: [85.0, 88.2],
    armArcBend: [0, 0],
    detailScale: 0.85,
    lightAngle: -2.45,
    hasBarePlatterInSprite: true,
  },
};

interface EnvLighting {
  mult: number;
  tint: Rgb;
  tintMix: number;
  shadowRgb: Rgb;
  sheenRgb: Rgb;
}

function getEnvironmentLighting(locationId: LocationId, timeOfDay: TimeOfDay): EnvLighting {
  if (timeOfDay === 'midnight') {
    if (locationId === 'hilltop') {
      return {
        mult: 0.56,
        tint: [96, 140, 212],
        tintMix: 0.48,
        shadowRgb: [10, 14, 26],
        sheenRgb: [122, 162, 224],
      };
    }
    if (locationId === 'cityscape') {
      return {
        mult: 0.63,
        tint: [138, 134, 178],
        tintMix: 0.28,
        shadowRgb: [12, 10, 18],
        sheenRgb: [158, 148, 190],
      };
    }
    if (locationId === 'coffee-shop') {
      return {
        mult: 0.72,
        tint: [198, 152, 108],
        tintMix: 0.24,
        shadowRgb: [16, 9, 6],
        sheenRgb: [228, 176, 118],
      };
    }
    // record-store under warm banker's lamp
    return {
      mult: 0.77,
      tint: [220, 162, 100],
      tintMix: 0.24,
      shadowRgb: [18, 9, 5],
      sheenRgb: [248, 194, 120],
    };
  }

  if (timeOfDay === 'sunset') {
    return {
      mult: 0.92,
      tint: [240, 164, 92],
      tintMix: 0.18,
      shadowRgb: [18, 10, 7],
      sheenRgb: [252, 198, 132],
    };
  }

  // day
  return {
    mult: 1.0,
    tint: [246, 232, 204],
    tintMix: 0.1,
    shadowRgb: [16, 12, 10],
    sheenRgb: [250, 238, 214],
  };
}

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [200, 110, 75];
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function putPixel(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a = 255
) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
  const idx = (iy * w + ix) * 4;
  if (a >= 255) {
    data[idx] = clampByte(r);
    data[idx + 1] = clampByte(g);
    data[idx + 2] = clampByte(b);
    data[idx + 3] = 255;
  } else if (a > 0) {
    const srcA = a / 255;
    const dstA = data[idx + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0) return;
    data[idx] = clampByte((r * srcA + data[idx] * dstA * (1 - srcA)) / outA);
    data[idx + 1] = clampByte((g * srcA + data[idx + 1] * dstA * (1 - srcA)) / outA);
    data[idx + 2] = clampByte((b * srcA + data[idx + 2] * dstA * (1 - srcA)) / outA);
    data[idx + 3] = clampByte(outA * 255);
  }
}

function fillRectPx(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  rw: number,
  rh: number,
  r: number,
  g: number,
  b: number,
  a = 255
) {
  for (let dy = 0; dy < rh; dy++) {
    for (let dx = 0; dx < rw; dx++) {
      putPixel(data, w, h, x0 + dx, y0 + dy, r, g, b, a);
    }
  }
}

function fillEllipsePx(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  r: number,
  g: number,
  b: number,
  a = 255
) {
  const x0 = Math.max(0, Math.floor(cx - rx - 1));
  const x1 = Math.min(w - 1, Math.ceil(cx + rx + 1));
  const y0 = Math.max(0, Math.floor(cy - ry - 1));
  const y1 = Math.min(h - 1, Math.ceil(cy + ry + 1));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const nx = (px + 0.5 - cx) / rx;
      const ny = (py + 0.5 - cy) / ry;
      if (nx * nx + ny * ny <= 1.0) {
        putPixel(data, w, h, px, py, r, g, b, a);
      }
    }
  }
}

function drawPixelLine(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  g: number,
  b: number,
  a = 255
) {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;

  for (let steps = 0; steps < 256; steps++) {
    putPixel(data, w, h, ix0, iy0, r, g, b, a);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

const ALL_TIMES: TimeOfDay[] = ['day', 'sunset', 'midnight'];

interface RecordPlayerSpriteProps {
  locationId: LocationId;
  activeTrack: TrackItem | null;
  pendingRecord?: TurntableRecordVisual | null;
  isPlaying: boolean;
  placementPhase: TurntablePlacementPhase;
  timeOfDay: TimeOfDay;
  zIndexClass?: string;
}

/**
 * Full Standalone High-Detail 16-Bit Pixel-Art Record Player Sprite.
 * Combines the location-matched hand-painted 16-bit full cabinet + 3D dust-cover/suitcase
 * transparent sprite PNG (per Day/Sunset/Midnight) with a 2px-art-pixel native animated
 * canvas for the beveled aluminum platter, bare rubber slip-mat, tall brass spindle,
 * 3D gimbal turret, side rest clip, articulated tonearm, and spinning flat vinyl LP.
 *
 * Explicit 4-state animation choreography:
 * 1. `empty`   — No record on the plate (bare ribbed rubber platter mat + tall brass spindle) + needle parked to the side.
 * 2. `paused`  — Flat 16-bit vinyl LP resting motionless on the plate + needle parked off to the side on its rest clip.
 * 3. `cuing` / `parking` — Needle lifts, swings smoothly step-by-step onto the plate (on Play)
 *                          or lifts and swings back off the plate to the side rest (on Pause / Eject).
 * 4. `playing` — Needle visibly DOWN on the vinyl groove with diamond stylus glint while the flat vinyl spins.
 */
export function RecordPlayerSprite({
  locationId,
  activeTrack,
  pendingRecord = null,
  isPlaying,
  placementPhase,
  timeOfDay,
  zIndexClass = 'z-[16]',
}: RecordPlayerSpriteProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const coverPixelsRef = useRef<{ size: number; data: Uint8ClampedArray } | null>(null);
  const [coverVersion, setCoverVersion] = useState(0);

  const spec = FULL_TURNTABLE_SPECS[locationId];

  const isLifting = placementPhase === 'lifting';
  const isDropping = placementPhase === 'dropping';
  const hasRecord = !isLifting && Boolean(activeTrack || (pendingRecord && placementPhase !== 'idle'));
  const targetPlay = hasRecord && !isDropping && (isPlaying || placementPhase === 'needle');

  const visual: TurntableRecordVisual | null = !hasRecord
    ? null
    : pendingRecord && placementPhase !== 'idle'
      ? pendingRecord
      : activeTrack
        ? {
            title: activeTrack.title,
            coverUrl: activeTrack.coverUrl,
            sleeveColor: activeTrack.sleeveColor,
            labelAccent: activeTrack.labelAccent,
          }
        : null;

  const animRef = useRef<{
    state: TurntableAnimState;
    armProgress: number;
    armLift: number;
    needleDown: boolean;
    spinSpeed: number;
    spinAngle: number;
    transMs: number;
    touchdownFlashMs: number;
    recordDropPx: number;
    lastTargetPlay: boolean;
    lastLocationId: LocationId;
  }>({
    state: targetPlay ? 'playing' : hasRecord ? 'paused' : 'empty',
    armProgress: targetPlay ? 1 : 0,
    armLift: 0,
    needleDown: targetPlay,
    spinSpeed: targetPlay ? 1 : 0,
    spinAngle: 0,
    transMs: 0,
    touchdownFlashMs: 0,
    recordDropPx: 0,
    lastTargetPlay: targetPlay,
    lastLocationId: locationId,
  });

  useEffect(() => {
    const a = animRef.current;

    if (a.lastLocationId !== locationId) {
      a.lastLocationId = locationId;
      a.lastTargetPlay = targetPlay;
      a.armProgress = targetPlay ? 1 : 0;
      a.armLift = 0;
      a.needleDown = targetPlay;
      a.spinSpeed = targetPlay ? 1 : 0;
      a.state = targetPlay ? 'playing' : hasRecord ? 'paused' : 'empty';
      a.recordDropPx = 0;
      return;
    }

    if (isDropping) {
      a.recordDropPx = 8;
    }

    if (targetPlay && !a.lastTargetPlay) {
      a.state = 'cuing';
      a.transMs = 0;
      a.needleDown = false;
    } else if (!targetPlay && a.lastTargetPlay) {
      if (a.armProgress > 0.04 || a.needleDown) {
        a.state = 'parking';
        a.transMs = 0;
        a.needleDown = false;
      } else {
        a.state = hasRecord ? 'paused' : 'empty';
        a.armProgress = 0;
        a.armLift = 0;
        a.needleDown = false;
      }
    } else if (!targetPlay && a.state !== 'parking') {
      a.state = hasRecord ? 'paused' : 'empty';
    }

    a.lastTargetPlay = targetPlay;
  }, [hasRecord, isDropping, locationId, targetPlay]);

  useEffect(() => {
    coverPixelsRef.current = null;
    if (!visual?.coverUrl) return;

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    img.onload = () => {
      if (cancelled) return;
      try {
        const sampleSize = 24;
        const off = document.createElement('canvas');
        off.width = sampleSize;
        off.height = sampleSize;
        const octx = off.getContext('2d');
        if (!octx) return;
        octx.imageSmoothingEnabled = false;
        octx.drawImage(img, 0, 0, sampleSize, sampleSize);
        const pixels = octx.getImageData(0, 0, sampleSize, sampleSize).data;
        coverPixelsRef.current = { size: sampleSize, data: pixels };
        setCoverVersion((v) => v + 1);
      } catch {
        coverPixelsRef.current = null;
      }
    };

    img.onerror = () => {
      if (!cancelled) coverPixelsRef.current = null;
    };

    img.src = visual.coverUrl;
    return () => {
      cancelled = true;
    };
  }, [visual?.coverUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const {
      gridW,
      gridH,
      elCx,
      elCy,
      platterRx,
      platterRy,
      skirtPx,
      gimbal,
      counterweight,
      restClip,
      armTipRest,
      armTipPlay,
      armArcBend,
      detailScale,
      lightAngle,
      hasBarePlatterInSprite,
    } = spec;

    const imgData = ctx.createImageData(gridW, gridH);
    const data = imgData.data;

    const sleeveRgb = hexToRgb(visual?.sleeveColor ?? '#C96D4B');
    const accentRgb = hexToRgb(visual?.labelAccent ?? '#F3B25B');
    const env = getEnvironmentLighting(locationId, timeOfDay);
    const lm = env.mult;
    const [shR, shG, shB] = env.shadowRgb;

    const tintColor = (r: number, g: number, b: number, mix = env.tintMix): Rgb => [
      (r * (1 - mix) + env.tint[0] * mix) * lm,
      (g * (1 - mix) + env.tint[1] * mix) * lm,
      (b * (1 - mix) + env.tint[2] * mix) * lm,
    ];

    const drawFrame = () => {
      const a = animRef.current;
      data.fill(0);

      const steppedAngle = Math.round((a.spinAngle / (Math.PI * 2)) * 32) * ((Math.PI * 2) / 32);
      const cosA = Math.cos(-steppedAngle);
      const sinA = Math.sin(-steppedAngle);
      const coverBuf = coverPixelsRef.current;

      // Bounding box around platter for fast pixel loops
      const pMinX = Math.max(0, Math.floor(elCx - platterRx - 4));
      const pMaxX = Math.min(gridW - 1, Math.ceil(elCx + platterRx + 4));
      const pMinY = Math.max(0, Math.floor(elCy - platterRy - 10));
      const pMaxY = Math.min(gridH - 1, Math.ceil(elCy + platterRy + skirtPx + 5));

      // 1-3. Procedural Platter Shadow, Aluminum Skirt & Bare Slip-Mat
      // Skipped when the extracted sprite already contains a genuine hand-painted bare platter & aluminum rim!
      if (!hasBarePlatterInSprite) {
        // 1. Grounded Platter Contact Shadow on the wooden/ivory deck
        fillEllipsePx(
          data,
          gridW,
          gridH,
          elCx + 0.8,
          elCy + skirtPx + 1.1,
          platterRx + 1.4,
          platterRy + 0.9,
          shR,
          shG,
          shB,
          155
        );

        // 2. Machined Brushed-Aluminum Beveled Platter Skirt with Dual-Row Strobe Dots
        const strobePhase = Math.floor((a.spinAngle / (Math.PI * 2)) * 28);
        for (let layer = skirtPx; layer >= 1; layer--) {
          for (let py = pMinY; py <= pMaxY; py++) {
            for (let px = pMinX; px <= pMaxX; px++) {
              const nx = (px + 0.5 - elCx) / platterRx;
              const ny = (py + 0.5 - (elCy + layer)) / platterRy;
              const r = Math.hypot(nx, ny);
              if (r > 1.0 || ny < -0.08) continue;

              if (r > 0.955 && layer === skirtPx) {
                putPixel(data, gridW, gridH, px, py, ...tintColor(28, 22, 20, env.tintMix * 0.6), 255);
              } else {
                const isUpperRow = layer === 1 || (skirtPx >= 4 && layer === 2);
                const isStrobeDot =
                  isUpperRow && ny > 0.34 && (px + strobePhase + (layer % 2) * 2) % 4 === 0;
                const sideLight = 1.04 - Math.abs(nx + 0.16) * 0.34;
                let cr = (isStrobeDot ? 228 : 146) * sideLight;
                let cg = (isStrobeDot ? 214 : 136) * sideLight;
                let cb = (isStrobeDot ? 190 : 128) * sideLight;
                if (layer === skirtPx) {
                  cr *= 0.72;
                  cg *= 0.72;
                  cb *= 0.74;
                } else if (layer === 1) {
                  cr *= 1.08;
                  cg *= 1.06;
                  cb *= 1.04;
                }
                putPixel(data, gridW, gridH, px, py, ...tintColor(cr, cg, cb), 255);
              }
            }
          }
        }

        // 3. Bare High-Detail 16-Bit Platter Top (chamfered rim + ribbed charcoal slip-mat + silver hub — visible in State 1 `empty`!)
        for (let py = pMinY; py <= pMaxY; py++) {
          for (let px = pMinX; px <= pMaxX; px++) {
            const nx = (px + 0.5 - elCx) / platterRx;
            const ny = (py + 0.5 - elCy) / platterRy;
            const r = Math.hypot(nx, ny);
            if (r > 1.0) continue;

            let cr = 54;
            let cg = 50;
            let cb = 52;

            if (r > 0.945) {
              // Chamfered aluminum outer rim
              const rimLight = ny < 0 ? 1.2 : 0.86;
              cr = 172 * rimLight;
              cg = 160 * rimLight;
              cb = 148 * rimLight;
            } else if (r > 0.895) {
              // Recessed dark groove collar inside aluminum rim
              cr = 26;
              cg = 22;
              cb = 24;
            } else if (r <= 0.3 && r > 0.215) {
              // Brushed silver 45-RPM inner hub ring
              const hubLight = nx < 0 ? 1.12 : 0.9;
              cr = 148 * hubLight;
              cg = 138 * hubLight;
              cb = 130 * hubLight;
            } else if (r <= 0.215) {
              // Recessed spindle well
              cr = 34;
              cg = 30;
              cb = 32;
            } else {
              // Concentric ribbed charcoal rubber slip-mat with crisp 16-bit texture
              const matRing = Math.floor(r * 15) % 2 === 0;
              const fineDither = (px + py) % 2 === 0 ? 4 : -2;
              cr = (matRing ? 68 : 54) + fineDither;
              cg = (matRing ? 63 : 50) + fineDither;
              cb = (matRing ? 65 : 52) + fineDither;
              // Subtle directional light catch across slip-mat
              const ang = Math.atan2(ny, nx);
              const angDiff = Math.abs(((ang - lightAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
              if (angDiff < 0.65) {
                const boost = (1 - angDiff / 0.65) * 18;
                cr += boost;
                cg += boost * 0.95;
                cb += boost * 0.9;
              }
            }

            putPixel(data, gridW, gridH, px, py, ...tintColor(cr, cg, cb), 255);
          }
        }
      }

      // 4. Flat 16-Bit Vinyl LP Record (present in `paused`, `cuing`, `playing`, `parking`; absent in `empty`!)
      const dropOffset = Math.round(a.recordDropPx);
      if (hasRecord && visual) {
        const vinylRx = hasBarePlatterInSprite ? platterRx : platterRx - 1.2;
        const vinylRy = hasBarePlatterInSprite ? platterRy : platterRy - 0.55;
        const vinylCy = elCy - dropOffset;

        // Animated gap shadow while the character lowers the record onto the spindle
        if (dropOffset > 0) {
          fillEllipsePx(
            data,
            gridW,
            gridH,
            elCx,
            elCy,
            vinylRx * 0.97,
            vinylRy * 0.97,
            shR,
            shG,
            shB,
            135
          );
        }

        const vMinY = Math.max(0, Math.floor(vinylCy - vinylRy - 2));
        const vMaxY = Math.min(gridH - 1, Math.ceil(vinylCy + vinylRy + 2));

        for (let py = vMinY; py <= vMaxY; py++) {
          for (let px = pMinX; px <= pMaxX; px++) {
            const nx = (px + 0.5 - elCx) / vinylRx;
            const ny = (py + 0.5 - vinylCy) / vinylRy;
            const r = Math.hypot(nx, ny);
            if (r > 1.0) continue;

            let cr = 18;
            let cg = 14;
            let cb = 20;
            // Richer black vinyl contrast while honoring full Midnight Hilltop moonlight cohesion
            let pixelTintMix =
              locationId === 'hilltop' && timeOfDay === 'midnight'
                ? env.tintMix * 0.72
                : env.tintMix * 0.45;

            if (r > 0.935) {
              // Crisp 16-bit dark ink vinyl rim with subtle bright front catch-light
              if (ny > 0.45 && Math.abs(nx) < 0.72) {
                cr = 74;
                cg = 68;
                cb = 78;
                pixelTintMix = env.tintMix * 0.5;
              } else {
                cr = 12;
                cg = 8;
                cb = 12;
                pixelTintMix = 0.08;
              }
            } else if (r <= 0.35) {
              // Rotating 24x24 pixelated center album label
              const lu = (nx * cosA - ny * sinA) / 0.35;
              const lv = (nx * sinA + ny * cosA) / 0.35;

              if (r > 0.315) {
                cr = 14;
                cg = 10;
                cb = 12;
                pixelTintMix = 0.1;
              } else if (coverBuf) {
                const tx = Math.max(
                  0,
                  Math.min(coverBuf.size - 1, Math.floor((lu + 1) * 0.5 * coverBuf.size))
                );
                const ty = Math.max(
                  0,
                  Math.min(coverBuf.size - 1, Math.floor((lv + 1) * 0.5 * coverBuf.size))
                );
                const ci = (ty * coverBuf.size + tx) * 4;
                cr = coverBuf.data[ci];
                cg = coverBuf.data[ci + 1];
                cb = coverBuf.data[ci + 2];
                pixelTintMix = env.tintMix * 0.72;
              } else {
                if (lv < -0.14) {
                  cr = accentRgb[0];
                  cg = accentRgb[1];
                  cb = accentRgb[2];
                  if (lu > 0.22 && lu < 0.66 && lv > -0.64 && lv < -0.24) {
                    cr = 48;
                    cg = 24;
                    cb = 16;
                  }
                } else if (lv < 0.2 && Math.abs(lu) < 0.76) {
                  cr = 244;
                  cg = 228;
                  cb = 200;
                } else {
                  cr = sleeveRgb[0];
                  cg = sleeveRgb[1];
                  cb = sleeveRgb[2];
                }
                pixelTintMix = env.tintMix * 0.72;
              }
            } else if (r <= 0.41) {
              cr = 26;
              cg = 22;
              cb = 28;
            } else {
              // Deep jet-black 16-bit vinyl with crisp concentric grooves
              const grooveBand = Math.floor(r * 18) % 2 === 0;
              const trackGap = Math.abs(r - 0.61) < 0.015 || Math.abs(r - 0.78) < 0.015;
              cr = trackGap ? 34 : grooveBand ? 24 : 15;
              cg = trackGap ? 30 : grooveBand ? 20 : 12;
              cb = trackGap ? 38 : grooveBand ? 28 : 19;

              // Crisp subtle specular groove sheen wedges (cool-neutral silver highlight, never muddy brown)
              const staticAng = Math.atan2(ny, nx);
              const diffA = Math.abs(
                ((staticAng - lightAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI
              );
              const diffB = Math.abs(
                ((staticAng - (lightAngle + Math.PI) + Math.PI * 3) % (Math.PI * 2)) - Math.PI
              );
              const sheenWidth = 0.28;
              if ((diffA < sheenWidth || diffB < sheenWidth) && r > 0.48 && r < 0.88) {
                const intensity = 1 - Math.min(diffA, diffB) / sheenWidth;
                const boost = (0.35 + 0.65 * intensity) * 26;
                cr += boost * 0.96;
                cg += boost * 0.96;
                cb += boost * 1.06;
              }

              // Fine rotating groove glint line when spinning
              let rotAng = staticAng - steppedAngle;
              rotAng = ((rotAng + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
              const glintA = Math.abs(rotAng) < 0.09 && r > 0.54 && r < 0.84;
              const glintB = Math.abs(Math.abs(rotAng) - Math.PI) < 0.08 && r > 0.5 && r < 0.72;
              if (glintA || glintB) {
                cr += 28;
                cg += 28;
                cb += 34;
              }
            }

            putPixel(data, gridW, gridH, px, py, ...tintColor(cr, cg, cb, pixelTintMix), 255);
          }
        }
      }

      // 5. Sleek Machined Brass Center Spindle (matches exact 1-art-pixel post width of hand-painted spindle!)
      if (!hasBarePlatterInSprite || hasRecord) {
        const spX = Math.round(elCx);
        const spY = Math.round(elCy);
        const spH = hasRecord ? 2 : 4;
        // Crisp dark spindle hole collar
        putPixel(data, gridW, gridH, spX - 1, spY, shR, shG, shB, 230);
        putPixel(data, gridW, gridH, spX + 1, spY, shR, shG, shB, 230);
        putPixel(data, gridW, gridH, spX, spY + 1, shR, shG, shB, 190);
        // Slender gold brass pin
        for (let sy = 0; sy < spH; sy++) {
          putPixel(data, gridW, gridH, spX, spY - sy, ...tintColor(232, 194, 118, env.tintMix * 0.5), 255);
        }
        putPixel(data, gridW, gridH, spX, spY - spH, ...tintColor(255, 242, 192, env.tintMix * 0.4), 255);
      }

      // 6. Detailed Side Tonearm Rest Clip (visible cradle where arm locks when paused/empty!)
      const rx0 = Math.round(restClip[0]);
      const ry0 = Math.round(restClip[1]);
      // Cast shadow & dark base flange
      fillRectPx(data, gridW, gridH, rx0 - 2, ry0 + 1, 5, 2, shR, shG, shB, 175);
      fillRectPx(data, gridW, gridH, rx0 - 1, ry0, 3, 2, ...tintColor(48, 38, 34), 255);
      // Vertical stalk & U-cradle fork
      putPixel(data, gridW, gridH, rx0, ry0 - 1, ...tintColor(96, 84, 78), 255);
      putPixel(data, gridW, gridH, rx0 - 1, ry0 - 2, ...tintColor(156, 142, 132), 255);
      putPixel(data, gridW, gridH, rx0, ry0 - 2, ...tintColor(216, 202, 188), 255);
      putPixel(data, gridW, gridH, rx0 + 1, ry0 - 2, ...tintColor(112, 98, 90), 255);

      // 7. Detailed 3D Gimbal Pivot Turret + Rear Counterweight Drum
      const gx = Math.round(gimbal[0]);
      const gy = Math.round(gimbal[1]);
      const sc = detailScale;
      const baseRx = Math.max(4, Math.round(6.2 * sc));
      const baseRy = Math.max(2.5, Math.round(3.4 * sc));

      // Grounded turret contact shadow
      fillEllipsePx(data, gridW, gridH, gx + 0.5, gy + 2.2, baseRx + 1.2, baseRy + 0.8, shR, shG, shB, 185);
      // Dark outer mounting flange
      fillEllipsePx(data, gridW, gridH, gx, gy + 1, baseRx, baseRy, ...tintColor(32, 26, 26), 255);
      // Brushed metallic base ring
      fillEllipsePx(data, gridW, gridH, gx, gy, baseRx - 1, Math.max(2, baseRy - 0.7), ...tintColor(92, 84, 80), 255);

      // Vertical cylindrical turret housing & U-yoke pivot collar
      const tW = Math.max(4, Math.round(6 * sc));
      const tH = Math.max(4, Math.round(6 * sc));
      const tLeft = gx - Math.floor(tW / 2);
      const tTop = gy - tH + 1;
      fillRectPx(data, gridW, gridH, tLeft - 1, tTop, tW + 2, tH, ...tintColor(26, 20, 20), 255);
      fillRectPx(data, gridW, gridH, tLeft, tTop + 1, tW, tH - 1, ...tintColor(116, 108, 102), 255);
      // Specular left highlight & shadowed right side of cylinder
      fillRectPx(data, gridW, gridH, tLeft, tTop + 1, Math.max(1, Math.floor(tW / 3)), tH - 1, ...tintColor(186, 174, 162), 255);
      fillRectPx(data, gridW, gridH, tLeft + tW - 1, tTop + 1, 1, tH - 1, ...tintColor(62, 54, 52), 255);
      // Bright silver top bevel cap & pivot screw
      fillRectPx(data, gridW, gridH, tLeft, tTop, tW, 2, ...tintColor(224, 212, 196), 255);
      putPixel(data, gridW, gridH, gx - 1, tTop, ...tintColor(250, 240, 224), 255);

      // Rear shaft & knurled counterweight drum behind the gimbal
      const cwX = Math.round(counterweight[0]);
      const cwY = Math.round(counterweight[1]);
      drawPixelLine(data, gridW, gridH, gx, tTop + 2, cwX, cwY, ...tintColor(168, 156, 144), 255);
      fillRectPx(data, gridW, gridH, cwX - 2, cwY - 2, 5, 4, ...tintColor(30, 24, 24), 255);
      fillRectPx(data, gridW, gridH, cwX - 1, cwY - 1, 3, 2, ...tintColor(148, 138, 130), 255);
      putPixel(data, gridW, gridH, cwX - 1, cwY - 1, ...tintColor(220, 210, 196), 255);

      // 8. Articulated 3D-Shaded 16-Bit Tonearm Wand, Animated Lift Shadow, Cartridge Headshell & Stylus
      // True perspective-foreshortened polar arc around the gimbal pivot so the wand keeps rigid 3D length!
      const armOriginX = gx;
      const armOriginY = tTop + 2;

      const qProg = Math.round(a.armProgress * 16) / 16;
      const deckAspect = Math.max(0.2, platterRy / platterRx);
      const restUx = armTipRest[0] - armOriginX;
      const restUy = (armTipRest[1] - armOriginY) / deckAspect;
      const playUx = armTipPlay[0] - armOriginX;
      const playUy = (armTipPlay[1] - armOriginY) / deckAspect;

      const restLen3d = Math.hypot(restUx, restUy);
      const playLen3d = Math.hypot(playUx, playUy);
      const restAng = Math.atan2(restUy, restUx);
      let angDelta = Math.atan2(playUy, playUx) - restAng;
      while (angDelta > Math.PI) angDelta -= Math.PI * 2;
      while (angDelta < -Math.PI) angDelta += Math.PI * 2;

      const curLen3d = restLen3d + (playLen3d - restLen3d) * qProg;
      const curAng = restAng + angDelta * qProg;
      const arcWeight = 4 * qProg * (1 - qProg);

      const baseTipX = armOriginX + Math.cos(curAng) * curLen3d + armArcBend[0] * arcWeight;
      const baseTipY =
        armOriginY + Math.sin(curAng) * curLen3d * deckAspect + armArcBend[1] * arcWeight;

      // Clear vertical lift offset so the user sees the needle rise off the vinyl, swing, and lower down!
      const liftOffsetPx = a.needleDown ? 1.5 : a.armLift > 0.15 ? -3.5 * a.armLift : 0;
      const tipX = baseTipX;
      const tipY = baseTipY + liftOffsetPx;

      // Subtle S-curve knee point along the tonearm wand for authentic hi-fi turntable geometry
      const kneeT = 0.62;
      const kneeBendX = (armTipPlay[0] < gx ? 2.0 : -2.0) * sc;
      const kneeBendY = -1.0 * sc;
      const kneeX = armOriginX + (tipX - armOriginX) * kneeT + kneeBendX;
      const kneeY = armOriginY + (tipY - armOriginY) * kneeT + kneeBendY;

      // Separated tonearm cast shadow (drops lower when lifted in the air!)
      const shadowDropY = a.needleDown ? 2 : a.armLift > 0.15 ? 5.5 : 3;
      const shadowAlpha = a.needleDown ? 205 : a.armLift > 0.15 ? 120 : 155;
      drawPixelLine(
        data,
        gridW,
        gridH,
        gx,
        gy + 1,
        kneeX,
        kneeY + shadowDropY,
        shR,
        shG,
        shB,
        shadowAlpha
      );
      drawPixelLine(
        data,
        gridW,
        gridH,
        kneeX,
        kneeY + shadowDropY,
        baseTipX,
        baseTipY + shadowDropY,
        shR,
        shG,
        shB,
        shadowAlpha
      );

      // Shaded 16-bit metallic wand: sleek 2px for compact players (Coffee Shop / Hilltop), 3px for large foreground decks
      const wandDark = tintColor(56, 48, 44);
      const wandMid = tintColor(168, 158, 146);
      const wandBright = tintColor(238, 228, 210);

      if (sc <= 0.78) {
        drawPixelLine(data, gridW, gridH, armOriginX, armOriginY + 1, kneeX, kneeY + 1, ...wandDark, 255);
        drawPixelLine(data, gridW, gridH, kneeX, kneeY + 1, tipX, tipY + 1, ...wandDark, 255);
        drawPixelLine(data, gridW, gridH, armOriginX, armOriginY, kneeX, kneeY, ...wandBright, 255);
        drawPixelLine(data, gridW, gridH, kneeX, kneeY, tipX, tipY, ...wandBright, 255);
      } else {
        drawPixelLine(data, gridW, gridH, armOriginX, armOriginY + 2, kneeX, kneeY + 2, ...wandDark, 255);
        drawPixelLine(data, gridW, gridH, kneeX, kneeY + 2, tipX, tipY + 2, ...wandDark, 255);

        drawPixelLine(data, gridW, gridH, armOriginX, armOriginY + 1, kneeX, kneeY + 1, ...wandMid, 255);
        drawPixelLine(data, gridW, gridH, kneeX, kneeY + 1, tipX, tipY + 1, ...wandMid, 255);

        drawPixelLine(data, gridW, gridH, armOriginX, armOriginY, kneeX, kneeY, ...wandBright, 255);
        drawPixelLine(data, gridW, gridH, kneeX, kneeY, tipX, tipY, ...wandBright, 255);
      }

      // Detailed 16-Bit Cartridge Headshell + Finger-Lift Tab + Diamond Stylus
      const headDirX = tipX < armOriginX ? -1 : 1;
      const hx = Math.round(tipX);
      const hy = Math.round(tipY);

      if (sc <= 0.78) {
        // Sleek compact 16-bit headshell matching Coffee Shop / Hilltop proportions
        fillRectPx(data, gridW, gridH, hx + (headDirX < 0 ? -2 : 0), hy - 1, 4, 3, ...tintColor(24, 16, 16), 255);
        fillRectPx(data, gridW, gridH, hx + (headDirX < 0 ? -1 : 0), hy, 2, 1, ...tintColor(88, 76, 70), 255);
        drawPixelLine(
          data,
          gridW,
          gridH,
          hx + (headDirX < 0 ? -1 : 0),
          hy - 1,
          hx + (headDirX < 0 ? 0 : 1),
          hy - 1,
          ...tintColor(220, 208, 192),
          255
        );
      } else {
        // Full-size headshell for foreground decks
        fillRectPx(data, gridW, gridH, hx - 1 + (headDirX < 0 ? -2 : 0), hy - 1, 5, 4, ...tintColor(24, 16, 16), 255);
        fillRectPx(data, gridW, gridH, hx + (headDirX < 0 ? -2 : 0), hy, 3, 2, ...tintColor(76, 66, 62), 255);
        drawPixelLine(
          data,
          gridW,
          gridH,
          hx + (headDirX < 0 ? -2 : 0),
          hy - 1,
          hx + (headDirX < 0 ? 0 : 2),
          hy - 1,
          ...tintColor(218, 206, 190),
          255
        );
        putPixel(data, gridW, gridH, hx - headDirX, hy - 2, ...tintColor(232, 220, 202), 255);
      }

      // Diamond stylus needle tip & warm/moonlit groove contact glint when needle is DOWN!
      const stylusX = hx + headDirX * 2;
      const stylusY = hy + 2;
      if (a.needleDown) {
        const isGlinting = a.touchdownFlashMs > 0 || Math.floor(a.spinAngle * 3.5) % 2 === 0;
        putPixel(data, gridW, gridH, stylusX, stylusY - 1, ...tintColor(218, 204, 184), 255);
        putPixel(
          data,
          gridW,
          gridH,
          stylusX,
          stylusY,
          isGlinting ? 255 : clampByte(234 * lm),
          isGlinting ? 228 : clampByte(188 * lm),
          isGlinting ? 148 : clampByte(116 * lm),
          255
        );
        if (a.touchdownFlashMs > 0) {
          putPixel(data, gridW, gridH, stylusX - 1, stylusY, 255, 236, 174, 175);
          putPixel(data, gridW, gridH, stylusX + 1, stylusY, 255, 236, 174, 175);
        }
      } else {
        putPixel(data, gridW, gridH, stylusX, stylusY, ...tintColor(162, 150, 138), 220);
      }

      ctx.putImageData(imgData, 0, 0);
    };

    drawFrame();

    let rafId = 0;
    let lastMs = performance.now();
    let frameAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(64, now - lastMs);
      lastMs = now;
      const a = animRef.current;

      if (a.recordDropPx > 0) {
        a.recordDropPx = Math.max(0, a.recordDropPx - dt * 0.032);
      }
      if (a.touchdownFlashMs > 0) {
        a.touchdownFlashMs = Math.max(0, a.touchdownFlashMs - dt);
      }

      if (a.state === 'cuing') {
        a.transMs += dt;
        if (a.transMs < 130) {
          a.armLift = easeInOutQuad(a.transMs / 130);
          a.armProgress = 0;
          a.needleDown = false;
          a.spinSpeed = Math.min(1, a.spinSpeed + dt / 420);
        } else if (a.transMs < 570) {
          a.armLift = 1;
          a.armProgress = easeInOutQuad((a.transMs - 130) / 440);
          a.needleDown = false;
          a.spinSpeed = Math.min(1, a.spinSpeed + dt / 360);
        } else if (a.transMs < 730) {
          a.armProgress = 1;
          a.armLift = 1 - easeInOutQuad((a.transMs - 570) / 160);
          a.needleDown = a.transMs >= 675;
          a.spinSpeed = 1;
        } else {
          a.armProgress = 1;
          a.armLift = 0;
          a.needleDown = true;
          a.spinSpeed = 1;
          a.touchdownFlashMs = 280;
          a.state = 'playing';
        }
      } else if (a.state === 'parking') {
        a.transMs += dt;
        a.spinSpeed = Math.max(0, a.spinSpeed - dt / 320);
        if (a.transMs < 120) {
          a.needleDown = false;
          a.armLift = easeInOutQuad(a.transMs / 120);
        } else if (a.transMs < 520) {
          a.needleDown = false;
          a.armLift = 1;
          a.armProgress = 1 - easeInOutQuad((a.transMs - 120) / 400);
        } else if (a.transMs < 640) {
          a.needleDown = false;
          a.armProgress = 0;
          a.armLift = 1 - easeInOutQuad((a.transMs - 520) / 120);
        } else {
          a.needleDown = false;
          a.armProgress = 0;
          a.armLift = 0;
          a.spinSpeed = 0;
          a.state = hasRecord ? 'paused' : 'empty';
        }
      } else if (a.state === 'playing') {
        a.armProgress = 1;
        a.armLift = 0;
        a.needleDown = true;
        a.spinSpeed = Math.min(1, a.spinSpeed + dt / 250);
      } else {
        a.armProgress = 0;
        a.armLift = 0;
        a.needleDown = false;
        a.spinSpeed = Math.max(0, a.spinSpeed - dt / 260);
      }

      if (a.spinSpeed > 0.001) {
        a.spinAngle =
          (a.spinAngle + ((dt * a.spinSpeed) / 2200) * Math.PI * 2) % (Math.PI * 2);
      }

      const needsAnim =
        a.state === 'playing' ||
        a.state === 'cuing' ||
        a.state === 'parking' ||
        a.spinSpeed > 0.001 ||
        a.recordDropPx > 0 ||
        a.touchdownFlashMs > 0;

      frameAccum += dt;
      if (needsAnim && frameAccum >= 52) {
        frameAccum = 0;
        drawFrame();
      } else if (!needsAnim && frameAccum >= 110) {
        frameAccum = 0;
        drawFrame();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const a = animRef.current;
    const activeAnim =
      a.state === 'playing' ||
      a.state === 'cuing' ||
      a.state === 'parking' ||
      a.spinSpeed > 0.001 ||
      a.recordDropPx > 0 ||
      a.touchdownFlashMs > 0;

    if (activeAnim) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [
    locationId,
    spec,
    hasRecord,
    visual?.sleeveColor,
    visual?.labelAccent,
    visual?.coverUrl,
    coverVersion,
    isPlaying,
    placementPhase,
    timeOfDay,
  ]);

  return (
    <div
      aria-hidden="true"
      data-turntable-state={animRef.current.state}
      className={`pointer-events-none absolute ${zIndexClass}`}
      style={{
        left: `${spec.left}%`,
        top: `${spec.top}%`,
        width: `${spec.width}%`,
        height: `${spec.height}%`,
      }}
    >
      {/* Full-cabinet 16-bit sprite (wood/leather plinth + 3D dust-cover/suitcase lid) crossfaded by time of day */}
      {ALL_TIMES.map((tod) => (
        <img
          key={`${locationId}-${tod}`}
          src={spec.cabinetSprites[tod]}
          alt=""
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-fill pixel-art transition-opacity duration-700 ease-in-out ${
            tod === timeOfDay ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ))}

      {/* High-detail 2px-art-pixel animated mechanism: bare platter, spinning flat vinyl, gimbal & tonearm */}
      <canvas
        ref={canvasRef}
        width={spec.gridW}
        height={spec.gridH}
        className="relative w-full h-full block pixel-art"
      />
    </div>
  );
}
