import { useCallback, useEffect, useState } from 'react';
import { SPACE_FACTS } from '../data/spaceFacts';
import type { ApodData } from '../types/bitdepth';
import { SpaceBreakerGame } from './SpaceBreakerGame';

interface TelescopeModalProps {
  open: boolean;
  onClose: () => void;
}

type TelescopeTab = 'apod' | 'breaker';

const TRUSTED_IFRAME_HOSTS = new Set([
  'www.youtube-nocookie.com',
  'youtube-nocookie.com',
  'www.youtube.com',
  'player.vimeo.com',
]);

const TRUSTED_DIRECT_VIDEO_SUFFIXES = [
  'nasa.gov',
  'esa.int',
  'eso.org',
  'stsci.edu',
  'wikimedia.org',
];

function isTrustedIframeUrl(raw: string | undefined): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && TRUSTED_IFRAME_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function isTrustedDirectVideoUrl(raw: string | undefined): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      /\.(mp4|webm|mov|m4v|ogv)$/i.test(parsed.pathname) &&
      TRUSTED_DIRECT_VIDEO_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`))
    );
  } catch {
    return false;
  }
}

function isSafeExternalHttpsUrl(raw: string | undefined): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function pickRandomFactIndex(excludeIndex: number): number {
  if (SPACE_FACTS.length <= 1) return 0;
  let next = Math.floor(Math.random() * SPACE_FACTS.length);
  while (next === excludeIndex) {
    next = Math.floor(Math.random() * SPACE_FACTS.length);
  }
  return next;
}

function PixelTelescopeGlyph() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="w-4 h-4 pixel-art shrink-0"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="9" y="2" width="5" height="2" fill="#FCE09B" />
      <rect x="7" y="4" width="6" height="2" fill="#E8B254" />
      <rect x="4" y="6" width="6" height="2" fill="#C88E34" />
      <rect x="2" y="7" width="3" height="2" fill="#8C5B1A" />
      <rect x="13" y="2" width="1" height="3" fill="#6CE5FF" />
      <rect x="7" y="8" width="2" height="2" fill="#6E84C9" />
      <rect x="5" y="10" width="2" height="4" fill="#4E63A6" />
      <rect x="9" y="10" width="2" height="4" fill="#4E63A6" />
      <rect x="7" y="10" width="2" height="3" fill="#32447C" />
    </svg>
  );
}

function PixelStarGlyph({ color = '#FCE09B' }: { color?: string }) {
  return (
    <svg
      viewBox="0 0 12 12"
      className="w-3.5 h-3.5 pixel-art shrink-0"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="5" y="1" width="2" height="10" fill={color} />
      <rect x="1" y="5" width="10" height="2" fill={color} />
      <rect x="4" y="4" width="4" height="4" fill="#FFFFFF" />
    </svg>
  );
}

function PixelShipGlyph({ active }: { active: boolean }) {
  const hull = active ? '#0B1024' : '#EEF4FF';
  const trim = active ? '#32447C' : '#6CE5FF';
  return (
    <svg
      viewBox="0 0 14 12"
      className="w-3.5 h-3.5 pixel-art shrink-0"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="6" y="1" width="2" height="2" fill={trim} />
      <rect x="4" y="3" width="6" height="2" fill={hull} />
      <rect x="2" y="5" width="10" height="3" fill={hull} />
      <rect x="1" y="7" width="2" height="3" fill={trim} />
      <rect x="11" y="7" width="2" height="3" fill={trim} />
      <rect x="5" y="8" width="4" height="2" fill={trim} />
    </svg>
  );
}

function PixelRefreshGlyph({ spinning }: { spinning: boolean }) {
  return (
    <svg
      viewBox="0 0 14 14"
      className={`w-3.5 h-3.5 pixel-art ${spinning ? 'animate-spin' : ''}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="4" y="2" width="6" height="2" fill="currentColor" />
      <rect x="2" y="4" width="2" height="5" fill="currentColor" />
      <rect x="10" y="4" width="2" height="2" fill="currentColor" />
      <rect x="9" y="5" width="4" height="2" fill="currentColor" />
      <rect x="4" y="10" width="6" height="2" fill="currentColor" />
      <rect x="10" y="8" width="2" height="2" fill="currentColor" />
    </svg>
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

