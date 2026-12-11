import { useEffect, useRef, useState } from 'react';
import type {
  CupVessel,
  DrinkBaseType,
  DrinkToppingId,
  LatteArtPattern,
  MilkKind,
  TeaVariety,
} from '../types/bitdepth';

export type BaristaActiveAnim =
  | 'idle'
  | 'grinding'
  | 'pulling-espresso'
  | 'pouring-espresso'
  | 'steeping-tea'
  | 'melting-cocoa'
  | 'steaming-milk'
  | 'pouring-milk'
  | 'adding-ice'
  | 'topping-sugar'
  | 'topping-cream'
  | 'topping-cinnamon'
  | 'topping-whipped-cream'
  | 'topping-cocoa'
  | 'topping-caramel'
  | 'topping-honey'
  | 'topping-marshmallows'
  | 'latte-art'
  | 'serving';

export interface BaristaWorkstationCanvasProps {
  base: DrinkBaseType;
  teaVariety: TeaVariety;
  beansGround: boolean;
  baseBrewed: boolean;
  pulledShots: number;
  espressoShots: number;
  milk: MilkKind;
  milkSteamed: boolean;
  milkPoured: boolean;
  iced: boolean;
  vessel: CupVessel;
  latteArt: LatteArtPattern;
  toppings: DrinkToppingId[];
  activeAnim: BaristaActiveAnim;
  animStartedAt: number;
  onClickGrinder: () => void;
  onClickMachine: () => void;
  onClickPourEspresso: () => void;
  onClickSteamer: () => void;
}

const W = 420;
const H = 300;
const OUTLINE = '#231007';

type HoverZone = 'grinder' | 'machine' | 'shots' | 'steamer' | null;

export function getDrinkBasePalette(
  base: DrinkBaseType,
  teaVariety: TeaVariety = 'matcha'
): { body: string; light: string; crema: string } {
  if (base === 'espresso') {
    return { body: '#36190B', light: '#5E3017', crema: '#C9823C' };
  }
  if (base === 'hot-chocolate') {
    return { body: '#472112', light: '#733B22', crema: '#9E5D38' };
  }
  switch (teaVariety) {
    case 'matcha':
      return { body: '#589436', light: '#7EC253', crema: '#B5E38B' };
    case 'earl-grey':
      return { body: '#8C3918', light: '#B85528', crema: '#E38F4F' };
    case 'chai':
      return { body: '#A15A28', light: '#C97F44', crema: '#E8B57D' };
    case 'chamomile':
      return { body: '#C79022', light: '#E6B740', crema: '#FAE087' };
  }
}

export function getBlendedDrinkPalette(
  base: DrinkBaseType,
  teaVariety: TeaVariety = 'matcha',
  milk: MilkKind = 'none',
  milkPoured = false,
  hasCream = false
): { body: string; top: string } {
  const baseCol = getDrinkBasePalette(base, teaVariety);
  if (!milkPoured || milk === 'none' || milk === 'hot-water') {
    if (hasCream) {
      return { body: baseCol.light, top: '#F7E7CE' };
    }
    return { body: baseCol.body, top: baseCol.crema };
  }

  if (base === 'espresso') {
    return milk === 'oat'
      ? { body: '#C49468', top: '#F2E4CE' }
      : { body: '#BA8556', top: '#F7ECDB' };
  }
  if (base === 'hot-chocolate') {
    return { body: '#7A462C', top: '#C79675' };
  }
  switch (teaVariety) {
    case 'matcha':
      return { body: '#8BC767', top: '#DBF2C2' };
    case 'earl-grey':
      return { body: '#C98F63', top: '#F5E2CA' };
    case 'chai':
      return { body: '#CE9A6B', top: '#F5E4C8' };
    case 'chamomile':
      return { body: '#E8C976', top: '#FCF2CE' };
  }
}

