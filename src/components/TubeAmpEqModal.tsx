import { useCallback, useEffect, useRef } from 'react';
import { masterAudioBus } from '../audio/masterAudioBus';
import { EQ_BANDS, EQ_PRESETS, getEqPresetById } from '../data/eqPresets';
import type { EqBandGains, EqPresetId, TubeAmpEqState } from '../types/bitdepth';

interface TubeAmpEqModalProps {
  open: boolean;
  onClose: () => void;
  eqState: TubeAmpEqState;
  onChangeEq: (next: TubeAmpEqState) => void;
  activeSource: 'lofi' | 'spotify' | null;
  isPlaying: boolean;
}

const CANVAS_W = 420;
const CANVAS_H = 92;

function clampDb(val: number): number {
  const snapped = Math.round(val * 2) / 2;
  return Math.max(-12, Math.min(12, snapped));
}

function formatDb(db: number): string {
  const rounded = Math.round(db * 10) / 10;
  if (Math.abs(rounded) < 0.05) return '0.0';
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}`;
}

function PixelVacuumTubes({ lit, warmth }: { lit: boolean; warmth: number }) {
  const glowOpacity = lit ? 0.4 + (warmth / 100) * 0.6 : 0.08;
  return (
    <div className="flex items-center gap-1.5" aria-hidden="true">
      {[0, 1, 2].map((idx) => (
        <svg
          key={idx}
          viewBox="0 0 10 16"
          className="w-3 h-5 pixel-art"
          shapeRendering="crispEdges"
        >
          {/* Glass bulb outline */}
          <rect x="2" y="1" width="6" height="1" fill="#594C46" />
          <rect x="1" y="2" width="8" height="10" fill="#211C1A" />
          <rect x="1" y="2" width="1" height="10" fill="#594C46" />
          <rect x="8" y="2" width="1" height="10" fill="#594C46" />
          {/* Tube filament core */}
          <rect x="3" y="4" width="4" height="7" fill="#3B271A" />
          <rect
            x="4"
            y="5"
            width="2"
            height="5"
            fill={lit ? '#FF9F38' : '#4A3A32'}
            opacity={glowOpacity}
          />
          {lit && (
            <rect
              x="4"
              y="6"
              width="2"
              height="2"
              fill="#FFE6A8"
              opacity={Math.min(1, glowOpacity + 0.15)}
            />
          )}
          {/* Glass specular streak */}
          <rect x="2" y="3" width="1" height="5" fill="#7D6C63" opacity="0.55" />
          {/* Brass socket base */}
          <rect x="1" y="12" width="8" height="3" fill="#B57B32" />
          <rect x="2" y="12" width="6" height="1" fill="#E8B254" />
        </svg>
      ))}
    </div>
  );
}

function PixelCloseGlyph() {
  return (
    <svg
      viewBox="0 0 12 12"
      className="w-3.5 h-3.5 pixel-art"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="2" height="2" fill="currentColor" />
      <rect x="4" y="4" width="4" height="4" fill="currentColor" />
      <rect x="8" y="2" width="2" height="2" fill="currentColor" />
      <rect x="2" y="8" width="2" height="2" fill="currentColor" />
      <rect x="8" y="8" width="2" height="2" fill="currentColor" />
    </svg>
  );
}

interface VerticalPixelFaderProps {
  freqLabel: string;
  role: string;
  valueDb: number;
  disabled: boolean;
  onChange: (nextDb: number) => void;
}

function VerticalPixelFader({
  freqLabel,
  role,
  valueDb,
  disabled,
  onChange,
}: VerticalPixelFaderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClientY = useCallback(
    (clientY: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) return;
      const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      const db = clampDb(ratio * 24 - 12);
      onChange(db);
    },
    [onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(clampDb(valueDb + 1));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(clampDb(valueDb - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(12);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(-12);
    } else if (e.key === '0' || e.key === 'Backspace') {
      e.preventDefault();
      onChange(0);
    }
  };

  // Position 0% (bottom, -12dB) to 100% (top, +12dB)
  const pct = ((valueDb + 12) / 24) * 100;
  const fillFromCenterBottom = valueDb >= 0 ? 50 : pct;
  const fillHeight = Math.abs(pct - 50);

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      {/* Live Numeric dB Readout */}
      <span
        className={`text-[10px] font-pixel tabular-nums tracking-tight ${
          disabled
            ? 'text-[#6E6057]'
            : Math.abs(valueDb) >= 0.5
              ? 'text-[#FFD580]'
              : 'text-[#B8A594]'
        }`}
      >
        {formatDb(valueDb)}
      </span>

      {/* Interactive Vertical Track */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={`${freqLabel} ${role} equalizer band`}
        aria-valuemin={-12}
        aria-valuemax={12}
        aria-valuenow={valueDb}
        aria-valuetext={`${formatDb(valueDb)} decibels`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => onChange(0)}
        onKeyDown={handleKeyDown}
        title="Drag to adjust · Double-click to reset to 0 dB"
        className="relative w-11 h-36 flex items-center justify-center cursor-ns-resize touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B3C]"
      >
        {/* Ruler tick marks left & right */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 left-1 flex flex-col justify-between"
        >
          {[0, 1, 2, 3, 4].map((t) => (
            <span
              key={t}
              className={`block h-[2px] ${
                t === 2 ? 'w-2 bg-[#E89B3C]/80' : 'w-1.5 bg-[#52453E]'
              }`}
            />
          ))}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 right-1 flex flex-col justify-between items-end"
        >
          {[0, 1, 2, 3, 4].map((t) => (
            <span
              key={t}
              className={`block h-[2px] ${
                t === 2 ? 'w-2 bg-[#E89B3C]/80' : 'w-1.5 bg-[#52453E]'
              }`}
            />
          ))}
        </div>

        {/* Recessed fader slot */}
        <div className="relative w-2.5 h-full bg-[#090706] border-2 border-[#3C322C] shadow-[inset_0_2px_0_#000]">
          {/* Center 0dB line */}
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[2px] bg-[#6E5B4F]" />

          {/* Active boost/cut amber LED bar */}
          <div
            className="absolute left-0 right-0 transition-[height,bottom] duration-75"
            style={{
              bottom: `${fillFromCenterBottom}%`,
              height: `${fillHeight}%`,
              backgroundColor: disabled
                ? '#4A403A'
                : valueDb >= 0
                  ? '#E89B3C'
                  : '#6AE3A2',
            }}
          />
        </div>

        {/* Tactile 16-bit Metallic Fader Cap */}
        <div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 w-8 h-4 border-2 border-[#080504] flex items-center justify-center transition-[bottom] duration-75"
          style={{
            bottom: `calc(${pct}% - 8px)`,
            backgroundColor: disabled ? '#3B3430' : '#D4C3B0',
            boxShadow: disabled
              ? 'inset 0 2px 0 #4D443F, inset 0 -2px 0 #241F1C, 0 2px 0 rgba(0,0,0,0.6)'
              : 'inset 0 2px 0 #FFF3E0, inset 0 -2px 0 #8F7C6A, 0 3px 0 rgba(0,0,0,0.7)',
          }}
        >
          <span
            className="w-5 h-[2px]"
            style={{ backgroundColor: disabled ? '#594D46' : '#8A4815' }}
          />
        </div>
      </div>

      {/* Frequency & Role Label */}
      <div className="text-center leading-tight">
        <div className="text-[11px] font-pixel text-[#F6EAD9]">{freqLabel}</div>
        <div className="text-[9px] font-pixel text-[#9B897B] tracking-wider mt-0.5">{role}</div>
      </div>
    </div>
  );
}

export function TubeAmpEqModal({
  open,
  onClose,
  eqState,
  onChangeEq,
  activeSource,
  isPlaying,
}: TubeAmpEqModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const eqRef = useRef(eqState);
  eqRef.current = eqState;

  // Live 16-bit LED Spectrum + Stepped EQ Curve Display
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const freqBins = new Uint8Array(new ArrayBuffer(32));
    const smoothedBars = new Float32Array(20);
    let rafId = 0;

    const draw = () => {
      const state = eqRef.current;
      const hasLiveSignal = masterAudioBus.getFrequencyData(freqBins);

      ctx.imageSmoothingEnabled = false;
      // Dark phosphor display background
      ctx.fillStyle = '#0B0908';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle dB grid lines (+6dB, 0dB, -6dB)
      const midY = Math.round(CANVAS_H / 2);
      ctx.fillStyle = '#1E1916';
      ctx.fillRect(0, Math.round(CANVAS_H * 0.25), CANVAS_W, 1);
      ctx.fillRect(0, Math.round(CANVAS_H * 0.75), CANVAS_W, 1);
      ctx.fillStyle = '#362B24';
      ctx.fillRect(0, midY, CANVAS_W, 1);

      // Vertical frequency band columns
      const bandPositions = [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => Math.round(f * CANVAS_W));
      ctx.fillStyle = '#1C1714';
      bandPositions.forEach((bx) => {
        ctx.fillRect(bx, 0, 1, CANVAS_H);
      });

      // 20-bar segmented 16-bit amber/emerald LED spectrum meter
      const barCount = smoothedBars.length;
      const barSlotW = (CANVAS_W - 24) / barCount;
      const barW = Math.max(8, Math.floor(barSlotW - 4));

      for (let i = 0; i < barCount; i += 1) {
        let targetLevel = 0.04;
        if (hasLiveSignal && state.enabled) {
          const binIdx = Math.min(freqBins.length - 1, Math.floor((i / barCount) * 22));
          targetLevel = Math.max(0.05, (freqBins[binIdx] ?? 0) / 255);
        } else if (hasLiveSignal && !state.enabled) {
          const binIdx = Math.min(freqBins.length - 1, Math.floor((i / barCount) * 22));
          targetLevel = Math.max(0.05, ((freqBins[binIdx] ?? 0) / 255) * 0.7);
        }
        smoothedBars[i] += (targetLevel - smoothedBars[i]) * 0.28;

        const segments = Math.round(smoothedBars[i] * 14);
        const bx = Math.round(12 + i * barSlotW + 2);

        for (let seg = 0; seg < 14; seg += 1) {
          const sy = CANVAS_H - 6 - seg * 6;
          if (seg < segments) {
            ctx.fillStyle = !state.enabled
              ? '#4A4038'
              : seg >= 11
                ? '#FF6B4A'
                : seg >= 7
                  ? '#FFB84D'
                  : '#6AE3A2';
            ctx.fillRect(bx, sy, barW, 4);
          } else {
            ctx.fillStyle = '#181412';
            ctx.fillRect(bx, sy, barW, 4);
          }
        }
      }

      // Draw crisp stepped 16-bit EQ frequency response curve across the 5 bands
      const points = state.bands.map((db, idx) => {
        const effectiveDb = state.enabled ? db : 0;
        const x = bandPositions[idx];
        const y = Math.round(midY - (effectiveDb / 12) * (CANVAS_H * 0.38));
        return { x, y };
      });

      // Interpolated pixel curve
      ctx.fillStyle = state.enabled ? '#FFD580' : '#7D6E64';
      const curvePts = [
        { x: 6, y: points[0].y },
        ...points,
        { x: CANVAS_W - 6, y: points[points.length - 1].y },
      ];
      for (let i = 0; i < curvePts.length - 1; i += 1) {
        const p0 = curvePts[i];
        const p1 = curvePts[i + 1];
        const steps = Math.max(1, Math.round((p1.x - p0.x) / 3));
        for (let s = 0; s <= steps; s += 1) {
          const t = s / steps;
          // Smooth cosine interpolation for analog EQ bell shape
          const smoothT = (1 - Math.cos(t * Math.PI)) / 2;
          const px = Math.round(p0.x + (p1.x - p0.x) * t);
          const py = Math.round(p0.y + (p1.y - p0.y) * smoothT);
          ctx.fillRect(px, py - 1, 3, 2);
        }
      }

      // Band anchor nodes
      points.forEach((pt) => {
        ctx.fillStyle = '#0B0908';
        ctx.fillRect(pt.x - 4, pt.y - 4, 8, 8);
        ctx.fillStyle = state.enabled ? '#FF9F38' : '#7D6E64';
        ctx.fillRect(pt.x - 3, pt.y - 3, 6, 6);
        ctx.fillStyle = state.enabled ? '#FFF3D1' : '#A8978A';
        ctx.fillRect(pt.x - 1, pt.y - 1, 2, 2);
      });

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [open]);

  if (!open) return null;

  const handleSelectPreset = (id: EqPresetId) => {
    if (id === 'custom') {
      onChangeEq({
        ...eqState,
        enabled: true,
        presetId: 'custom',
        bands: [...eqState.customBands] as EqBandGains,
        tubeWarmth: eqState.customTubeWarmth,
      });
      return;
    }

    const preset = getEqPresetById(id);
    onChangeEq({
      ...eqState,
      enabled: true,
      presetId: preset.id,
      bands: [...preset.bands] as EqBandGains,
      tubeWarmth: preset.tubeWarmth,
    });
  };

  const handleBandChange = (index: 0 | 1 | 2 | 3 | 4, nextDb: number) => {
    const nextBands = [...eqState.bands] as EqBandGains;
    nextBands[index] = clampDb(nextDb);
    onChangeEq({
      ...eqState,
      enabled: true,
      presetId: 'custom',
      bands: nextBands,
      customBands: nextBands,
      customTubeWarmth: eqState.tubeWarmth,
    });
  };

  const handleWarmthChange = (nextWarmth: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextWarmth)));
    onChangeEq({
      ...eqState,
      enabled: true,
      presetId: 'custom',
      tubeWarmth: clamped,
      customBands: [...eqState.bands] as EqBandGains,
      customTubeWarmth: clamped,
    });
  };

  const handleResetFlat = () => {
    const flat = getEqPresetById('flat');
    onChangeEq({
      ...eqState,
      enabled: true,
      presetId: 'flat',
      bands: [...flat.bands] as EqBandGains,
      tubeWarmth: flat.tubeWarmth,
    });
  };

  const activePresetDescription =
    eqState.presetId === 'custom'
      ? 'Your custom 5-band curve and vacuum-tube warmth setting (saved automatically).'
      : getEqPresetById(eqState.presetId).description;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#0A0604]/78 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Tube Amp Graphic Equalizer Module"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl max-h-[90vh] pixel-amp-chassis flex flex-col mt-3"
      >
        {/* Perched Vintage Brass Receiver Plate */}
        <div className="absolute -top-4 left-5 z-10 pixel-header-tab px-3 py-0.5 flex items-center gap-2">
          <span className="font-pixel text-[11px] sm:text-xs font-bold tracking-wider uppercase text-[#1A0D05] [text-shadow:none]">
            TUBE AMP · 5-BAND EQ
          </span>
        </div>

        {/* Receiver Top Faceplate */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 pt-5 pb-3.5 border-b-2 border-[#0B0706] bg-[#26201D]">
          <div className="flex items-center gap-3">
            <PixelVacuumTubes lit={eqState.enabled} warmth={eqState.tubeWarmth} />
            <div>
              <p className="text-xs font-pixel text-[#FFD580] tracking-wide">
                MODEL BD-16T STEREO PREAMP
              </p>
              <p className="text-xs text-[#B8A594] mt-0.5">{activePresetDescription}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Power / Bypass Switch */}
            <button
              type="button"
              data-active={eqState.enabled}
              onClick={() => onChangeEq({ ...eqState, enabled: !eqState.enabled })}
              className="pixel-amp-btn px-3 py-1.5 text-[11px] font-pixel tracking-wider uppercase whitespace-nowrap cursor-pointer"
            >
              {eqState.enabled ? 'AMP ON' : 'BYPASS'}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Tube Amp EQ"
              title="Close"
              className="pixel-amp-btn p-1.5 text-[#D8C7B4] hover:text-[#FFF6E8] cursor-pointer"
            >
              <PixelCloseGlyph />
            </button>
          </div>
        </div>

        {/* Receiver Body */}
        <div className="flex-1 overflow-y-auto pixel-scroll p-4 sm:p-5 space-y-4">
          {/* Mode Selector Bank (7 Built-In Modes + Custom) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-pixel uppercase tracking-wider text-[#B8A594]">
                EQ MODES
              </span>
              <button
                type="button"
                onClick={handleResetFlat}
                className="text-[10px] font-pixel uppercase tracking-wider text-[#E89B3C] hover:text-[#FFD580] cursor-pointer"
              >
                RESET FLAT
              </button>
            </div>

            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-2"
              role="radiogroup"
              aria-label="Equalizer sound modes"
            >
              {EQ_PRESETS.map((preset) => {
                const isSelected = eqState.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-active={isSelected && eqState.enabled}
                    onClick={() => handleSelectPreset(preset.id)}
                    className="pixel-amp-btn px-2.5 py-1.5 text-[11px] font-pixel tracking-wide text-center whitespace-nowrap cursor-pointer"
                  >
                    {preset.name}
                  </button>
                );
              })}

              <button
                type="button"
                role="radio"
                aria-checked={eqState.presetId === 'custom'}
                data-active={eqState.presetId === 'custom' && eqState.enabled}
                onClick={() => handleSelectPreset('custom')}
                className="pixel-amp-btn px-2.5 py-1.5 text-[11px] font-pixel tracking-wide text-center whitespace-nowrap cursor-pointer"
              >
                Custom
              </button>
            </div>
          </div>

          {/* Live 16-Bit LED Spectrum & EQ Curve Display */}
          <div className="pixel-amp-screen p-2">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="w-full h-[84px] sm:h-[94px] block pixel-art"
            />
          </div>

          {/* 5-Band Graphic Equalizer Fader Deck */}
          <div className="pixel-amp-deck px-3 sm:px-6 py-4">
            <div className="flex items-center justify-between mb-3 text-[10px] font-pixel text-[#9B897B]">
              <span>+12 dB BOOST / -12 dB CUT</span>
              <span>DOUBLE-CLICK FADER TO ZERO</span>
            </div>

            <div className="grid grid-cols-5 gap-2 sm:gap-4 items-center">
              {EQ_BANDS.map((band) => (
                <VerticalPixelFader
                  key={band.freqLabel}
                  freqLabel={band.freqLabel}
                  role={band.role}
                  valueDb={eqState.bands[band.index]}
                  disabled={!eqState.enabled}
                  onChange={(nextDb) => handleBandChange(band.index, nextDb)}
                />
              ))}
            </div>
          </div>

          {/* Analog Tube Warmth Drive */}
          <div className="pixel-amp-deck px-4 py-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-pixel">
              <label htmlFor="tube-warmth-slider" className="text-[#F6EAD9] tracking-wide">
                TUBE WARMTH DRIVE
              </label>
              <span className="text-[#FFD580] tabular-nums">{eqState.tubeWarmth}%</span>
            </div>
            <input
              id="tube-warmth-slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={eqState.tubeWarmth}
              onChange={(e) => handleWarmthChange(Number(e.target.value))}
              className="w-full bitdepth-slider"
            />
          </div>

          {/* Unified App Master Bus Note */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9B897B] px-0.5">
            <span>
              {activeSource === 'spotify' && isPlaying
                ? 'Master bus active on all Bitdepth app audio (built-in playback, ambient room soundscape, SFX, and previews). Full Spotify DRM streams play outside the browser audio bus.'
                : 'Master bus active across all combined Bitdepth audio: built-in playback, room soundscapes, arcade audio, and scene SFX.'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
