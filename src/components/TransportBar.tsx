import type { CSSProperties } from 'react';
import type { TrackItem } from '../types/bitdepth';
import {
  PixelEjectGlyph,
  PixelNextGlyph,
  PixelPauseGlyph,
  PixelPlayGlyph,
  PixelPrevGlyph,
  PixelQueueGlyph,
  PixelSlider,
} from './PixelUi';

interface TransportBarProps {
  track: TrackItem | null;
  isPlaying: boolean;
  progressMs: number;
  queueCount?: number;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onEject?: () => void;
  onSeek: (ms: number) => void;
  onOpenVinylCrate: () => void;
  onOpenQueue: () => void;
}

function formatMs(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

/**
 * Split 16-bit Media HUD:
 * 1. Top-center: Slightly transparent Now Playing ("NOW PLAYING: <SONG>") + Progress Bar.
 * 2. Bottom-center: Separate containerized 16-bit square buttons (Eject · Prev · Play/Pause · Skip · Queue).
 */
export function TransportBar({
  track,
  isPlaying,
  progressMs,
  queueCount = 0,
  onTogglePlay,
  onPrev,
  onNext,
  onEject,
  onSeek,
  onOpenVinylCrate,
  onOpenQueue,
}: TransportBarProps) {
  const durationMs = track?.durationMs ?? 180_000;
  const clampedProgress = Math.min(progressMs, durationMs);
  const songName = track ? track.title : 'NO RECORD ON PLATTER';
  const fullNowPlayingText = `NOW PLAYING: ${songName}`;
  const marqueeDurationSec = Math.max(14, Math.round(fullNowPlayingText.length * 0.48));

  return (
    <>
      {/* 1. Top-Center Slightly Transparent NOW PLAYING + Progress Bar */}
      <div
        role="region"
        aria-label="Now playing and track progress"
        onClick={(e) => e.stopPropagation()}
        className="fixed top-[68px] md:top-4 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,540px)] md:w-[min(calc(100vw-480px),560px)] select-none"
      >
        <div className="pixel-bar-translucent px-3 sm:px-4 py-2 flex items-center gap-2.5 sm:gap-3.5">
          {/* NOW PLAYING: SONG (clickable to open Vinyl Crate / Spotify, slow seamless marquee) */}
          <button
            type="button"
            onClick={onOpenVinylCrate}
            title={`Now playing: ${track ? `${track.title} — ${track.artist}` : songName} (click to browse tracks)`}
            className="min-w-0 w-[48%] sm:w-[46%] h-[22px] shrink-0 flex items-center text-left cursor-pointer hover:opacity-80 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
          >
            <span
              className="relative flex items-center flex-1 min-w-0 h-full overflow-hidden"
              style={{
                maskImage:
                  'linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%)',
                WebkitMaskImage:
                  'linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%)',
              }}
            >
              <span
                key={fullNowPlayingText}
                className="animate-marquee-continuous items-center font-pixel text-[10px] sm:text-[11px] font-bold leading-none tracking-wide whitespace-nowrap"
                style={{ '--marquee-duration': `${marqueeDurationSec}s` } as CSSProperties}
              >
                <span className="inline-flex items-center gap-1.5 pr-12">
                  <span className="text-[#7C3C18]">NOW PLAYING:</span>
                  <span className="text-[#36180A]">{songName}</span>
                </span>
                <span aria-hidden="true" className="inline-flex items-center gap-1.5 pr-12">
                  <span className="text-[#7C3C18]">NOW PLAYING:</span>
                  <span className="text-[#36180A]">{songName}</span>
                </span>
              </span>
            </span>
          </button>

          {/* Subtle pixel vertical divider */}
          <span
            aria-hidden="true"
            className="w-[2px] h-4 bg-[#7C3C18]/45 shrink-0"
          />

          {/* Progress Bar + Timestamps */}
          <div className="flex-1 min-w-[100px] h-[22px] flex items-center gap-2">
            <span className="inline-flex items-center h-full font-pixel text-[10px] sm:text-[11px] font-bold leading-none text-[#5C2A11] tabular-nums shrink-0">
              {formatMs(clampedProgress)}
            </span>
            <div className="flex-1 min-w-[64px] flex items-center">
              <PixelSlider
                min={0}
                max={durationMs}
                step={500}
                value={clampedProgress}
                onChange={onSeek}
                ariaLabel="Track progress"
                compact
              />
            </div>
            <span className="inline-flex items-center h-full font-pixel text-[10px] sm:text-[11px] font-bold leading-none text-[#5C2A11] tabular-nums shrink-0">
              {formatMs(durationMs)}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Bottom-Center Separate Containerized Playback Buttons (Eject · Prev · Play/Pause · Skip · Queue) */}
      <div
        role="region"
        aria-label="Playback controls"
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 sm:gap-4 select-none"
      >
        {onEject && (
          <button
            type="button"
            disabled={!track}
            onClick={onEject}
            title={track ? 'Eject record from turntable' : 'No record on platter'}
            aria-label="Eject record from turntable"
            className="pixel-square-btn w-11 h-11 flex items-center justify-center cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
          >
            <PixelEjectGlyph />
          </button>
        )}

        <button
          type="button"
          onClick={onPrev}
          title="Previous track"
          aria-label="Previous track"
          className="pixel-square-btn w-11 h-11 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
        >
          <PixelPrevGlyph />
        </button>

        <button
          type="button"
          data-active={isPlaying}
          onClick={onTogglePlay}
          title={isPlaying ? 'Pause' : 'Play'}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="pixel-square-btn w-12 h-12 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
        >
          {isPlaying ? <PixelPauseGlyph /> : <PixelPlayGlyph />}
        </button>

        <button
          type="button"
          onClick={onNext}
          title="Skip track"
          aria-label="Skip track"
          className="pixel-square-btn w-11 h-11 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
        >
          <PixelNextGlyph />
        </button>

        <button
          type="button"
          onClick={onOpenQueue}
          title={queueCount > 0 ? `Play Queue (${queueCount} queued)` : 'Open Play Queue'}
          aria-label={queueCount > 0 ? `Open Play Queue, ${queueCount} tracks queued` : 'Open Play Queue'}
          className="relative pixel-square-btn w-11 h-11 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
        >
          <PixelQueueGlyph />
          {queueCount > 0 && (
            <span
              className="absolute -top-2 -right-2 min-w-[20px] h-5 px-1 flex items-center justify-center font-pixel text-[9px] font-bold leading-none tabular-nums"
              style={{
                backgroundColor: '#F3B25B',
                color: '#2A1308',
                border: '2px solid #36180A',
                boxShadow: 'inset 0 1px 0 0 #FFD79A',
              }}
            >
              {queueCount > 99 ? '99+' : queueCount}
            </span>
          )}
        </button>
      </div>
    </>
  );
}
