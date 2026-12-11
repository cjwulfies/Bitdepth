import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent, WheelEvent } from 'react';
import type { CharacterProfile, TimeOfDay } from '../types/bitdepth';

interface PixelSliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  id?: string;
  compact?: boolean;
}

/**
 * Handcrafted 16-bit SNES pixel slider modeled on retro options UI:
 * thick dark-wood border, creamy track, warm honey fill, and stepped
 * dark-cocoa thumb with crisp white grip pixels.
 */
export function PixelSlider({
  value,
  min = 0,
  max = 1,
  step = 0.01,
  onChange,
  ariaLabel,
  id,
  compact = false,
}: PixelSliderProps) {
  const safeRange = Math.max(0.0001, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / safeRange) * 100));
  const thumbW = compact ? 14 : 18;
  const thumbH = compact ? 18 : 22;
  const trackH = compact ? 10 : 12;

  return (
    <div
      className="relative flex items-center select-none w-full"
      style={{ height: `${thumbH + 4}px` }}
    >
      {/* Visual 16-bit track */}
      <div
        aria-hidden="true"
        className="w-full relative overflow-hidden"
        style={{
          height: `${trackH}px`,
          backgroundColor: '#F6CFA2',
          border: '2px solid #5C2A11',
          boxShadow: 'inset 0 2px 0 0 #E0AE79',
        }}
      >
        <div
          className="h-full"
          style={{
            width: `${pct}%`,
            backgroundColor: '#F3B25B',
            boxShadow: 'inset 0 2px 0 0 #FFD79A',
          }}
        />
      </div>

      {/* Stepped 16-bit dark cocoa thumb with twin white grip pixels */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 -translate-y-1/2 flex items-center justify-center gap-[2px]"
        style={{
          left: `calc(${pct}% - ${(pct / 100) * thumbW}px)`,
          width: `${thumbW}px`,
          height: `${thumbH}px`,
          backgroundColor: '#3D190A',
          boxShadow:
            'inset 0 2px 0 0 #6C3417, inset 0 -2px 0 0 #260E05, 0 2px 0 0 rgba(36, 14, 5, 0.35)',
        }}
      >
        <span
          className="block bg-[#FFF6EA]"
          style={{ width: compact ? '2px' : '3px', height: compact ? '6px' : '8px' }}
        />
        <span
          className="block bg-[#FFF6EA]"
          style={{ width: compact ? '2px' : '3px', height: compact ? '6px' : '8px' }}
        />
      </div>

      {/* Transparent accessible native range input */}
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={ariaLabel}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
      />
    </div>
  );
}

interface PixelVerticalSliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  height?: number;
  onChange: (value: number) => void;
  ariaLabel: string;
}

/**
 * Handcrafted vertical 16-bit SNES pixel slider with pointer drag,
 * click-to-seek, wheel scrolling, and keyboard arrow support.
 */
export function PixelVerticalSlider({
  value,
  min = 0,
  max = 1,
  step = 0.01,
  height = 126,
  onChange,
  ariaLabel,
}: PixelVerticalSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const safeRange = Math.max(0.0001, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / safeRange) * 100));
  const thumbW = 22;
  const thumbH = 14;
  const trackW = 12;

  const commitRatio = (ratio: number) => {
    const clampedRatio = Math.max(0, Math.min(1, ratio));
    const rawVal = min + clampedRatio * safeRange;
    const stepped = Math.round(rawVal / step) * step;
    const next = Math.max(min, Math.min(max, Number(stepped.toFixed(4))));
    onChange(next);
  };

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - (clientY - rect.top) / rect.height;
    commitRatio(ratio);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const bigStep = step * 5;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(Math.min(max, Number((value + bigStep).toFixed(4))));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(Math.max(min, Number((value - bigStep).toFixed(4))));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    }
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? step * 5 : -step * 5;
    onChange(Math.max(min, Math.min(max, Number((value + delta).toFixed(4)))));
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-orientation="vertical"
      aria-valuemin={Math.round(min * 100)}
      aria-valuemax={Math.round(max * 100)}
      aria-valuenow={Math.round(value * 100)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      onWheel={handleWheel}
      className="relative flex justify-center select-none touch-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
      style={{ width: `${thumbW + 6}px`, height: `${height}px` }}
    >
      {/* Visual vertical 16-bit track */}
      <div
        aria-hidden="true"
        className="h-full relative overflow-hidden"
        style={{
          width: `${trackW}px`,
          backgroundColor: '#F6CFA2',
          border: '2px solid #5C2A11',
          boxShadow: 'inset 2px 0 0 0 #E0AE79',
        }}
      >
        <div
          className="absolute bottom-0 left-0 right-0"
          style={{
            height: `${pct}%`,
            backgroundColor: '#F3B25B',
            boxShadow: 'inset 2px 0 0 0 #FFD79A',
          }}
        />
      </div>

      {/* Stepped 16-bit dark cocoa thumb with twin white horizontal grip pixels */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 flex flex-col items-center justify-center gap-[2px]"
        style={{
          bottom: `calc(${pct}% - ${(pct / 100) * thumbH}px)`,
          width: `${thumbW}px`,
          height: `${thumbH}px`,
          backgroundColor: '#3D190A',
          boxShadow:
            'inset 0 2px 0 0 #6C3417, inset 0 -2px 0 0 #260E05, 0 2px 0 0 rgba(36, 14, 5, 0.35)',
        }}
      >
        <span className="block bg-[#FFF6EA]" style={{ width: '7px', height: '2px' }} />
        <span className="block bg-[#FFF6EA]" style={{ width: '7px', height: '2px' }} />
      </div>
    </div>
  );
}

