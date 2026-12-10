import { useEffect, useRef, useState } from 'react';
import type { CharacterProfile, SceneConfig, TimeOfDay, TrackItem } from '../types/bitdepth';
import { PixelCharacterSprite } from './PixelCharacterSprite';
import { PixelTimeGlyph } from './PixelUi';
import { RecordPlayerSprite } from './RecordPlayerSprite';

interface TravelLoadingScreenProps {
  destination: SceneConfig | null;
  timeOfDay: TimeOfDay;
  character: CharacterProfile;
  activeTrack?: TrackItem | null;
  isPlaying?: boolean;
  onCommitDestination: () => void;
  onComplete: () => void;
}

const TOTAL_SEGMENTS = 20;
const TRAVEL_DURATION_MS = 1750;
const COMPLETE_HOLD_MS = 240;
const FADE_OUT_MS = 260;

/**
 * Full-screen 16-bit SNES travelling loading screen showing the destination artwork,
 * animated walking character trotting along a segmented 16-bit progress bar, and
 * "Now travelling to <location>" pixel caption at the bottom.
 */
export function TravelLoadingScreen({
  destination,
  timeOfDay,
  character,
  activeTrack = null,
  isPlaying = false,
  onCommitDestination,
  onComplete,
}: TravelLoadingScreenProps) {
  const [progress, setProgress] = useState(0);
  const [dotCount, setDotCount] = useState(1);
  const [fadingOut, setFadingOut] = useState(false);

  const commitRef = useRef(onCommitDestination);
  const completeRef = useRef(onComplete);
  commitRef.current = onCommitDestination;
  completeRef.current = onComplete;

  useEffect(() => {
    if (!destination) return;

    setProgress(0);
    setFadingOut(false);

    let rafId = 0;
    let committed = false;
    let holdTimer: number | null = null;
    let doneTimer: number | null = null;
    const startMs = performance.now();

    const dotTimer = window.setInterval(() => {
      setDotCount((d) => (d % 3) + 1);
    }, 320);

    const tick = (now: number) => {
      const raw = Math.min(1, (now - startMs) / TRAVEL_DURATION_MS);
      // Slight retro ease-out stepped feel
      const eased = 1 - Math.pow(1 - raw, 1.55);
      const pct = Math.round(eased * 100);
      setProgress(pct);

      if (!committed && raw >= 0.5) {
        committed = true;
        commitRef.current();
      }

      if (raw < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setProgress(100);
        holdTimer = window.setTimeout(() => {
          setFadingOut(true);
          doneTimer = window.setTimeout(() => {
            completeRef.current();
          }, FADE_OUT_MS);
        }, COMPLETE_HOLD_MS);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(dotTimer);
      if (holdTimer !== null) window.clearTimeout(holdTimer);
      if (doneTimer !== null) window.clearTimeout(doneTimer);
    };
  }, [destination]);

  if (!destination) return null;

  const filledSegments = Math.round((progress / 100) * TOTAL_SEGMENTS);
  const dots = '.'.repeat(dotCount);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Now travelling to ${destination.name}`}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between overflow-hidden bg-[#120B18] select-none transition-opacity duration-250 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Full-screen destination 16-bit pixel art backdrop + full standalone record player sprite (isolated at z-0 so dark vignette covers both!) */}
      <div className="pointer-events-none absolute inset-0 isolate z-0 overflow-hidden flex items-center justify-center">
        <div
          className="relative shrink-0"
          style={{
            width: 'max(100vw, calc(100vh * 16 / 9))',
            height: 'max(100vh, calc(100vw * 9 / 16))',
          }}
        >
          <img
            src={destination.images[timeOfDay]}
            alt={destination.name}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover pixel-art"
          />
          <RecordPlayerSprite
            locationId={destination.id}
            activeTrack={activeTrack}
            isPlaying={isPlaying}
            placementPhase="idle"
            timeOfDay={timeOfDay}
          />
        </div>
      </div>

      {/* Retro 16-bit dark vignette + subtle CRT pixel scanlines (z-[5] above the isolated z-0 stage + turntable sprite!) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[5]"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(16, 10, 24, 0.25) 0%, rgba(12, 8, 18, 0.72) 72%, rgba(8, 5, 14, 0.92) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[5] opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(0,0,0,0.65) 0px, rgba(0,0,0,0.65) 2px, transparent 2px, transparent 4px)',
        }}
      />

      {/* Top Destination Crest */}
      <div className="relative z-10 mt-8 sm:mt-10 flex items-center gap-3 px-4 py-2 pixel-bar">
        <PixelTimeGlyph timeOfDay={timeOfDay} />
        <div>
          <p className="font-pixel text-[10px] uppercase tracking-[0.16em] text-[#7C3C18]">
            Destination
          </p>
          <p className="font-pixel text-xs sm:text-sm font-bold text-[#36180A]">
            {destination.name}
          </p>
        </div>
      </div>

      {/* Bottom 16-Bit Travelling Progress Bar & Caption */}
      <div className="relative z-10 w-[min(90vw,640px)] mb-10 sm:mb-12">
        {/* Walking 16-Bit Character trotting across the top of the progress bar */}
        <div className="relative w-full h-16 mb-1 pointer-events-none">
          <div
            className="absolute bottom-0 -translate-x-1/2"
            style={{
              left: `${Math.max(4, Math.min(96, progress))}%`,
            }}
          >
            <PixelCharacterSprite
              profile={character}
              isPlaying={false}
              beatPulse={0}
              walking={progress < 100}
              facingLeft={false}
              hideCompanion
              size={44}
            />
          </div>
        </div>

        {/* 16-Bit Wood & Parchment Loading HUD Box */}
        <div className="pixel-panel px-4 sm:px-6 py-4">
          {/* Segmented 16-Bit Pixel Progress Bar */}
          <div
            className="w-full p-1 flex items-center gap-[3px]"
            style={{
              backgroundColor: '#36180A',
              border: '3px solid #36180A',
              boxShadow: 'inset 0 2px 0 0 #210C04',
            }}
          >
            {Array.from({ length: TOTAL_SEGMENTS }, (_, idx) => {
              const lit = idx < filledSegments;
              return (
                <div
                  key={idx}
                  className="flex-1 h-4 sm:h-5"
                  style={{
                    backgroundColor: lit ? '#F7C072' : '#5C2A11',
                    boxShadow: lit
                      ? 'inset 0 3px 0 0 #FFF0BE, inset 0 -3px 0 0 #D48731'
                      : 'inset 0 2px 0 0 #451F0B',
                  }}
                />
              );
            })}
          </div>

          {/* Bottom Caption: "Now travelling to <location>" + % readout */}
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="font-pixel text-xs sm:text-sm font-bold text-[#36180A] tracking-wide">
              Now travelling to {destination.name}
              <span className="inline-block w-6 text-left">{dots}</span>
            </p>
            <span className="font-pixel text-xs sm:text-sm font-bold text-[#7C3C18] tabular-nums shrink-0">
              {progress}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
