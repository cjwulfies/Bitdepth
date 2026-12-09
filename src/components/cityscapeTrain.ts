import type { TimeOfDay } from '../types/bitdepth';

// Exact 2D horizontal elevated railway bridge coordinates on the 480x270 Cityscape stage
export const STAGE_W = 480;
export const STAGE_H = 270;
export const BRIDGE_LEFT_CLIP = 92; // Foreground left brick apartment wall edge
export const BRIDGE_RIGHT_EDGE = STAGE_W; // Tracks run in front of right building all the way to right screen edge
export const BRIDGE_VISIBLE_W = BRIDGE_RIGHT_EDGE - BRIDGE_LEFT_CLIP; // 388
export const BRIDGE_RAIL_Y = 101; // Flat top rail surface of the horizontal steel truss viaduct

export const TRAIN_CAR_COUNT = 5;
export const TRAIN_CAR_WIDTH = 66;
export const TRAIN_CAR_HEIGHT = 20;
export const TRAIN_COUPLER_GAP = 3;
export const TRAIN_TOTAL_WIDTH =
  TRAIN_CAR_COUNT * TRAIN_CAR_WIDTH + (TRAIN_CAR_COUNT - 1) * TRAIN_COUPLER_GAP; // 342

// Sprite canvas padding so headlight beam & under-rail window glow never clip inside the sprite
export const SPRITE_BEAM_PAD = 60;
export const SPRITE_TOP_PAD = 6;
export const SPRITE_BOTTOM_PAD = 14;
export const TRAIN_SPRITE_W = TRAIN_TOTAL_WIDTH + SPRITE_BEAM_PAD * 2; // 462
export const TRAIN_SPRITE_H = TRAIN_CAR_HEIGHT + SPRITE_TOP_PAD + SPRITE_BOTTOM_PAD; // 40
export const TRAIN_SPRITE_TOP_Y = BRIDGE_RAIL_Y - TRAIN_CAR_HEIGHT - SPRITE_TOP_PAD; // 75

// Realistic commuter interval: 60 to 90 seconds between passing trains
export const MIN_INTERVAL_MS = 60_000;
export const MAX_INTERVAL_MS = 90_000;

export function randomIntervalMs(): number {
  return MIN_INTERVAL_MS + Math.random() * (MAX_INTERVAL_MS - MIN_INTERVAL_MS);
}

export interface HorizontalTrainState {
  // Left edge X of the 5-car train body in 480px stage coordinates
  x: number;
  // -1 = moving right-to-left, +1 = moving left-to-right
  dir: -1 | 1;
  active: boolean;
  // Milliseconds remaining until next scheduled commuter train arrives
  cooldownMs: number;
}

export function createInitialTrainState(): HorizontalTrainState {
  // Begin with one train already smoothly rolling in from the right so the user sees it immediately;
  // subsequent trains arrive automatically at realistic 60-90 second intervals.
  return {
    x: 410,
    dir: -1,
    active: true,
    cooldownMs: 0,
  };
}

export function dispatchHorizontalTrain(state: HorizontalTrainState) {
  if (!state.active) {
    state.dir = state.dir === -1 ? 1 : -1;
    state.active = true;
    state.cooldownMs = 0;
    state.x =
      state.dir === -1
        ? BRIDGE_RIGHT_EDGE + SPRITE_BEAM_PAD + 4
        : BRIDGE_LEFT_CLIP - TRAIN_TOTAL_WIDTH - SPRITE_BEAM_PAD - 4;
  }
}

/**
 * Advances the train smoothly using real elapsed time (deltaMs) for silky 60/120fps motion.
 * Returns true if the train flipped direction or toggled active state (so sprite redraws if needed).
 */