interface PixelToggleProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
}

/**
 * 16-bit pixel switch inspired by the retro options toggle.
 */
export function PixelToggle({ checked, onChange, ariaLabel }: PixelToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className="relative inline-flex items-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
      style={{
        width: '44px',
        height: '22px',
        backgroundColor: checked ? '#F3B25B' : '#DFB589',
        border: '2px solid #5C2A11',
        boxShadow: 'inset 0 2px 0 0 rgba(54, 24, 10, 0.2)',
      }}
    >
      <span
        className="absolute top-[1px] flex items-center justify-center gap-[2px] transition-[left] duration-100"
        style={{
          left: checked ? '21px' : '1px',
          width: '18px',
          height: '16px',
          backgroundColor: '#FDE2C4',
          border: '2px solid #36180A',
          boxShadow: 'inset 0 2px 0 0 #FFF4E4',
        }}
      >
        <span className="block w-[2px] h-[6px] bg-[#7C3C18]" />
        <span className="block w-[2px] h-[6px] bg-[#7C3C18]" />
      </span>
    </button>
  );
}

/**
 * 16-bit Pixel Glyph representing Day / Sunset / Midnight for the single cycling time button.
 */
export function PixelTimeGlyph({ timeOfDay }: { timeOfDay: TimeOfDay }) {
  if (timeOfDay === 'day') {
    return (
      <svg
        width="26"
        height="26"
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        className="pixel-art"
        aria-hidden="true"
      >
        {/* Cardinal & diagonal rays */}
        <rect x="7" y="1" width="2" height="2" fill="#D97B29" />
        <rect x="7" y="13" width="2" height="2" fill="#D97B29" />
        <rect x="1" y="7" width="2" height="2" fill="#D97B29" />
        <rect x="13" y="7" width="2" height="2" fill="#D97B29" />
        <rect x="3" y="3" width="1" height="1" fill="#E89B4C" />
        <rect x="12" y="3" width="1" height="1" fill="#E89B4C" />
        <rect x="3" y="12" width="1" height="1" fill="#E89B4C" />
        <rect x="12" y="12" width="1" height="1" fill="#E89B4C" />
        {/* Sun outline & warm golden disc */}
        <rect x="5" y="4" width="6" height="8" fill="#5C2A11" />
        <rect x="4" y="5" width="8" height="6" fill="#5C2A11" />
        <rect x="5" y="5" width="6" height="6" fill="#F6B94D" />
        <rect x="6" y="6" width="3" height="2" fill="#FFF1B0" />
      </svg>
    );
  }

  if (timeOfDay === 'sunset') {
    return (
      <svg
        width="26"
        height="26"
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        className="pixel-art"
        aria-hidden="true"
      >
        {/* Sunset rays */}
        <rect x="7" y="2" width="2" height="2" fill="#C95A3A" />
        <rect x="3" y="4" width="2" height="1" fill="#E27B43" />
        <rect x="11" y="4" width="2" height="1" fill="#E27B43" />
        {/* Half sun sinking into horizon */}
        <rect x="5" y="5" width="6" height="5" fill="#5C2A11" />
        <rect x="4" y="6" width="8" height="4" fill="#5C2A11" />
        <rect x="5" y="6" width="6" height="4" fill="#EB7B42" />
        <rect x="6" y="6" width="4" height="2" fill="#F8C268" />
        {/* Horizon & reflection ripples */}
        <rect x="1" y="10" width="14" height="2" fill="#4A2010" />
        <rect x="4" y="12" width="8" height="1" fill="#C95A3A" />
        <rect x="6" y="14" width="4" height="1" fill="#E89B4C" />
      </svg>
    );
  }

  // Midnight crescent moon + stars
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="pixel-art"
      aria-hidden="true"
    >
      {/* Night sky badge backing inside icon */}
      <rect x="2" y="2" width="12" height="12" fill="#23224A" />
      {/* Crescent moon */}
      <rect x="5" y="4" width="4" height="1" fill="#FFE69E" />
      <rect x="4" y="5" width="3" height="1" fill="#FFF4CC" />
      <rect x="4" y="6" width="2" height="4" fill="#FFF4CC" />
      <rect x="4" y="10" width="3" height="1" fill="#FFE69E" />
      <rect x="5" y="11" width="4" height="1" fill="#E6B863" />
      <rect x="8" y="10" width="1" height="1" fill="#E6B863" />
      {/* Twinkling stars */}
      <rect x="11" y="4" width="1" height="1" fill="#FFFFFF" />
      <rect x="10" y="7" width="2" height="1" fill="#CFE2FF" />
      <rect x="11" y="6" width="1" height="3" fill="#CFE2FF" />
    </svg>
  );
}

