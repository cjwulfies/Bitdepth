import { useEffect, useState } from 'react';
import type {
  CharacterActivity,
  CharacterProfile,
  CraftedDrinkRecord,
  TimeOfDay,
} from '../types/bitdepth';
import { getBlendedDrinkPalette } from './BaristaWorkstationCanvas';

interface PixelCharacterSpriteProps {
  profile: CharacterProfile;
  isPlaying: boolean;
  beatPulse: number;
  seated?: boolean;
  holdingMug?: boolean;
  heldDrink?: CraftedDrinkRecord | null;
  waving?: boolean;
  walking?: boolean;
  facingLeft?: boolean;
  activity?: CharacterActivity;
  tuckBottomPercent?: number;
  hideCompanion?: boolean;
  responsiveWidth?: boolean;
  size?: number;
  timeOfDay?: TimeOfDay;
  warmLight?: boolean;
  carryingRecord?: boolean;
  carriedRecordColor?: string;
  carriedRecordAccent?: string;
  placingRecordStage?: 'none' | 'holding' | 'lowering' | 'needle';
  dancing?: boolean;
}

function shadeHex(hex: string, percent: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + Math.round((255 * percent) / 100)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + Math.round((255 * percent) / 100)));
  const b = Math.min(255, Math.max(0, (num & 255) + Math.round((255 * percent) / 100)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Blend two hex colors gently so outlines and shadows stay warm and harmonious
 * with the 16-bit painted environments instead of harsh pure black.
 */
function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const a = hexA.replace('#', '');
  const b = hexB.replace('#', '');
  if (a.length !== 6 || b.length !== 6) return hexA;
  const na = parseInt(a, 16);
  const nb = parseInt(b, 16);
  const r = Math.round(((na >> 16) & 255) * (1 - ratioB) + ((nb >> 16) & 255) * ratioB);
  const g = Math.round(((na >> 8) & 255) * (1 - ratioB) + ((nb >> 8) & 255) * ratioB);
  const bl = Math.round((na & 255) * (1 - ratioB) + (nb & 255) * ratioB);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

export function PixelCharacterSprite({
  profile,
  isPlaying,
  beatPulse,
  seated = false,
  holdingMug = false,
  heldDrink = null,
  waving = false,
  walking = false,
  facingLeft = false,
  activity = 'idle',
  tuckBottomPercent = 0,
  hideCompanion = false,
  responsiveWidth = false,
  size = 112,
  timeOfDay,
  warmLight = false,
  carryingRecord = false,
  carriedRecordColor = '#C96D4B',
  carriedRecordAccent = '#F3B25B',
  placingRecordStage = 'none',
  dancing = false,
}: PixelCharacterSpriteProps) {
  const [blinking, setBlinking] = useState(false);
  const [walkFrame, setWalkFrame] = useState(0);
  const [actionFrame, setActionFrame] = useState(0);
  const [danceFrame, setDanceFrame] = useState(0);
  const [tailWag, setTailWag] = useState(false);
  const [drinkTick, setDrinkTick] = useState(0);

  useEffect(() => {
    const blinkTimer = window.setInterval(() => {
      setBlinking(true);
      window.setTimeout(() => setBlinking(false), 160);
    }, 3800 + Math.floor(Math.random() * 1400));
    return () => window.clearInterval(blinkTimer);
  }, []);

  useEffect(() => {
    if (!walking) {
      setWalkFrame(0);
      return;
    }
    const timer = window.setInterval(() => {
      setWalkFrame((f) => (f + 1) % 2);
    }, 155);
    return () => window.clearInterval(timer);
  }, [walking]);

  useEffect(() => {
    if (!dancing) {
      setDanceFrame(0);
      return;
    }
    const timer = window.setInterval(() => {
      setDanceFrame((f) => (f + 1) % 4);
    }, 185);
    return () => window.clearInterval(timer);
  }, [dancing]);

  useEffect(() => {
    if (activity === 'idle' || walking) {
      setActionFrame(0);
      return;
    }
    const intervalMs = activity === 'sitting-booth' ? 560 : 240;
    const timer = window.setInterval(() => {
      setActionFrame((f) => (f + 1) % 4);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [activity, walking]);

  useEffect(() => {
    if (profile.companion === 'none') return;
    const timer = window.setInterval(() => {
      setTailWag((t) => !t);
    }, 620);
    return () => window.clearInterval(timer);
  }, [profile.companion]);

  useEffect(() => {
    if (!holdingMug && !heldDrink && activity !== 'sitting-booth' && activity !== 'brewing') {
      setDrinkTick(0);
      return;
    }
    const timer = window.setInterval(() => {
      setDrinkTick((t) => (t + 1) % 16);
    }, 520);
    return () => window.clearInterval(timer);
  }, [holdingMug, heldDrink, activity]);

  // 16-bit warm-tinted shading ramps (keeps the blocky chibi style rich and grounded)
  const outline = '#2A1816';
  const skinLight = shadeHex(profile.skinTone, 10);
  const skinMid = shadeHex(profile.skinTone, -8);
  const skinDark = shadeHex(profile.skinTone, -18);
  const skinOutline = mixHex(profile.skinTone, '#2A1816', 0.68);

  const hairHi = shadeHex(profile.hairColor, 18);
  const hairMid = shadeHex(profile.hairColor, -9);
  const hairDark = shadeHex(profile.hairColor, -20);
  const hairOutline = mixHex(profile.hairColor, '#1F1114', 0.64);

  const outfitHi = shadeHex(profile.outfitColor, 14);
  const outfitMid = shadeHex(profile.outfitColor, -9);
  const outfitDark = shadeHex(profile.outfitColor, -20);
  const outfitOutline = mixHex(profile.outfitColor, '#241414', 0.68);

  const pantsHi = shadeHex(profile.pantsColor, 10);
  const pantsDark = shadeHex(profile.pantsColor, -16);
  const pantsOutline = mixHex(profile.pantsColor, '#1D1218', 0.68);

  const faceStyle = profile.faceStyle ?? 'cozy';
  const activePose: CharacterActivity = walking || dancing ? 'idle' : activity;
  const isWavingPose = !dancing && (waving || activePose === 'train');
  const isPlacingRecord = !dancing && placingRecordStage !== 'none';
  const showCarryingSleeve = !dancing && carryingRecord && !isPlacingRecord && !isWavingPose;
  const showMug =
    !dancing &&
    !isPlacingRecord &&
    !showCarryingSleeve &&
    (holdingMug || Boolean(heldDrink) || activePose === 'sitting-booth' || activePose === 'brewing') &&
    !isWavingPose &&
    activePose !== 'crates' &&
    activePose !== 'telescope' &&
    activePose !== 'turntable';
  const isSipping =
    showMug &&
    ((activePose === 'sitting-booth' && actionFrame === 2) ||
      (Boolean(heldDrink) &&
        activePose === 'idle' &&
        !walking &&
        (drinkTick === 11 || drinkTick === 12)));

  const heldDrinkPalette = heldDrink
    ? getBlendedDrinkPalette(
        heldDrink.base,
        heldDrink.teaVariety ?? 'matcha',
        heldDrink.milk,
        heldDrink.milk !== 'none',
        heldDrink.toppings.includes('cream')
      )
    : null;

  // Double-resolution (48x68) vertical bob & lean offsets matching the 16-bit world grid
  const danceSwayX = dancing ? (danceFrame === 0 ? -2 : danceFrame === 2 ? 2 : 0) : 0;
  const danceBounceY = dancing ? (danceFrame % 2 === 1 ? -3 : 0) : 0;
  const headBobY = dancing
    ? danceFrame % 2 === 0
      ? 0
      : -1
    : placingRecordStage === 'lowering'
      ? 2
      : placingRecordStage === 'needle'
        ? -1
        : activePose === 'telescope'
          ? 2
          : activePose === 'crates'
            ? (actionFrame % 2) * 2
            : isPlaying
              ? beatPulse % 2 === 0
                ? 0
                : 2
              : 0;
  const walkBounceY = walking && walkFrame === 1 ? -2 : 0;
  const bodyLeanX = dancing
    ? danceSwayX
    : placingRecordStage === 'holding'
      ? 1
      : placingRecordStage === 'lowering'
        ? 3
        : placingRecordStage === 'needle'
          ? 2
          : activePose === 'telescope'
            ? 2
            : activePose === 'brewing' && actionFrame % 2 === 1
              ? 2
              : 0;
  const bodyY =
    (seated ? 6 : 0) +
    walkBounceY +
    danceBounceY +
    (placingRecordStage === 'lowering' ? 2 : 0) +
    (activePose === 'lantern' ? 4 : 0);

  const sleeveColors = ['#C96D4B', '#4B749F', '#D9A14A', '#6E5188'];
  const activeSleeveColor = sleeveColors[actionFrame % sleeveColors.length];
  const activeSleeveHi = shadeHex(activeSleeveColor, 15);
  const activeSleeveDark = shadeHex(activeSleeveColor, -16);

  // Subtle environment color grading so character & pet harmonize naturally with Day / Sunset / Midnight scenes
  const envFilter = !timeOfDay
    ? 'drop-shadow(0 4px 4px rgba(18, 10, 14, 0.42))'
    : timeOfDay === 'day'
      ? 'brightness(0.98) saturate(0.92) contrast(0.95) drop-shadow(0 3px 3px rgba(24, 16, 14, 0.34))'
      : timeOfDay === 'sunset'
        ? 'brightness(0.91) sepia(0.16) saturate(0.98) contrast(0.96) drop-shadow(0 4px 4px rgba(24, 12, 10, 0.45))'
        : warmLight
          ? 'brightness(0.82) sepia(0.16) saturate(0.90) contrast(0.97) drop-shadow(0 4px 5px rgba(12, 7, 10, 0.55))'
          : 'brightness(0.75) saturate(0.82) hue-rotate(-6deg) contrast(0.97) drop-shadow(0 4px 5px rgba(8, 6, 16, 0.58))';

  return (
    <div
      className={`relative select-none transition-[filter] duration-500 ${
        responsiveWidth ? 'w-full block' : 'inline-flex items-end'
      }`}
      style={{ filter: envFilter }}
    >
      {/* Detailed 16-Bit 48x68 Blocky Chibi Character Sprite */}
      <svg
        width={responsiveWidth ? undefined : size}
        height={responsiveWidth ? undefined : Math.round((size * 68) / 48)}
        viewBox="0 0 48 68"
        shapeRendering="crispEdges"
        className={`pixel-art overflow-visible transition-[clip-path] duration-300 ${
          responsiveWidth ? 'w-full h-auto block' : ''
        }`}
        style={{
          transform: facingLeft ? 'scaleX(-1)' : undefined,
          clipPath:
            tuckBottomPercent > 0 && !walking
              ? `inset(-28% -45% ${tuckBottomPercent}% -45%)`
              : undefined,
        }}
        aria-label={`Pixel character ${profile.name}`}
      >
        {/* Layered Soft 16-Bit Ground Contact Shadow */}
        {tuckBottomPercent === 0 && !hideCompanion && (
          <>
            <rect x="12" y="61" width="24" height="4" fill="rgba(22, 11, 14, 0.22)" />
            <rect x="10" y="62" width="28" height="3" fill="rgba(22, 11, 14, 0.34)" />
            <rect x="14" y="63" width="20" height="2" fill="rgba(18, 9, 12, 0.28)" />
          </>
        )}

        {/* Back Hair Layers (Long, Wavy, Ponytail, Braids, Bun) */}
        {profile.hairStyle === 'long' && (
          <g transform={`translate(${bodyLeanX}, ${headBobY + bodyY})`}>
            <rect x="10" y="14" width="28" height="26" fill={hairOutline} />
            <rect x="11" y="15" width="26" height="24" fill={hairDark} />
            <rect x="12" y="16" width="24" height="20" fill={profile.hairColor} />
            <rect x="14" y="20" width="2" height="14" fill={hairMid} />
            <rect x="32" y="20" width="2" height="14" fill={hairMid} />
            <rect x="12" y="36" width="5" height="3" fill={hairDark} />
            <rect x="31" y="36" width="5" height="3" fill={hairDark} />
          </g>
        )}
        {profile.hairStyle === 'wavy' && (
          <g transform={`translate(${bodyLeanX}, ${headBobY + bodyY})`}>
            <rect x="9" y="14" width="30" height="21" fill={hairOutline} />
            <rect x="10" y="15" width="28" height="19" fill={hairDark} />
            <rect x="11" y="16" width="26" height="16" fill={profile.hairColor} />
            {/* Wavy scalloped hem */}
            <rect x="9" y="30" width="6" height="5" fill={hairDark} />
            <rect x="33" y="30" width="6" height="5" fill={hairDark} />
            <rect x="10" y="29" width="4" height="4" fill={profile.hairColor} />
            <rect x="34" y="29" width="4" height="4" fill={profile.hairColor} />
          </g>
        )}
        {profile.hairStyle === 'ponytail' && (
          <g transform={`translate(${bodyLeanX}, ${headBobY + bodyY})`}>
            <rect x="32" y="13" width="7" height="14" fill={hairOutline} />
            <rect x="33" y="14" width="5" height="12" fill={hairDark} />
            <rect x="34" y="15" width="4" height="9" fill={profile.hairColor} />
            <rect x="35" y="16" width="2" height="4" fill={hairHi} />
            <rect x="34" y="24" width="3" height="3" fill={hairDark} />
            {/* Cozy warm hair tie */}
            <rect x="31" y="14" width="2" height="4" fill="#D9823B" />
            <rect x="31" y="15" width="2" height="1" fill="#F6C878" />
          </g>
        )}
        {profile.hairStyle === 'braids' && (
          <g transform={`translate(${bodyLeanX}, ${headBobY + bodyY})`}>
            {/* Left twin braid */}
            <rect x="8" y="16" width="6" height="23" fill={hairOutline} />
            <rect x="9" y="17" width="4" height="21" fill={profile.hairColor} />
            <rect x="9" y="20" width="2" height="2" fill={hairDark} />
            <rect x="11" y="23" width="2" height="2" fill={hairDark} />
            <rect x="9" y="26" width="2" height="2" fill={hairDark} />
            <rect x="11" y="29" width="2" height="2" fill={hairDark} />
            <rect x="9" y="33" width="4" height="2" fill="#E89B4C" />
            <rect x="10" y="35" width="2" height="3" fill={hairDark} />
            {/* Right twin braid */}
            <rect x="34" y="16" width="6" height="23" fill={hairOutline} />
            <rect x="35" y="17" width="4" height="21" fill={profile.hairColor} />
            <rect x="37" y="20" width="2" height="2" fill={hairDark} />
            <rect x="35" y="23" width="2" height="2" fill={hairDark} />
            <rect x="37" y="26" width="2" height="2" fill={hairDark} />
            <rect x="35" y="29" width="2" height="2" fill={hairDark} />
            <rect x="35" y="33" width="4" height="2" fill="#E89B4C" />
            <rect x="36" y="35" width="2" height="3" fill={hairDark} />
          </g>
        )}
        {profile.hairStyle === 'bun' && (
          <g transform={`translate(${bodyLeanX}, ${headBobY + bodyY})`}>
            {/* Cozy high top-knot bun */}
            <rect x="17" y="0" width="14" height="7" fill={hairOutline} />
            <rect x="18" y="1" width="12" height="5" fill={profile.hairColor} />
            <rect x="20" y="1" width="6" height="2" fill={hairHi} />
            <rect x="18" y="5" width="12" height="2" fill="#D9823B" />
          </g>
        )}

        {/* Legs / Pants / Detailed 16-Bit Sneakers */}
        {seated ? (
          <g transform={`translate(0, ${bodyY})`}>
            <rect x="12" y="45" width="24" height="9" fill={pantsOutline} />
            <rect x="13" y="46" width="22" height="7" fill={profile.pantsColor} />
            <rect x="14" y="46" width="20" height="2" fill={pantsHi} />
            <rect x="13" y="50" width="22" height="3" fill={pantsDark} />
            <rect x="23" y="47" width="2" height="5" fill={pantsOutline} />
            {/* Seated sneakers */}
            <rect x="9" y="49" width="7" height="5" fill={outline} />
            <rect x="10" y="50" width="5" height="3" fill="#EAE0CE" />
            <rect x="10" y="50" width="2" height="1" fill="#FFF7EB" />
            <rect x="10" y="52" width="5" height="1" fill="#635461" />
            <rect x="32" y="49" width="7" height="5" fill={outline} />
            <rect x="33" y="50" width="5" height="3" fill="#EAE0CE" />
            <rect x="36" y="50" width="2" height="1" fill="#FFF7EB" />
            <rect x="33" y="52" width="5" height="1" fill="#635461" />
          </g>
        ) : (
          <g transform={`translate(${dancing ? Math.round(danceSwayX / 2) : 0}, ${bodyY})`}>
            {(() => {
              const liftLeft = (walking && walkFrame === 0) || (dancing && danceFrame === 0);
              const liftRight = (walking && walkFrame === 1) || (dancing && danceFrame === 2);
              return (
                <>
                  {/* Left leg */}
                  <rect x="14" y="45" width="9" height={liftLeft ? 13 : 15} fill={pantsOutline} />
                  <rect x="15" y="46" width="7" height={liftLeft ? 11 : 13} fill={profile.pantsColor} />
                  <rect x="16" y="46" width="3" height={liftLeft ? 10 : 12} fill={pantsHi} />
                  <rect x="15" y="46" width="1" height={liftLeft ? 11 : 13} fill={pantsDark} />
                  <rect x="20" y="46" width="2" height={liftLeft ? 11 : 13} fill={pantsDark} />
                  {/* Cuff */}
                  <rect x="15" y={liftLeft ? 55 : 57} width="7" height="2" fill={pantsDark} />

                  {/* Right leg */}
                  <rect x="25" y="45" width="9" height={liftRight ? 13 : 15} fill={pantsOutline} />
                  <rect x="26" y="46" width="7" height={liftRight ? 11 : 13} fill={profile.pantsColor} />
                  <rect x="27" y="46" width="3" height={liftRight ? 10 : 12} fill={pantsHi} />
                  <rect x="31" y="46" width="2" height={liftRight ? 11 : 13} fill={pantsDark} />
                  <rect x="26" y={liftRight ? 55 : 57} width="7" height="2" fill={pantsDark} />

                  {/* Left 16-bit sneaker */}
                  <rect x="13" y={liftLeft ? 56 : 58} width="10" height="5" fill={outline} />
                  <rect x="14" y={liftLeft ? 57 : 59} width="8" height="3" fill="#EAE0CE" />
                  <rect x="14" y={liftLeft ? 57 : 59} width="3" height="1" fill="#FFF7EB" />
                  <rect x="19" y={liftLeft ? 57 : 59} width="2" height="2" fill="#C9BCA8" />
                  <rect x="14" y={liftLeft ? 60 : 62} width="8" height="1" fill="#5C4D58" />

                  {/* Right 16-bit sneaker */}
                  <rect x="25" y={liftRight ? 56 : 58} width="10" height="5" fill={outline} />
                  <rect x="26" y={liftRight ? 57 : 59} width="8" height="3" fill="#EAE0CE" />
                  <rect x="31" y={liftRight ? 57 : 59} width="3" height="1" fill="#FFF7EB" />
                  <rect x="27" y={liftRight ? 57 : 59} width="2" height="2" fill="#C9BCA8" />
                  <rect x="26" y={liftRight ? 60 : 62} width="8" height="1" fill="#5C4D58" />
                </>
              );
            })()}
          </g>
        )}

        {/* Torso / Outfit with 16-bit Fabric Shading & Details */}
        <g transform={`translate(${bodyLeanX}, ${bodyY})`}>
          {/* Softly beveled blocky torso silhouette */}
          <rect x="13" y="28" width="22" height="19" fill={outfitOutline} />
          <rect x="12" y="29" width="24" height="17" fill={outfitOutline} />
          <rect x="14" y="29" width="20" height="16" fill={profile.outfitColor} />
          <rect x="13" y="30" width="22" height="14" fill={profile.outfitColor} />
          {/* Top shoulder highlight & side/bottom ambient shading */}
          <rect x="15" y="29" width="18" height="2" fill={outfitHi} />
          <rect x="13" y="31" width="2" height="12" fill={outfitMid} />
          <rect x="33" y="31" width="2" height="12" fill={outfitMid} />
          <rect x="14" y="42" width="20" height="3" fill={outfitDark} />
          <rect x="16" y="44" width="16" height="1" fill={outfitOutline} opacity="0.45" />

          {/* Outfit-specific 16-bit pixel tailoring */}
          {profile.outfitStyle === 'hoodie' && (
            <>
              {/* Folded hood collar */}
              <rect x="17" y="29" width="14" height="4" fill={outfitDark} />
              <rect x="18" y="30" width="12" height="2" fill={outfitMid} />
              {/* Cream hoodie drawstrings with aglets */}
              <rect x="20" y="32" width="1" height="5" fill="#F2E7D3" />
              <rect x="27" y="32" width="1" height="5" fill="#F2E7D3" />
              <rect x="20" y="37" width="1" height="1" fill="#CBBAA0" />
              <rect x="27" y="37" width="1" height="1" fill="#CBBAA0" />
              {/* Kangaroo pocket with top seam highlight & shadow */}
              <rect x="17" y="38" width="14" height="5" fill={outfitDark} />
              <rect x="18" y="39" width="12" height="3" fill={outfitMid} />
              <rect x="19" y="38" width="10" height="1" fill={outfitHi} opacity="0.7" />
              {/* Ribbed hem lines */}
              <rect x="17" y="43" width="1" height="2" fill={outfitMid} />
              <rect x="21" y="43" width="1" height="2" fill={outfitMid} />
              <rect x="26" y="43" width="1" height="2" fill={outfitMid} />
              <rect x="30" y="43" width="1" height="2" fill={outfitMid} />
            </>
          )}
          {profile.outfitStyle === 'sweater' && (
            <>
              {/* Cozy collar rib */}
              <rect x="18" y="29" width="12" height="2" fill={outfitDark} />
              <rect x="19" y="30" width="10" height="1" fill={outfitHi} />
              {/* 16-bit Fair-Isle cozy knit chest band */}
              <rect x="14" y="33" width="20" height="5" fill={outfitMid} />
              <rect x="16" y="34" width="2" height="1" fill="#F3E8D4" />
              <rect x="15" y="35" width="4" height="1" fill="#F3E8D4" />
              <rect x="16" y="36" width="2" height="1" fill="#F3E8D4" />
              <rect x="23" y="34" width="2" height="1" fill="#F3E8D4" />
              <rect x="22" y="35" width="4" height="1" fill="#F3E8D4" />
              <rect x="23" y="36" width="2" height="1" fill="#F3E8D4" />
              <rect x="30" y="34" width="2" height="1" fill="#F3E8D4" />
              <rect x="29" y="35" width="4" height="1" fill="#F3E8D4" />
              <rect x="30" y="36" width="2" height="1" fill="#F3E8D4" />
              <rect x="14" y="39" width="20" height="1" fill={outfitHi} opacity="0.75" />
            </>
          )}
          {profile.outfitStyle === 'jacket' && (
            <>
              {/* Inner warm cream tee */}
              <rect x="20" y="29" width="8" height="16" fill="#EDE2CF" />
              <rect x="20" y="29" width="8" height="2" fill="#D5C5AC" />
              {/* Jacket lapels & zip edge */}
              <rect x="18" y="29" width="2" height="16" fill={outfitDark} />
              <rect x="28" y="29" width="2" height="16" fill={outfitDark} />
              <rect x="19" y="30" width="1" height="4" fill={outfitHi} />
              <rect x="28" y="30" width="1" height="4" fill={outfitHi} />
              {/* Brass snaps & pockets */}
              <rect x="16" y="34" width="2" height="2" fill="#E6A14E" />
              <rect x="16" y="34" width="1" height="1" fill="#FFE0A3" />
              <rect x="30" y="34" width="2" height="2" fill="#E6A14E" />
              <rect x="30" y="34" width="1" height="1" fill="#FFE0A3" />
              <rect x="15" y="39" width="3" height="2" fill={outfitDark} />
              <rect x="30" y="39" width="3" height="2" fill={outfitDark} />
            </>
          )}
          {profile.outfitStyle === 'cardigan' && (
            <>
              {/* Inner shirt V-placket */}
              <rect x="21" y="29" width="6" height="16" fill="#EFE4D2" />
              <rect x="22" y="29" width="4" height="2" fill="#D8C8B0" />
              <rect x="20" y="29" width="1" height="16" fill={outfitDark} />
              <rect x="27" y="29" width="1" height="16" fill={outfitDark} />
              {/* Cozy wooden buttons */}
              <rect x="19" y="34" width="2" height="2" fill="#6E3B1E" />
              <rect x="19" y="39" width="2" height="2" fill="#6E3B1E" />
              <rect x="27" y="34" width="2" height="2" fill="#6E3B1E" />
              <rect x="27" y="39" width="2" height="2" fill="#6E3B1E" />
              <rect x="15" y="38" width="3" height="3" fill={outfitMid} />
              <rect x="30" y="38" width="3" height="3" fill={outfitMid} />
            </>
          )}
          {profile.outfitStyle === 'apron' && (
            <>
              {/* Cream barista shirt beneath */}
              <rect x="14" y="29" width="20" height="16" fill="#EFE4D2" />
              <rect x="14" y="29" width="20" height="2" fill="#DFD1BA" />
              {/* Apron bib & straps */}
              <rect x="17" y="32" width="14" height="13" fill={profile.outfitColor} />
              <rect x="18" y="32" width="12" height="2" fill={outfitHi} />
              <rect x="17" y="42" width="14" height="3" fill={outfitDark} />
              <rect x="18" y="29" width="2" height="4" fill={outfitDark} />
              <rect x="28" y="29" width="2" height="4" fill={outfitDark} />
              {/* Apron front pocket + tiny notebook corner */}
              <rect x="20" y="37" width="8" height="4" fill={outfitDark} />
              <rect x="21" y="38" width="6" height="2" fill={outfitMid} />
              <rect x="25" y="36" width="2" height="2" fill="#F2E8D5" />
            </>
          )}
          {profile.outfitStyle === 'overalls' && (
            <>
              {/* Cream tee under cozy overalls */}
              <rect x="14" y="29" width="20" height="16" fill="#F2E6D2" />
              <rect x="14" y="29" width="20" height="2" fill="#E0CFB5" />
              {/* Overall bib & straps */}
              <rect x="17" y="33" width="14" height="12" fill={profile.outfitColor} />
              <rect x="18" y="29" width="3" height="5" fill={profile.outfitColor} />
              <rect x="27" y="29" width="3" height="5" fill={profile.outfitColor} />
              <rect x="18" y="34" width="12" height="2" fill={outfitHi} />
              {/* Brass overall buttons & center chest pocket */}
              <rect x="19" y="33" width="2" height="2" fill="#F2BE5C" />
              <rect x="27" y="33" width="2" height="2" fill="#F2BE5C" />
              <rect x="20" y="37" width="8" height="4" fill={outfitDark} />
              <rect x="21" y="38" width="6" height="2" fill={outfitMid} />
            </>
          )}
          {profile.outfitStyle === 'flannel' && (
            <>
              {/* Cozy plaid flannel grid */}
              <rect x="17" y="29" width="2" height="16" fill={outfitDark} />
              <rect x="29" y="29" width="2" height="16" fill={outfitDark} />
              <rect x="14" y="33" width="20" height="2" fill={outfitDark} />
              <rect x="14" y="39" width="20" height="2" fill={outfitDark} />
              <rect x="22" y="29" width="4" height="16" fill={outfitMid} />
              <rect x="23" y="32" width="2" height="2" fill="#F5E8D0" />
              <rect x="23" y="37" width="2" height="2" fill="#F5E8D0" />
              <rect x="23" y="42" width="2" height="2" fill="#F5E8D0" />
            </>
          )}
          {profile.outfitStyle === 'turtleneck' && (
            <>
              {/* High ribbed cozy neck collar */}
              <rect x="17" y="27" width="14" height="5" fill={outfitOutline} />
              <rect x="18" y="28" width="12" height="4" fill={profile.outfitColor} />
              <rect x="19" y="29" width="10" height="1" fill={outfitHi} />
              <rect x="19" y="31" width="10" height="1" fill={outfitDark} />
              {/* Vertical knit ribs */}
              <rect x="17" y="33" width="1" height="11" fill={outfitMid} />
              <rect x="21" y="33" width="1" height="11" fill={outfitMid} />
              <rect x="26" y="33" width="1" height="11" fill={outfitMid} />
              <rect x="30" y="33" width="1" height="11" fill={outfitMid} />
            </>
          )}

          {/* Left Arm (shaded sleeve + cuff + hand, plus groovy dance & record-holding poses!) */}
          {dancing ? (
            danceFrame === 0 || danceFrame === 1 ? (
              <>
                <rect x="8" y={danceFrame === 0 ? 19 : 22} width="6" height="13" fill={outfitOutline} />
                <rect x="9" y={danceFrame === 0 ? 20 : 23} width="4" height="9" fill={profile.outfitColor} />
                <rect x="9" y={danceFrame === 0 ? 20 : 23} width="2" height="6" fill={outfitHi} />
                <rect x="8" y={danceFrame === 0 ? 16 : 19} width="5" height="4" fill={skinOutline} />
                <rect x="9" y={danceFrame === 0 ? 17 : 20} width="3" height="3" fill={profile.skinTone} />
              </>
            ) : (
              <>
                <rect x="6" y="30" width="8" height="6" fill={outfitOutline} />
                <rect x="7" y="31" width="6" height="4" fill={profile.outfitColor} />
                <rect x="5" y="31" width="4" height="4" fill={skinOutline} />
                <rect x="6" y="32" width="2" height="2" fill={profile.skinTone} />
              </>
            )
          ) : isPlacingRecord ? (
            placingRecordStage === 'holding' ? (
              <>
                {/* Left arm reaching forward & slightly up holding the vinyl rim */}
                <rect x="11" y="29" width="12" height="6" fill={outfitOutline} />
                <rect x="12" y="30" width="10" height="4" fill={profile.outfitColor} />
                <rect x="13" y="30" width="8" height="2" fill={outfitHi} />
              </>
            ) : placingRecordStage === 'lowering' ? (
              <>
                {/* Left arm angled forward-down guiding the LP onto the spindle */}
                <rect x="11" y="31" width="12" height="6" fill={outfitOutline} />
                <rect x="12" y="32" width="10" height="4" fill={profile.outfitColor} />
              </>
            ) : (
              <>
                {/* Resting arm holding the empty album sleeve at their side */}
                <rect x="9" y="30" width="6" height="12" fill={outfitOutline} />
                <rect x="10" y="31" width="4" height="8" fill={profile.outfitColor} />
                <rect x="10" y="39" width="4" height="3" fill={profile.skinTone} />
              </>
            )
          ) : showCarryingSleeve ? (
            <>
              {/* Left arm cradled inward supporting the carried LP jacket */}
              <rect x="9" y={walking && walkFrame === 1 ? 29 : 30} width="12" height="6" fill={outfitOutline} />
              <rect x="10" y={walking && walkFrame === 1 ? 30 : 31} width="10" height="4" fill={profile.outfitColor} />
              <rect x="11" y={walking && walkFrame === 1 ? 30 : 31} width="8" height="2" fill={outfitHi} />
              <rect x="19" y={walking && walkFrame === 1 ? 30 : 31} width="4" height="4" fill={skinOutline} />
              <rect x="20" y={walking && walkFrame === 1 ? 31 : 32} width="3" height="3" fill={profile.skinTone} />
            </>
          ) : activePose === 'crates' ? (
            <>
              <rect x="10" y="30" width="6" height="10" fill={outfitOutline} />
              <rect x="11" y="31" width="4" height="7" fill={profile.outfitColor} />
              <rect x="11" y="31" width="2" height="5" fill={outfitHi} />
              <rect x="13" y="36" width="4" height="4" fill={skinOutline} />
              <rect x="14" y="37" width="3" height="3" fill={profile.skinTone} />
            </>
          ) : (
            <>
              <rect x="8" y={walking && walkFrame === 1 ? 28 : 30} width="6" height="13" fill={outfitOutline} />
              <rect x="9" y={walking && walkFrame === 1 ? 29 : 31} width="4" height="9" fill={profile.outfitColor} />
              <rect x="9" y={walking && walkFrame === 1 ? 29 : 31} width="2" height="6" fill={outfitHi} />
              <rect x="9" y={walking && walkFrame === 1 ? 37 : 39} width="4" height="1" fill={outfitDark} />
              <rect x="9" y={walking && walkFrame === 1 ? 38 : 40} width="4" height="3" fill={profile.skinTone} />
              <rect x="9" y={walking && walkFrame === 1 ? 40 : 42} width="4" height="1" fill={skinMid} />
            </>
          )}

          {/* Right Arm (animated cleanly per dance, record placement & object interaction!) */}
          {dancing ? (
            danceFrame === 2 || danceFrame === 3 ? (
              <>
                <rect x="34" y={danceFrame === 2 ? 19 : 22} width="6" height="13" fill={outfitOutline} />
                <rect x="35" y={danceFrame === 2 ? 20 : 23} width="4" height="9" fill={profile.outfitColor} />
                <rect x="36" y={danceFrame === 2 ? 20 : 23} width="2" height="6" fill={outfitHi} />
                <rect x="35" y={danceFrame === 2 ? 16 : 19} width="5" height="4" fill={skinOutline} />
                <rect x="36" y={danceFrame === 2 ? 17 : 20} width="3" height="3" fill={profile.skinTone} />
              </>
            ) : (
              <>
                <rect x="34" y="30" width="8" height="6" fill={outfitOutline} />
                <rect x="35" y="31" width="6" height="4" fill={profile.outfitColor} />
                <rect x="39" y="31" width="4" height="4" fill={skinOutline} />
                <rect x="40" y="32" width="2" height="2" fill={profile.skinTone} />
              </>
            )
          ) : isPlacingRecord ? (
            placingRecordStage === 'holding' ? (
              <>
                {/* Extended arm holding the bare LP horizontally above the turntable */}
                <rect x="33" y="27" width="11" height="6" fill={outfitOutline} />
                <rect x="34" y="28" width="9" height="4" fill={profile.outfitColor} />
                <rect x="35" y="28" width="7" height="2" fill={outfitHi} />
                <rect x="42" y="27" width="5" height="5" fill={skinOutline} />
                <rect x="43" y="28" width="3" height="3" fill={profile.skinTone} />
              </>
            ) : placingRecordStage === 'lowering' ? (
              <>
                {/* Reaching forward & down to set the vinyl LP onto the turntable spindle */}
                <rect x="33" y="31" width="11" height="6" fill={outfitOutline} />
                <rect x="34" y="32" width="9" height="4" fill={profile.outfitColor} />
                <rect x="35" y="32" width="7" height="2" fill={outfitHi} />
                <rect x="42" y="34" width="5" height="5" fill={skinOutline} />
                <rect x="43" y="35" width="3" height="3" fill={profile.skinTone} />
              </>
            ) : (
              <>
                {/* Gently lowering the tonearm needle onto the spinning record */}
                <rect x="34" y="30" width="10" height="6" fill={outfitOutline} />
                <rect x="35" y="31" width="8" height="4" fill={profile.outfitColor} />
                <rect x="36" y="31" width="6" height="2" fill={outfitHi} />
                <rect x="43" y="32" width="5" height="4" fill={skinOutline} />
                <rect x="44" y="33" width="3" height="2" fill={profile.skinTone} />
              </>
            )
          ) : showCarryingSleeve ? (
            <>
              {/* Right arm holding the outer edge of the vinyl LP sleeve */}
              <rect x="33" y={walking && walkFrame === 1 ? 29 : 30} width="10" height="6" fill={outfitOutline} />
              <rect x="34" y={walking && walkFrame === 1 ? 30 : 31} width="8" height="4" fill={profile.outfitColor} />
              <rect x="35" y={walking && walkFrame === 1 ? 30 : 31} width="6" height="2" fill={outfitHi} />
              <rect x="40" y={walking && walkFrame === 1 ? 30 : 31} width="5" height="5" fill={skinOutline} />
              <rect x="41" y={walking && walkFrame === 1 ? 31 : 32} width="3" height="3" fill={profile.skinTone} />
            </>
          ) : isWavingPose ? (
            <>
              <rect x="34" y={actionFrame % 2 === 0 ? 20 : 22} width="6" height="13" fill={outfitOutline} />
              <rect x="35" y={actionFrame % 2 === 0 ? 21 : 23} width="4" height="9" fill={profile.outfitColor} />
              <rect x="36" y={actionFrame % 2 === 0 ? 21 : 23} width="2" height="6" fill={outfitHi} />
              <rect x={actionFrame % 2 === 0 ? 35 : 37} y={actionFrame % 2 === 0 ? 18 : 20} width="5" height="4" fill={skinOutline} />
              <rect x={actionFrame % 2 === 0 ? 36 : 38} y={actionFrame % 2 === 0 ? 19 : 21} width="3" height="3" fill={profile.skinTone} />
            </>
          ) : activePose === 'lights' || activePose === 'amp' ? (
            <>
              <rect x="34" y={actionFrame % 2 === 0 ? 18 : 20} width="6" height="14" fill={outfitOutline} />
              <rect x="35" y={actionFrame % 2 === 0 ? 19 : 21} width="4" height="10" fill={profile.outfitColor} />
              <rect x="36" y={actionFrame % 2 === 0 ? 19 : 21} width="2" height="6" fill={outfitHi} />
              <rect x="35" y={actionFrame % 2 === 0 ? 15 : 17} width="5" height="4" fill={skinOutline} />
              <rect x="36" y={actionFrame % 2 === 0 ? 16 : 18} width="3" height="3" fill={profile.skinTone} />
            </>
          ) : activePose === 'turntable' ||
            activePose === 'brewing' ||
            activePose === 'telescope' ||
            activePose === 'window' ||
            activePose === 'lantern' ? (
            <>
              <rect x="34" y={activePose === 'telescope' ? 26 : 30} width="9" height="6" fill={outfitOutline} />
              <rect x="34" y={activePose === 'telescope' ? 27 : 31} width="7" height="4" fill={profile.outfitColor} />
              <rect x="35" y={activePose === 'telescope' ? 27 : 31} width="5" height="2" fill={outfitHi} />
              <rect
                x={40 + (actionFrame % 2 === 1 && activePose !== 'window' ? 2 : 0)}
                y={
                  activePose === 'telescope'
                    ? 26
                    : activePose === 'brewing' && actionFrame % 2 === 1
                      ? 28
                      : activePose === 'lantern'
                        ? 33
                        : 31
                }
                width="5"
                height="5"
                fill={skinOutline}
              />
              <rect
                x={41 + (actionFrame % 2 === 1 && activePose !== 'window' ? 2 : 0)}
                y={
                  activePose === 'telescope'
                    ? 27
                    : activePose === 'brewing' && actionFrame % 2 === 1
                      ? 29
                      : activePose === 'lantern'
                        ? 34
                        : 32
                }
                width="3"
                height="3"
                fill={profile.skinTone}
              />
            </>
          ) : activePose === 'crates' ? (
            <>
              <rect x="32" y="30" width="6" height="10" fill={outfitOutline} />
              <rect x="33" y="31" width="4" height="7" fill={profile.outfitColor} />
              <rect x="30" y="36" width="5" height="4" fill={skinOutline} />
              <rect x="31" y="37" width="3" height="3" fill={profile.skinTone} />
            </>
          ) : isSipping ? (
            <>
              <rect x="34" y="26" width="6" height="10" fill={outfitOutline} />
              <rect x="35" y="27" width="4" height="7" fill={profile.outfitColor} />
              <rect x="32" y="24" width="5" height="4" fill={skinOutline} />
              <rect x="33" y="25" width="3" height="3" fill={profile.skinTone} />
            </>
          ) : (
            <>
              <rect x="34" y={walking && walkFrame === 0 ? 28 : 30} width="6" height="13" fill={outfitOutline} />
              <rect x="35" y={walking && walkFrame === 0 ? 29 : 31} width="4" height="9" fill={profile.outfitColor} />
              <rect x="36" y={walking && walkFrame === 0 ? 29 : 31} width="2" height="6" fill={outfitHi} />
              <rect x="35" y={walking && walkFrame === 0 ? 37 : 39} width="4" height="1" fill={outfitDark} />
              <rect x="35" y={walking && walkFrame === 0 ? 38 : 40} width="4" height="3" fill={profile.skinTone} />
              <rect x="35" y={walking && walkFrame === 0 ? 40 : 42} width="4" height="1" fill={skinMid} />
            </>
          )}

          {/* Interactive 16-Bit Held Props */}
          {/* 1. Flipping Vinyl Record Sleeve when digging crates */}
          {activePose === 'crates' && !isPlacingRecord && (
            <g transform={`translate(35, ${actionFrame % 2 === 0 ? 24 : 22})`}>
              <rect x="0" y="0" width="13" height="13" fill={outline} />
              <rect x="1" y="1" width="11" height="11" fill={activeSleeveColor} />
              <rect x="1" y="1" width="11" height="2" fill={activeSleeveHi} />
              <rect x="1" y="10" width="11" height="2" fill={activeSleeveDark} />
              <rect x="3" y="4" width="6" height="2" fill="#F5EFE6" opacity="0.88" />
              <rect x="3" y="7" width="4" height="1" fill="#F5EFE6" opacity="0.6" />
              {/* Vinyl disc peeking out */}
              <rect x="12" y="3" width="2" height="7" fill="#1D1824" />
              <rect x="12" y="5" width="1" height="3" fill="#E89B4C" />
            </g>
          )}

          {/* 1b. Two-Handed Held LP Album Jacket + Peeking Vinyl Disc while walking to the record player */}
          {showCarryingSleeve && activePose !== 'crates' && (
            <g transform={`translate(22, ${walking && walkFrame === 1 ? 26 : 28})`}>
              {/* Glossy 16-bit black vinyl disc peeking visibly out the right side of the sleeve */}
              <rect x="14" y="2" width="5" height="11" fill="#15101C" />
              <rect x="19" y="4" width="2" height="7" fill="#15101C" />
              <rect x="15" y="3" width="3" height="9" fill="#2A2236" />
              <rect x="15" y="5" width="3" height="5" fill={carriedRecordAccent} />
              <rect x="16" y="7" width="1" height="1" fill="#FFF3DC" />
              {/* Cardboard LP album sleeve held cleanly in both hands */}
              <rect x="0" y="0" width="15" height="15" fill={outline} />
              <rect x="1" y="1" width="13" height="13" fill={carriedRecordColor} />
              <rect x="1" y="1" width="13" height="2" fill={shadeHex(carriedRecordColor, 18)} />
              <rect x="1" y="12" width="13" height="2" fill={shadeHex(carriedRecordColor, -18)} />
              <rect x="3" y="4" width="9" height="3" fill={carriedRecordAccent} opacity="0.92" />
              <rect x="3" y="9" width="7" height="1" fill="#FFF3DC" opacity="0.85" />
              <rect x="3" y="11" width="4" height="1" fill="#FFF3DC" opacity="0.6" />
              {/* Both hands gripping left & right sleeve edges */}
              <rect x="-1" y="5" width="3" height="4" fill={skinOutline} />
              <rect x="0" y="6" width="2" height="2" fill={profile.skinTone} />
              <rect x="13" y="5" width="3" height="4" fill={skinOutline} />
              <rect x="13" y="6" width="2" height="2" fill={profile.skinTone} />
            </g>
          )}

          {/* 1c. Putting the Bare 16-Bit Vinyl Record Onto the Record Player Platter! */}
          {isPlacingRecord && (
            <>
              {/* Empty LP sleeve tucked neatly at the character's left hip while placing the disc */}
              <g transform="translate(8, 33)">
                <rect x="0" y="0" width="10" height="11" fill={outline} />
                <rect x="1" y="1" width="8" height="9" fill={carriedRecordColor} />
                <rect x="2" y="3" width="6" height="2" fill={carriedRecordAccent} />
                <rect x="1" y="8" width="8" height="2" fill={shadeHex(carriedRecordColor, -18)} />
              </g>

              {/* Horizontal foreshortened 16-bit LP vinyl disc held above ('holding') then lowered onto platter ('lowering') */}
              {(placingRecordStage === 'holding' || placingRecordStage === 'lowering') && (
                <g
                  transform={
                    placingRecordStage === 'holding'
                      ? 'translate(38, 25)'
                      : 'translate(41, 35)'
                  }
                >
                  {/* Subtle downward pixel motion streaks when lowering onto the turntable */}
                  {placingRecordStage === 'lowering' && (
                    <>
                      <rect x="4" y="-5" width="1" height="3" fill="#FFF2D0" opacity="0.85" />
                      <rect x="9" y="-6" width="1" height="4" fill="#F7C072" opacity="0.9" />
                      <rect x="14" y="-5" width="1" height="3" fill="#FFF2D0" opacity="0.85" />
                    </>
                  )}
                  {/* Foreshortened 16-bit black vinyl LP disc */}
                  <rect x="3" y="0" width="14" height="1" fill="#0F0B16" />
                  <rect x="1" y="1" width="18" height="6" fill="#181322" />
                  <rect x="0" y="2" width="20" height="4" fill="#181322" />
                  <rect x="3" y="7" width="14" height="1" fill="#0F0B16" />
                  {/* Crisp groove shimmer pixels */}
                  <rect x="2" y="2" width="3" height="1" fill="#524666" />
                  <rect x="15" y="5" width="3" height="1" fill="#524666" />
                  {/* Center album label + spindle hole */}
                  <rect x="7" y="2" width="6" height="4" fill={carriedRecordColor} />
                  <rect x="8" y="2" width="4" height="2" fill={carriedRecordAccent} />
                  <rect x="9" y="3" width="2" height="2" fill="#FFF5E0" />
                  {/* Character fingertips gripping the vinyl rim */}
                  <rect x="-1" y="2" width="3" height="3" fill={skinOutline} />
                  <rect x="0" y="3" width="2" height="1" fill={profile.skinTone} />
                  <rect x="18" y="2" width="3" height="3" fill={skinOutline} />
                  <rect x="18" y="3" width="2" height="1" fill={profile.skinTone} />
                </g>
              )}

              {/* Golden sparkle right as the needle touches down onto the vinyl */}
              {placingRecordStage === 'needle' && (
                <g transform="translate(45, 22)">
                  <rect x="2" y="0" width="2" height="6" fill="#FFE699" />
                  <rect x="0" y="2" width="6" height="2" fill="#FFE699" />
                  <rect x="2" y="2" width="2" height="2" fill="#FFFFFF" />
                </g>
              )}
            </>
          )}

          {/* 2. Spinning 16-bit Vinyl Disc Accent when cueing turntable directly */}
          {activePose === 'turntable' && !isPlacingRecord && (
            <g transform={`translate(41, ${actionFrame % 2 === 0 ? 21 : 19})`}>
              <rect x="1" y="0" width="6" height="8" fill="#1A1522" />
              <rect x="0" y="1" width="8" height="6" fill="#1A1522" />
              <rect x="2" y="2" width="4" height="4" fill="#E89B4C" />
              <rect x="3" y="3" width="2" height="2" fill="#FFF2DC" />
              <rect x={actionFrame % 2 === 0 ? 1 : 6} y="2" width="1" height="2" fill="#F5EFE6" opacity="0.6" />
            </g>
          )}

          {/* 3. Held Crafted Drink (exact custom mug or iced café glass + toppings) or Default Café Mug */}
          {showMug && (() => {
            const mugTransform = isSipping
              ? 'translate(-4, -14)'
              : activePose === 'sitting-booth'
                ? 'translate(0, -6)'
                : activePose === 'brewing'
                  ? `translate(4, ${actionFrame % 2 === 0 ? -6 : -8})`
                  : `translate(0, ${walking && walkFrame === 0 ? -2 : 0})`;

            const steamPhase = drinkTick % 2;

            if (!heldDrink || !heldDrinkPalette) {
              return (
                <g transform={mugTransform}>
                  <rect x="37" y="37" width="8" height="8" fill={outline} />
                  <rect x="38" y="38" width="6" height="6" fill="#F0E3CE" />
                  <rect x="38" y="38" width="2" height="5" fill="#FFF7EB" />
                  <rect x="42" y="39" width="2" height="5" fill="#D4C0A2" />
                  <rect x="44" y="39" width="3" height="4" fill={outline} />
                  <rect x="44" y="40" width="2" height="2" fill="#E6D5BC" />
                  <rect x="39" y="38" width="4" height="2" fill="#633620" />
                  <rect
                    x={steamPhase === 0 ? 40 : 41}
                    y={steamPhase === 0 ? 34 : 32}
                    width="2"
                    height="2"
                    fill="rgba(255, 246, 232, 0.78)"
                  />
                  {activePose === 'brewing' && (
                    <rect
                      x={steamPhase === 0 ? 42 : 39}
                      y="28"
                      width="2"
                      height="2"
                      fill="rgba(255, 246, 232, 0.55)"
                    />
                  )}
                </g>
              );
            }

            const isGlass = heldDrink.vessel === 'cafe-glass';
            const isIced = heldDrink.iced;
            const hasWhip = heldDrink.toppings.includes('whipped-cream');
            const hasCream = heldDrink.toppings.includes('cream');
            const hasCaramel = heldDrink.toppings.includes('caramel');
            const hasHoney = heldDrink.toppings.includes('honey');
            const hasCinnamon = heldDrink.toppings.includes('cinnamon');
            const hasCocoa = heldDrink.toppings.includes('cocoa');
            const hasMarshmallows = heldDrink.toppings.includes('marshmallows');
            const hasSugar = heldDrink.toppings.includes('sugar');
            const hasFoam =
              heldDrink.milkSteamed && (heldDrink.milk === 'whole' || heldDrink.milk === 'oat');
            const isLayeredLatte =
              heldDrink.base === 'espresso' &&
              heldDrink.milk !== 'none' &&
              heldDrink.milk !== 'hot-water';

            // Rim vertical anchor: glass sits slightly taller than ceramic mug
            const rimY = isGlass ? 35 : 36;
            const toppingTopY = hasWhip ? rimY - 4 : rimY - 1;

            return (
              <g transform={mugTransform}>
                {/* Iced café straw rising behind toppings */}
                {isIced && (
                  <>
                    <rect x="41" y={rimY - 6} width="3" height="7" fill={outline} />
                    <rect x="42" y={rimY - 5} width="1" height="6" fill="#F4E2C6" />
                    <rect x="42" y={rimY - 4} width="1" height="1" fill="#D95E44" />
                    <rect x="42" y={rimY - 2} width="1" height="1" fill="#D95E44" />
                  </>
                )}

                {isGlass ? (
                  <>
                    {/* Clear 16-bit Café Glass filled with exact blended drink color */}
                    <rect x="36" y="34" width="9" height="11" fill={outline} />
                    {/* Glass inner shell */}
                    <rect x="37" y="35" width="7" height="9" fill="#DCECF4" />
                    {/* Exact drink body */}
                    <rect x="37" y="36" width="7" height="7" fill={heldDrinkPalette.body} />
                    <rect
                      x="42"
                      y="36"
                      width="2"
                      height="7"
                      fill={shadeHex(heldDrinkPalette.body, -18)}
                    />
                    {/* Espresso bottom gradient layer for iced/hot glass lattes */}
                    {isLayeredLatte && (
                      <rect x="37" y="41" width="7" height="2" fill="#4E2510" />
                    )}
                    {/* Top foam or liquid highlight rim */}
                    <rect
                      x="37"
                      y="36"
                      width="7"
                      height="1"
                      fill={hasFoam ? '#FFF9EE' : hasCream ? '#FFF2D6' : heldDrinkPalette.top}
                    />
                    {/* Translucent floating ice cubes */}
                    {isIced && (
                      <>
                        <rect x="38" y="36" width="2" height="2" fill="#E8F9FF" />
                        <rect x="38" y="36" width="1" height="1" fill="#FFFFFF" />
                        <rect x="41" y="38" width="2" height="2" fill="#CDEEFF" />
                      </>
                    )}
                    {/* Crisp glass specular highlight & thick glass base */}
                    <rect x="38" y="36" width="1" height="6" fill="rgba(255, 255, 255, 0.48)" />
                    <rect x="37" y="43" width="7" height="1" fill="#CFE4EE" />
                  </>
                ) : (
                  <>
                    {/* Classic 16-bit Warm Ceramic Café Mug */}
                    <rect x="36" y="36" width="9" height="9" fill={outline} />
                    <rect x="37" y="38" width="7" height="6" fill="#F2E4CE" />
                    <rect x="37" y="38" width="2" height="6" fill="#FFF9EF" />
                    <rect x="42" y="39" width="2" height="5" fill="#D5C0A2" />
                    {/* Mug handle */}
                    <rect x="44" y="38" width="3" height="5" fill={outline} />
                    <rect x="44" y="39" width="2" height="3" fill="#E6D4BA" />
                    <rect x="45" y="40" width="1" height="1" fill={outline} />
                    {/* Colored drink band / emblem on ceramic mug front so drink type reads clearly */}
                    <rect x="38" y="40" width="5" height="2" fill={heldDrinkPalette.body} />
                    <rect x="38" y="40" width="2" height="1" fill={heldDrinkPalette.top} />
                    {/* Visible drink surface at open mug rim */}
                    <rect x="37" y="36" width="7" height="2" fill={heldDrinkPalette.body} />
                    <rect
                      x="38"
                      y="36"
                      width="5"
                      height="1"
                      fill={hasFoam ? '#FFF9EE' : hasCream ? '#FFF2D6' : heldDrinkPalette.top}
                    />
                    {/* Ice cubes peeking over rim if iced in a mug */}
                    {isIced && (
                      <>
                        <rect x="38" y="35" width="2" height="2" fill="#E6F8FF" />
                        <rect x="41" y="35" width="2" height="2" fill="#CBEBFF" />
                      </>
                    )}
                  </>
                )}

                {/* Sweet Cream swirl layer when topped without whip */}
                {hasCream && !hasWhip && (
                  <>
                    <rect x="37" y={rimY} width="7" height="1" fill="#FFF5DF" />
                    <rect x="39" y={rimY + 1} width="3" height="1" fill="#FCEAC8" />
                  </>
                )}

                {/* Fluffy 3-tier Whipped Cream Dome */}
                {hasWhip && (
                  <>
                    <rect x="36" y={rimY - 2} width="9" height="3" fill={outline} />
                    <rect x="37" y={rimY - 4} width="7" height="3" fill={outline} />
                    <rect x="39" y={rimY - 5} width="3" height="2" fill={outline} />
                    <rect x="37" y={rimY - 1} width="7" height="2" fill="#FFFDF8" />
                    <rect x="38" y={rimY - 3} width="5" height="2" fill="#FFFFFF" />
                    <rect x="40" y={rimY - 4} width="2" height="1" fill="#FFFDF8" />
                    <rect x="42" y={rimY - 1} width="2" height="2" fill="#E9DEC9" />
                  </>
                )}

                {/* Mini Marshmallows perched on top */}
                {hasMarshmallows && (
                  <>
                    <rect x="37" y={hasWhip ? rimY - 2 : rimY - 1} width="2" height="2" fill="#FFF8F5" />
                    <rect x="41" y={hasWhip ? rimY - 2 : rimY - 1} width="2" height="2" fill="#FFD4E0" />
                    <rect x="39" y={hasWhip ? rimY - 3 : rimY - 2} width="2" height="2" fill="#FFFFFF" />
                  </>
                )}

                {/* Caramel Drizzle */}
                {hasCaramel && (
                  <>
                    <rect x="38" y={hasWhip ? rimY - 2 : rimY} width="2" height="1" fill="#D46E1B" />
                    <rect x="40" y={hasWhip ? rimY - 1 : rimY} width="2" height="1" fill="#B85912" />
                    <rect x="42" y={hasWhip ? rimY - 2 : rimY} width="1" height="1" fill="#E38228" />
                  </>
                )}

                {/* Honey Drizzle */}
                {hasHoney && (
                  <>
                    <rect x="38" y={hasWhip ? rimY - 1 : rimY} width="2" height="1" fill="#F5B82E" />
                    <rect x="41" y={hasWhip ? rimY - 2 : rimY} width="2" height="1" fill="#FFD056" />
                  </>
                )}

                {/* Cinnamon Spice Flecks */}
                {hasCinnamon && (
                  <>
                    <rect x="38" y={hasWhip ? rimY - 3 : rimY} width="1" height="1" fill="#B8531F" />
                    <rect x="40" y={hasWhip ? rimY - 2 : rimY} width="1" height="1" fill="#9E4215" />
                    <rect x="42" y={hasWhip ? rimY - 1 : rimY} width="1" height="1" fill="#C45D25" />
                  </>
                )}

                {/* Dark Cocoa Dust */}
                {hasCocoa && (
                  <>
                    <rect x="39" y={hasWhip ? rimY - 3 : rimY} width="1" height="1" fill="#4A2110" />
                    <rect x="41" y={hasWhip ? rimY - 2 : rimY} width="1" height="1" fill="#5D2B16" />
                    <rect x="38" y={hasWhip ? rimY - 1 : rimY} width="1" height="1" fill="#3C190B" />
                  </>
                )}

                {/* Sugar Sparkle Crystals */}
                {hasSugar && (
                  <>
                    <rect x="39" y={hasWhip ? rimY - 2 : rimY - 1} width="1" height="1" fill="#FFFFFF" />
                    <rect x="42" y={hasWhip ? rimY - 3 : rimY} width="1" height="1" fill="#FFFDF5" />
                  </>
                )}

                {/* Rising warm pixel steam wisps for hot drinks */}
                {!isIced && (
                  <>
                    <rect
                      x={steamPhase === 0 ? 39 : 40}
                      y={toppingTopY - (steamPhase === 0 ? 3 : 4)}
                      width="2"
                      height="2"
                      fill="rgba(255, 248, 236, 0.78)"
                    />
                    <rect
                      x={steamPhase === 0 ? 41 : 38}
                      y={toppingTopY - (steamPhase === 0 ? 6 : 7)}
                      width="2"
                      height="1"
                      fill="rgba(255, 248, 236, 0.48)"
                    />
                  </>
                )}
              </g>
            );
          })()}

          {/* Cozy Knit Scarf accessory */}
          {profile.accessory === 'scarf' && (
            <>
              <rect x="13" y="27" width="22" height="5" fill="#6E2D24" />
              <rect x="14" y="28" width="20" height="3" fill="#D96B4F" />
              <rect x="16" y="28" width="3" height="3" fill="#F2C879" />
              <rect x="24" y="28" width="3" height="3" fill="#F2C879" />
              <rect x="26" y="31" width="5" height="9" fill="#6E2D24" />
              <rect x="27" y="31" width="3" height="8" fill="#D96B4F" />
              <rect x="27" y="35" width="3" height="2" fill="#F2C879" />
              <rect x="27" y="39" width="1" height="2" fill="#F2C879" />
              <rect x="29" y="39" width="1" height="2" fill="#F2C879" />
            </>
          )}
        </g>

        {/* Head Group (16-bit shaded blocky chibi head that bobs on beat!) */}
        <g transform={`translate(${bodyLeanX}, ${headBobY + bodyY})`}>
          {/* Shaded neck */}
          <rect x="20" y="26" width="8" height="4" fill={skinDark} />
          <rect x="21" y="26" width="6" height="2" fill={skinMid} />

          {/* Softly beveled 16-bit head outline & multi-tone skin */}
          <rect x="13" y="8" width="22" height="20" fill={skinOutline} />
          <rect x="12" y="9" width="24" height="18" fill={skinOutline} />
          <rect x="14" y="9" width="20" height="17" fill={profile.skinTone} />
          <rect x="13" y="10" width="22" height="15" fill={profile.skinTone} />
          {/* Subtle forehead highlight & warm chin/side face shading */}
          <rect x="16" y="10" width="16" height="3" fill={skinLight} />
          <rect x="13" y="13" width="2" height="11" fill={skinMid} />
          <rect x="33" y="13" width="2" height="11" fill={skinMid} />
          <rect x="15" y="24" width="18" height="2" fill={skinMid} />
          {/* Cute ears peeking cleanly */}
          <rect x="11" y="17" width="2" height="4" fill={skinOutline} />
          <rect x="12" y="18" width="1" height="2" fill={skinMid} />
          <rect x="35" y="17" width="2" height="4" fill={skinOutline} />
          <rect x="35" y="18" width="1" height="2" fill={skinMid} />

          {/* Soft 16-bit rosy pixel cheeks (plus cute freckles if faceStyle === 'freckles') */}
          <rect x="14" y="20" width="4" height="2" fill="#E39280" opacity="0.48" />
          <rect x="15" y="20" width="2" height="1" fill="#F0AA96" opacity="0.55" />
          <rect x="30" y="20" width="4" height="2" fill="#E39280" opacity="0.48" />
          <rect x="31" y="20" width="2" height="1" fill="#F0AA96" opacity="0.55" />
          {faceStyle === 'freckles' && (
            <>
              <rect x="15" y="20" width="1" height="1" fill={skinDark} />
              <rect x="17" y="21" width="1" height="1" fill={skinDark} />
              <rect x="19" y="20" width="1" height="1" fill={skinDark} />
              <rect x="28" y="20" width="1" height="1" fill={skinDark} />
              <rect x="30" y="21" width="1" height="1" fill={skinDark} />
              <rect x="32" y="20" width="1" height="1" fill={skinDark} />
            </>
          )}

          {/* Expressive 16-bit Eyes (7 customizable face styles + blinking/dancing) */}
          {blinking || isSipping ? (
            <>
              <rect x="17" y="18" width="4" height="1" fill="#2A1A20" />
              <rect x="18" y="19" width="2" height="1" fill="#2A1A20" />
              <rect x="27" y="18" width="4" height="1" fill="#2A1A20" />
              <rect x="28" y="19" width="2" height="1" fill="#2A1A20" />
            </>
          ) : activePose === 'telescope' ? (
            <>
              <rect x="17" y="18" width="4" height="1" fill="#2A1A20" />
              <rect x="28" y="16" width="2" height="4" fill="#2A1A20" />
              <rect x="28" y="16" width="1" height="1" fill="#FFF9EE" />
              <rect x="29" y="19" width="1" height="1" fill="#523E4A" />
            </>
          ) : faceStyle === 'happy' || (dancing && danceFrame % 2 === 1) ? (
            <>
              {/* Joyful upturned crescent eyes */}
              <rect x="17" y="17" width="4" height="1" fill="#2A1A20" />
              <rect x="16" y="18" width="1" height="1" fill="#2A1A20" />
              <rect x="21" y="18" width="1" height="1" fill="#2A1A20" />
              <rect x="27" y="17" width="4" height="1" fill="#2A1A20" />
              <rect x="26" y="18" width="1" height="1" fill="#2A1A20" />
              <rect x="31" y="18" width="1" height="1" fill="#2A1A20" />
            </>
          ) : faceStyle === 'sleepy' ? (
            <>
              {/* Dreamy half-lidded chill eyes */}
              <rect x="17" y="17" width="4" height="1" fill={skinDark} />
              <rect x="17" y="18" width="4" height="2" fill="#2A1A20" />
              <rect x="18" y="18" width="1" height="1" fill="#FFF9EE" opacity="0.65" />
              <rect x="27" y="17" width="4" height="1" fill={skinDark} />
              <rect x="27" y="18" width="4" height="2" fill="#2A1A20" />
              <rect x="28" y="18" width="1" height="1" fill="#FFF9EE" opacity="0.65" />
            </>
          ) : faceStyle === 'wink' ? (
            <>
              {/* Left eye playfully winking, right eye bright */}
              <rect x="17" y="17" width="4" height="1" fill="#2A1A20" />
              <rect x="16" y="18" width="1" height="1" fill="#2A1A20" />
              <rect x="21" y="18" width="1" height="1" fill="#2A1A20" />
              <rect x="28" y="16" width="2" height="4" fill="#2A1A20" />
              <rect x="28" y="16" width="1" height="1" fill="#FFF9EE" />
              <rect x="29" y="19" width="1" height="1" fill="#523E4A" opacity="0.7" />
            </>
          ) : faceStyle === 'starry' ? (
            <>
              {/* Wide twinkling 16-bit starry eyes */}
              <rect x="17" y="15" width="4" height="5" fill="#2A1A20" />
              <rect x="27" y="15" width="4" height="5" fill="#2A1A20" />
              <rect x="18" y="16" width="2" height="2" fill="#FFF7D6" />
              <rect x="28" y="16" width="2" height="2" fill="#FFF7D6" />
              <rect x="17" y="19" width="1" height="1" fill="#F6C878" />
              <rect x="27" y="19" width="1" height="1" fill="#F6C878" />
            </>
          ) : faceStyle === 'cool' ? (
            <>
              {/* Confident brow + focused cool gaze */}
              <rect x="16" y="15" width="5" height="1" fill={hairDark} />
              <rect x="27" y="15" width="5" height="1" fill={hairDark} />
              <rect x="17" y="17" width="3" height="3" fill="#2A1A20" />
              <rect x="28" y="17" width="3" height="3" fill="#2A1A20" />
              <rect x="17" y="17" width="1" height="1" fill="#FFF9EE" />
              <rect x="28" y="17" width="1" height="1" fill="#FFF9EE" />
            </>
          ) : (
            <>
              {/* Cozy & Freckles classic warm eyes */}
              <rect x="18" y="16" width="2" height="4" fill="#2A1A20" />
              <rect x="28" y="16" width="2" height="4" fill="#2A1A20" />
              <rect x="18" y="16" width="1" height="1" fill="#FFF9EE" opacity="0.9" />
              <rect x="28" y="16" width="1" height="1" fill="#FFF9EE" opacity="0.9" />
              <rect x="19" y="19" width="1" height="1" fill="#523E4A" opacity="0.7" />
              <rect x="29" y="19" width="1" height="1" fill="#523E4A" opacity="0.7" />
            </>
          )}

          {/* Subtle nose pixel & expression-matched mouth */}
          <rect x="23" y="20" width="2" height="1" fill={skinMid} />
          {faceStyle === 'happy' || faceStyle === 'starry' || dancing ? (
            <>
              <rect x="21" y="22" width="6" height="2" fill="#9E4842" />
              <rect x="22" y="22" width="4" height="1" fill="#FFF6EC" />
              <rect x="20" y="21" width="1" height="1" fill={skinDark} />
              <rect x="27" y="21" width="1" height="1" fill={skinDark} />
            </>
          ) : faceStyle === 'sleepy' ? (
            <rect x="23" y="22" width="2" height="1" fill={skinDark} />
          ) : faceStyle === 'cool' || faceStyle === 'wink' ? (
            <>
              <rect x="22" y="22" width="4" height="1" fill={skinDark} />
              <rect x="26" y="21" width="1" height="1" fill={skinDark} />
            </>
          ) : (
            <>
              <rect x="22" y="22" width="4" height="1" fill={skinDark} />
              <rect x="21" y="21" width="1" height="1" fill={skinDark} opacity="0.55" />
              <rect x="26" y="21" width="1" height="1" fill={skinDark} opacity="0.55" />
            </>
          )}

          {/* 16-Bit Textured Hair Styles (12 styles with strand shading & shine) */}
          {profile.hairStyle === 'tousled' && (
            <>
              <rect x="12" y="5" width="24" height="7" fill={hairOutline} />
              <rect x="11" y="7" width="26" height="9" fill={hairOutline} />
              <rect x="13" y="6" width="22" height="6" fill={profile.hairColor} />
              <rect x="12" y="8" width="24" height="6" fill={profile.hairColor} />
              <rect x="11" y="10" width="3" height="8" fill={hairDark} />
              <rect x="12" y="11" width="2" height="6" fill={profile.hairColor} />
              <rect x="34" y="10" width="3" height="8" fill={hairDark} />
              <rect x="34" y="11" width="2" height="6" fill={profile.hairColor} />
              <rect x="15" y="11" width="6" height="3" fill={profile.hairColor} />
              <rect x="23" y="11" width="4" height="2" fill={profile.hairColor} />
              <rect x="28" y="11" width="6" height="3" fill={profile.hairColor} />
              <rect x="15" y="14" width="6" height="1" fill={skinMid} opacity="0.7" />
              <rect x="28" y="14" width="6" height="1" fill={skinMid} opacity="0.7" />
              <rect x="16" y="7" width="8" height="2" fill={hairHi} />
              <rect x="26" y="7" width="4" height="1" fill={hairHi} />
              <rect x="21" y="9" width="2" height="3" fill={hairMid} />
              <rect x="31" y="9" width="2" height="3" fill={hairMid} />
            </>
          )}
          {profile.hairStyle === 'short' && (
            <>
              <rect x="13" y="5" width="22" height="7" fill={hairOutline} />
              <rect x="14" y="6" width="20" height="6" fill={profile.hairColor} />
              <rect x="12" y="8" width="3" height="7" fill={hairDark} />
              <rect x="33" y="8" width="3" height="7" fill={hairDark} />
              <rect x="17" y="7" width="10" height="2" fill={hairHi} />
              <rect x="15" y="11" width="18" height="1" fill={hairMid} />
            </>
          )}
          {profile.hairStyle === 'bob' && (
            <>
              <rect x="11" y="5" width="26" height="8" fill={hairOutline} />
              <rect x="10" y="9" width="5" height="17" fill={hairOutline} />
              <rect x="33" y="9" width="5" height="17" fill={hairOutline} />
              <rect x="12" y="6" width="24" height="7" fill={profile.hairColor} />
              <rect x="11" y="10" width="3" height="15" fill={profile.hairColor} />
              <rect x="34" y="10" width="3" height="15" fill={profile.hairColor} />
              <rect x="11" y="21" width="3" height="4" fill={hairDark} />
              <rect x="34" y="21" width="3" height="4" fill={hairDark} />
              <rect x="15" y="11" width="18" height="3" fill={profile.hairColor} />
              <rect x="16" y="7" width="12" height="2" fill={hairHi} />
              <rect x="15" y="14" width="18" height="1" fill={skinMid} opacity="0.65" />
            </>
          )}
          {profile.hairStyle === 'curly' && (
            <>
              <rect x="10" y="4" width="28" height="9" fill={hairOutline} />
              <rect x="8" y="8" width="6" height="12" fill={hairOutline} />
              <rect x="34" y="8" width="6" height="12" fill={hairOutline} />
              <rect x="11" y="5" width="26" height="7" fill={profile.hairColor} />
              <rect x="9" y="9" width="5" height="10" fill={hairDark} />
              <rect x="10" y="10" width="4" height="7" fill={profile.hairColor} />
              <rect x="34" y="9" width="5" height="10" fill={hairDark} />
              <rect x="34" y="10" width="4" height="7" fill={profile.hairColor} />
              <rect x="13" y="6" width="4" height="2" fill={hairHi} />
              <rect x="21" y="5" width="5" height="2" fill={hairHi} />
              <rect x="29" y="6" width="4" height="2" fill={hairHi} />
              <rect x="13" y="11" width="5" height="3" fill={profile.hairColor} />
              <rect x="30" y="11" width="5" height="3" fill={profile.hairColor} />
            </>
          )}
          {profile.hairStyle === 'ponytail' && (
            <>
              <rect x="12" y="5" width="24" height="7" fill={hairOutline} />
              <rect x="13" y="6" width="22" height="6" fill={profile.hairColor} />
              <rect x="12" y="10" width="3" height="6" fill={profile.hairColor} />
              <rect x="33" y="10" width="3" height="6" fill={profile.hairColor} />
              <rect x="17" y="7" width="10" height="2" fill={hairHi} />
              <rect x="15" y="11" width="18" height="1" fill={hairMid} />
            </>
          )}
          {profile.hairStyle === 'long' && (
            <>
              <rect x="12" y="5" width="24" height="7" fill={hairOutline} />
              <rect x="13" y="6" width="22" height="6" fill={profile.hairColor} />
              <rect x="11" y="10" width="4" height="18" fill={profile.hairColor} />
              <rect x="33" y="10" width="4" height="18" fill={profile.hairColor} />
              <rect x="11" y="23" width="4" height="5" fill={hairDark} />
              <rect x="33" y="23" width="4" height="5" fill={hairDark} />
              <rect x="17" y="7" width="10" height="2" fill={hairHi} />
            </>
          )}
          {profile.hairStyle === 'bun' && (
            <>
              <rect x="12" y="5" width="24" height="7" fill={hairOutline} />
              <rect x="13" y="6" width="22" height="6" fill={profile.hairColor} />
              <rect x="11" y="10" width="4" height="8" fill={profile.hairColor} />
              <rect x="33" y="10" width="4" height="8" fill={profile.hairColor} />
              {/* Wispy curtain bangs */}
              <rect x="14" y="11" width="5" height="3" fill={profile.hairColor} />
              <rect x="29" y="11" width="5" height="3" fill={profile.hairColor} />
              <rect x="17" y="7" width="11" height="2" fill={hairHi} />
            </>
          )}
          {profile.hairStyle === 'afro' && (
            <>
              <rect x="10" y="1" width="28" height="12" fill={hairOutline} />
              <rect x="7" y="4" width="34" height="16" fill={hairOutline} />
              <rect x="11" y="2" width="26" height="10" fill={profile.hairColor} />
              <rect x="8" y="5" width="32" height="14" fill={profile.hairColor} />
              {/* Cutout for face while keeping lush rounded perimeter */}
              <rect x="13" y="11" width="22" height="2" fill={hairDark} />
              <rect x="8" y="14" width="5" height="6" fill={hairDark} />
              <rect x="35" y="14" width="5" height="6" fill={hairDark} />
              {/* Textured coil highlights */}
              <rect x="12" y="4" width="4" height="2" fill={hairHi} />
              <rect x="20" y="3" width="6" height="2" fill={hairHi} />
              <rect x="30" y="4" width="4" height="2" fill={hairHi} />
              <rect x="10" y="9" width="3" height="2" fill={hairMid} />
              <rect x="35" y="9" width="3" height="2" fill={hairMid} />
            </>
          )}
          {profile.hairStyle === 'spiky' && (
            <>
              {/* Dynamic retro JRPG spikes */}
              <rect x="13" y="2" width="4" height="5" fill={hairOutline} />
              <rect x="21" y="0" width="6" height="7" fill={hairOutline} />
              <rect x="30" y="2" width="5" height="5" fill={hairOutline} />
              <rect x="11" y="5" width="26" height="8" fill={hairOutline} />
              <rect x="14" y="3" width="3" height="4" fill={profile.hairColor} />
              <rect x="22" y="1" width="4" height="6" fill={profile.hairColor} />
              <rect x="31" y="3" width="3" height="4" fill={profile.hairColor} />
              <rect x="12" y="6" width="24" height="6" fill={profile.hairColor} />
              <rect x="11" y="10" width="3" height="6" fill={hairDark} />
              <rect x="34" y="10" width="3" height="6" fill={hairDark} />
              {/* Pointed fringe spikes */}
              <rect x="15" y="11" width="3" height="4" fill={profile.hairColor} />
              <rect x="22" y="11" width="4" height="3" fill={profile.hairColor} />
              <rect x="30" y="11" width="3" height="4" fill={profile.hairColor} />
              <rect x="22" y="2" width="2" height="3" fill={hairHi} />
              <rect x="15" y="6" width="5" height="2" fill={hairHi} />
              <rect x="29" y="6" width="4" height="2" fill={hairHi} />
            </>
          )}
          {profile.hairStyle === 'braids' && (
            <>
              <rect x="12" y="5" width="24" height="7" fill={hairOutline} />
              <rect x="13" y="6" width="22" height="6" fill={profile.hairColor} />
              {/* Center part + framing strands */}
              <rect x="23" y="6" width="2" height="5" fill={hairDark} />
              <rect x="12" y="10" width="4" height="7" fill={profile.hairColor} />
              <rect x="32" y="10" width="4" height="7" fill={profile.hairColor} />
              <rect x="15" y="7" width="6" height="2" fill={hairHi} />
              <rect x="27" y="7" width="6" height="2" fill={hairHi} />
            </>
          )}
          {profile.hairStyle === 'mohawk' && (
            <>
              {/* Shaved/faded sides */}
              <rect x="13" y="8" width="5" height="4" fill={hairMid} opacity="0.55" />
              <rect x="30" y="8" width="5" height="4" fill={hairMid} opacity="0.55" />
              {/* Tall center mohawk crest */}
              <rect x="19" y="0" width="10" height="12" fill={hairOutline} />
              <rect x="20" y="1" width="8" height="11" fill={profile.hairColor} />
              <rect x="22" y="1" width="4" height="4" fill={hairHi} />
              <rect x="20" y="9" width="8" height="3" fill={hairDark} />
            </>
          )}
          {profile.hairStyle === 'wavy' && (
            <>
              <rect x="11" y="5" width="26" height="8" fill={hairOutline} />
              <rect x="12" y="6" width="24" height="7" fill={profile.hairColor} />
              {/* Swept side part */}
              <rect x="13" y="10" width="12" height="4" fill={profile.hairColor} />
              <rect x="28" y="10" width="8" height="3" fill={profile.hairColor} />
              <rect x="10" y="11" width="4" height="14" fill={profile.hairColor} />
              <rect x="34" y="11" width="4" height="14" fill={profile.hairColor} />
              <rect x="15" y="7" width="11" height="2" fill={hairHi} />
              <rect x="13" y="14" width="10" height="1" fill={skinMid} opacity="0.65" />
            </>
          )}

          {/* 16-Bit Head Accessories (8 styles) */}
          {profile.accessory === 'glasses' && (
            <>
              <rect x="15" y="15" width="7" height="5" fill="none" stroke="#E09446" strokeWidth="1.2" />
              <rect x="26" y="15" width="7" height="5" fill="none" stroke="#E09446" strokeWidth="1.2" />
              <rect x="22" y="17" width="4" height="1" fill="#E09446" />
              <rect x="16" y="16" width="2" height="1" fill="rgba(255,250,240,0.45)" />
              <rect x="27" y="16" width="2" height="1" fill="rgba(255,250,240,0.45)" />
            </>
          )}
          {profile.accessory === 'headphones' && (
            <>
              <rect x="12" y="3" width="24" height="3" fill="#2B2234" />
              <rect x="15" y="4" width="18" height="1" fill="#524663" />
              <rect x="10" y="6" width="2" height="9" fill="#2B2234" />
              <rect x="36" y="6" width="2" height="9" fill="#2B2234" />
              <rect x="8" y="14" width="5" height="9" fill="#2B2234" />
              <rect x="9" y="15" width="3" height="7" fill="#E09446" />
              <rect x="10" y="16" width="2" height="4" fill="#F5E6D0" />
              <rect x="35" y="14" width="5" height="9" fill="#2B2234" />
              <rect x="36" y="15" width="3" height="7" fill="#E09446" />
              <rect x="36" y="16" width="2" height="4" fill="#F5E6D0" />
            </>
          )}
          {profile.accessory === 'beanie' && (
            <>
              <rect x="12" y="2" width="24" height="8" fill="#6E3022" />
              <rect x="13" y="3" width="22" height="6" fill="#C96D4B" />
              <rect x="16" y="1" width="16" height="3" fill="#DF855F" />
              <rect x="19" y="1" width="8" height="1" fill="#F2AA83" />
              <rect x="10" y="8" width="28" height="4" fill="#6E3022" />
              <rect x="11" y="9" width="26" height="2" fill="#9E4E33" />
              <rect x="14" y="9" width="3" height="2" fill="#C96D4B" />
              <rect x="22" y="9" width="4" height="2" fill="#C96D4B" />
              <rect x="31" y="9" width="3" height="2" fill="#C96D4B" />
            </>
          )}
          {profile.accessory === 'cap' && (
            <>
              {/* Retro 16-bit baseball cap */}
              <rect x="12" y="3" width="24" height="7" fill="#21344D" />
              <rect x="13" y="4" width="22" height="5" fill="#3E5C82" />
              <rect x="17" y="4" width="10" height="2" fill="#5D82AE" />
              <rect x="22" y="5" width="4" height="2" fill="#F3B25B" />
              {/* Side-angled cap brim */}
              <rect x="11" y="9" width="30" height="3" fill="#21344D" />
              <rect x="12" y="10" width="28" height="1" fill="#2E4769" />
            </>
          )}
          {profile.accessory === 'beret' && (
            <>
              {/* Cozy tilted artist beret */}
              <rect x="22" y="0" width="3" height="3" fill="#5E1D24" />
              <rect x="10" y="2" width="28" height="7" fill="#5E1D24" />
              <rect x="11" y="3" width="26" height="5" fill="#A63F46" />
              <rect x="13" y="3" width="14" height="2" fill="#C95F65" />
              <rect x="12" y="8" width="24" height="2" fill="#7D2B31" />
            </>
          )}
          {profile.accessory === 'bandana' && (
            <>
              {/* Knotted headband bandana */}
              <rect x="11" y="9" width="26" height="4" fill="#6E2219" />
              <rect x="12" y="10" width="24" height="2" fill="#C94F3D" />
              <rect x="16" y="10" width="2" height="1" fill="#FFF2E0" />
              <rect x="23" y="10" width="3" height="2" fill="#FFF2E0" />
              <rect x="30" y="10" width="2" height="1" fill="#FFF2E0" />
              {/* Side trailing knot tails */}
              <rect x="36" y="11" width="3" height="5" fill="#6E2219" />
              <rect x="37" y="12" width="2" height="3" fill="#C94F3D" />
            </>
          )}
        </g>

        {/* Crisp 16-Bit Floating Emote / Dance / Interaction Accents */}
        {dancing && (
          <>
            <g transform={`translate(${danceFrame % 2 === 0 ? 1 : 3}, ${danceFrame % 2 === 0 ? 4 : 1})`}>
              <rect x="2" y="0" width="4" height="2" fill="#F7C072" />
              <rect x="2" y="2" width="2" height="5" fill="#F7C072" />
              <rect x="0" y="5" width="4" height="3" fill="#F7C072" />
              <rect x="1" y="6" width="1" height="1" fill="#FFF6E5" />
            </g>
            <g transform={`translate(${danceFrame % 2 === 0 ? 40 : 38}, ${danceFrame % 2 === 0 ? 1 : 4})`}>
              <rect x="2" y="0" width="2" height="6" fill="#FFE699" />
              <rect x="0" y="2" width="6" height="2" fill="#FFE699" />
              <rect x="2" y="2" width="2" height="2" fill="#FFFFFF" />
            </g>
          </>
        )}

        {(waving || activePose === 'turntable') && !dancing && (
          <g transform={`translate(38, ${actionFrame % 2 === 0 ? 2 : 0})`}>
            <rect x="2" y="0" width="4" height="2" fill="#E89B4C" />
            <rect x="2" y="2" width="2" height="6" fill="#E89B4C" />
            <rect x="0" y="6" width="4" height="4" fill="#E89B4C" />
            <rect x="1" y="7" width="1" height="1" fill="#FFF1D0" />
          </g>
        )}

        {activePose === 'telescope' && (
          <g transform={`translate(38, ${actionFrame % 2 === 0 ? 0 : 2})`}>
            <rect x="2" y="0" width="2" height="6" fill="#FFE699" />
            <rect x="0" y="2" width="6" height="2" fill="#FFE699" />
            <rect x="2" y="2" width="2" height="2" fill="#FFFDF5" />
            <rect x="8" y="6" width="2" height="2" fill="#C8DBFF" />
          </g>
        )}

        {(activePose === 'lights' || activePose === 'lantern') && (
          <g transform={`translate(38, ${activePose === 'lantern' ? 20 : 4})`}>
            <rect x="2" y="0" width="2" height="6" fill="#FFD97D" />
            <rect x="0" y="2" width="6" height="2" fill="#FFD97D" />
            {actionFrame % 2 === 1 && <rect x="2" y="2" width="2" height="2" fill="#FFFDF5" />}
          </g>
        )}

        {activePose === 'amp' && (
          <g transform="translate(38, 4)">
            <rect x="0" y={actionFrame % 2 === 0 ? 4 : 2} width="2" height={actionFrame % 2 === 0 ? 4 : 6} fill="#E89B4C" />
            <rect x="4" y={actionFrame % 2 === 0 ? 0 : 4} width="2" height={actionFrame % 2 === 0 ? 8 : 4} fill="#F5C76B" />
            <rect x="8" y={actionFrame % 2 === 0 ? 2 : 0} width="2" height={actionFrame % 2 === 0 ? 6 : 8} fill="#E89B4C" />
          </g>
        )}

        {activePose === 'window' && (
          <g transform={`translate(38, ${actionFrame % 2 === 0 ? 4 : 6})`}>
            <rect x="2" y="0" width="2" height="4" fill="#9CC4F5" />
            <rect x="0" y="4" width="4" height="2" fill="#CFE4FF" />
          </g>
        )}
      </svg>

      {/* Detailed 16-Bit 24x24 Pixel Companion beside character */}
      {profile.companion !== 'none' && tuckBottomPercent === 0 && !hideCompanion && (
        <svg
          width={responsiveWidth ? undefined : Math.round(size * 0.44)}
          height={responsiveWidth ? undefined : Math.round(size * 0.44)}
          viewBox="0 0 24 24"
          shapeRendering="crispEdges"
          style={responsiveWidth ? { width: '44%', height: 'auto' } : undefined}
          className={`pixel-art pointer-events-none ${
            responsiveWidth ? 'absolute left-[88%] bottom-[2%]' : '-ml-2 mb-0.5'
          }`}
          aria-label={`Companion ${profile.companion}`}
        >
          {profile.companion === 'tabby-cat' && (
            <>
              {/* Soft ground shadow */}
              <rect x="4" y="20" width="15" height="2" fill="rgba(22, 11, 14, 0.34)" />
              {/* Warm dark-umber outline silhouette */}
              <rect x="4" y="6" width="3" height="4" fill="#3B2014" />
              <rect x="10" y="6" width="3" height="4" fill="#3B2014" />
              <rect x="4" y="8" width="10" height="7" fill="#3B2014" />
              <rect x="6" y="13" width="12" height="8" fill="#3B2014" />
              {/* Ears with soft pink inner pixel */}
              <rect x="5" y="7" width="2" height="3" fill="#D98648" />
              <rect x="5" y="8" width="1" height="1" fill="#F0B19B" />
              <rect x="11" y="7" width="2" height="3" fill="#D98648" />
              <rect x="11" y="8" width="1" height="1" fill="#F0B19B" />
              {/* Head fur + tabby forehead stripes */}
              <rect x="5" y="9" width="8" height="5" fill="#E39856" />
              <rect x="6" y="9" width="6" height="1" fill="#F2B472" />
              <rect x="7" y="9" width="1" height="2" fill="#A65A2B" />
              <rect x="10" y="9" width="1" height="2" fill="#A65A2B" />
              {/* Cream muzzle & rosy nose */}
              <rect x="7" y="12" width="4" height="2" fill="#F4E3C9" />
              <rect x="8" y="12" width="2" height="1" fill="#D97C72" />
              {/* Eyes with tiny specular glint */}
              <rect x="6" y="11" width="1" height="2" fill="#23161C" />
              <rect x="11" y="11" width="1" height="2" fill="#23161C" />
              <rect x="6" y="11" width="1" height="1" fill="#FFF9EE" opacity="0.7" />
              <rect x="11" y="11" width="1" height="1" fill="#FFF9EE" opacity="0.7" />
              {/* Body, cream chest bib, tabby stripes & tucked paws */}
              <rect x="7" y="14" width="10" height="6" fill="#D98648" />
              <rect x="7" y="14" width="4" height="4" fill="#F4E3C9" />
              <rect x="11" y="14" width="2" height="3" fill="#A65A2B" />
              <rect x="14" y="14" width="2" height="4" fill="#A65A2B" />
              <rect x="7" y="18" width="10" height="2" fill="#B56834" />
              {/* Cute cream front paws */}
              <rect x="7" y="19" width="3" height="2" fill="#F4E3C9" />
              <rect x="12" y="19" width="3" height="2" fill="#F4E3C9" />
              {/* Animated curved striped tail */}
              <rect x={tailWag ? 18 : 17} y={tailWag ? 10 : 12} width="3" height="7" fill="#3B2014" />
              <rect x={tailWag ? 19 : 18} y={tailWag ? 11 : 13} width="2" height="5" fill="#E39856" />
              <rect x={tailWag ? 19 : 18} y={tailWag ? 13 : 15} width="2" height="1" fill="#A65A2B" />
              <rect x={tailWag ? 20 : 19} y={tailWag ? 10 : 12} width="2" height="2" fill="#F4E3C9" />
            </>
          )}
          {profile.companion === 'black-cat' && (
            <>
              {/* Soft ground shadow */}
              <rect x="4" y="20" width="15" height="2" fill="rgba(20, 10, 14, 0.38)" />
              {/* Silhouette */}
              <rect x="4" y="6" width="3" height="4" fill="#17121E" />
              <rect x="10" y="6" width="3" height="4" fill="#17121E" />
              <rect x="4" y="8" width="10" height="7" fill="#17121E" />
              <rect x="6" y="13" width="12" height="8" fill="#17121E" />
              {/* Ears with soft plum sheen */}
              <rect x="5" y="7" width="2" height="3" fill="#352D46" />
              <rect x="11" y="7" width="2" height="3" fill="#352D46" />
              <rect x="5" y="8" width="1" height="1" fill="#614A63" />
              <rect x="11" y="8" width="1" height="1" fill="#614A63" />
              {/* Head with subtle violet-slate rim highlight */}
              <rect x="5" y="9" width="8" height="5" fill="#272135" />
              <rect x="6" y="9" width="6" height="1" fill="#463C5B" />
              {/* Glowing golden amber eyes */}
              <rect x="6" y="11" width="2" height="2" fill="#F2B84B" />
              <rect x="10" y="11" width="2" height="2" fill="#F2B84B" />
              <rect x="7" y="11" width="1" height="2" fill="#2B1C12" />
              <rect x="11" y="11" width="1" height="2" fill="#2B1C12" />
              <rect x="6" y="11" width="1" height="1" fill="#FFF7D6" />
              <rect x="10" y="11" width="1" height="1" fill="#FFF7D6" />
              {/* Crimson collar & gleaming tiny brass bell */}
              <rect x="6" y="14" width="7" height="2" fill="#C95244" />
              <rect x="8" y="15" width="2" height="2" fill="#F2C15A" />
              <rect x="8" y="15" width="1" height="1" fill="#FFF3C4" />
              {/* Shaded body & paws */}
              <rect x="7" y="16" width="10" height="4" fill="#221C2E" />
              <rect x="12" y="16" width="4" height="1" fill="#3B324D" />
              <rect x="7" y="19" width="3" height="2" fill="#322B42" />
              <rect x="12" y="19" width="3" height="2" fill="#322B42" />
              {/* Swishing curved tail */}
              <rect x={tailWag ? 18 : 17} y={tailWag ? 10 : 12} width="3" height="7" fill="#17121E" />
              <rect x={tailWag ? 19 : 18} y={tailWag ? 11 : 13} width="2" height="5" fill="#322B42" />
              <rect x={tailWag ? 20 : 19} y={tailWag ? 10 : 12} width="2" height="2" fill="#463C5B" />
            </>
          )}
          {profile.companion === 'robin' && (
            <>
              <rect x="6" y="20" width="11" height="2" fill="rgba(22, 11, 14, 0.32)" />
              <g transform={`translate(0, ${tailWag ? -1 : 0})`}>
                {/* Tail feathers */}
                <rect x="3" y="14" width="5" height="3" fill="#2A1C19" />
                <rect x="4" y="15" width="4" height="1" fill="#524039" />
                {/* Plump songbird body outline */}
                <rect x="7" y="8" width="10" height="9" fill="#2A1C19" />
                <rect x="8" y="7" width="8" height="11" fill="#2A1C19" />
                {/* Chocolate-umber crown & layered wing */}
                <rect x="8" y="8" width="8" height="5" fill="#634F46" />
                <rect x="9" y="8" width="5" height="2" fill="#7D655B" />
                <rect x="8" y="12" width="5" height="4" fill="#4D3D36" />
                <rect x="9" y="13" width="3" height="2" fill="#705B51" />
                {/* Warm terracotta-rust breast & soft cream belly */}
                <rect x="11" y="12" width="5" height="4" fill="#D96B43" />
                <rect x="13" y="12" width="3" height="2" fill="#EB875E" />
                <rect x="10" y="16" width="5" height="1" fill="#EFE0C8" />
                {/* Crisp dark eye with bright highlight */}
                <rect x="13" y="10" width="2" height="2" fill="#1D1418" />
                <rect x="13" y="10" width="1" height="1" fill="#FFFDF8" />
                {/* Two-pixel golden beak */}
                <rect x="17" y="11" width="3" height="2" fill="#2A1C19" />
                <rect x="17" y="11" width="2" height="1" fill="#F0BA52" />
                {/* Delicate legs & feet */}
                <rect x="10" y="18" width="1" height="3" fill="#B58B54" />
                <rect x="13" y="18" width="1" height="3" fill="#B58B54" />
                <rect x="9" y="20" width="3" height="1" fill="#8C673B" />
                <rect x="12" y="20" width="3" height="1" fill="#8C673B" />
              </g>
            </>
          )}
          {profile.companion === 'shiba' && (
            <>
              <rect x="4" y="20" width="15" height="2" fill="rgba(22, 11, 14, 0.34)" />
              {/* Shiba outline */}
              <rect x="4" y="5" width="3" height="4" fill="#472716" />
              <rect x="11" y="5" width="3" height="4" fill="#472716" />
              <rect x="4" y="7" width="11" height="8" fill="#472716" />
              <rect x="6" y="13" width="12" height="8" fill="#472716" />
              {/* Pointed Shiba ears */}
              <rect x="5" y="6" width="2" height="3" fill="#D98C45" />
              <rect x="12" y="6" width="2" height="3" fill="#D98C45" />
              {/* Warm golden-tan coat & cream cheeks/snout */}
              <rect x="5" y="8" width="9" height="6" fill="#E39B52" />
              <rect x="5" y="11" width="9" height="3" fill="#FFF3DC" />
              <rect x="6" y="10" width="2" height="2" fill="#2A1816" />
              <rect x="11" y="10" width="2" height="2" fill="#2A1816" />
              <rect x="6" y="10" width="1" height="1" fill="#FFFDF8" />
              <rect x="11" y="10" width="1" height="1" fill="#FFFDF8" />
              <rect x="9" y="11" width="2" height="1" fill="#2A1816" />
              {/* Red scarf collar */}
              <rect x="6" y="14" width="8" height="2" fill="#C94632" />
              {/* Body & paws */}
              <rect x="7" y="16" width="10" height="4" fill="#E39B52" />
              <rect x="7" y="16" width="4" height="4" fill="#FFF3DC" />
              <rect x="7" y="19" width="3" height="2" fill="#FFF3DC" />
              <rect x="13" y="19" width="3" height="2" fill="#FFF3DC" />
              {/* Curled wagging Shiba tail */}
              <rect x={tailWag ? 17 : 16} y={tailWag ? 11 : 12} width="4" height="5" fill="#472716" />
              <rect x={tailWag ? 18 : 17} y={tailWag ? 12 : 13} width="2" height="3" fill="#E39B52" />
              <rect x={tailWag ? 18 : 17} y={tailWag ? 12 : 13} width="1" height="1" fill="#FFF3DC" />
            </>
          )}
          {profile.companion === 'bunny' && (
            <>
              <rect x="5" y="20" width="13" height="2" fill="rgba(22, 11, 14, 0.32)" />
              <g transform={`translate(0, ${tailWag ? -1 : 0})`}>
                {/* Tall floppy ears */}
                <rect x="6" y="2" width="3" height="7" fill="#5C4438" />
                <rect x="11" y="2" width="3" height="7" fill="#5C4438" />
                <rect x="7" y="3" width="1" height="5" fill="#F6EADF" />
                <rect x="12" y="3" width="1" height="5" fill="#F6EADF" />
                <rect x="7" y="5" width="1" height="3" fill="#F0B5B0" />
                <rect x="12" y="5" width="1" height="3" fill="#F0B5B0" />
                {/* Plump bunny head & body */}
                <rect x="5" y="8" width="10" height="7" fill="#5C4438" />
                <rect x="6" y="13" width="11" height="8" fill="#5C4438" />
                <rect x="6" y="9" width="8" height="5" fill="#FAF0E6" />
                <rect x="7" y="14" width="9" height="6" fill="#FAF0E6" />
                <rect x="7" y="18" width="9" height="2" fill="#E3D2C3" />
                {/* Eyes & pink twitchy nose */}
                <rect x="7" y="11" width="1" height="2" fill="#2A1816" />
                <rect x="12" y="11" width="1" height="2" fill="#2A1816" />
                <rect x="9" y="12" width="2" height="1" fill="#E89292" />
                {/* Fluffy cotton tail */}
                <rect x="17" y="16" width="3" height="3" fill="#5C4438" />
                <rect x="17" y="17" width="2" height="2" fill="#FFFFFF" />
              </g>
            </>
          )}
        </svg>
      )}
    </div>
  );
}