export function TelescopeModal({ open, onClose }: TelescopeModalProps) {
  const [activeTab, setActiveTab] = useState<TelescopeTab>('apod');
  const [apod, setApod] = useState<ApodData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [factIndex, setFactIndex] = useState<number>(() => pickRandomFactIndex(-1));

  const fetchTodayApod = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    setImgFailed(false);
    setVideoFailed(false);
    try {
      const endpoint = forceRefresh ? '/api/nasa/apod?refresh=1' : '/api/nasa/apod';
      const res = await fetch(endpoint);
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          body.error || 'Could not load today’s NASA Astronomy Picture of the Day.'
        );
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
      void fetchTodayApod(false);
    }
  }, [open, apod, loading, fetchTodayApod]);

  if (!open) return null;

  const currentFact = SPACE_FACTS[factIndex] ?? SPACE_FACTS[0];

  const embedUrl =
    apod?.media_type === 'video' && isTrustedIframeUrl(apod.embedUrl || apod.url)
      ? apod.embedUrl || apod.url
      : null;

  const directVideoUrl =
    apod?.media_type === 'video' &&
    apod.videoKind === 'direct' &&
    isTrustedDirectVideoUrl(apod.embedUrl || apod.url)
      ? apod.embedUrl || apod.url
      : null;

  const safeExternalUrl = isSafeExternalHttpsUrl(apod?.externalUrl)
    ? apod.externalUrl
    : isSafeExternalHttpsUrl(apod?.hdurl)
      ? apod.hdurl
      : isSafeExternalHttpsUrl(apod?.url)
        ? apod.url
        : null;

  const safeThumbUrl = isSafeExternalHttpsUrl(apod?.thumbnailUrl) ? apod.thumbnailUrl : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#03050F]/80 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="16-Bit Space Observatory Telescope"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-3xl max-h-[90vh] pixel-space-panel flex flex-col mt-3"
      >
        {/* Perched 16-bit Brass Title Tab */}
        <div className="absolute -top-4 left-5 z-10 pixel-space-title-tab px-3 py-0.5 flex items-center gap-2">
          <PixelTelescopeGlyph />
          <span className="font-pixel text-[11px] sm:text-xs font-bold tracking-wider uppercase">
            OBSERVATORY
          </span>
        </div>

        {/* Decorative Brass Corner Rivets */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-2 left-2 w-1.5 h-1.5 bg-[#E8B254] shadow-[1px_1px_0_#050814]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-2 right-2 w-1.5 h-1.5 bg-[#E8B254] shadow-[1px_1px_0_#050814]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 left-2 w-1.5 h-1.5 bg-[#E8B254] shadow-[1px_1px_0_#050814]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 right-2 w-1.5 h-1.5 bg-[#E8B254] shadow-[1px_1px_0_#050814]"
        />

        {/* Header Bar with Pixel Starfield Band & Mode Switcher */}
        <div
          className="relative flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 pt-5 pb-3.5 border-b-2 border-[#050814]"
          style={{
            backgroundColor: '#0D1329',
            backgroundImage:
              'radial-gradient(#7FA0F5 1px, transparent 1px), radial-gradient(#FCE09B 1px, transparent 1px)',
            backgroundSize: '36px 24px, 58px 34px',
            backgroundPosition: '6px 6px, 24px 16px',
            boxShadow: 'inset 0 -2px 0 0 #233261',
          }}
        >
          {/* 2-Tab Mode Switcher: NASA APOD | Space Breaker */}
          <div className="flex items-center gap-2" role="tablist" aria-label="Telescope modes">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'apod'}
              data-active={activeTab === 'apod'}
              onClick={() => setActiveTab('apod')}
              className="pixel-space-btn px-3 py-1.5 text-[11px] font-pixel tracking-wide flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <PixelStarGlyph color={activeTab === 'apod' ? '#0B1024' : '#FCE09B'} />
              <span>NASA APOD</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'breaker'}
              data-active={activeTab === 'breaker'}
              onClick={() => setActiveTab('breaker')}
              className="pixel-space-btn px-3 py-1.5 text-[11px] font-pixel tracking-wide flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <PixelShipGlyph active={activeTab === 'breaker'} />
              <span>SPACE BREAKER</span>
            </button>
          </div>

          {/* Right Utility Controls */}
          <div className="flex items-center gap-2">
            {activeTab === 'apod' && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void fetchTodayApod(true)}
                aria-label="Refresh today's NASA astronomy media"
                title="Refresh NASA APOD"
                className="pixel-space-btn p-1.5 text-[#C8D6FA] hover:text-[#FFFFFF] disabled:opacity-40 cursor-pointer"
              >
                <PixelRefreshGlyph spinning={loading} />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close observatory telescope"
              title="Close"
              className="pixel-space-btn p-1.5 text-[#C8D6FA] hover:text-[#FFFFFF] cursor-pointer"
            >
              <PixelCloseGlyph />
            </button>
          </div>
        </div>

        {/* Scrollable Content Stage */}
        <div className="flex-1 overflow-y-auto pixel-space-scroll p-4 sm:p-5 space-y-4">
          {activeTab === 'breaker' ? (
            <SpaceBreakerGame active={open && activeTab === 'breaker'} />
          ) : (
            <>
              {/* 16-Bit Space Fact Strip */}
              <div className="pixel-space-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-[10px] font-pixel uppercase tracking-wider text-[#E8B254]">
                    <PixelStarGlyph color="#E8B254" />
                    <span>COSMIC LOG</span>
                    <span className="text-[#4B5E94]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[#8CA0D6]">{currentFact.category}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-[#E4ECFF]">{currentFact.fact}</p>
                </div>

                <button
                  type="button"
                  onClick={() => setFactIndex((prev) => pickRandomFactIndex(prev))}
                  className="pixel-space-btn-gold px-3 py-1.5 text-[10px] font-pixel uppercase tracking-wide whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                >
                  NEW FACT
                </button>
              </div>

              {/* Today's Official NASA APOD Viewer (Photo & Video Ready) */}
              {loading ? (
                <div className="space-y-3">
                  <div className="w-full aspect-video pixel-space-viewport flex flex-col items-center justify-center gap-2">
                    <PixelTelescopeGlyph />
                    <p className="text-xs font-pixel text-[#9BAAD4] tracking-wide">
                      ALIGNING OBSERVATORY LENSES…
                    </p>
                  </div>
                  <div className="h-5 w-1/2 bg-[#1D2850]" />
                  <div className="h-14 w-full bg-[#151E3D]" />
                </div>
              ) : error ? (
                <div className="pixel-space-card p-6 text-center space-y-3">
                  <p className="text-sm text-[#EEF4FF]">{error}</p>
                  <button
                    type="button"
                    onClick={() => void fetchTodayApod(true)}
                    className="pixel-space-btn-gold px-4 py-1.5 text-xs font-pixel uppercase cursor-pointer"
                  >
                    TRY AGAIN
                  </button>
                </div>
              ) : apod ? (
                <>
                  {/* 16-Bit Brass Eyepiece Media Frame */}
                  <div className="relative w-full aspect-video pixel-space-viewport overflow-hidden flex items-center justify-center">
                    {apod.media_type === 'image' && apod.url && !imgFailed ? (
                      <img
                        src={apod.url}
                        alt={apod.title}
                        referrerPolicy="no-referrer"
                        onError={() => setImgFailed(true)}
                        className="w-full h-full object-contain bg-[#04060F]"
                      />
                    ) : apod.media_type === 'video' && directVideoUrl && !videoFailed ? (
                      <video
                        key={directVideoUrl}
                        src={directVideoUrl}
                        poster={safeThumbUrl}
                        controls
                        playsInline
                        preload="metadata"
                        onError={() => setVideoFailed(true)}
                        className="w-full h-full object-contain bg-[#04060F]"
                      >
                        Your browser does not support embedded NASA video playback.
                      </video>
                    ) : apod.media_type === 'video' && embedUrl && !videoFailed ? (
                      <iframe
                        key={embedUrl}
                        src={embedUrl}
                        title={apod.title}
                        className="w-full h-full border-0 bg-[#04060F]"
                        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                      />
                    ) : (
                      <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#060916]">
                        {safeThumbUrl && (
                          <img
                            src={safeThumbUrl}
                            alt={apod.title}
                            referrerPolicy="no-referrer"
                            className="absolute inset-0 w-full h-full object-cover opacity-30"
                          />
                        )}
                        <div className="relative z-10 space-y-3 max-w-md">
                          <p className="text-xs font-pixel uppercase tracking-wider text-[#6CE5FF]">
                            {apod.media_type === 'video'
                              ? 'EXTERNAL NASA VIDEO'
                              : 'OBSERVATORY MEDIA'}
                          </p>
                          <p className="text-sm font-medium text-[#EEF4FF]">{apod.title}</p>
                          <p className="text-xs text-[#B6C5ED]">
                            {apod.media_type === 'video'
                              ? 'This NASA video is hosted on an external player that cannot be embedded directly.'
                              : 'This NASA entry could not be displayed inside the telescope viewport.'}
                          </p>
                          {safeExternalUrl && (
                            <a
                              href={safeExternalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-block pixel-space-btn-gold px-4 py-1.5 text-[11px] font-pixel uppercase tracking-wide"
                            >
                              OPEN ON NASA APOD
                            </a>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Subtle Pixel Reticle Corner Ticks (pointer-events-none so video controls work) */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-[#E8B254]/75"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-[#E8B254]/75"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-[#E8B254]/75"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-[#E8B254]/75"
                    />
                  </div>

                  {/* Astronomy Entry Details */}
                  <div className="pixel-space-card p-4 space-y-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-base sm:text-lg font-pixel text-[#FCE39D] text-balance leading-snug">
                        {apod.title}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-pixel tabular-nums text-[#8CA0D6]">
                        <span>{apod.date}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#6CE5FF]">
                          {apod.media_type === 'video' ? 'VIDEO' : 'PHOTO'}
                        </span>
                        {apod.copyright && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans text-xs text-[#B6C5ED] truncate max-w-[240px]">
                              {apod.copyright}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {apod.explanation && (
                      <p className="text-sm leading-relaxed text-[#D4E0FF] max-w-[68ch]">
                        {apod.explanation}
                      </p>
                    )}

                    {/* Helpful External Action Row (Watch Externally for videos / View HD for photos) */}
                    {safeExternalUrl && (
                      <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E2B57]">
                        <span className="text-[11px] text-[#8CA0D6]">
                          {apod.media_type === 'video'
                            ? 'NASA Astronomy Video of the Day'
                            : 'NASA Astronomy Picture of the Day'}
                        </span>
                        <a
                          href={safeExternalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-pixel text-[#6CE5FF] hover:text-[#B8F3FF] underline underline-offset-4"
                        >
                          {apod.media_type === 'video' ? 'WATCH EXTERNALLY ↗' : 'VIEW FULL SOURCE ↗'}
                        </a>
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