/**
 * Crisp 16-bit portrait glyph dynamically matching the user's customized character!
 */
export function PixelCharacterGlyph({ profile }: { profile: CharacterProfile }) {
  const face = profile.faceStyle ?? 'cozy';
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="pixel-art"
      aria-hidden="true"
    >
      {/* Shoulders / outfit */}
      <rect x="3" y="12" width="10" height="4" fill="#2A1308" />
      <rect x="4" y="13" width="8" height="3" fill={profile.outfitColor} />
      {profile.accessory === 'scarf' && (
        <>
          <rect x="4" y="12" width="8" height="2" fill="#D96B4F" />
          <rect x="6" y="12" width="2" height="2" fill="#F2C879" />
        </>
      )}

      {/* Back hair layers */}
      {(profile.hairStyle === 'long' || profile.hairStyle === 'wavy') && (
        <rect x="3" y="5" width="10" height="9" fill={profile.hairColor} />
      )}
      {profile.hairStyle === 'braids' && (
        <>
          <rect x="2" y="7" width="2" height="7" fill={profile.hairColor} />
          <rect x="12" y="7" width="2" height="7" fill={profile.hairColor} />
          <rect x="2" y="12" width="2" height="1" fill="#E89B4C" />
          <rect x="12" y="12" width="2" height="1" fill="#E89B4C" />
        </>
      )}
      {profile.hairStyle === 'ponytail' && (
        <>
          <rect x="12" y="5" width="2" height="5" fill={profile.hairColor} />
          <rect x="11" y="5" width="1" height="2" fill="#E89B4C" />
        </>
      )}
      {profile.hairStyle === 'bun' && (
        <rect x="5" y="0" width="6" height="3" fill={profile.hairColor} />
      )}

      {/* Head outline & face */}
      <rect x="3" y="3" width="10" height="9" fill="#2A1308" />
      <rect x="4" y="4" width="8" height="7" fill={profile.skinTone} />

      {/* Expressive Face Eyes */}
      {face === 'happy' ? (
        <>
          <rect x="5" y="7" width="2" height="1" fill="#1F1826" />
          <rect x="9" y="7" width="2" height="1" fill="#1F1826" />
        </>
      ) : face === 'wink' ? (
        <>
          <rect x="5" y="7" width="2" height="1" fill="#1F1826" />
          <rect x="10" y="7" width="1" height="2" fill="#1F1826" />
        </>
      ) : face === 'sleepy' ? (
        <>
          <rect x="5" y="8" width="2" height="1" fill="#1F1826" />
          <rect x="9" y="8" width="2" height="1" fill="#1F1826" />
        </>
      ) : face === 'starry' ? (
        <>
          <rect x="5" y="7" width="2" height="2" fill="#1F1826" />
          <rect x="9" y="7" width="2" height="2" fill="#1F1826" />
          <rect x="5" y="7" width="1" height="1" fill="#FFF7D6" />
          <rect x="9" y="7" width="1" height="1" fill="#FFF7D6" />
        </>
      ) : (
        <>
          <rect x="5" y="7" width="1" height="2" fill="#1F1826" />
          <rect x="10" y="7" width="1" height="2" fill="#1F1826" />
        </>
      )}
      <rect x="4" y="9" width="2" height="1" fill="#E39784" opacity="0.7" />
      <rect x="10" y="9" width="2" height="1" fill="#E39784" opacity="0.7" />

      {/* Hair top */}
      {profile.hairStyle === 'curly' || profile.hairStyle === 'afro' ? (
        <>
          <rect x="2" y="1" width="12" height="4" fill={profile.hairColor} />
          <rect x="2" y="4" width="2" height="5" fill={profile.hairColor} />
          <rect x="12" y="4" width="2" height="5" fill={profile.hairColor} />
        </>
      ) : profile.hairStyle === 'bob' ? (
        <>
          <rect x="3" y="2" width="10" height="3" fill={profile.hairColor} />
          <rect x="3" y="4" width="2" height="7" fill={profile.hairColor} />
          <rect x="11" y="4" width="2" height="7" fill={profile.hairColor} />
        </>
      ) : profile.hairStyle === 'spiky' ? (
        <>
          <rect x="4" y="1" width="2" height="2" fill={profile.hairColor} />
          <rect x="7" y="0" width="2" height="3" fill={profile.hairColor} />
          <rect x="10" y="1" width="2" height="2" fill={profile.hairColor} />
          <rect x="3" y="2" width="10" height="3" fill={profile.hairColor} />
        </>
      ) : profile.hairStyle === 'mohawk' ? (
        <>
          <rect x="6" y="0" width="4" height="5" fill={profile.hairColor} />
          <rect x="4" y="3" width="8" height="1" fill={profile.hairColor} opacity="0.65" />
        </>
      ) : (
        <>
          <rect x="3" y="2" width="10" height="3" fill={profile.hairColor} />
          <rect x="3" y="4" width="1" height="3" fill={profile.hairColor} />
          <rect x="12" y="4" width="1" height="3" fill={profile.hairColor} />
          <rect x="5" y="4" width="2" height="1" fill={profile.hairColor} />
          <rect x="9" y="4" width="2" height="1" fill={profile.hairColor} />
        </>
      )}

      {/* Head accessories */}
      {profile.accessory === 'headphones' && (
        <>
          <rect x="3" y="1" width="10" height="1" fill="#2E273D" />
          <rect x="2" y="2" width="1" height="4" fill="#2E273D" />
          <rect x="13" y="2" width="1" height="4" fill="#2E273D" />
          <rect x="2" y="6" width="2" height="3" fill="#E89B4C" />
          <rect x="12" y="6" width="2" height="3" fill="#E89B4C" />
        </>
      )}
      {profile.accessory === 'beanie' && (
        <>
          <rect x="3" y="1" width="10" height="3" fill="#C96D4B" />
          <rect x="2" y="3" width="12" height="2" fill="#9E4E33" />
        </>
      )}
      {profile.accessory === 'cap' && (
        <>
          <rect x="3" y="1" width="10" height="3" fill="#3E5C82" />
          <rect x="3" y="3" width="12" height="1" fill="#2A405C" />
        </>
      )}
      {profile.accessory === 'beret' && (
        <>
          <rect x="2" y="1" width="11" height="3" fill="#A63F46" />
          <rect x="7" y="0" width="2" height="1" fill="#6E242B" />
        </>
      )}
      {profile.accessory === 'bandana' && (
        <>
          <rect x="3" y="4" width="10" height="2" fill="#C94F3D" />
          <rect x="6" y="4" width="2" height="1" fill="#FFF2E0" />
        </>
      )}
      {profile.accessory === 'glasses' && (
        <>
          <rect x="4" y="7" width="3" height="2" fill="none" stroke="#E89B4C" strokeWidth="1" />
          <rect x="9" y="7" width="3" height="2" fill="none" stroke="#E89B4C" strokeWidth="1" />
          <rect x="7" y="7" width="2" height="1" fill="#E89B4C" />
        </>
      )}
    </svg>
  );
}