export function stepHorizontalTrain(
  state: HorizontalTrainState,
  deltaMs: number,
  boosted: boolean
): boolean {
  const dtSec = Math.min(0.05, Math.max(0, deltaMs / 1000));

  if (!state.active) {
    state.cooldownMs -= deltaMs;
    if (state.cooldownMs <= 0) {
      state.dir = state.dir === -1 ? 1 : -1;
      state.active = true;
      state.cooldownMs = 0;
      state.x =
        state.dir === -1
          ? BRIDGE_RIGHT_EDGE + SPRITE_BEAM_PAD + 4
          : BRIDGE_LEFT_CLIP - TRAIN_TOTAL_WIDTH - SPRITE_BEAM_PAD - 4;
      return true;
    }
    return false;
  }

  // Smooth, steady rail speed in 480-wide stage units per second
  const speedPxPerSec = boosted ? 118 : 64;
  state.x += state.dir * speedPxPerSec * dtSec;

  const exitedLeft =
    state.dir === -1 && state.x + TRAIN_TOTAL_WIDTH + SPRITE_BEAM_PAD < BRIDGE_LEFT_CLIP - 8;
  const exitedRight =
    state.dir === 1 && state.x - SPRITE_BEAM_PAD > BRIDGE_RIGHT_EDGE + 8;

  if (exitedLeft || exitedRight) {
    state.active = false;
    state.cooldownMs = randomIntervalMs();
    return true;
  }

  return false;
}

interface TrainPalette {
  outline: string;
  roof: string;
  roofHighlight: string;
  acUnit: string;
  bodyTop: string;
  bodyMain: string;
  bodyShade: string;
  stripeTop: string;
  stripeMain: string;
  doorFrame: string;
  doorInner: string;
  windowFrame: string;
  windowFill: string;
  windowHighlight: string;
  silhouette: string;
  undercarriage: string;
  wheel: string;
  headlight: string;
  headlightBeam: string;
  taillight: string;
  windowGlow: string;
}

function getPalette(timeOfDay: TimeOfDay): TrainPalette {
  if (timeOfDay === 'day') {
    return {
      outline: '#1B2233',
      roof: '#7B879E',
      roofHighlight: '#BCC8DE',
      acUnit: '#5D687E',
      bodyTop: '#DFE6F0',
      bodyMain: '#C7D1E0',
      bodyShade: '#8E9BB2',
      stripeTop: '#E07A47',
      stripeMain: '#2E5C94',
      doorFrame: '#7E8BA3',
      doorInner: '#B4C0D4',
      windowFrame: '#253147',
      windowFill: '#3B587E',
      windowHighlight: '#7DA6D4',
      silhouette: '#273A54',
      undercarriage: '#293040',
      wheel: '#141824',
      headlight: '#FFF9D8',
      headlightBeam: 'rgba(255, 250, 224, 0.22)',
      taillight: '#D9433B',
      windowGlow: 'rgba(255, 240, 200, 0)',
    };
  }
  if (timeOfDay === 'midnight') {
    return {
      outline: '#090C19',
      roof: '#272F4D',
      roofHighlight: '#475580',
      acUnit: '#1D243D',
      bodyTop: '#4A567C',
      bodyMain: '#384263',
      bodyShade: '#212842',
      stripeTop: '#C97848',
      stripeMain: '#213363',
      doorFrame: '#222A45',
      doorInner: '#303957',
      windowFrame: '#121629',
      windowFill: '#FFDC80',
      windowHighlight: '#FFF7D4',
      silhouette: '#B87D3B',
      undercarriage: '#101426',
      wheel: '#070912',
      headlight: '#FFF7D0',
      headlightBeam: 'rgba(255, 232, 162, 0.44)',
      taillight: '#FF4B42',
      windowGlow: 'rgba(255, 198, 92, 0.44)',
    };
  }
  // Sunset
  return {
    outline: '#191324',
    roof: '#5A4F6E',
    roofHighlight: '#C98A7A',
    acUnit: '#3F3652',
    bodyTop: '#9E8FA6',
    bodyMain: '#7C6E8A',
    bodyShade: '#4B405C',
    stripeTop: '#E88B52',
    stripeMain: '#394773',
    doorFrame: '#4C425E',
    doorInner: '#6D607D',
    windowFrame: '#20182E',
    windowFill: '#FFDF85',
    windowHighlight: '#FFF6D1',
    silhouette: '#C28246',
    undercarriage: '#1D1729',
    wheel: '#100C18',
    headlight: '#FFF5C4',
    headlightBeam: 'rgba(255, 224, 148, 0.36)',
    taillight: '#F54B42',
    windowGlow: 'rgba(255, 194, 96, 0.36)',
  };
}

