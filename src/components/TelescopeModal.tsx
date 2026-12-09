import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { SPACE_FACTS } from '../data/spaceFacts';
import type { ApodData } from '../types/bitdepth';

interface TelescopeModalProps {
  open: boolean;
  onClose: () => void;
}

function pickRandomFactIndex(excludeIndex: number): number {
  if (SPACE_FACTS.length <= 1) return 0;
  let next = Math.floor(Math.random() * SPACE_FACTS.length);
  while (next === excludeIndex) {
    next = Math.floor(Math.random() * SPACE_FACTS.length);
  }
  return next;
}

export function TelescopeModal({ open, onClose }: TelescopeModalProps) {
  const [apod, setApod] = useState<ApodData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [factIndex, setFactIndex] = useState<number>(() => pickRandomFactIndex(-1));

  const fetchTodayApod = useCallback(async () => {
    setLoading(true);
    setError(null);
    setImgFailed(false);
    try {
      const res = await fetch('/api/nasa/apod');
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Could not load today’s NASA Astronomy Picture of the Day.');
      }
      const data = (await res.json()) as ApodData;
      setApod(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach NASA observatory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && !apod && !loading) {
      void fetchTodayApod();
    }
  }, [open, apod, loading, fetchTodayApod]);

  if (!open) return null;

  const currentFact = SPACE_FACTS[factIndex] ?? SPACE_FACTS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="NASA Astronomy Picture of the Day Telescope"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88vh] bg-[#221D2E] border border-[#3E3552] rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#3E3552]">
          <div>
            <h2
              className="text-sm sm:text-base font-bold text-[#F5EFE6]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Brass Telescope · NASA APOD
            </h2>
            <p className="text-xs text-[#B6ACC2] mt-0.5">
              Today’s Astronomy Picture of the Day
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFactIndex((prev) => pickRandomFactIndex(prev))}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#E89B4C] hover:bg-[#F2AC63] text-[#171320] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              New Space Fact
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => void fetchTodayApod()}
              aria-label="Refresh today's NASA picture"
              title="Refresh today's NASA picture"
              className="p-2 rounded-md bg-[#171320] hover:bg-[#2E273D] border border-[#3E3552] text-[#D6CEE0] hover:text-[#F5EFE6] disabled:opacity-40 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close telescope view"
              className="p-2 rounded-md text-[#B6ACC2] hover:text-[#F5EFE6] hover:bg-[#2E273D] cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Random Space Fact Card */}
          <div className="rounded-xl bg-[#171320] border border-[#3E3552] p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#E89B4C]">
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Space Fact</span>
                <span className="text-[#6E6482]" aria-hidden="true">·</span>
                <span className="text-[#B6ACC2] font-medium normal-case tracking-normal">
                  {currentFact.category}
                </span>
              </div>
              <p className="text-sm leading-relaxed text-[#F5EFE6]">
                {currentFact.fact}
              </p>
            </div>
          </div>

          {/* Today's Official NASA Astronomy Picture of the Day */}
          {loading ? (
            <div className="space-y-4">
              <div className="w-full aspect-video rounded-xl bg-[#171320] border border-[#3E3552] flex items-center justify-center">
                <p className="text-xs font-mono text-[#B6ACC2]">Focusing telescope lenses…</p>
              </div>
              <div className="h-5 w-1/2 rounded bg-[#2E273D]" />
              <div className="h-16 w-full rounded bg-[#2E273D]/70" />
            </div>
          ) : error ? (
            <div className="p-6 rounded-xl bg-[#171320] border border-[#3E3552] text-center space-y-3">
              <p className="text-sm text-[#F5EFE6]">{error}</p>
              <button
                type="button"
                onClick={() => void fetchTodayApod()}
                className="px-4 py-2 rounded-lg bg-[#E89B4C] hover:bg-[#F2AC63] text-[#171320] text-xs font-semibold cursor-pointer transition-colors"
              >
                Try Again
              </button>
            </div>
          ) : apod ? (
            <>
              {/* Brass Eyepiece Media Frame */}
              <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#100D18] border-2 border-[#7E5B37]/70 shadow-inner flex items-center justify-center">
                {apod.media_type === 'image' && apod.url && !imgFailed ? (
                  <img
                    src={apod.url}
                    alt={apod.title}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-contain bg-[#0B0912]"
                  />
                ) : apod.media_type === 'video' && apod.url ? (
                  <iframe
                    src={apod.url}
                    title={apod.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <div className="p-6 text-center space-y-2">
                    <p className="text-sm font-medium text-[#F5EFE6]">{apod.title}</p>
                    <p className="text-xs text-[#B6ACC2]">
                      The NASA photograph could not be displayed right now.
                    </p>
                  </div>
                )}

                {/* Subtle brass reticle rim */}
                <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-[#E89B4C]/25 rounded-xl" />
              </div>

              {/* Astronomy Entry Details */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-lg font-semibold text-[#F5EFE6] text-balance">
                    {apod.title}
                  </h3>
                  <div className="flex items-center gap-2 text-xs text-[#B6ACC2] font-mono tabular-nums">
                    <span>{apod.date}</span>
                    {apod.copyright && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans truncate max-w-[260px]">{apod.copyright}</span>
                      </>
                    )}
                  </div>
                </div>

                {apod.explanation && (
                  <p className="text-sm leading-relaxed text-[#D6CEE0] max-w-[68ch]">
                    {apod.explanation}
                  </p>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