/**
 * 16-bit Pixel Sliders Glyph for the Soundscape dropdown button.
 */
export function PixelSlidersGlyph() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="pixel-art"
      aria-hidden="true"
    >
      {/* Top row */}
      <rect x="2" y="3" width="12" height="2" fill="#7C3C18" />
      <rect x="4" y="2" width="4" height="4" fill="#36180A" />
      <rect x="5" y="3" width="2" height="2" fill="#FFF2E0" />
      {/* Middle row */}
      <rect x="2" y="7" width="12" height="2" fill="#7C3C18" />
      <rect x="9" y="6" width="4" height="4" fill="#36180A" />
      <rect x="10" y="7" width="2" height="2" fill="#FFF2E0" />
      {/* Bottom row */}
      <rect x="2" y="11" width="12" height="2" fill="#7C3C18" />
      <rect x="5" y="10" width="4" height="4" fill="#36180A" />
      <rect x="6" y="11" width="2" height="2" fill="#FFF2E0" />
    </svg>
  );
}

export function PixelPrevGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 12 12" shapeRendering="crispEdges" className="pixel-art" aria-hidden="true">
      <rect x="2" y="2" width="2" height="8" fill="#36180A" />
      <rect x="9" y="2" width="1" height="8" fill="#36180A" />
      <rect x="8" y="3" width="1" height="6" fill="#36180A" />
      <rect x="7" y="4" width="1" height="4" fill="#36180A" />
      <rect x="5" y="5" width="2" height="2" fill="#36180A" />
    </svg>
  );
}