export function BaristaWorkstationCanvas(props: BaristaWorkstationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const [hoverZone, setHoverZone] = useState<HoverZone>(null);
  const hoverZoneRef = useRef<HoverZone>(null);
  hoverZoneRef.current = hoverZone;

  const resolveZone = (clientX: number, clientY: number): HoverZone => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((clientX - rect.left) / rect.width) * W;
    const y = ((clientY - rect.top) / rect.height) * H;
    const p = propsRef.current;

    // Left steel grinder + tamping mat
    if (x >= 10 && x <= 98 && y >= 50 && y <= 284) return 'grinder';

    // When espresso shots are pulled and sitting on the scales, clicking the shot glasses or hero cup pours them!
    if (p.base === 'espresso' && p.pulledShots > 0) {
      if (x >= 138 && x <= 272 && y >= 186 && y <= 258) return 'shots';
      if (x >= 332 && x <= 412 && y >= 198 && y <= 278) return 'shots';
    }

    // Center antique-brass espresso machine
    if (x >= 106 && x <= 296 && y >= 32 && y <= 278) return 'machine';

    // Right steam wand & cup workspace
    if (x >= 296 && x <= 414 && y >= 110 && y <= 284) return 'steamer';
    return null;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setHoverZone(resolveZone(e.clientX, e.clientY));
  };

  const handlePointerLeave = () => {
    setHoverZone(null);
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const zone = resolveZone(e.clientX, e.clientY);
    if (zone === 'grinder') props.onClickGrinder();
    else if (zone === 'shots') props.onClickPourEspresso();
    else if (zone === 'machine') props.onClickMachine();
    else if (zone === 'steamer') props.onClickSteamer();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const bootMs = performance.now();

    const px = (x: number, y: number, w: number, h: number, fill: string, outline?: string) => {
      const rx = Math.round(x);
      const ry = Math.round(y);
      const rw = Math.round(w);
      const rh = Math.round(h);
      if (outline) {
        ctx.fillStyle = outline;
        ctx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
      }
      ctx.fillStyle = fill;
      ctx.fillRect(rx, ry, rw, rh);
    };

    // Authentic 16-bit SNES checkerboard pixel dither band for rich smooth shading transitions
    const ditherRect = (
      x: number,
      y: number,
      w: number,
      h: number,
      color: string,
      density: 1 | 2 = 1
    ) => {
      const rx = Math.round(x);
      const ry = Math.round(y);
      const rw = Math.round(w);
      const rh = Math.round(h);
      ctx.fillStyle = color;
      const step = density === 1 ? 2 : 3;
      for (let dy = 0; dy < rh; dy += 1) {
        for (let dx = (dy % 2) * 1; dx < rw; dx += step) {
          ctx.fillRect(rx + dx, ry + dy, 1, 1);
        }
      }
    };

    const drawPixelCircle = (
      cx: number,
      cy: number,
      r: number,
      fill: string,
      stroke?: string
    ) => {
      const icx = Math.round(cx);
      const icy = Math.round(cy);
      if (stroke) {
        ctx.fillStyle = stroke;
        const sr = r + 1;
        for (let dy = -sr; dy <= sr; dy += 1) {
          const span = Math.floor(Math.sqrt(sr * sr - dy * dy));
          ctx.fillRect(icx - span, icy + dy, span * 2 + 1, 1);
        }
      }
      ctx.fillStyle = fill;
      for (let dy = -r; dy <= r; dy += 1) {
        const span = Math.floor(Math.sqrt(r * r - dy * dy));
        ctx.fillRect(icx - span, icy + dy, span * 2 + 1, 1);
      }
    };

    const drawEdisonBulb = (cx: number, cy: number, flicker: number) => {
      // Dark iron pendant cord from ceiling cornice
      ctx.fillStyle = '#1E0E07';
      ctx.fillRect(cx - 1, 0, 2, cy - 11);
      // Warm antique-bronze lamp socket
      px(cx - 3, cy - 12, 6, 5, '#59341B', OUTLINE);
      ctx.fillStyle = '#9E6435';
      ctx.fillRect(cx - 2, cy - 11, 2, 3);
      px(cx - 4, cy - 7, 8, 2, '#734423', OUTLINE);

      // Soft concentric golden amber pixel-glow aura
      ctx.fillStyle = `rgba(255, 186, 66, ${0.14 + flicker * 0.03})`;
      drawPixelCircle(cx, cy + 3, 22, `rgba(255, 186, 66, ${0.12 + flicker * 0.025})`);
      drawPixelCircle(cx, cy + 3, 14, `rgba(255, 210, 102, ${0.22 + flicker * 0.04})`);

      // Teardrop Edison glass bulb
      px(cx - 5, cy - 4, 10, 11, '#F2AE3E', '#5C2F10');
      px(cx - 4, cy + 7, 8, 3, '#E89B32', '#5C2F10');
      ctx.fillStyle = '#FFD770';
      ctx.fillRect(cx - 4, cy - 3, 8, 9);
      ctx.fillStyle = '#FFF3BD';
      ctx.fillRect(cx - 3, cy - 1, 6, 6);
      // Glowing filament loop
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - 1, cy - 2, 1, 6);
      ctx.fillRect(cx + 1, cy - 2, 1, 6);
      ctx.fillRect(cx - 1, cy + 3, 3, 1);
      // Glass specular glint on left curve
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - 4, cy - 2, 1, 3);
    };

    const drawTopMug = (
      x: number,
      y: number,
      w: number,
      h: number,
      body: string,
      hi: string,
      midShade: string,
      deepShade: string
    ) => {
      // Soft contact shadow cast onto chrome warmer tray
      ctx.fillStyle = 'rgba(26, 10, 4, 0.35)';
      ctx.fillRect(x + 2, y + h, w + 2, 2);
      // Curved handle on right
      px(x + w, y + 4, 5, h - 8, midShade, OUTLINE);
      ctx.fillStyle = hi;
      ctx.fillRect(x + w, y + 5, 3, 2);
      ctx.fillStyle = '#4B230E';
      ctx.fillRect(x + w + 1, y + 7, 2, h - 13);
      // Cylindrical 4-tone ceramic mug body (matches Coffee Shop counter mugs!)
      px(x, y, w, h, body, OUTLINE);
      ctx.fillStyle = hi;
      ctx.fillRect(x + 2, y + 1, 3, h - 3);
      ctx.fillStyle = 'rgba(255, 250, 236, 0.65)';
      ctx.fillRect(x + 3, y + 2, 1, h - 5);
      ctx.fillStyle = midShade;
      ctx.fillRect(x + w - 6, y + 1, 3, h - 2);
      ctx.fillStyle = deepShade;
      ctx.fillRect(x + w - 3, y + 1, 3, h - 2);
      // Subtle lower curvature bounce shadow & crisp top rim highlight
      ctx.fillStyle = deepShade;
      ctx.fillRect(x + 1, y + h - 2, w - 2, 2);
      ctx.fillStyle = '#FFF3DF';
      ctx.fillRect(x + 1, y, w - 2, 1);
    };

    const drawRotaryKnob = (cx: number, cy: number, rotated: boolean) => {
      // Cast drop shadow below knob onto brass fascia
      drawPixelCircle(cx + 1, cy + 2, 8, 'rgba(42, 18, 6, 0.45)');
      drawPixelCircle(cx, cy, 8, '#2F2522', OUTLINE);
      drawPixelCircle(cx, cy, 6, '#4D3E38');
      // Curved top-left warm Edison rim highlight
      ctx.fillStyle = '#7A6459';
      ctx.fillRect(cx - 5, cy - 5, 5, 2);
      ctx.fillRect(cx - 5, cy - 3, 2, 3);
      // Chrome center cap
      drawPixelCircle(cx, cy, 3, '#BFC9D1', OUTLINE);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - 2, cy - 2, 2, 2);
      ctx.fillStyle = '#6C7780';
      ctx.fillRect(cx + 1, cy + 1, 2, 1);
      // Indicator notch
      ctx.fillStyle = rotated ? '#FFE38A' : '#E5DDD3';
      if (rotated) {
        ctx.fillRect(cx + 3, cy - 1, 4, 2);
      } else {
        ctx.fillRect(cx - 1, cy - 7, 2, 4);
      }
    };

    const drawGrouphead = (cx: number, active: boolean) => {
      // Soft ambient shadow cast onto brushed steel bay backplate
      ctx.fillStyle = 'rgba(26, 14, 8, 0.34)';
      ctx.fillRect(cx - 16, 122, 36, 20);
      ctx.fillRect(cx - 12, 142, 28, 16);

      // Heavy machined chrome grouphead cylinder (5-tone cylindrical ramp)
      px(cx - 17, 121, 34, 14, '#AEB9C2', OUTLINE);
      ctx.fillStyle = '#F2F7FA';
      ctx.fillRect(cx - 14, 122, 4, 12);
      ctx.fillStyle = '#D2DCE3';
      ctx.fillRect(cx - 10, 122, 5, 12);
      ctx.fillStyle = '#7E8A94';
      ctx.fillRect(cx + 6, 122, 5, 12);
      ctx.fillStyle = '#535D66';
      ctx.fillRect(cx + 11, 122, 5, 12);
      // Top overhang shadow from brass fascia
      ctx.fillStyle = 'rgba(28, 14, 7, 0.38)';
      ctx.fillRect(cx - 16, 121, 32, 3);
      // Lower beveled recess
      ctx.fillStyle = '#4B545C';
      ctx.fillRect(cx - 16, 132, 32, 3);

      // Polished brass dispersion ring with curved specular highlight
      px(cx - 14, 136, 28, 5, '#CC943C', OUTLINE);
      ctx.fillStyle = '#FFF0B3';
      ctx.fillRect(cx - 11, 137, 5, 3);
      ctx.fillStyle = '#915F1C';
      ctx.fillRect(cx + 5, 137, 4, 3);
      ctx.fillStyle = '#633D0E';
      ctx.fillRect(cx + 9, 137, 4, 3);

      // Locking chrome portafilter basket + side ears
      px(cx - 17, 143, 34, 4, '#929EA8', OUTLINE);
      ctx.fillStyle = '#DDE5EC';
      ctx.fillRect(cx - 15, 144, 6, 2);
      px(cx - 12, 142, 24, 10, '#9DA8B2', OUTLINE);
      ctx.fillStyle = '#EBF2F7';
      ctx.fillRect(cx - 10, 143, 4, 8);
      ctx.fillStyle = '#66727D';
      ctx.fillRect(cx + 4, 143, 4, 8);
      ctx.fillStyle = '#48525B';
      ctx.fillRect(cx + 8, 143, 3, 8);
      ctx.fillStyle = '#414A52';
      ctx.fillRect(cx - 11, 150, 22, 2);

      // Twin chrome pouring spouts underneath basket
      px(cx - 6, 153, 4, 10, '#B8C3CC', OUTLINE);
      px(cx + 2, 153, 4, 10, '#B8C3CC', OUTLINE);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - 5, 154, 1, 8);
      ctx.fillRect(cx + 3, 154, 1, 8);
      ctx.fillStyle = '#5F6A73';
      ctx.fillRect(cx - 3, 154, 1, 8);
      ctx.fillRect(cx + 5, 154, 1, 8);

      // Front-facing ergonomic walnut & brass portafilter handle pointing straight forward
      px(cx - 5, 146, 10, 14, '#592E16', OUTLINE);
      ctx.fillStyle = '#995930';
      ctx.fillRect(cx - 4, 147, 3, 11);
      ctx.fillStyle = '#733D1E';
      ctx.fillRect(cx - 1, 147, 3, 11);
      ctx.fillStyle = '#331709';
      ctx.fillRect(cx + 2, 147, 3, 11);
      // Brass ferrule & glossy circular end cap facing viewer
      px(cx - 6, 157, 12, 7, '#CC943C', OUTLINE);
      ctx.fillStyle = active ? '#FFF1B8' : '#F5CF7A';
      ctx.fillRect(cx - 5, 158, 7, 3);
      ctx.fillStyle = '#7D4F15';
      ctx.fillRect(cx + 2, 160, 4, 3);
      ctx.fillStyle = '#36180A';
      ctx.fillRect(cx - 2, 159, 4, 3);
    };

    const drawScaleAndShotGlass = (
      cx: number,
      hasPulledShot: boolean,
      isPulling: boolean,
      isLiftedForPour: boolean,
      pullProgress: number,
      t: number,
      idx: number
    ) => {
      // Cast shadow of digital scale onto chrome drip grate
      ctx.fillStyle = 'rgba(20, 10, 5, 0.42)';
      ctx.fillRect(cx - 22, 227, 46, 26);

      // Sleek front-facing warm ivory & silver digital espresso scale
      px(cx - 23, 217, 46, 10, '#EFE6DA', OUTLINE);
      ctx.fillStyle = '#FFFDF9';
      ctx.fillRect(cx - 21, 218, 42, 3);
      ctx.fillStyle = '#D4C6B4';
      ctx.fillRect(cx - 21, 224, 42, 3);
      ctx.fillStyle = '#B8A895';
      ctx.fillRect(cx + 14, 218, 8, 9);

      // Scale front bezel with curved bevel shading
      px(cx - 21, 228, 42, 22, '#E2D6C6', OUTLINE);
      ctx.fillStyle = '#FFF9F0';
      ctx.fillRect(cx - 20, 229, 5, 20);
      ctx.fillStyle = '#BFAEA0';
      ctx.fillRect(cx + 13, 229, 7, 20);
      ctx.fillStyle = '#A89787';
      ctx.fillRect(cx - 20, 247, 40, 3);

      // Dark LCD display with subtle diagonal glass sheen
      px(cx - 16, 232, 32, 13, '#1D2228', OUTLINE);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(cx - 15, 233, 12, 11);

      // Live extraction weight bars inside LCD
      const bars = isPulling
        ? Math.max(1, Math.round(pullProgress * 8))
        : hasPulledShot && !isLiftedForPour
          ? 8
          : 1;
      for (let b = 0; b < 8; b += 1) {
        ctx.fillStyle =
          b < bars
            ? isPulling
              ? '#7EF29D'
              : hasPulledShot && !isLiftedForPour
                ? '#FFCC6B'
                : '#455360'
            : '#2A323B';
        ctx.fillRect(cx - 13 + b * 3 + (b >= 4 ? 1 : 0), 236, 2, 5);
      }

      // If this shot glass is currently lifted to pour into the hero cup, leave the scale platform clear!
      if (isLiftedForPour) {
        ctx.fillStyle = 'rgba(130, 108, 88, 0.35)';
        ctx.fillRect(cx - 8, 220, 16, 3);
        return;
      }

      // Soft contact shadow under shot glass
      ctx.fillStyle = 'rgba(42, 24, 14, 0.35)';
      ctx.fillRect(cx - 9, 215, 20, 3);

      // Demitasse clear glass shot cup centered on scale platform
      const gx = cx - 10;
      const gy = 192;
      px(gx, gy, 20, 24, 'rgba(220, 236, 244, 0.72)', OUTLINE);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.fillRect(gx + 2, gy + 2, 16, 20);
      ctx.fillStyle = 'rgba(70, 92, 110, 0.2)';
      ctx.fillRect(gx + 13, gy + 2, 5, 20);

      if (isPulling) {
        const wobble = Math.round(Math.sin(t * 26 + idx) * 0.6);
        const fillH = Math.max(3, Math.round(pullProgress * 18));
        const liquidTop = gy + 22 - fillH;

        // Twin rich dark espresso + golden crema streams from spouts
        ctx.fillStyle = '#331509';
        ctx.fillRect(cx - 5 + wobble, 164, 3, liquidTop - 162);
        ctx.fillRect(cx + 2 + wobble, 164, 3, liquidTop - 162);
        ctx.fillStyle = '#DE9344';
        ctx.fillRect(cx - 4 + wobble, 164, 1, liquidTop - 164);
        ctx.fillRect(cx + 3 + wobble, 164, 1, liquidTop - 164);

        // Rising espresso body + golden tiger crema
        ctx.fillStyle = '#331509';
        ctx.fillRect(gx + 2, liquidTop, 16, fillH);
        ctx.fillStyle = '#522510';
        ctx.fillRect(gx + 2, liquidTop, 7, fillH);
        ctx.fillStyle = '#D68B3F';
        ctx.fillRect(gx + 2, liquidTop, 16, Math.min(4, fillH));
        ctx.fillStyle = '#FAE09B';
        ctx.fillRect(gx + 4, liquidTop, 9, 1);

        // Aroma wisp
        const sy = gy - 4 - Math.round((t * 16 + idx * 5) % 10);
        ctx.fillStyle = 'rgba(255, 246, 232, 0.7)';
        ctx.fillRect(cx - 1, sy, 2, 4);
      } else if (hasPulledShot) {
        // Freshly pulled espresso shot gleaming & waiting to be poured!
        ctx.fillStyle = '#2E1308';
        ctx.fillRect(gx + 2, gy + 5, 16, 17);
        ctx.fillStyle = '#4F240F';
        ctx.fillRect(gx + 2, gy + 5, 7, 17);
        ctx.fillStyle = '#D68B3F';
        ctx.fillRect(gx + 2, gy + 4, 16, 4);
        ctx.fillStyle = '#FAE09B';
        ctx.fillRect(gx + 4, gy + 4, 9, 1);

        // Subtle rising hot espresso steam & golden sparkle invite to pour!
        const sy = gy - 4 - Math.round((t * 12 + idx * 5) % 10);
        ctx.fillStyle = 'rgba(255, 244, 224, 0.58)';
        ctx.fillRect(cx - 1, sy, 2, 4);
        if (Math.sin(t * 5.5 + idx) > 0.35) {
          ctx.fillStyle = '#FFE9A3';
          ctx.fillRect(cx + 9, gy - 4, 3, 1);
          ctx.fillRect(cx + 10, gy - 5, 1, 3);
        }
      }

      // Crisp glass vertical specular highlight & thick base
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.fillRect(gx + 3, gy + 3, 2, 18);
      ctx.fillStyle = '#C7DCE6';
      ctx.fillRect(gx + 2, gy + 21, 16, 2);
    };

    const render = (now: number) => {
      const t = (now - bootMs) / 1000;
      const p = propsRef.current;
      const hovered = hoverZoneRef.current;
      const animElapsed = Math.max(0, (now - p.animStartedAt) / 1000);
      const animProgress = Math.min(1, animElapsed / 0.95);
      const bulbFlicker = Math.sin(t * 4.2) * 0.5 + 0.5;

      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, W, H);

      // ================================================================
      // 1. WARM WALNUT CAFÉ WALL WITH WOOD GRAIN, DITHERED SHADOWS &
      //    HANGING EDISON BULBS (Matched to Coffee Shop Diorama!)
      // ================================================================
      const plankColors = ['#733917', '#663012', '#6E3616', '#5F2C10'];
      for (let i = 0; i < Math.ceil(W / 28); i += 1) {
        const x = i * 28;
        ctx.fillStyle = plankColors[i % plankColors.length];
        ctx.fillRect(x, 0, 28, 184);

        // Subtle organic vertical wood-grain streaks inside each plank
        ctx.fillStyle = 'rgba(42, 16, 5, 0.24)';
        ctx.fillRect(x + 7 + (i % 3) * 3, 14, 1, 152);
        ctx.fillRect(x + 18 - (i % 2) * 4, 24, 2, 134);
        ctx.fillStyle = 'rgba(180, 108, 52, 0.16)';
        ctx.fillRect(x + 11 + (i % 2) * 5, 18, 1, 146);

        // Plank vertical bevel seam (deep groove + warm lit edge)
        ctx.fillStyle = '#381707';
        ctx.fillRect(x, 0, 2, 184);
        ctx.fillStyle = '#8C4B23';
        ctx.fillRect(x + 2, 0, 1, 184);
      }

      // Rich ceiling cornice overhang + authentic 16-bit dithered top wall shadow
      ctx.fillStyle = '#3A1808';
      ctx.fillRect(0, 0, W, 10);
      ctx.fillStyle = '#54260D';
      ctx.fillRect(0, 2, W, 4);
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(0, 10, W, 2);
      ctx.fillStyle = 'rgba(22, 8, 3, 0.42)';
      ctx.fillRect(0, 12, W, 8);
      ditherRect(0, 20, W, 10, 'rgba(22, 8, 3, 0.34)', 1);
      ditherRect(0, 30, W, 10, 'rgba(22, 8, 3, 0.18)', 2);

      // Warm golden light pools on walnut wall beneath the two Edison bulbs
      drawPixelCircle(94, 46, 52, 'rgba(255, 192, 82, 0.08)');
      drawPixelCircle(94, 38, 32, 'rgba(255, 206, 104, 0.11)');
      drawPixelCircle(314, 46, 52, 'rgba(255, 192, 82, 0.08)');
      drawPixelCircle(314, 38, 32, 'rgba(255, 206, 104, 0.11)');

      // Horizontal wall chair rail behind counter with deep cast shadow
      ctx.fillStyle = 'rgba(24, 9, 3, 0.32)';
      ctx.fillRect(0, 165, W, 5);
      px(0, 170, W, 12, '#59290F', OUTLINE);
      ctx.fillStyle = '#9E582A';
      ctx.fillRect(0, 171, W, 2);
      ctx.fillStyle = '#753916';
      ctx.fillRect(0, 173, W, 4);
      ctx.fillStyle = '#381707';
      ctx.fillRect(0, 179, W, 3);

      // High right wooden café wall shelf + deep cast shadow beneath
      ctx.fillStyle = 'rgba(20, 8, 3, 0.48)';
      ctx.fillRect(327, 56, 86, 10);
      ditherRect(327, 66, 86, 6, 'rgba(20, 8, 3, 0.28)', 1);

      px(326, 48, 86, 7, '#82421A', OUTLINE);
      ctx.fillStyle = '#C2743B';
      ctx.fillRect(327, 49, 84, 2);
      ctx.fillStyle = '#4B2009';
      ctx.fillRect(327, 53, 84, 2);
      px(334, 56, 5, 7, '#471F0A', OUTLINE);
      px(398, 56, 5, 7, '#471F0A', OUTLINE);

      // Bottle 1: Vanilla Syrup (cylindrical shaded glass + amber glow)
      px(335, 22, 13, 25, '#C98A32', OUTLINE);
      px(338, 16, 7, 6, '#DECCB8', OUTLINE);
      ctx.fillStyle = '#FFE39C';
      ctx.fillRect(337, 23, 3, 22);
      ctx.fillStyle = '#8F5A17';
      ctx.fillRect(344, 23, 3, 23);
      px(337, 30, 9, 10, '#F5EBDC');
      ctx.fillStyle = '#7A421E';
      ctx.fillRect(339, 34, 5, 2);
      ctx.fillStyle = '#D6C4AE';
      ctx.fillRect(343, 30, 3, 10);

      // Bottle 2: Sage Matcha / Herb Syrup
      px(356, 24, 13, 23, '#52854C', OUTLINE);
      px(359, 18, 7, 6, '#B8976A', OUTLINE);
      ctx.fillStyle = '#8AC480';
      ctx.fillRect(358, 25, 3, 20);
      ctx.fillStyle = '#335930';
      ctx.fillRect(365, 25, 3, 21);
      px(358, 31, 9, 9, '#F5EBDC');
      ctx.fillStyle = '#3E6639';
      ctx.fillRect(360, 35, 5, 2);
      ctx.fillStyle = '#D6C4AE';
      ctx.fillRect(364, 31, 3, 9);

      // Jar 3: Whole Roasted Coffee Bean Jar
      px(378, 27, 24, 20, '#C7DCE6', OUTLINE);
      px(380, 22, 20, 5, '#85451C', OUTLINE);
      ctx.fillStyle = '#BA6F3B';
      ctx.fillRect(382, 23, 8, 2);
      ctx.fillStyle = '#47200D';
      ctx.fillRect(380, 32, 20, 14);
      ctx.fillStyle = '#783E1E';
      ctx.fillRect(382, 34, 4, 3);
      ctx.fillRect(390, 36, 4, 3);
      ctx.fillRect(385, 40, 4, 3);
      ctx.fillStyle = '#2B1106';
      ctx.fillRect(394, 33, 6, 13);
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.fillRect(381, 28, 2, 17);

      // Hanging Warm Glowing Edison Pendant Bulbs (signature Coffee Shop touch!)
      drawEdisonBulb(94, 26, bulbFlicker);
      drawEdisonBulb(314, 26, 1 - bulbFlicker);

      // Ambient Wall Shadows behind Grinder & Brass Machine
      ctx.fillStyle = 'rgba(20, 8, 3, 0.36)';
      ctx.fillRect(16, 62, 68, 122);
      ctx.fillRect(102, 68, 206, 116);

      // Sunlit Mahogany Bar Countertop with rich wood depth & warm light reflection
      ctx.fillStyle = '#8F4C1E';
      ctx.fillRect(0, 183, W, 100);
      ctx.fillStyle = '#A85E29';
      ctx.fillRect(0, 192, W, 76);
      ctx.fillStyle = '#BF7134';
      ctx.fillRect(0, 202, W, 42);
      ditherRect(0, 190, W, 5, '#8F4C1E', 1);
      ditherRect(0, 244, W, 6, '#9E5524', 1);
      ditherRect(0, 268, W, 12, '#7D4018', 1);

      // Deep back-edge wall/counter junction ambient occlusion
      ctx.fillStyle = 'rgba(26, 10, 4, 0.55)';
      ctx.fillRect(0, 183, W, 5);
      ditherRect(0, 188, W, 4, 'rgba(26, 10, 4, 0.28)', 1);

      // Subtle warm golden Edison bounce reflections & horizontal mahogany wood grain streaks
      ctx.fillStyle = 'rgba(255, 212, 138, 0.22)';
      ctx.fillRect(14, 208, 86, 2);
      ctx.fillRect(312, 204, 96, 3);
      ctx.fillRect(322, 242, 82, 2);
      ctx.fillStyle = 'rgba(54, 22, 8, 0.22)';
      ctx.fillRect(8, 232, 96, 1);
      ctx.fillRect(306, 226, 108, 1);
      ctx.fillRect(316, 274, 96, 1);

      // Front Counter Bevel Lip & Lower Mahogany Cabinetry
      px(0, 282, W, 9, '#7A3D16', OUTLINE);
      ctx.fillStyle = '#E89F58';
      ctx.fillRect(0, 283, W, 2);
      ctx.fillStyle = '#B86A2E';
      ctx.fillRect(0, 285, W, 2);
      ctx.fillStyle = '#471E09';
      ctx.fillRect(0, 289, W, 2);
      ctx.fillStyle = '#331407';
      ctx.fillRect(0, 292, W, 8);
      ditherRect(0, 292, W, 4, '#240E05', 1);

      // ================================================================
      // 2. LEFT STATION: FRONT-FACING CHARCOAL STEEL BURR GRINDER
      // ================================================================
      // Multi-layered contact shadow under grinder & tamping mat
      ctx.fillStyle = 'rgba(26, 10, 4, 0.5)';
      ctx.fillRect(16, 229, 66, 7);
      ctx.fillRect(13, 275, 88, 6);
      ditherRect(14, 235, 70, 3, 'rgba(26, 10, 4, 0.28)', 1);

      // Clear Tapered Glass Bean Hopper Lid
      px(18, 56, 60, 7, '#3D444C', OUTLINE);
      ctx.fillStyle = '#7C8691';
      ctx.fillRect(20, 57, 26, 2);
      ctx.fillStyle = '#2A2F36';
      ctx.fillRect(54, 57, 22, 5);
      px(41, 51, 14, 5, '#7E8891', OUTLINE);
      ctx.fillStyle = '#E0E8EE';
      ctx.fillRect(43, 52, 6, 2);

      // Glass hopper walls with curved interior glass depth
      px(21, 64, 54, 54, '#CBE0EB', OUTLINE);
      ctx.fillStyle = '#9FBAC9';
      ctx.fillRect(23, 66, 50, 50);
      ctx.fillStyle = '#E3F1F7';
      ctx.fillRect(23, 66, 12, 50);
      ctx.fillStyle = '#7C98A8';
      ctx.fillRect(62, 66, 11, 50);

      // Organic Staggered Roasted Coffee Beans Pile (rich warm depth shading!)
      ctx.fillStyle = '#3D1A0A';
      ctx.fillRect(23, 81, 50, 35);
      // Curved top mound contour of coffee beans
      ctx.fillStyle = '#4F2410';
      ctx.fillRect(27, 79, 42, 4);
      ctx.fillRect(34, 77, 28, 3);
      for (let row = 0; row < 6; row += 1) {
        const count = row === 0 ? 5 : 7;
        for (let col = 0; col < count; col += 1) {
          const jitterX =
            p.activeAnim === 'grinding'
              ? Math.round(Math.sin(t * 28 + row * 2 + col) * 2)
              : ((row * 3 + col * 5) % 3) - 1;
          const jitterY =
            p.activeAnim === 'grinding'
              ? Math.round((t * 22 + row * 4 + col * 3) % 5)
              : ((row + col) % 2);
          const bx = (row === 0 ? 31 : 24) + col * 7 + (row % 2) * 3 + jitterX;
          const by = 80 + row * 5 + jitterY;
          if (bx >= 23 && bx <= 67 && by >= 79 && by <= 112) {
            const isDeep = row >= 4 || col >= 5;
            ctx.fillStyle = isDeep
              ? '#2B1106'
              : (row + col) % 2 === 0
                ? '#693418'
                : '#4A210D';
            ctx.fillRect(bx, by, 5, 4);
            if (!isDeep) {
              ctx.fillStyle = '#99572E';
              ctx.fillRect(bx + 1, by, 2, 1);
            }
          }
        }
      }
      // Curved glass shadow & specular reflection stripes on hopper
      ctx.fillStyle = 'rgba(20, 10, 5, 0.25)';
      ctx.fillRect(23, 106, 50, 10);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.fillRect(25, 67, 3, 47);
      ctx.fillRect(30, 68, 1, 44);
      ctx.fillStyle = 'rgba(255, 240, 210, 0.35)';
      ctx.fillRect(67, 69, 2, 43);

      // Steel burr adjustment collar with recessed shadow
      px(23, 119, 50, 10, '#8D98A3', OUTLINE);
      ctx.fillStyle = '#E3EBF2';
      ctx.fillRect(25, 120, 11, 8);
      ctx.fillStyle = '#555E68';
      ctx.fillRect(58, 120, 14, 8);
      ctx.fillStyle = '#434B54';
      for (let n = 0; n < 7; n += 1) {
        ctx.fillRect(27 + n * 7, 121, 2, 6);
      }

      // Main Cylindrical Brushed Charcoal Steel Grinder Chassis (5-tone ramp!)
      px(22, 130, 52, 92, '#626C75', OUTLINE);
      ctx.fillStyle = '#9CA7B2';
      ctx.fillRect(24, 131, 6, 90);
      ctx.fillStyle = '#7E8994';
      ctx.fillRect(30, 131, 8, 90);
      ctx.fillStyle = '#4B535C';
      ctx.fillRect(57, 131, 8, 90);
      ctx.fillStyle = '#363C44';
      ctx.fillRect(65, 131, 8, 90);
      // Top shadow directly under burr collar
      ctx.fillStyle = 'rgba(18, 10, 6, 0.42)';
      ctx.fillRect(23, 131, 50, 4);
      ditherRect(23, 135, 50, 3, 'rgba(18, 10, 6, 0.2)', 1);

      // Front Digital Dose Display + Glowing Status LED
      px(30, 139, 36, 18, '#1E2329', OUTLINE);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(31, 140, 14, 15);
      const isGrinding = p.activeAnim === 'grinding';
      ctx.fillStyle = isGrinding ? '#75F59A' : '#F2C066';
      ctx.fillRect(34, 145, 18, 6);
      ctx.fillStyle = '#1E2329';
      ctx.fillRect(39, 145, 2, 6);
      ctx.fillRect(46, 145, 2, 6);
      px(56, 145, 6, 6, isGrinding ? '#75F59A' : '#B5573C', OUTLINE);

      // Front Dosing Chute with recessed inner cavity shadow
      ctx.fillStyle = 'rgba(18, 10, 6, 0.38)';
      ctx.fillRect(39, 164, 20, 18);
      px(40, 162, 16, 16, '#96A1AB', OUTLINE);
      ctx.fillStyle = '#E3EBF2';
      ctx.fillRect(42, 163, 4, 14);
      ctx.fillStyle = '#57616B';
      ctx.fillRect(51, 163, 4, 14);
      ctx.fillStyle = '#241007';
      ctx.fillRect(43, 173, 10, 5);

      // Twin Steel Portafilter Fork Arms + cast shadow
      ctx.fillStyle = 'rgba(18, 10, 6, 0.35)';
      ctx.fillRect(34, 199, 30, 4);
      px(33, 194, 30, 5, '#AEB8C2', OUTLINE);
      ctx.fillStyle = '#F2F6FA';
      ctx.fillRect(35, 195, 26, 2);

      // Grinder Catch Base with warm rim bounce
      px(18, 222, 60, 9, '#444B54', OUTLINE);
      ctx.fillStyle = '#7C8691';
      ctx.fillRect(20, 223, 28, 3);
      ctx.fillStyle = '#2A2F36';
      ctx.fillRect(54, 223, 22, 7);

      // Dark Rubber Tamping Mat with warm directional top rim & recessed ring shadow
      px(12, 240, 84, 35, '#3A3437', OUTLINE);
      ctx.fillStyle = '#595054';
      ctx.fillRect(14, 241, 80, 3);
      ctx.fillStyle = '#262124';
      ctx.fillRect(14, 269, 80, 5);
      ditherRect(14, 263, 80, 6, '#2D272A', 1);
      drawPixelCircle(44, 258, 11, '#2C272A', '#524A4E');
      drawPixelCircle(44, 259, 9, '#242023');

      // Resting Brass & Walnut Tamper with cast shadow onto mat
      const isTampingNow = isGrinding && animProgress >= 0.58;
      if (!isTampingNow) {
        ctx.fillStyle = 'rgba(16, 10, 8, 0.52)';
        ctx.fillRect(70, 263, 21, 5);
        px(68, 257, 20, 7, '#CC943C', OUTLINE);
        ctx.fillStyle = '#FFF0B3';
        ctx.fillRect(70, 258, 6, 5);
        ctx.fillStyle = '#825418';
        ctx.fillRect(82, 258, 5, 5);
        px(73, 252, 10, 5, '#B8C3CC', OUTLINE);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(74, 253, 3, 3);
        px(74, 240, 8, 12, '#6E391A', OUTLINE);
        ctx.fillStyle = '#9E5A30';
        ctx.fillRect(75, 241, 2, 10);
        px(72, 234, 12, 7, '#874822', OUTLINE);
        ctx.fillStyle = '#C47743';
        ctx.fillRect(74, 235, 4, 4);
        ctx.fillStyle = '#4A220D';
        ctx.fillRect(80, 235, 3, 5);
      }

      // Active Grinding & Tamping Animation
      if (isGrinding) {
        if (animProgress < 0.58) {
          for (let g = 0; g < 12; g += 1) {
            const dropY = 178 + ((Math.floor(t * 88) + g * 4) % 18);
            const dropX = 44 + ((g * 3 + Math.floor(t * 25)) % 8);
            ctx.fillStyle = g % 2 === 0 ? '#3B1B0C' : '#693518';
            ctx.fillRect(dropX, dropY, 2, 2);
          }
          const moundH = Math.round((animProgress / 0.58) * 6);
          px(35, 193, 26, 9, '#9BA5AE', OUTLINE);
          ctx.fillStyle = '#E3EBF2';
          ctx.fillRect(37, 194, 5, 7);
          px(44, 202, 8, 12, '#592E16', OUTLINE);
          ctx.fillStyle = '#4A2310';
          ctx.fillRect(37, 193 - moundH, 22, moundH);
          ctx.fillStyle = '#783E1E';
          ctx.fillRect(40, 192 - moundH, 16, 2);
        } else {
          const tampPhase = (animProgress - 0.58) / 0.42;
          const pressOffset = Math.round(Math.sin(tampPhase * Math.PI) * 14);
          px(31, 253, 26, 9, '#9BA5AE', OUTLINE);
          ctx.fillStyle = '#E3EBF2';
          ctx.fillRect(33, 254, 5, 7);
          px(40, 262, 8, 10, '#592E16', OUTLINE);
          ctx.fillStyle = '#4A2310';
          ctx.fillRect(33, 250, 22, 3);

          const ty = 224 + pressOffset;
          px(34, ty + 16, 20, 6, '#CC943C', OUTLINE);
          ctx.fillStyle = '#FFF0B3';
          ctx.fillRect(36, ty + 17, 7, 3);
          px(40, ty + 5, 8, 11, '#6E391A', OUTLINE);
          px(38, ty, 12, 6, '#874822', OUTLINE);

          if (tampPhase > 0.35 && tampPhase < 0.78) {
            ctx.fillStyle = '#C99662';
            ctx.fillRect(26, 250, 3, 2);
            ctx.fillRect(59, 250, 3, 2);
            ctx.fillRect(28, 246, 2, 2);
            ctx.fillRect(58, 246, 2, 2);
          }
        }
      } else if (p.beansGround && p.base === 'espresso' && p.pulledShots === 0 && p.espressoShots === 0) {
        // Freshly tamped portafilter resting cleanly on tamping mat ready to pull!
        ctx.fillStyle = 'rgba(16, 10, 8, 0.48)';
        ctx.fillRect(33, 262, 26, 4);
        px(31, 253, 26, 9, '#9BA5AE', OUTLINE);
        ctx.fillStyle = '#E3EBF2';
        ctx.fillRect(33, 254, 5, 7);
        px(40, 262, 8, 10, '#592E16', OUTLINE);
        ctx.fillStyle = '#4A2310';
        ctx.fillRect(33, 251, 22, 2);
        if (Math.sin(t * 5) > 0.2) {
          ctx.fillStyle = '#FFE9A8';
          ctx.fillRect(42, 245, 5, 1);
          ctx.fillRect(44, 243, 1, 5);
        }
      }

      // ================================================================
      // 3. CENTER STATION: RICHLY SHADED FRONT-FACING ANTIQUE-BRASS
      //    DOUBLE-GROUP ESPRESSO MACHINE (x = 108 .. 300)
      // ================================================================
      // Multi-layered ambient contact shadow under machine onto mahogany counter
      ctx.fillStyle = 'rgba(22, 8, 3, 0.56)';
      ctx.fillRect(105, 272, 200, 8);
      ditherRect(103, 279, 204, 3, 'rgba(22, 8, 3, 0.32)', 1);

      // 3A. Top Cup Warmer Tray, Chrome Guard Rail & 4-Tone Shaded Colorful Café Mugs
      px(116, 46, 176, 4, '#B3BEC7', OUTLINE);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(117, 47, 174, 1);

      // 1. Stacked white espresso cups with warm ceramic shading
      px(122, 52, 14, 13, '#EAE0D2', OUTLINE);
      ctx.fillStyle = '#FFFDF9';
      ctx.fillRect(124, 53, 3, 11);
      ctx.fillStyle = '#C4B39E';
      ctx.fillRect(131, 53, 4, 11);
      px(123, 39, 12, 12, '#F5ECE0', OUTLINE);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(125, 40, 3, 10);
      ctx.fillStyle = '#CCB9A3';
      ctx.fillRect(131, 40, 3, 10);

      // 2-5. Iconic Coffee Shop colorful mugs with curved 4-tone shading
      drawTopMug(144, 43, 20, 22, '#A34434', '#DE7662', '#7D2F22', '#571E15');
      drawTopMug(173, 41, 20, 24, '#548E58', '#87CC8A', '#3D6E41', '#274A2B');
      drawTopMug(202, 43, 20, 22, '#C2662E', '#F09E62', '#94471B', '#662E0E');
      drawTopMug(231, 47, 19, 18, '#5F94AA', '#9CD0E6', '#447082', '#2E4E5C');

      // 6. Two crisp clear café glasses with subtle blue-gold depth
      [260, 276].forEach((gx) => {
        px(gx, 42, 12, 23, 'rgba(218, 236, 245, 0.72)', OUTLINE);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
        ctx.fillRect(gx + 2, 44, 2, 18);
        ctx.fillStyle = 'rgba(84, 112, 128, 0.35)';
        ctx.fillRect(gx + 8, 44, 3, 18);
        ctx.fillStyle = '#B8D0DC';
        ctx.fillRect(gx + 1, 62, 10, 2);
      });

      // Front chrome guard rail posts & shaded lower rail
      px(113, 46, 5, 22, '#C2CDD6', OUTLINE);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(114, 47, 2, 20);
      px(290, 46, 5, 22, '#C2CDD6', OUTLINE);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(291, 47, 2, 20);
      px(113, 62, 182, 4, '#B5C0C9', OUTLINE);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(114, 63, 180, 1);
      ctx.fillStyle = '#6C7780';
      ctx.fillRect(114, 65, 180, 1);

      // Slatted warmer deck top plate
      px(110, 67, 188, 5, '#808B94', OUTLINE);
      ctx.fillStyle = '#D5DEE6';
      ctx.fillRect(112, 68, 184, 2);

      // 3B. Upper Brushed Antique-Brass Control Fascia (5-tone curved metallic shading!)
      px(108, 72, 192, 48, '#C99038', OUTLINE);
      // Warm Edison specular top chamfer
      ctx.fillStyle = '#FFF0B5';
      ctx.fillRect(109, 73, 190, 3);
      ctx.fillStyle = '#F0C667';
      ctx.fillRect(109, 76, 190, 8);
      ditherRect(109, 83, 190, 3, '#C99038', 1);
      // Horizontal subtle brushed-brass sheen band
      ctx.fillStyle = '#D9A248';
      ctx.fillRect(109, 86, 190, 14);
      // Curved lower metallic brass shade with 16-bit dither transition
      ditherRect(109, 102, 190, 4, '#9E6A22', 1);
      ctx.fillStyle = '#9E6A22';
      ctx.fillRect(109, 106, 190, 9);
      ctx.fillStyle = '#6E4512';
      ctx.fillRect(109, 115, 190, 5);
      // Side bevel highlights & shadows for true 3D depth
      ctx.fillStyle = 'rgba(255, 240, 184, 0.35)';
      ctx.fillRect(109, 73, 4, 46);
      ctx.fillStyle = 'rgba(54, 26, 8, 0.38)';
      ctx.fillRect(294, 73, 5, 46);
      // Corner rivets with tiny glint
      [
        [112, 76],
        [294, 76],
        [112, 114],
        [294, 114],
      ].forEach(([rx, ry]) => {
        ctx.fillStyle = '#59340B';
        ctx.fillRect(rx, ry, 2, 2);
        ctx.fillStyle = '#FCE29C';
        ctx.fillRect(rx, ry, 1, 1);
      });

      // Recessed dark brass trim strip behind front switches & gauge
      px(118, 82, 172, 28, '#AD782A', '#694112');
      ctx.fillStyle = '#C48D37';
      ctx.fillRect(119, 84, 170, 24);
      ctx.fillStyle = '#8C5B1A';
      ctx.fillRect(119, 83, 170, 2);
      ctx.fillStyle = '#E6B965';
      ctx.fillRect(119, 108, 170, 1);

      // Left Hot-Water Rotary Knob
      drawRotaryKnob(130, 96, p.activeAnim === 'steeping-tea');

      // Left Group Brew Switch + Glowing LED
      const isPulling = p.activeAnim === 'pulling-espresso';
      const isSteaming = p.activeAnim === 'steaming-milk';
      const isMachineHot =
        isPulling || p.activeAnim === 'steeping-tea' || p.activeAnim === 'melting-cocoa';

      px(151, 88, 16, 16, '#3D2B22', OUTLINE);
      px(154, 91, 10, 10, isPulling ? '#FFE38A' : '#7A6456', OUTLINE);
      ctx.fillStyle = isPulling ? '#FFFFFF' : '#BFA899';
      ctx.fillRect(155, 92, 8, 3);
      ctx.fillStyle = isPulling ? '#E3A43B' : '#4F3E34';
      ctx.fillRect(155, 98, 8, 3);
      px(157, 83, 4, 3, isMachineHot ? '#75F59A' : '#593A1B', OUTLINE);

      // Center Large Analog Pressure Gauge (cx=204, cy=96) with glass reflection & bevel shadow
      drawPixelCircle(205, 98, 14, 'rgba(38, 16, 5, 0.45)');
      drawPixelCircle(204, 96, 14, '#9E6920', OUTLINE);
      ctx.fillStyle = '#FCE197';
      ctx.fillRect(197, 83, 12, 2);
      drawPixelCircle(204, 96, 12, '#F7EFE0', OUTLINE);
      // Inner top rim shadow inside gauge glass
      ctx.fillStyle = 'rgba(72, 46, 26, 0.22)';
      ctx.fillRect(195, 85, 18, 3);
      // 9-bar green sweet-spot arc
      ctx.fillStyle = '#5CA844';
      ctx.fillRect(206, 86, 6, 2);
      ctx.fillRect(210, 88, 3, 5);
      // Crisp dial tick marks
      ctx.fillStyle = '#3B2012';
      ctx.fillRect(195, 95, 3, 2);
      ctx.fillRect(203, 86, 2, 3);
      ctx.fillRect(211, 95, 3, 2);
      // Live sweeping needle
      const needleAngle = isPulling
        ? -2.25 + Math.min(1, animElapsed * 2.4) * 1.95 + Math.sin(t * 22) * 0.08
        : isSteaming
          ? -0.75 + Math.sin(t * 24) * 0.1
          : -2.3;
      for (let step = 2; step <= 9; step += 1) {
        const nx = Math.round(204 + Math.cos(needleAngle) * step);
        const ny = Math.round(96 + Math.sin(needleAngle) * step);
        ctx.fillStyle = '#C43322';
        ctx.fillRect(nx, ny, 2, 2);
      }
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(203, 95, 3, 3);
      // Diagonal glass glare streak across gauge face
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillRect(197, 89, 2, 2);
      ctx.fillRect(199, 87, 3, 2);

      // Right Group Brew Switch + Glowing LED
      const rightGroupActive =
        (isPulling && p.pulledShots + p.espressoShots >= 2) ||
        p.activeAnim === 'steeping-tea' ||
        p.activeAnim === 'melting-cocoa';
      px(241, 88, 16, 16, '#3D2B22', OUTLINE);
      px(244, 91, 10, 10, rightGroupActive ? '#FFE38A' : '#7A6456', OUTLINE);
      ctx.fillStyle = rightGroupActive ? '#FFFFFF' : '#BFA899';
      ctx.fillRect(245, 92, 8, 3);
      ctx.fillStyle = rightGroupActive ? '#E3A43B' : '#4F3E34';
      ctx.fillRect(245, 98, 8, 3);
      px(247, 83, 4, 3, rightGroupActive ? '#75F59A' : '#593A1B', OUTLINE);

      // Right Steam Rotary Knob
      drawRotaryKnob(278, 96, isSteaming);

      // 3C. Brass Side Pillars & Recessed Brushed Stainless-Steel Brew Bay
      px(108, 121, 13, 94, '#B37D2C', OUTLINE);
      ctx.fillStyle = '#F2CA74';
      ctx.fillRect(109, 122, 4, 92);
      ctx.fillStyle = '#734814';
      ctx.fillRect(117, 122, 4, 92);
      ctx.fillStyle = 'rgba(24, 10, 4, 0.35)';
      ctx.fillRect(109, 121, 11, 6);

      px(287, 121, 13, 94, '#B37D2C', OUTLINE);
      ctx.fillStyle = '#F2CA74';
      ctx.fillRect(288, 122, 4, 92);
      ctx.fillStyle = '#734814';
      ctx.fillRect(296, 122, 4, 92);
      ctx.fillStyle = 'rgba(24, 10, 4, 0.35)';
      ctx.fillRect(288, 121, 11, 6);

      // Recessed Brushed Steel Backplate with deep ambient occlusion
      px(122, 121, 164, 93, '#8F9AA3');
      // Vertical brushed-chrome reflections
      ctx.fillStyle = '#B0BBC4';
      ctx.fillRect(132, 121, 22, 93);
      ctx.fillRect(190, 121, 28, 93);
      ctx.fillRect(252, 121, 20, 93);
      ctx.fillStyle = '#CFD9E0';
      ctx.fillRect(199, 121, 9, 93);
      // Warm amber tint bounce inside steel bay from café lighting
      ctx.fillStyle = 'rgba(255, 204, 112, 0.08)';
      ctx.fillRect(122, 121, 164, 93);
      // Deep top overhang shadow + left/right inner cavity wall shadows + dither!
      ctx.fillStyle = 'rgba(24, 12, 6, 0.45)';
      ctx.fillRect(122, 121, 164, 10);
      ditherRect(122, 131, 164, 7, 'rgba(24, 12, 6, 0.25)', 1);
      ctx.fillStyle = 'rgba(24, 12, 6, 0.32)';
      ctx.fillRect(122, 121, 6, 93);
      ctx.fillRect(280, 121, 6, 93);
      ctx.fillStyle = 'rgba(24, 12, 6, 0.22)';
      ctx.fillRect(122, 204, 164, 10);

      // Left Inner Chrome Hot-Water Pipe
      ctx.fillStyle = 'rgba(20, 10, 5, 0.35)';
      ctx.fillRect(129, 123, 6, 35);
      px(127, 122, 6, 30, '#C7D2DB', OUTLINE);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(128, 123, 2, 28);
      px(126, 152, 8, 5, '#7D8891', OUTLINE);

      // Two Symmetric Front-Facing Groupheads & Forward Portafilters
      drawGrouphead(166, isPulling);
      drawGrouphead(242, isPulling && p.pulledShots + p.espressoShots >= 2);

      // 3D. Wide Chrome Drip Tray Grate & Richly Shaded Brass Base Apron
      px(108, 214, 192, 42, '#BCC7D0', OUTLINE);
      ctx.fillStyle = '#F2F7FA';
      ctx.fillRect(110, 215, 188, 3);
      ctx.fillStyle = '#808B94';
      ctx.fillRect(110, 249, 188, 4);
      // Clean stainless drain grate slots with recessed dark shadow
      for (let gx = 114; gx <= 290; gx += 8) {
        ctx.fillStyle = '#414952';
        ctx.fillRect(gx, 220, 4, 29);
        ctx.fillStyle = '#2A3038';
        ctx.fillRect(gx, 220, 4, 4);
        ctx.fillStyle = '#97A2AC';
        ctx.fillRect(gx + 4, 220, 4, 29);
      }

      // Solid Antique-Brass Lower Apron with 5-tone metallic shading & dither
      px(108, 253, 192, 19, '#C28A34', OUTLINE);
      ctx.fillStyle = '#FAE09B';
      ctx.fillRect(110, 254, 188, 2);
      ctx.fillStyle = '#DFAA50';
      ctx.fillRect(110, 256, 188, 5);
      ditherRect(110, 263, 188, 3, '#8F5D1B', 1);
      ctx.fillStyle = '#875718';
      ctx.fillRect(110, 266, 188, 4);
      ctx.fillStyle = '#5C370C';
      ctx.fillRect(110, 270, 188, 2);
      // Center brass nameplate emblem
      px(191, 259, 26, 7, '#7D4F15', '#4D2D09');
      ctx.fillStyle = '#FCE197';
      ctx.fillRect(194, 262, 20, 2);
      // Rubber Machine Feet
      px(116, 273, 18, 4, '#2E2523', OUTLINE);
      px(274, 273, 18, 4, '#2E2523', OUTLINE);

      // Two Digital Precision Scales & Demitasse Shot Glasses under Groupheads
      // Show ONLY unpoured pulled shots on the scales (Shot 1 on left, Shot 2 on right)!
      const isPouringEspresso = p.activeAnim === 'pouring-espresso';
      const activeTotal = p.pulledShots + p.espressoShots;
      const pullLeft = isPulling && activeTotal === 1;
      const pullRight = isPulling && activeTotal >= 2;
      const hasLeftShot =
        p.base === 'espresso' && p.pulledShots >= 1 && (p.espressoShots === 0 || p.pulledShots >= 2);
      const hasRightShot =
        p.base === 'espresso' &&
        (p.pulledShots >= 2 || (p.pulledShots === 1 && p.espressoShots >= 1));

      drawScaleAndShotGlass(
        166,
        hasLeftShot,
        pullLeft,
        isPouringEspresso,
        animProgress,
        t,
        0
      );
      drawScaleAndShotGlass(
        242,
        hasRightShot,
        pullRight,
        isPouringEspresso && p.espressoShots >= 2,
        animProgress,
        t,
        1
      );

      // 3E. Articulated Chrome Steam Wand on Right Side of Machine
      px(297, 126, 8, 9, '#BFC9D1', OUTLINE);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(298, 127, 3, 4);
      const wandSteps = 15;
      for (let s = 0; s <= wandSteps; s += 1) {
        const frac = s / wandSteps;
        const wx = Math.round(302 + frac * 13);
        const wy = Math.round(132 + frac * 50);
        const isGrip = s >= 4 && s <= 8;
        px(wx, wy, isGrip ? 6 : 4, 5, isGrip ? '#362F2D' : '#C4CFD8', OUTLINE);
        if (isGrip) {
          ctx.fillStyle = '#5E534F';
          ctx.fillRect(wx + 1, wy + 1, 1, 3);
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(wx + 1, wy + 1, 1, 3);
        }
      }
      px(314, 182, 7, 6, '#AEB9C2', OUTLINE);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(315, 183, 2, 4);

      // Active Milk Steaming Animation right under Steam Wand Tip (317, 186)
      if (isSteaming) {
        const pitchX = 301;
        const pitchY = 184 + Math.round(Math.sin(t * 30) * 0.7);
        px(pitchX - 7, pitchY + 6, 7, 18, '#A9B4BD', OUTLINE);
        ctx.fillStyle = '#A85E29';
        ctx.fillRect(pitchX - 5, pitchY + 9, 4, 12);
        px(pitchX, pitchY, 30, 32, '#BCC6CE', OUTLINE);
        ctx.fillStyle = '#F5F9FC';
        ctx.fillRect(pitchX + 2, pitchY + 2, 6, 28);
        ctx.fillStyle = '#78838C';
        ctx.fillRect(pitchX + 22, pitchY + 2, 6, 28);
        const frothRise = Math.round(animProgress * 4);
        ctx.fillStyle = '#FFFDF7';
        ctx.fillRect(pitchX + 2, pitchY - frothRise, 26, 5 + frothRise);
        ctx.fillStyle = '#E8D9C5';
        ctx.fillRect(pitchX + 6 + Math.round(Math.sin(t * 20) * 4), pitchY + 1, 8, 2);

        for (let s = 0; s < 9; s += 1) {
          const sp = (t * 2.6 + s * 0.25) % 1;
          const sx = 317 + Math.round(Math.sin(t * 9 + s * 1.7) * (5 + sp * 11));
          const sy = 182 - Math.round(sp * 36);
          const sz = 4 + Math.round((1 - sp) * 6);
          ctx.globalAlpha = Math.max(0.14, (1 - sp) * 0.85);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(sx - Math.floor(sz / 2), sy, sz, sz);
        }
        ctx.globalAlpha = 1;
      }

      // ================================================================
      // 4. RIGHT STATION: RICHLY SHADED HERO CRAFTED DRINK CUP (cx = 370)
      // ================================================================
      const cupCenterX = 370;
      const saucerY = 264;
      const cupW = p.vessel === 'ceramic-mug' ? 58 : 46;
      const cupH = p.vessel === 'ceramic-mug' ? 44 : 58;
      const cupX = Math.round(cupCenterX - cupW / 2);
      const cupY = saucerY - cupH + 2;

      const hasCream = p.toppings.includes('cream');
      const hasWhip = p.toppings.includes('whipped-cream');
      const hasCinnamon = p.toppings.includes('cinnamon');
      const hasCocoa = p.toppings.includes('cocoa');
      const hasCaramel = p.toppings.includes('caramel');
      const hasHoney = p.toppings.includes('honey');
      const hasSugar = p.toppings.includes('sugar');
      const hasMarshmallows = p.toppings.includes('marshmallows');

      // Rich grounded drop shadow under ceramic saucer onto mahogany counter
      ctx.fillStyle = 'rgba(22, 8, 3, 0.52)';
      ctx.fillRect(cupX - 11, saucerY + 7, cupW + 25, 7);
      ditherRect(cupX - 13, saucerY + 13, cupW + 29, 3, 'rgba(22, 8, 3, 0.28)', 1);

      // Ceramic Saucer with curved rim highlight & shaded underside
      px(cupX - 9, saucerY, cupW + 18, 8, '#F2E7D8', OUTLINE);
      ctx.fillStyle = '#FFFDF9';
      ctx.fillRect(cupX - 7, saucerY + 1, cupW + 8, 2);
      ctx.fillStyle = '#C9B59E';
      ctx.fillRect(cupX - 5, saucerY + 5, cupW + 10, 3);
      ctx.fillStyle = '#A89178';
      ctx.fillRect(cupX + cupW - 2, saucerY + 2, 9, 6);

      // Sugar Cubes resting cleanly beside saucer with cast shadow
      if (hasSugar) {
        ctx.fillStyle = 'rgba(24, 10, 4, 0.38)';
        ctx.fillRect(cupX - 18, saucerY + 6, 18, 4);
        px(cupX - 19, saucerY - 2, 8, 8, '#FFFDF9', OUTLINE);
        ctx.fillStyle = '#D5E5EC';
        ctx.fillRect(cupX - 17, saucerY + 3, 6, 3);
        px(cupX - 12, saucerY + 2, 8, 8, '#FFF9F0', OUTLINE);
        ctx.fillStyle = '#CEDFE6';
        ctx.fillRect(cupX - 10, saucerY + 7, 6, 3);
      }

      // Cup Exterior Body with rich 5-tone curved cylindrical shading!
      if (p.vessel === 'ceramic-mug') {
        // Thick shaded 16-bit ceramic handle
        px(cupX + cupW, cupY + 8, 12, 23, '#E8D8C5', OUTLINE);
        ctx.fillStyle = '#FFFDF9';
        ctx.fillRect(cupX + cupW, cupY + 9, 9, 3);
        ctx.fillStyle = '#B89F84';
        ctx.fillRect(cupX + cupW + 7, cupY + 11, 4, 19);
        px(cupX + cupW + 2, cupY + 12, 6, 14, '#A85E29', OUTLINE);

        // Mug cylindrical 5-tone warm Edison ceramic shading
        px(cupX, cupY, cupW, cupH, '#F2E5D5', OUTLINE);
        ctx.fillStyle = '#FFFDF9';
        ctx.fillRect(cupX + 2, cupY + 2, 8, cupH - 4);
        ctx.fillStyle = '#FAF0E3';
        ctx.fillRect(cupX + 10, cupY + 2, 18, cupH - 4);
        ctx.fillStyle = '#DECBB5';
        ctx.fillRect(cupX + cupW - 20, cupY + 2, 10, cupH - 4);
        ctx.fillStyle = '#BFA78E';
        ctx.fillRect(cupX + cupW - 10, cupY + 2, 6, cupH - 4);
        ctx.fillStyle = '#9E856B';
        ctx.fillRect(cupX + cupW - 4, cupY + 2, 4, cupH - 4);
        // Subtle lower rounded ceramic curve shadow
        ditherRect(cupX + 2, cupY + cupH - 6, cupW - 4, 3, 'rgba(92, 62, 38, 0.22)', 1);
        ctx.fillStyle = 'rgba(92, 62, 38, 0.28)';
        ctx.fillRect(cupX + 2, cupY + cupH - 3, cupW - 4, 3);
        // Recessed inner mug rim ellipse with soft interior depth
        px(cupX + 3, cupY + 2, cupW - 6, 12, '#A38E79', OUTLINE);
        ctx.fillStyle = '#87725E';
        ctx.fillRect(cupX + 4, cupY + 3, cupW - 8, 4);
      } else {
        // Clear café glass with cool-warm glass wall depth
        px(cupX, cupY, cupW, cupH, 'rgba(218, 236, 244, 0.74)', OUTLINE);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.fillRect(cupX + 3, cupY + 3, 12, cupH - 6);
        ctx.fillStyle = 'rgba(72, 94, 110, 0.2)';
        ctx.fillRect(cupX + cupW - 10, cupY + 3, 7, cupH - 6);
      }

      // Live Blended Liquid Inside Hero Cup (ONLY shows when base is actually IN cup, or pouring!)
      const hasLiquid =
        p.baseBrewed ||
        p.milkPoured ||
        p.activeAnim === 'pouring-espresso' ||
        p.activeAnim === 'steeping-tea' ||
        p.activeAnim === 'melting-cocoa' ||
        p.activeAnim === 'pouring-milk';

      if (hasLiquid) {
        const blended = getBlendedDrinkPalette(
          p.base,
          p.teaVariety,
          p.milk,
          p.milkPoured || p.activeAnim === 'pouring-milk',
          hasCream
        );

        const steepFactor = p.activeAnim === 'steeping-tea' ? Math.max(0.2, animProgress) : 1;

        if (p.vessel === 'cafe-glass') {
          const targetFillRatio =
            p.milkPoured || p.activeAnim === 'pouring-milk'
              ? p.activeAnim === 'pouring-milk'
                ? 0.52 + animProgress * 0.36
                : 0.88
              : p.activeAnim === 'pouring-espresso' ||
                  p.activeAnim === 'steeping-tea' ||
                  p.activeAnim === 'melting-cocoa'
                ? 0.22 + animProgress * 0.34
                : 0.54;
          const fillH = Math.round((cupH - 8) * targetFillRatio);
          const liquidTopY = cupY + cupH - 3 - fillH;

          ctx.globalAlpha = steepFactor;
          ctx.fillStyle = blended.body;
          ctx.fillRect(cupX + 3, liquidTopY, cupW - 6, fillH);
          // Cylindrical right shadow inside glass liquid
          ctx.fillStyle = 'rgba(28, 12, 4, 0.24)';
          ctx.fillRect(cupX + cupW - 11, liquidTopY, 8, fillH);

          // Layered espresso bottom gradient in clear glass lattes
          if (
            p.base === 'espresso' &&
            (p.baseBrewed || p.activeAnim === 'pouring-espresso') &&
            (p.milkPoured || p.activeAnim === 'pouring-milk')
          ) {
            ctx.fillStyle = '#47210F';
            ctx.fillRect(cupX + 3, cupY + cupH - 16, cupW - 6, 13);
            ctx.fillStyle = '#7A4322';
            ctx.fillRect(cupX + 3, cupY + cupH - 20, cupW - 6, 5);
          }

          ctx.fillStyle = blended.top;
          ctx.fillRect(cupX + 3, liquidTopY, cupW - 6, 5);
          ctx.globalAlpha = 1;

          // Floating ice cubes
          if (p.iced) {
            const iceDrop =
              p.activeAnim === 'adding-ice' ? Math.round((1 - animProgress) * 28) : 0;
            [cupX + 5, cupX + 18, cupX + 30].forEach((ix, idx) => {
              const iy = liquidTopY + 3 + (idx % 2) * 7 - iceDrop;
              px(ix, iy, 9, 9, 'rgba(218, 246, 255, 0.84)', '#6E9EB3');
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(ix + 1, iy + 1, 3, 2);
            });
          }

          // Glass specular highlights
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.fillRect(cupX + 5, cupY + 5, 3, cupH - 10);
          ctx.fillRect(cupX + cupW - 8, cupY + 7, 2, cupH - 14);
        } else {
          // Ceramic Mug Top Liquid Surface
          ctx.globalAlpha = steepFactor;
          ctx.fillStyle = blended.body;
          ctx.fillRect(cupX + 4, cupY + 3, cupW - 8, 10);
          ctx.fillStyle = blended.top;
          ctx.fillRect(cupX + 6, cupY + 4, cupW - 12, 8);
          // Warm specular highlight arc on coffee surface
          ctx.fillStyle = 'rgba(255, 248, 232, 0.35)';
          ctx.fillRect(cupX + 8, cupY + 5, 12, 2);
          ctx.globalAlpha = 1;

          if (p.iced) {
            const iceDrop =
              p.activeAnim === 'adding-ice' ? Math.round((1 - animProgress) * 24) : 0;
            px(cupX + 9, cupY + 2 - iceDrop, 9, 7, '#D8F5FF', '#6E9EB3');
            px(cupX + 36, cupY + 3 - iceDrop, 9, 7, '#D8F5FF', '#6E9EB3');
          }

          // Latte Art Foam Motif
          if (
            (p.milkPoured || p.activeAnim === 'pouring-milk') &&
            p.milkSteamed &&
            !hasWhip &&
            p.latteArt !== 'none'
          ) {
            const lcx = cupCenterX;
            const lcy = cupY + 8;
            ctx.fillStyle = '#FFFDF9';
            if (p.latteArt === 'heart') {
              ctx.fillRect(lcx - 6, lcy - 2, 5, 3);
              ctx.fillRect(lcx + 1, lcy - 2, 5, 3);
              ctx.fillRect(lcx - 5, lcy, 10, 2);
              ctx.fillRect(lcx - 3, lcy + 2, 6, 2);
              ctx.fillRect(lcx - 1, lcy + 4, 2, 1);
            } else if (p.latteArt === 'rosetta') {
              ctx.fillRect(lcx - 7, lcy - 2, 14, 2);
              ctx.fillRect(lcx - 5, lcy, 10, 2);
              ctx.fillRect(lcx - 3, lcy + 2, 6, 2);
              ctx.fillStyle = '#B88356';
              ctx.fillRect(lcx - 1, lcy - 3, 2, 6);
            } else if (p.latteArt === 'star') {
              ctx.fillRect(lcx - 1, lcy - 3, 2, 7);
              ctx.fillRect(lcx - 5, lcy - 1, 10, 2);
              ctx.fillRect(lcx - 3, lcy - 2, 6, 4);
            }
          }
        }
      }

      // Sweet Cream Ribbon
      const topRimY = p.vessel === 'ceramic-mug' ? cupY + 2 : cupY + 5;
      if (hasCream && hasLiquid && !hasWhip) {
        ctx.fillStyle = '#FFF5E0';
        ctx.fillRect(cupX + 7, topRimY + 1, cupW - 14, 4);
      }

      // Fluffy 3-Tier 16-Bit Whipped Cream Dome with warm shaded folds!
      if (hasWhip) {
        const whipProg = p.activeAnim === 'topping-whipped-cream' ? animProgress : 1;
        if (whipProg > 0.1) {
          px(cupX + 5, topRimY - 7, cupW - 10, 9, '#FFFDF9', OUTLINE);
          ctx.fillStyle = '#E0CDB6';
          ctx.fillRect(cupX + 7, topRimY - 1, cupW - 14, 3);
          ctx.fillStyle = '#C9B299';
          ctx.fillRect(cupX + cupW - 14, topRimY - 6, 7, 7);
        }
        if (whipProg > 0.42) {
          px(cupX + 10, topRimY - 14, cupW - 20, 8, '#FFFFFF', OUTLINE);
          ctx.fillStyle = '#E6D6C3';
          ctx.fillRect(cupX + 12, topRimY - 8, cupW - 24, 2);
          ctx.fillStyle = '#D1BEA8';
          ctx.fillRect(cupX + cupW - 17, topRimY - 13, 6, 6);
        }
        if (whipProg > 0.72) {
          px(cupX + 17, topRimY - 20, cupW - 34, 7, '#FFFFFF', OUTLINE);
          ctx.fillStyle = '#E6D6C3';
          ctx.fillRect(cupX + cupW - 22, topRimY - 19, 4, 5);
          px(cupX + 21, topRimY - 23, cupW - 42, 4, '#FFFDF9', OUTLINE);
        }
      }

      // Mini Marshmallows
      if (hasMarshmallows) {
        const mDrop =
          p.activeAnim === 'topping-marshmallows'
            ? Math.round((1 - Math.min(1, animProgress * 1.3)) * 28)
            : 0;
        const myBase = (hasWhip ? topRimY - 12 : topRimY - 2) - mDrop;
        px(cupX + 9, myBase, 8, 7, '#FFF7F5', '#734B3E');
        ctx.fillStyle = '#E3CFC8';
        ctx.fillRect(cupX + 10, myBase + 5, 6, 2);
        px(cupX + 21, myBase - 3, 8, 7, '#FFE0E8', '#734B3E');
        ctx.fillStyle = '#E6B8C5';
        ctx.fillRect(cupX + 22, myBase + 2, 6, 2);
        px(cupX + 33, myBase, 8, 7, '#FFFDF0', '#734B3E');
        ctx.fillStyle = '#E0D6BC';
        ctx.fillRect(cupX + 34, myBase + 5, 6, 2);
      }

      // Caramel Drizzle
      if (hasCaramel) {
        const cyBase = hasWhip ? topRimY - 11 : topRimY + 2;
        ctx.fillStyle = '#C96A1A';
        for (let ci = 0; ci < 5; ci += 1) {
          ctx.fillRect(cupX + 9 + ci * 8, cyBase + (ci % 2) * 3, 6, 2);
        }
      }

      // Honey Swirl
      if (hasHoney) {
        const hyBase = hasWhip ? topRimY - 8 : topRimY + 3;
        ctx.fillStyle = '#F2B22C';
        ctx.fillRect(cupX + 11, hyBase, cupW - 22, 2);
        ctx.fillRect(cupX + 16, hyBase + 3, cupW - 32, 2);
      }

      // Cinnamon & Cocoa Dust Speckles
      if (hasCinnamon || hasCocoa) {
        const dustBase = hasWhip ? topRimY - 15 : topRimY + 2;
        for (let di = 0; di < 12; di += 1) {
          const dx = cupX + 8 + ((di * 11) % Math.max(12, cupW - 16));
          const dy = dustBase + ((di * 5) % 8);
          ctx.fillStyle =
            hasCinnamon && (di % 2 === 0 || !hasCocoa) ? '#B35722' : '#472212';
          ctx.fillRect(dx, dy, 2, 2);
        }
      }

      // ================================================================
      // 5. ACTION-SPECIFIC OVER-CUP ANIMATIONS
      // ================================================================

      // 5A. NEW! Pouring Espresso Shot Glass directly into Hero Cup!
      if (p.activeAnim === 'pouring-espresso') {
        const liftEase = Math.sin(Math.min(1, animProgress * 1.15) * Math.PI);
        const shotX = cupCenterX - 24;
        const shotY = cupY - 40 - Math.round(liftEase * 4);

        // Tilted Demitasse Espresso Shot Glass pouring from upper-left into hero cup
        px(shotX, shotY, 22, 18, 'rgba(224, 240, 247, 0.85)', OUTLINE);
        // Remaining dark espresso + golden crema tilting toward right spout lip
        const remainingW = Math.max(4, Math.round((1 - animProgress * 0.72) * 16));
        ctx.fillStyle = '#331509';
        ctx.fillRect(shotX + 20 - remainingW, shotY + 6, remainingW, 10);
        ctx.fillStyle = '#D98E42';
        ctx.fillRect(shotX + 20 - remainingW, shotY + 5, remainingW, 3);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.fillRect(shotX + 3, shotY + 2, 3, 14);
        // Pouring lip spout
        px(shotX + 21, shotY + 4, 5, 6, '#DCECF4', OUTLINE);

        // Glistening continuous dark espresso + golden tiger-crema stream into hero cup!
        const streamStartY = shotY + 9;
        const streamEndY = cupY + 8;
        const streamWobble = Math.round(Math.sin(t * 26) * 0.7);
        ctx.fillStyle = '#331509';
        ctx.fillRect(cupCenterX - 3 + streamWobble, streamStartY, 6, streamEndY - streamStartY);
        ctx.fillStyle = '#6B3318';
        ctx.fillRect(cupCenterX - 2 + streamWobble, streamStartY, 2, streamEndY - streamStartY);
        ctx.fillStyle = '#E09746';
        ctx.fillRect(cupCenterX + 1 + streamWobble, streamStartY, 2, streamEndY - streamStartY - 2);
        // Golden crema splash droplets at cup surface
        ctx.fillStyle = '#F7C97E';
        ctx.fillRect(cupCenterX - 6, cupY + 4, 3, 2);
        ctx.fillRect(cupCenterX + 4, cupY + 4, 3, 2);
      }

      // 5B. Steeping Tea Animation
      if (p.activeAnim === 'steeping-tea') {
        ctx.fillStyle = 'rgba(220, 245, 255, 0.85)';
        ctx.fillRect(cupCenterX - 9, cupY - 36, 4, 40);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(cupCenterX - 8, cupY - 36, 2, 38);

        if (p.teaVariety === 'matcha') {
          const whiskX = cupCenterX + Math.round(Math.sin(t * 24) * 8);
          px(whiskX - 4, cupY - 26, 8, 16, '#D9B16A', OUTLINE);
          ctx.fillStyle = '#F2D694';
          ctx.fillRect(whiskX - 7, cupY - 10, 14, 14);
          ctx.fillStyle = '#73B848';
          ctx.fillRect(whiskX - 6, cupY + 2, 12, 4);
        } else {
          const bobY = Math.round(Math.sin(t * 10) * 6);
          ctx.fillStyle = '#F5EFE6';
          ctx.fillRect(cupCenterX + 4, cupY - 22 + bobY, 1, 24);
          px(cupCenterX + 2, cupY - 28 + bobY, 8, 7, '#E89B4C', OUTLINE);
          px(cupCenterX - 2, cupY - 2 + bobY, 12, 10, '#F0E4CE', '#5C3A21');
        }
      }

      // 5C. Melting Rich Cocoa Animation
      if (p.activeAnim === 'melting-cocoa') {
        ctx.fillStyle = '#4A2111';
        ctx.fillRect(cupCenterX - 3, cupY - 34, 6, 38);
        ctx.fillStyle = '#7D4226';
        ctx.fillRect(cupCenterX - 1, cupY - 34, 2, 36);

        for (let ch = 0; ch < 3; ch += 1) {
          const cyDrop = cupY - 36 + Math.round(((animProgress * 1.4 + ch * 0.25) % 1) * 42);
          px(cupCenterX - 13 + ch * 10, cyDrop, 8, 7, '#4E2413', '#261008');
          ctx.fillStyle = '#7D4226';
          ctx.fillRect(cupCenterX - 12 + ch * 10, cyDrop + 1, 5, 2);
        }
      }

      // 5D. Pouring Milk / Water Animation
      if (p.activeAnim === 'pouring-milk') {
        const pPitchX = cupCenterX + 8;
        const pPitchY = cupY - 46;
        px(pPitchX, pPitchY, 26, 25, '#CC8B42', OUTLINE);
        ctx.fillStyle = '#FCE09B';
        ctx.fillRect(pPitchX + 2, pPitchY + 2, 7, 21);
        ctx.fillStyle = '#8F581C';
        ctx.fillRect(pPitchX + 18, pPitchY + 2, 6, 21);
        px(pPitchX + 25, pPitchY + 6, 5, 13, '#A86A28', OUTLINE);
        px(pPitchX - 7, pPitchY + 4, 8, 7, '#E3A154', OUTLINE);

        const streamColor = p.milk === 'hot-water' ? '#CBEBF7' : '#FFFDF8';
        ctx.fillStyle = streamColor;
        ctx.fillRect(cupCenterX - 2, pPitchY + 9, 5, cupY + 8 - (pPitchY + 9));
        ctx.fillStyle = p.milk === 'hot-water' ? '#FFFFFF' : '#F2E5D2';
        ctx.fillRect(cupCenterX + 2, pPitchY + 11, 2, cupY + 6 - (pPitchY + 11));
      }

      // 5E. Topping Animations
      if (p.activeAnim === 'topping-cinnamon' || p.activeAnim === 'topping-cocoa') {
        const shakeX = Math.round(Math.sin(t * 36) * 6);
        const isCin = p.activeAnim === 'topping-cinnamon';
        px(cupCenterX - 9 + shakeX, cupY - 46, 18, 22, isCin ? '#C47035' : '#6B422B', OUTLINE);
        ctx.fillStyle = isCin ? '#EB9C5B' : '#945F40';
        ctx.fillRect(cupCenterX - 7 + shakeX, cupY - 45, 4, 20);
        px(cupCenterX - 10 + shakeX, cupY - 24, 20, 5, '#D4D8DB', OUTLINE);
        for (let sp = 0; sp < 10; sp += 1) {
          const sy = cupY - 17 + ((Math.floor(t * 68) + sp * 5) % 24);
          const sx = cupCenterX - 11 + ((sp * 7 + shakeX) % 22);
          ctx.fillStyle = isCin ? '#B85A24' : '#4A2413';
          ctx.fillRect(sx, sy, 2, 2);
        }
      } else if (p.activeAnim === 'topping-sugar') {
        for (let sg = 0; sg < 10; sg += 1) {
          const sy = cupY - 28 + ((Math.floor(t * 72) + sg * 6) % 34);
          const sx = cupCenterX - 12 + ((sg * 9) % 24);
          ctx.fillStyle = sg % 2 === 0 ? '#FFFFFF' : '#DFF3FA';
          ctx.fillRect(sx, sy, 3, 3);
        }
      } else if (p.activeAnim === 'topping-cream') {
        ctx.fillStyle = '#FFF6E3';
        ctx.fillRect(cupCenterX - 2, cupY - 28, 5, 32);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(cupCenterX - 1, cupY - 28, 2, 30);
      } else if (p.activeAnim === 'topping-whipped-cream') {
        const sweepX = cupCenterX + Math.round(Math.sin(t * 18) * 11);
        px(sweepX - 4, topRimY - 34, 8, 12, '#F2EAE0', OUTLINE);
        px(sweepX - 2, topRimY - 22, 4, 5, '#C4CACF', OUTLINE);
      } else if (p.activeAnim === 'topping-caramel' || p.activeAnim === 'topping-honey') {
        const sweepX = cupCenterX + Math.round(Math.sin(t * 16) * 12);
        const col = p.activeAnim === 'topping-caramel' ? '#D4721C' : '#F2B22C';
        px(sweepX - 5, topRimY - 38, 10, 14, col, OUTLINE);
        ctx.fillStyle = col;
        ctx.fillRect(sweepX - 1, topRimY - 24, 3, 24);
      }

      // Rising Warm Steam Wisps for Hot Crafted Drinks
      if (hasLiquid && !p.iced) {
        for (let w = 0; w < 3; w += 1) {
          const phase = (t * 0.72 + w * 0.33) % 1;
          const sx = cupX + 14 + w * 13 + Math.round(Math.sin(t * 3 + w * 2) * 3);
          const sy = (hasWhip ? topRimY - 26 : topRimY - 8) - Math.round(phase * 26);
          ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.65;
          ctx.fillStyle = '#FFF7EA';
          ctx.fillRect(sx, sy, 3, 6);
        }
        ctx.globalAlpha = 1;
      }

      // Serve / Latte Art Golden Café Sparkles
      if (p.activeAnim === 'serving' || p.activeAnim === 'latte-art') {
        for (let sp = 0; sp < 6; sp += 1) {
          const ang = t * 5 + sp * (Math.PI / 3);
          const rad = 24 + Math.sin(t * 10 + sp) * 6;
          const sx = Math.round(cupCenterX + Math.cos(ang) * rad);
          const sy = Math.round(cupY + 4 + Math.sin(ang) * (rad * 0.65));
          ctx.fillStyle = sp % 2 === 0 ? '#FFF4B8' : '#F7C072';
          ctx.fillRect(sx - 2, sy, 5, 1);
          ctx.fillRect(sx, sy - 2, 1, 5);
        }
      }

      // ================================================================
      // 6. COZY COFFEE-SHOP ATMOSPHERIC LIGHTING & WARM VIGNETTE PASS
      //    (Directly matches the warm Edison-lit ambience of the café!)
      // ================================================================
      // Soft golden Edison-bulb radial light wash
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const glowLeft = ctx.createRadialGradient(94, 30, 6, 94, 48, 128);
      glowLeft.addColorStop(0, `rgba(255, 208, 108, ${0.2 + bulbFlicker * 0.04})`);
      glowLeft.addColorStop(0.5, 'rgba(255, 174, 68, 0.08)');
      glowLeft.addColorStop(1, 'rgba(255, 140, 40, 0)');
      ctx.fillStyle = glowLeft;
      ctx.fillRect(0, 0, W, H);

      const glowRight = ctx.createRadialGradient(314, 30, 6, 314, 48, 134);
      glowRight.addColorStop(0, `rgba(255, 208, 108, ${0.2 + (1 - bulbFlicker) * 0.04})`);
      glowRight.addColorStop(0.5, 'rgba(255, 174, 68, 0.08)');
      glowRight.addColorStop(1, 'rgba(255, 140, 40, 0)');
      ctx.fillStyle = glowRight;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      // Gentle cozy roasted-espresso edge vignette grounding the café bar
      const vignette = ctx.createRadialGradient(
        W * 0.5,
        H * 0.52,
        W * 0.34,
        W * 0.5,
        H * 0.52,
        W * 0.68
      );
      vignette.addColorStop(0, 'rgba(24, 9, 3, 0)');
      vignette.addColorStop(0.75, 'rgba(24, 9, 3, 0.12)');
      vignette.addColorStop(1, 'rgba(18, 6, 2, 0.42)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, W, H);

      // Clean Golden Hover Selection Frame (drawn above lighting so affordances stay crisp)
      if (hovered === 'grinder') {
        ctx.strokeStyle = 'rgba(255, 228, 148, 0.92)';
        ctx.lineWidth = 2;
        ctx.strokeRect(10, 49, 88, 230);
      } else if (hovered === 'shots') {
        ctx.strokeStyle = 'rgba(255, 228, 148, 0.95)';
        ctx.lineWidth = 2;
        ctx.strokeRect(142, 188, 124, 65);
        ctx.strokeRect(334, 202, 74, 72);
      } else if (hovered === 'machine') {
        ctx.strokeStyle = 'rgba(255, 228, 148, 0.92)';
        ctx.lineWidth = 2;
        ctx.strokeRect(105, 36, 198, 240);
      } else if (hovered === 'steamer') {
        ctx.strokeStyle = 'rgba(255, 228, 148, 0.92)';
        ctx.lineWidth = 2;
        ctx.strokeRect(300, 122, 112, 158);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const hoverCaption =
    hoverZone === 'grinder'
      ? 'Click Steel Grinder: Grind & Tamp Espresso Beans'
      : hoverZone === 'shots'
        ? props.pulledShots >= 2
          ? 'Click Shot Glass: Pour Double Espresso Into Cup'
          : 'Click Shot Glass: Pour Espresso Into Cup'
        : hoverZone === 'machine'
          ? props.base === 'espresso'
            ? props.beansGround
              ? 'Click Brass Machine: Pull Espresso Shot'
              : 'Grind Beans On Left Grinder First!'
            : props.base === 'tea'
              ? 'Click Brass Machine: Steep Hot Tea'
              : 'Click Brass Machine: Melt Rich Hot Chocolate'
          : hoverZone === 'steamer'
            ? 'Click Steam Wand: Steam & Pour Milk'
            : null;

  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
      <div className="relative w-full h-full max-w-[980px] max-h-full flex items-center justify-center">
        <div className="relative w-full aspect-[7/5] max-h-full overflow-hidden border-y-4 sm:border-4 border-[#36180A] shadow-[0_12px_36px_rgba(12,5,2,0.7)] bg-[#3A1808]">
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onClick={handleClick}
            className={`relative z-10 w-full h-full block pixel-art ${
              hoverZone ? 'cursor-pointer' : 'cursor-default'
            }`}
          />

          {/* Interactive Station Hover Label */}
          {hoverCaption && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1 bg-[#FDE2C4] border-2 border-[#36180A] shadow-[0_3px_0_#36180A]">
              <span className="font-pixel text-[10px] sm:text-[11px] font-bold text-[#36180A] whitespace-nowrap">
                {hoverCaption}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
