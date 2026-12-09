import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

interface PixelAlbumCoverProps {
  src: string | null;
  alt: string;
  /** Internal pixel grid width/height (default 52 -> classic 16/32-bit LP cover density) */
  resolution?: number;
  className?: string;
  style?: CSSProperties;
}

const pixelArtCache = new Map<string, string>();

// Classic 2x2 Bayer ordered dither matrix for crisp 16/32-bit shading transitions
const BAYER_2X2 = [
  [-0.5, 0.166],
  [0.5, -0.166],
];

function quantizeTo16Bit(data: Uint8ClampedArray, size: number): void {
  // 20 levels per channel (~15-bit / 16-bit console palette richness with unmistakable retro crunch)
  const step = 255 / 19;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dither = BAYER_2X2[y & 1][x & 1] * step * 0.45;
      for (let c = 0; c < 3; c++) {
        const raw = data[idx + c] + dither;
        const clamped = Math.max(0, Math.min(255, raw));
        data[idx + c] = Math.round(clamped / step) * step;
      }
      data[idx + 3] = 255;
    }
  }
}

function renderPixelatedDataUrl(img: HTMLImageElement, resolution: number): string | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = resolution;
    canvas.height = resolution;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    // Slight smooth downscale onto the tiny 52x52 pixel grid, then crisp 16/32-bit color quantization
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(img, 0, 0, resolution, resolution);

    const frame = ctx.getImageData(0, 0, resolution, resolution);
    quantizeTo16Bit(frame.data, resolution);
    ctx.putImageData(frame, 0, 0);

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Renders any Spotify album cover as crisp, quantized 16/32-bit pixel art
 * with nearest-neighbor upscaling and instant in-memory caching.
 */
export function PixelAlbumCover({
  src,
  alt,
  resolution = 52,
  className = 'w-full h-full object-cover',
  style,
}: PixelAlbumCoverProps) {
  const cacheKey = src ? `${src}::${resolution}` : '';
  const [pixelUrl, setPixelUrl] = useState<string | null>(() =>
    cacheKey ? pixelArtCache.get(cacheKey) ?? null : null
  );

  useEffect(() => {
    if (!src) {
      setPixelUrl(null);
      return;
    }

    const cached = pixelArtCache.get(cacheKey);
    if (cached) {
      setPixelUrl(cached);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (cancelled) return;
      const converted = renderPixelatedDataUrl(img, resolution);
      if (converted) {
        // Keep cache bounded so memory stays tidy across long crate-digging sessions
        if (pixelArtCache.size > 140) {
          const oldestKey = pixelArtCache.keys().next().value;
          if (oldestKey) pixelArtCache.delete(oldestKey);
        }
        pixelArtCache.set(cacheKey, converted);
        setPixelUrl(converted);
      }
    };
    img.onerror = () => {
      if (!cancelled) setPixelUrl(null);
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src, resolution, cacheKey]);

  if (!src) {
    return (
      <div
        className={`flex items-center justify-center font-pixel text-xs text-[#FDE2C4] bg-[#2A1810] ${className}`}
        style={style}
      >
        LP
      </div>
    );
  }

  return (
    <img
      src={pixelUrl ?? src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={`${className} pixel-art`}
      style={{
        imageRendering: 'pixelated',
        ...style,
      }}
    />
  );
}