export function PixelNextGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 12 12" shapeRendering="crispEdges" className="pixel-art" aria-hidden="true">
      <rect x="8" y="2" width="2" height="8" fill="#36180A" />
      <rect x="2" y="2" width="1" height="8" fill="#36180A" />
      <rect x="3" y="3" width="1" height="6" fill="#36180A" />
      <rect x="4" y="4" width="1" height="4" fill="#36180A" />
      <rect x="5" y="5" width="2" height="2" fill="#36180A" />
    </svg>
  );
}

export function PixelPlayGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 12 12" shapeRendering="crispEdges" className="pixel-art" aria-hidden="true">
      <rect x="3" y="2" width="2" height="8" fill="#36180A" />
      <rect x="5" y="3" width="2" height="6" fill="#36180A" />
      <rect x="7" y="4" width="2" height="4" fill="#36180A" />
      <rect x="9" y="5" width="1" height="2" fill="#36180A" />
    </svg>
  );
}

export function PixelPauseGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 12 12" shapeRendering="crispEdges" className="pixel-art" aria-hidden="true">
      <rect x="2" y="2" width="3" height="8" fill="#36180A" />
      <rect x="7" y="2" width="3" height="8" fill="#36180A" />
    </svg>
  );
}

export function PixelSpeakerGlyph({ muted }: { muted: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 14 14" shapeRendering="crispEdges" className="pixel-art" aria-hidden="true">
      {/* Speaker cone */}
      <rect x="2" y="5" width="2" height="4" fill="#36180A" />
      <rect x="4" y="4" width="2" height="6" fill="#36180A" />
      <rect x="6" y="3" width="2" height="8" fill="#36180A" />
      {muted ? (
        <>
          <rect x="9" y="5" width="1" height="1" fill="#A6341E" />
          <rect x="10" y="6" width="1" height="2" fill="#A6341E" />
          <rect x="11" y="5" width="1" height="1" fill="#A6341E" />
          <rect x="9" y="8" width="1" height="1" fill="#A6341E" />
          <rect x="11" y="8" width="1" height="1" fill="#A6341E" />
        </>
      ) : (
        <>
          <rect x="9" y="5" width="1" height="4" fill="#5C2A11" />
          <rect x="11" y="4" width="1" height="6" fill="#5C2A11" />
        </>
      )}
    </svg>
  );
}

