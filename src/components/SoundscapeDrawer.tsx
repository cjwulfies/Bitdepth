import { RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { AMBIENT_CHANNEL_LABELS } from '../data/scenes';
import type { AmbientChannelId, AmbientLevels } from '../types/bitdepth';

interface SoundscapeDrawerProps {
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

export function SoundscapeDrawer({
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
}: SoundscapeDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-label="Environment Soundscape Mixer"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm h-full bg-[#221D2E] border-l border-[#3E3552] flex flex-col shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#3E3552]">
          <div>
            <h2
              className="text-sm font-bold text-[#F5EFE6]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Soundscape Mixer
            </h2>
            <p className="text-xs text-[#B6ACC2] mt-0.5">{sceneName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close soundscape mixer"
            className="p-2 rounded-md text-[#B6ACC2] hover:text-[#F5EFE6] hover:bg-[#2E273D] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Master Ambient Control */}
          <div className="p-4 rounded-xl bg-[#1A1525] border border-[#3E3552] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F5EFE6]">Master Ambience</span>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono tabular-nums text-[#E89B4C]">
                  {muted ? 'Muted' : `${Math.round(masterVolume * 100)}%`}
                </span>
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={muted ? 'Unmute ambient soundscape' : 'Mute ambient soundscape'}
                  className="p-1.5 rounded-md bg-[#2E273D] hover:bg-[#3A324D] text-[#F5EFE6] cursor-pointer transition-colors"
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : masterVolume}
              onChange={(e) => onChangeMasterVolume(Number(e.target.value))}
              aria-label="Master ambient volume"
              className="w-full bitdepth-slider"
            />
          </div>

          {/* Individual Procedural Layers */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#D6CEE0]">Environment Layers</p>
              <button
                type="button"
                onClick={onResetSceneDefaults}
                className="inline-flex items-center gap-1 text-xs text-[#E89B4C] hover:text-[#F2AC63] cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                Scene Default
              </button>
            </div>

            {AMBIENT_CHANNEL_LABELS.map(({ id, label }) => {
              const val = levels[id];
              return (
                <div key={id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`ambient-${id}`} className="text-[#F5EFE6]">
                      {label}
                    </label>
                    <span className="font-mono tabular-nums text-[#B6ACC2]">
                      {Math.round(val * 100)}%
                    </span>
                  </div>
                  <input
                    id={`ambient-${id}`}
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={val}
                    onChange={(e) => onChangeChannel(id, Number(e.target.value))}
                    className="w-full bitdepth-slider"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );
}
