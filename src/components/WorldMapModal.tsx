import { useEffect, useState } from 'react';
import worldMapImg from '../assets/images/world_map_overworld_1796757715035.jpg';
import { LOCATION_ORDER, SCENES } from '../data/scenes';
import type { CharacterProfile, LocationId, TimeOfDay } from '../types/bitdepth';
import { PixelCharacterGlyph, PixelCloseGlyph } from './PixelUi';

interface WorldMapModalProps {
  open: boolean;
  onClose: () => void;
  currentLocationId: LocationId;
  timeOfDay: TimeOfDay;
  character: CharacterProfile;
  onSelectDestination: (locId: LocationId) => void;
}

const MAP_PIN_POSITIONS: Record<LocationId, { x: number; y: number }> = {
  hilltop: { x: 26, y: 24 },
  cityscape: { x: 74, y: 24 },
  'coffee-shop': { x: 19, y: 70 },
  'record-store': { x: 79, y: 72 },
};

export function WorldMapModal({
  open,
  onClose,
  currentLocationId,
  timeOfDay,
  character,
  onSelectDestination,
}: WorldMapModalProps) {
  const [hoveredLoc, setHoveredLoc] = useState<LocationId | null>(null);

  useEffect(() => {
    if (!open) {
      setHoveredLoc(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const previewLocId = hoveredLoc ?? currentLocationId;
  const previewScene = SCENES[previewLocId];
  const isPreviewCurrent = previewLocId === currentLocationId;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Interactive World Map"
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-[#0F0916]/75 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[920px] pixel-panel pt-7 pb-5 px-4 sm:px-5 select-none"
      >
        {/* Perched 16-bit "WORLD MAP" Header Tab */}
        <div className="absolute -top-5 left-1/2 -translate-x-1/2 px-5 py-1.5 pixel-header-tab font-pixel text-xs sm:text-sm font-bold tracking-[0.14em] uppercase whitespace-nowrap">
          World Map
        </div>

        {/* Stepped Pixel Close Button in top-right corner */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close world map"
          className="absolute -top-4 -right-3 w-9 h-9 flex items-center justify-center cursor-pointer transition-transform active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
          style={{
            backgroundColor: '#D97B48',
            border: '3px solid #36180A',
            boxShadow:
              'inset 0 2px 0 0 #F5A375, inset 0 -2px 0 0 #9D4822, 0 3px 0 0 rgba(36,14,5,0.45)',
          }}
        >
          <PixelCloseGlyph />
        </button>

        {/* Interactive 16:9 16-Bit Overworld Map Viewport */}
        <div
          className="relative w-full aspect-video overflow-hidden"
          style={{
            border: '3px solid #36180A',
            boxShadow: 'inset 0 0 0 2px #5C2A11',
            backgroundColor: '#2B2118',
          }}
        >
          <img
            src={worldMapImg}
            alt="16-bit interactive overworld map with four locations"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover pixel-art"
          />

          {/* Subtle pixel-dashed travel path connecting the 4 landmarks */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full"
            aria-hidden="true"
          >
            <path
              d="M 26 24 Q 50 28 74 24 M 26 24 Q 20 47 19 70 M 19 70 Q 49 78 79 72 M 74 24 Q 77 48 79 72"
              fill="none"
              stroke="rgba(255, 244, 214, 0.72)"
              strokeWidth="0.6"
              strokeDasharray="1.8 1.6"
            />
          </svg>

          {/* 4 Interactive Clickable Location Pins */}
          {LOCATION_ORDER.map((locId) => {
            const loc = SCENES[locId];
            const pos = MAP_PIN_POSITIONS[locId];
            const isCurrent = locId === currentLocationId;
            const isHovered = locId === hoveredLoc;

            return (
              <button
                key={locId}
                type="button"
                onClick={() => onSelectDestination(locId)}
                onMouseEnter={() => setHoveredLoc(locId)}
                onMouseLeave={() => setHoveredLoc(null)}
                onFocus={() => setHoveredLoc(locId)}
                onBlur={() => setHoveredLoc(null)}
                aria-label={
                  isCurrent
                    ? `${loc.name} (current location)`
                    : `Travel to ${loc.name}`
                }
                style={{
                  left: `${pos.x}%`,
                  top: `${pos.y}%`,
                }}
                className="group absolute -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center cursor-pointer focus:outline-none"
              >
                {/* Floating Marker Badge: Live Character Portrait on current location, or glowing 16-bit Pin */}
                <div
                  className={`relative flex items-center justify-center transition-transform duration-150 ${
                    isHovered ? '-translate-y-1.5 scale-110' : 'group-hover:-translate-y-1'
                  }`}
                >
                  {isCurrent ? (
                    <div
                      className="w-11 h-11 flex items-center justify-center"
                      style={{
                        backgroundColor: '#F7C072',
                        border: '3px solid #36180A',
                        boxShadow:
                          'inset 0 2px 0 0 #FFF1C4, inset 0 -2px 0 0 #C87F2D, 0 4px 0 0 rgba(20, 9, 4, 0.55)',
                      }}
                    >
                      <PixelCharacterGlyph profile={character} />
                    </div>
                  ) : (
                    <div
                      className="w-9 h-9 flex items-center justify-center"
                      style={{
                        backgroundColor: isHovered ? '#F7C072' : '#FDE2C4',
                        border: '3px solid #36180A',
                        boxShadow:
                          'inset 0 2px 0 0 #FFF4E4, inset 0 -2px 0 0 #D39E67, 0 4px 0 0 rgba(20, 9, 4, 0.55)',
                      }}
                    >
                      {/* Crisp 16-bit crimson diamond pin */}
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 12 12"
                        shapeRendering="crispEdges"
                        className="pixel-art"
                        aria-hidden="true"
                      >
                        <rect x="4" y="1" width="4" height="1" fill="#36180A" />
                        <rect x="3" y="2" width="6" height="4" fill="#C94632" />
                        <rect x="4" y="3" width="2" height="2" fill="#FF987D" />
                        <rect x="4" y="6" width="4" height="2" fill="#9E2D1E" />
                        <rect x="5" y="8" width="2" height="2" fill="#36180A" />
                      </svg>
                    </div>
                  )}

                  {/* Downward pixel pointer triangle */}
                  <div
                    aria-hidden="true"
                    className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45"
                    style={{
                      backgroundColor: isCurrent || isHovered ? '#F7C072' : '#FDE2C4',
                      borderRight: '3px solid #36180A',
                      borderBottom: '3px solid #36180A',
                    }}
                  />
                </div>

                {/* Crisp 16-Bit Parchment Location Nameplate */}
                <span
                  className="mt-2.5 px-2.5 py-1 font-pixel text-[10px] sm:text-[11px] font-bold tracking-wide uppercase whitespace-nowrap transition-colors"
                  style={{
                    backgroundColor: isCurrent || isHovered ? '#F7C072' : '#FDE2C4',
                    color: '#2A1308',
                    border: '2px solid #36180A',
                    boxShadow: '0 3px 0 0 rgba(20, 9, 4, 0.52)',
                  }}
                >
                  {loc.shortName}
                  {isCurrent ? ' ★' : ''}
                </span>
              </button>
            );
          })}
        </div>

        {/* Bottom 16-Bit Destination Preview Footer */}
        <div
          className="mt-3.5 px-3 py-2.5 flex items-center justify-between gap-3"
          style={{
            backgroundColor: '#F3D2AB',
            border: '2px solid #5C2A11',
            boxShadow: 'inset 0 2px 0 0 #E0B27F',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={previewScene.images[timeOfDay]}
              alt={previewScene.name}
              referrerPolicy="no-referrer"
              className="w-16 h-10 object-cover pixel-art shrink-0"
              style={{ border: '2px solid #36180A' }}
            />
            <div className="min-w-0">
              <p className="font-pixel text-xs font-bold text-[#36180A] truncate">
                {previewScene.name}
              </p>
              <p className="text-xs text-[#6B3515] truncate mt-0.5">
                {previewScene.subtitle}
              </p>
            </div>
          </div>

          <span className="hidden sm:inline-block font-pixel text-[10px] font-bold uppercase tracking-wider text-[#5C2A11] whitespace-nowrap shrink-0">
            {isPreviewCurrent ? 'Current Spot' : 'Click Pin to Travel'}
          </span>
        </div>
      </div>
    </div>
  );
}