export function PixelResetGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 12 12" shapeRendering="crispEdges" className="pixel-art" aria-hidden="true">
      <rect x="3" y="2" width="5" height="2" fill="#FFF6EA" />
      <rect x="8" y="3" width="2" height="5" fill="#FFF6EA" />
      <rect x="4" y="8" width="5" height="2" fill="#FFF6EA" />
      <rect x="2" y="4" width="2" height="3" fill="#FFF6EA" />
      <rect x="2" y="1" width="2" height="3" fill="#FFF6EA" />
      <rect x="1" y="2" width="1" height="2" fill="#FFF6EA" />
    </svg>
  );
}

export function PixelCloseGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 12 12" shapeRendering="crispEdges" className="pixel-art" aria-hidden="true">
      <rect x="2" y="2" width="2" height="2" fill="#FFF6EA" />
      <rect x="4" y="4" width="4" height="4" fill="#FFF6EA" />
      <rect x="8" y="2" width="2" height="2" fill="#FFF6EA" />
      <rect x="2" y="8" width="2" height="2" fill="#FFF6EA" />
      <rect x="8" y="8" width="2" height="2" fill="#FFF6EA" />
    </svg>
  );
}

/**
 * 16-bit Folded World Map Glyph with winding pixel trail & crimson pin.
 */
export function PixelMapGlyph() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="pixel-art"
      aria-hidden="true"
    >
      {/* Outer dark cocoa folded map silhouette */}
      <rect x="1" y="3" width="5" height="11" fill="#36180A" />
      <rect x="5" y="2" width="6" height="11" fill="#36180A" />
      <rect x="10" y="3" width="5" height="11" fill="#36180A" />
      {/* Left parchment panel */}
      <rect x="2" y="4" width="3" height="9" fill="#F8D8A8" />
      {/* Center shaded fold panel */}
      <rect x="6" y="3" width="4" height="9" fill="#E6BC82" />
      {/* Right parchment panel */}
      <rect x="11" y="4" width="3" height="9" fill="#F8D8A8" />
      {/* Tiny green park & blue creek details */}
      <rect x="3" y="5" width="2" height="2" fill="#639A58" />
      <rect x="7" y="4" width="2" height="7" fill="#5D92C6" />
      {/* Winding pixel footpath across the map */}
      <rect x="2" y="9" width="3" height="1" fill="#8E4E24" />
      <rect x="5" y="8" width="2" height="1" fill="#8E4E24" />
      <rect x="9" y="8" width="3" height="1" fill="#8E4E24" />
      {/* Red location pin on right panel */}
      <rect x="11" y="5" width="3" height="3" fill="#C94632" />
      <rect x="12" y="6" width="1" height="1" fill="#FFF2E0" />
      <rect x="12" y="8" width="1" height="2" fill="#7A2418" />
    </svg>
  );
}

/**
 * 16-bit Play Queue list glyph with warm honey highlight bar.
 */
export function PixelQueueGlyph() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 14 14"
      shapeRendering="crispEdges"
      className="pixel-art"
      aria-hidden="true"
    >
      {/* Top active play triangle + line */}
      <rect x="2" y="2" width="1" height="4" fill="#7C3C18" />
      <rect x="3" y="3" width="1" height="2" fill="#7C3C18" />
      <rect x="5" y="3" width="7" height="2" fill="#36180A" />
      {/* Queued bars */}
      <rect x="2" y="7" width="10" height="2" fill="#36180A" />
      <rect x="2" y="10" width="7" height="2" fill="#5C2A11" />
      {/* Tiny pixel plus */}
      <rect x="10" y="10" width="3" height="1" fill="#7C3C18" />
      <rect x="11" y="9" width="1" height="3" fill="#7C3C18" />
    </svg>
  );
}

/**
 * 16-bit Magnifying Glass glyph for crate search input.
 */
export function PixelSearchGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      <rect x="3" y="1" width="4" height="1" fill="#5C2A11" />
      <rect x="2" y="2" width="1" height="4" fill="#5C2A11" />
      <rect x="7" y="2" width="1" height="4" fill="#5C2A11" />
      <rect x="3" y="6" width="4" height="1" fill="#5C2A11" />
      <rect x="3" y="2" width="4" height="4" fill="#FFF2E0" />
      <rect x="4" y="3" width="1" height="1" fill="#F3B25B" />
      <rect x="7" y="7" width="2" height="2" fill="#36180A" />
      <rect x="9" y="9" width="2" height="2" fill="#36180A" />
    </svg>
  );
}

/**
 * 16-bit Pixel Heart glyph for Liked Songs (supports filled & outline states).
 */
