import { useEffect, useRef } from 'react';
import { AMBIENT_CHANNEL_LABELS } from '../data/scenes';
import type { AmbientChannelId, AmbientLevels } from '../types/bitdepth';
import {
  PixelCloseGlyph,
  PixelResetGlyph,
  PixelSlider,
  PixelToggle,
} from './PixelUi';

interface SoundscapeDropdownProps {
  open: boolean;
  onClose: () => void;
  sceneName: string;
  levels: AmbientLevels;
  masterVolume: number;
  muted: boolean;
  onChangeChannel: (channel: AmbientChannelId, value: number) => void;
  onChangeMasterVolume: (vol: number) => void;
  onToggleMute: () => void;
  onResetSceneDefaults: () => void;
}

const SHORT_LAYER_LABELS: Record<AmbientChannelId, string> = {
  rain: 'Rain',
  wind: 'Breeze',
  cityHum: 'City',
  chatter: 'Cafe',
  vinylCrackle: 'Vinyl',
  crickets: 'Crickets',
};

/**
 * Anchored 16-bit SNES Options-style Soundscape Dropdown Menu
 * modeled after the retro wood-and-parchment options card.
 */
export function SoundscapeDropdown({
  open,
  onClose,
  sceneName,
  levels,
  masterVolume,
  muted,
  onChangeChannel,
  onChangeMasterVolume,
  onToggleMute,
  onResetSceneDefaults,
}: SoundscapeDropdownProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-soundscape-trigger="true"]')) return;
      if (menuRef.current && !menuRef.current.contains(target)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      ref={menuRef}
      role="dialog"
      aria-label="Soundscape settings"
      onClick={(e) => e.stopPropagation()}
      className="absolute top-full right-0 mt-5 w-[310px] sm:w-[336px] pixel-panel pt-6 pb-7 px-4 z-40 select-none"
    >
      {/* Perched 16-bit "SOUNDSCAPE" Header Tab */}
      <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1 pixel-header-tab font-pixel text-[11px] font-bold tracking-[0.12em] uppercase whitespace-nowrap">
        Soundscape
      </div>

      {/* Subtle scene sub-caption */}
      <p className="text-center font-pixel text-[10px] text-[#7C3C18] tracking-wide mb-3 truncate">
        {sceneName}
      </p>

      {/* Master Ambience Slider + Mute Toggle */}
      <div className="space-y-2.5 pb-3 mb-3 border-b-2 border-[#D9A775]">
        <div className="grid grid-cols-[88px_1fr] items-center gap-3">
          <label
            htmlFor="px-ambient-master"
            className="font-pixel text-[11px] font-bold text-[#5C2A11] uppercase"
          >
            Master
          </label>
          <PixelSlider
            id="px-ambient-master"
            value={muted ? 0 : masterVolume}
            onChange={onChangeMasterVolume}
            ariaLabel="Master ambient volume"
          />
        </div>

        <div className="grid grid-cols-[88px_1fr] items-center gap-3">
          <span className="font-pixel text-[11px] font-bold text-[#5C2A11] uppercase">
            Audio
          </span>
          <div className="flex items-center justify-between">
            <PixelToggle
              checked={!muted}
              onChange={onToggleMute}
              ariaLabel={muted ? 'Unmute ambient soundscape' : 'Mute ambient soundscape'}
            />
            <span className="font-pixel text-[10px] text-[#7C3C18] tabular-nums">
              {muted ? 'OFF' : `${Math.round(masterVolume * 100)}%`}
            </span>
          </div>
        </div>
      </div>

      {/* 6 Procedural Environment Layer Sliders */}
      <div className="space-y-2">
        {AMBIENT_CHANNEL_LABELS.map(({ id, label }) => {
          const val = levels[id];
          return (
            <div key={id} className="grid grid-cols-[88px_1fr] items-center gap-3">
              <label
                htmlFor={`px-ambient-${id}`}
                title={label}
                className="font-pixel text-[11px] font-bold text-[#5C2A11] uppercase truncate"
              >
                {SHORT_LAYER_LABELS[id]}
              </label>
              <PixelSlider
                id={`px-ambient-${id}`}
                value={val}
                onChange={(v) => onChangeChannel(id, v)}
                ariaLabel={label}
                compact
              />
            </div>
          );
        })}
      </div>

      {/* Perched Bottom Stepped Pixel Action Buttons (Reset & Close, echoing the retro card) */}
      <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-4">
        <button
          type="button"
          onClick={onResetSceneDefaults}
          title="Reset to scene default soundscape"
          aria-label="Reset soundscape to scene defaults"
          className="w-9 h-9 flex items-center justify-center cursor-pointer transition-transform active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
          style={{
            backgroundColor: '#F3B25B',
            border: '3px solid #36180A',
            boxShadow: 'inset 0 2px 0 0 #FFD79A, inset 0 -2px 0 0 #C87F2D, 0 3px 0 0 rgba(36,14,5,0.4)',
          }}
        >
          <PixelResetGlyph />
        </button>

        <button
          type="button"
          onClick={onClose}
          title="Close soundscape settings"
          aria-label="Close soundscape settings"
          className="w-9 h-9 flex items-center justify-center cursor-pointer transition-transform active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
          style={{
            backgroundColor: '#D97B48',
            border: '3px solid #36180A',
            boxShadow: 'inset 0 2px 0 0 #F5A375, inset 0 -2px 0 0 #9D4822, 0 3px 0 0 rgba(36,14,5,0.4)',
          }}
        >
          <PixelCloseGlyph />
        </button>
      </div>
    </div>
  );
}
