import { PixelAlbumCover } from './PixelAlbumCover';

interface VinylDiscArtProps {
  coverUrl?: string | null;
  title?: string;
  accentColor?: string;
  sleeveColor?: string;
  size?: 'sm' | 'md' | 'lg';
  spinning?: boolean;
}

/**
 * 16-bit pixel-art vinyl picture-disc component that renders quantized 16/32-bit
 * album artwork directly onto the circular LP disc with concentric groove rings
 * and a dark cocoa + warm honey center spindle.
 */
export function VinylDiscArt({
  coverUrl,
  title = 'Vinyl Record',
  accentColor = '#F3B25B',
  sleeveColor = '#5C3A28',
  size = 'md',
  spinning = false,
}: VinylDiscArtProps) {
  const dims =
    size === 'lg'
      ? { outer: 'w-28 h-28', art: 'inset-2', spindle: 'w-4 h-4', dot: 'w-1.5 h-1.5', res: 48 }
      : size === 'sm'
        ? { outer: 'w-10 h-10', art: 'inset-[3px]', spindle: 'w-2.5 h-2.5', dot: 'w-1 h-1', res: 28 }
        : { outer: 'w-14 h-14', art: 'inset-1', spindle: 'w-3 h-3', dot: 'w-1 h-1', res: 36 };

  return (
    <div
      className={`relative ${dims.outer} rounded-full bg-[#190F0B] border-[2px] border-[#36180A] shadow-[0_4px_0_rgba(36,14,5,0.45)] overflow-hidden shrink-0 ${
        spinning ? 'animate-vinyl-spin' : 'animate-vinyl-paused'
      }`}
    >
      {/* 16/32-bit pixelated album cover printed directly onto the vinyl disc */}
      <div
        className={`absolute ${dims.art} rounded-full overflow-hidden flex items-center justify-center`}
        style={{ backgroundColor: sleeveColor }}
      >
        {coverUrl ? (
          <PixelAlbumCover
            src={coverUrl}
            alt={title}
            resolution={dims.res}
            className="w-full h-full object-cover"
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center"
            style={{
              background: `radial-gradient(circle at 35% 30%, ${accentColor} 0%, ${sleeveColor} 68%, #241008 100%)`,
            }}
          />
        )}

        {/* Concentric vinyl grooves etched across the disc */}
        <span className="pointer-events-none absolute inset-0 rounded-full border border-black/45" />
        <span className="pointer-events-none absolute inset-[15%] rounded-full border border-[#FFF2E0]/20" />
        <span className="pointer-events-none absolute inset-[30%] rounded-full border border-black/35" />
        <span className="pointer-events-none absolute inset-[44%] rounded-full border border-[#FFF2E0]/18" />

        {/* Warm analog disc sheen */}
        <span
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            background:
              'conic-gradient(from 40deg, rgba(255,242,224,0.16) 0deg, transparent 55deg, rgba(20,8,4,0.24) 150deg, rgba(255,242,224,0.16) 220deg, transparent 285deg, rgba(20,8,4,0.2) 360deg)',
          }}
        />
      </div>

      {/* Center vinyl spindle collar & hole */}
      <div
        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 ${dims.spindle} rounded-full bg-[#36180A] border-2 border-[#F3B25B] flex items-center justify-center`}
      >
        <span className={`${dims.dot} rounded-full bg-[#190F0B]`} />
      </div>
    </div>
  );
}