export function PixelHeartGlyph({
  filled = true,
  size = 16,
}: {
  filled?: boolean;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="3" height="2" fill="#36180A" />
      <rect x="7" y="2" width="3" height="2" fill="#36180A" />
      <rect x="1" y="3" width="10" height="3" fill="#36180A" />
      <rect x="2" y="6" width="8" height="2" fill="#36180A" />
      <rect x="4" y="8" width="4" height="2" fill="#36180A" />
      <rect x="5" y="10" width="2" height="1" fill="#36180A" />
      {/* Heart interior: vibrant crimson-terracotta when liked, warm cream when unliked */}
      <rect x="2" y="3" width="3" height="2" fill={filled ? '#D94B38' : '#FFF2E0'} />
      <rect x="7" y="3" width="3" height="2" fill={filled ? '#D94B38' : '#FFF2E0'} />
      <rect x="2" y="4" width="8" height="2" fill={filled ? '#D94B38' : '#FFF2E0'} />
      <rect x="3" y="6" width="6" height="2" fill={filled ? '#C43A2A' : '#F3D2AB'} />
      <rect x="5" y="8" width="2" height="2" fill={filled ? '#A82F22' : '#E3B98C'} />
      {filled && <rect x="3" y="3" width="1" height="1" fill="#FFD79A" />}
    </svg>
  );
}

/**
 * 16-bit Pixel Wooden Vinyl Crate glyph for saving/opening the Bitdepth Vinyl Crate.
 */
export function PixelCrateGlyph({
  saved = false,
  size = 20,
}: {
  saved?: boolean;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      {/* Upright colorful LP sleeves sticking out of the crate */}
      <rect x="2" y="2" width="4" height="5" fill="#2A1207" />
      <rect x="3" y="3" width="2" height="4" fill="#5A9AD6" />
      <rect x="6" y="1" width="4" height="6" fill="#2A1207" />
      <rect x="7" y="2" width="2" height="5" fill={saved ? '#6CC48E' : '#E87D3E'} />
      <rect x="10" y="2" width="4" height="5" fill="#2A1207" />
      <rect x="11" y="3" width="2" height="4" fill="#F3B25B" />
      {/* Slatted wooden crate body */}
      <rect x="1" y="6" width="14" height="9" fill="#2A1207" />
      <rect x="2" y="7" width="12" height="2" fill="#C4773D" />
      <rect x="2" y="10" width="12" height="2" fill="#9B5628" />
      <rect x="2" y="13" width="12" height="1" fill="#7C3C18" />
      {/* Brass nails */}
      <rect x="3" y="7" width="1" height="1" fill="#F6C878" />
      <rect x="12" y="7" width="1" height="1" fill="#F6C878" />
    </svg>
  );
}

/**
 * 16-bit Pixel Vinyl Record glyph for empty playlist covers and deck headers.
 */
export function PixelRecordGlyph({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 14 14"
      shapeRendering="crispEdges"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      <rect x="4" y="1" width="6" height="12" fill="#241008" />
      <rect x="2" y="2" width="10" height="10" fill="#241008" />
      <rect x="1" y="4" width="12" height="6" fill="#241008" />
      <rect x="3" y="4" width="1" height="3" fill="#4D2D1E" />
      <rect x="10" y="7" width="1" height="3" fill="#4D2D1E" />
      <rect x="5" y="5" width="4" height="4" fill="#F3B25B" />
      <rect x="6" y="6" width="2" height="2" fill="#36180A" />
    </svg>
  );
}

/**
 * 16-bit Pixel Eject glyph for lifting a record off the turntable platter.
 */
export function PixelEjectGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      {/* Upward 16-bit pixel triangle */}
      <rect x="5" y="2" width="2" height="1" fill="#36180A" />
      <rect x="4" y="3" width="4" height="1" fill="#36180A" />
      <rect x="3" y="4" width="6" height="1" fill="#36180A" />
      <rect x="2" y="5" width="8" height="2" fill="#36180A" />
      <rect x="5" y="3" width="2" height="1" fill="#7C3C18" />
      <rect x="4" y="4" width="4" height="1" fill="#7C3C18" />
      {/* Base eject bar */}
      <rect x="2" y="8" width="8" height="2" fill="#36180A" />
      <rect x="3" y="8" width="6" height="1" fill="#7C3C18" />
    </svg>
  );
}