function drawCarToSprite(
  ctx: CanvasRenderingContext2D,
  carX: number,
  carIndex: number,
  dir: -1 | 1,
  palette: TrainPalette,
  timeOfDay: TimeOfDay
) {
  const x = carX;
  const y = SPRITE_TOP_PAD;
  const railY = SPRITE_TOP_PAD + TRAIN_CAR_HEIGHT;
  const w = TRAIN_CAR_WIDTH;
  const h = TRAIN_CAR_HEIGHT;

  const isLeftCap = carIndex === 0;
  const isRightCap = carIndex === TRAIN_CAR_COUNT - 1;
  const isLeadLeft = dir === -1 && isLeftCap;
  const isLeadRight = dir === 1 && isRightCap;
  const isTailLeft = dir === 1 && isLeftCap;
  const isTailRight = dir === -1 && isRightCap;

  // 1. Warm light spill cast downward onto the steel truss bridge below lit passenger windows
  if (timeOfDay !== 'day') {
    const glowGrad = ctx.createLinearGradient(0, railY - 4, 0, railY + 12);
    glowGrad.addColorStop(0, palette.windowGlow);
    glowGrad.addColorStop(1, 'rgba(255, 190, 88, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(x + 4, railY - 2, w - 8, 13);
  }

  // 2. Sweeping horizontal headlight beam ahead of the lead cab
  if (isLeadLeft) {
    const beamGrad = ctx.createLinearGradient(x, 0, x - SPRITE_BEAM_PAD, 0);
    beamGrad.addColorStop(0, palette.headlightBeam);
    beamGrad.addColorStop(1, 'rgba(255, 232, 160, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(x, y + 11);
    ctx.lineTo(x - SPRITE_BEAM_PAD, y + 3);
    ctx.lineTo(x - SPRITE_BEAM_PAD, railY + 5);
    ctx.lineTo(x, y + 16);
    ctx.closePath();
    ctx.fill();
  } else if (isLeadRight) {
    const beamGrad = ctx.createLinearGradient(x + w, 0, x + w + SPRITE_BEAM_PAD, 0);
    beamGrad.addColorStop(0, palette.headlightBeam);
    beamGrad.addColorStop(1, 'rgba(255, 232, 160, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(x + w, y + 11);
    ctx.lineTo(x + w + SPRITE_BEAM_PAD, y + 3);
    ctx.lineTo(x + w + SPRITE_BEAM_PAD, railY + 5);
    ctx.lineTo(x + w, y + 16);
    ctx.closePath();
    ctx.fill();
  }

  // 3. Roofline HVAC / AC units
  ctx.fillStyle = palette.outline;
  ctx.fillRect(x + 12, y - 2, 14, 3);
  ctx.fillRect(x + 40, y - 2, 14, 3);
  ctx.fillStyle = palette.acUnit;
  ctx.fillRect(x + 13, y - 1, 12, 2);
  ctx.fillRect(x + 41, y - 1, 12, 2);
  ctx.fillStyle = palette.roofHighlight;
  ctx.fillRect(x + 14, y - 1, 10, 1);
  ctx.fillRect(x + 42, y - 1, 10, 1);

  // 4. Articulated dark bellows connector to the next car on the right
  if (!isRightCap) {
    ctx.fillStyle = palette.outline;
    ctx.fillRect(x + w, y + 2, TRAIN_COUPLER_GAP, h - 5);
    ctx.fillStyle = palette.undercarriage;
    ctx.fillRect(x + w + 1, y + 3, 1, h - 7);
  }

  // 5. Undercarriage & twin wheel bogies resting flush on the elevated rails
  ctx.fillStyle = palette.undercarriage;
  ctx.fillRect(x + 4, railY - 3, w - 8, 3);
  const bogiePositions = [x + 8, x + w - 18];
  for (const bx of bogiePositions) {
    ctx.fillStyle = palette.wheel;
    ctx.fillRect(bx, railY - 2, 10, 2);
    ctx.fillStyle = palette.bodyShade;
    ctx.fillRect(bx + 1, railY - 2, 2, 1);
    ctx.fillRect(bx + 7, railY - 2, 2, 1);
  }

  // 6. Main car chassis outer pixel frame
  ctx.fillStyle = palette.outline;
  ctx.fillRect(x + (isLeftCap ? 1 : 0), y, w - (isLeftCap ? 1 : 0) - (isRightCap ? 1 : 0), h - 2);
  ctx.fillRect(x, y + 2, w, h - 4);

  // Roof cap + highlight rim
  ctx.fillStyle = palette.roof;
  ctx.fillRect(x + 2, y + 1, w - 4, 2);
  ctx.fillStyle = palette.roofHighlight;
  ctx.fillRect(x + 3, y + 1, w - 6, 1);

  // Brushed side body panels
  ctx.fillStyle = palette.bodyTop;
  ctx.fillRect(x + 1, y + 3, w - 2, 4);
  ctx.fillStyle = palette.bodyMain;
  ctx.fillRect(x + 1, y + 7, w - 2, 6);
  ctx.fillStyle = palette.bodyShade;
  ctx.fillRect(x + 1, y + 15, w - 2, 2);

  // Signature two-tone horizontal transit stripe
  ctx.fillStyle = palette.stripeTop;
  ctx.fillRect(x + 1, y + 12, w - 2, 1);
  ctx.fillStyle = palette.stripeMain;
  ctx.fillRect(x + 1, y + 13, w - 2, 2);

  // 7. Sliding double passenger doors
  const doorOffsets = [15, 43];
  for (const dx of doorOffsets) {
    ctx.fillStyle = palette.doorFrame;
    ctx.fillRect(x + dx, y + 4, 8, 12);
    ctx.fillStyle = palette.doorInner;
    ctx.fillRect(x + dx + 1, y + 4, 6, 11);
    ctx.fillStyle = palette.outline;
    ctx.fillRect(x + dx + 4, y + 4, 1, 12);
    ctx.fillStyle = palette.windowFrame;
    ctx.fillRect(x + dx + 1, y + 5, 2, 5);
    ctx.fillRect(x + dx + 5, y + 5, 2, 5);
    ctx.fillStyle = palette.windowFill;
    ctx.fillRect(x + dx + 1, y + 6, 2, 3);
    ctx.fillRect(x + dx + 5, y + 6, 2, 3);
  }

  // 8. Wide panoramic passenger windows with subtle seated/standing silhouettes
  const windowBays = [
    { ox: 4, width: 9 },
    { ox: 25, width: 16 },
    { ox: 53, width: 9 },
  ];

  for (let b = 0; b < windowBays.length; b++) {
    const bay = windowBays[b];
    const wx = x + bay.ox;
    const wy = y + 5;
    ctx.fillStyle = palette.windowFrame;
    ctx.fillRect(wx, wy, bay.width, 6);
    ctx.fillStyle = palette.windowFill;
    ctx.fillRect(wx + 1, wy + 1, bay.width - 2, 4);
    ctx.fillStyle = palette.windowHighlight;
    ctx.fillRect(wx + 1, wy + 1, bay.width - 2, 1);

    if (bay.width >= 12) {
      ctx.fillStyle = palette.windowFrame;
      ctx.fillRect(wx + 8, wy, 1, 6);
      if ((carIndex + b) % 2 === 0) {
        ctx.fillStyle = palette.silhouette;
        ctx.fillRect(wx + 3, wy + 3, 2, 2);
        ctx.fillRect(wx + 11, wy + 2, 2, 3);
      } else {
        ctx.fillStyle = palette.silhouette;
        ctx.fillRect(wx + 5, wy + 2, 2, 3);
      }
    } else if ((carIndex + b) % 3 === 1) {
      ctx.fillStyle = palette.silhouette;
      ctx.fillRect(wx + 3, wy + 3, 2, 2);
    }
  }

  // 9. Headlights & Red Tail Lights on the cab ends
  if (isLeadLeft) {
    ctx.fillStyle = palette.headlight;
    ctx.fillRect(x, y + 12, 2, 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y + 12, 1, 1);
  } else if (isTailLeft) {
    ctx.fillStyle = palette.taillight;
    ctx.fillRect(x, y + 12, 2, 2);
  }

  if (isLeadRight) {
    ctx.fillStyle = palette.headlight;
    ctx.fillRect(x + w - 2, y + 12, 2, 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + w - 1, y + 12, 1, 1);
  } else if (isTailRight) {
    ctx.fillStyle = palette.taillight;
    ctx.fillRect(x + w - 2, y + 12, 2, 2);
  }
}

/**
 * Renders the full crisp 16-bit 5-car train once onto a dedicated pixel-art sprite canvas.
 * Moving this canvas via GPU translate3d gives buttery 60/120fps motion with zero pixel-snapping jitter.
 */
export function renderTrainSprite(
  canvas: HTMLCanvasElement,
  dir: -1 | 1,
  timeOfDay: TimeOfDay
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const palette = getPalette(timeOfDay);

  for (let i = 0; i < TRAIN_CAR_COUNT; i++) {
    const carX = SPRITE_BEAM_PAD + i * (TRAIN_CAR_WIDTH + TRAIN_COUPLER_GAP);
    drawCarToSprite(ctx, carX, i, dir, palette, timeOfDay);
  }
}

/**
 * Extends the horizontal steel truss railway bridge cleanly in front of the right brick building
 * (x = 423..480) during Day and Sunset so the tracks visibly pass in front of the right building
 * all the way to the screen edge across all three times of day (matching Midnight).
 */
export function drawRightBridgeExtension(ctx: CanvasRenderingContext2D, timeOfDay: TimeOfDay) {
  if (timeOfDay === 'midnight') return;

  const startX = 423;
  const endX = STAGE_W;
  const topY = 99;
  const botY = 116;

  const dark = timeOfDay === 'day' ? '#232A38' : '#1E1A2B';
  const mid = timeOfDay === 'day' ? '#4C566A' : '#3C3650';
  const hi = timeOfDay === 'day' ? '#7E8BA3' : '#6A5B78';

  // Top & bottom horizontal steel chords
  ctx.fillStyle = dark;
  ctx.fillRect(startX, topY, endX - startX, 3);
  ctx.fillRect(startX, botY - 2, endX - startX, 3);
  ctx.fillStyle = hi;
  ctx.fillRect(startX, topY + 1, endX - startX, 1);
  ctx.fillStyle = mid;
  ctx.fillRect(startX, botY - 1, endX - startX, 1);

  // Subtle dark translucent bridge backing so the X-truss reads cleanly over the brick facade
  ctx.fillStyle = timeOfDay === 'day' ? 'rgba(32, 38, 52, 0.42)' : 'rgba(22, 18, 34, 0.50)';
  ctx.fillRect(startX, topY + 3, endX - startX, botY - topY - 5);

  // Crisp pixel X-truss bays matching the main bridge rhythm (12px per bay)
  for (let bx = startX; bx < endX; bx += 12) {
    ctx.fillStyle = dark;
    ctx.fillRect(bx, topY + 2, 2, botY - topY - 3);
    ctx.fillStyle = mid;
    ctx.fillRect(bx + 1, topY + 3, 1, botY - topY - 5);

    // Diagonal cross-bracing pixels
    for (let step = 0; step < 10; step++) {
      const py = topY + 3 + Math.round((step / 9) * (botY - topY - 6));
      ctx.fillStyle = dark;
      ctx.fillRect(bx + 2 + step, py, 1, 1);
      ctx.fillRect(bx + 11 - step, py, 1, 1);
    }
  }
}
