import { useEffect, useState } from 'react';
import cozyClosetImg from '../assets/images/scene_cozy_walkin_closet_1796762671743.jpg';
import { soundscapeEngine } from '../audio/soundscapeEngine';
import {
  HAIR_COLORS,
  OUTFIT_COLORS,
  PANTS_COLORS,
  SKIN_TONES,
} from '../data/scenes';
import type {
  AccessoryType,
  CharacterProfile,
  CompanionType,
  FaceStyle,
  HairStyle,
  OutfitStyle,
} from '../types/bitdepth';
import { PixelCharacterSprite } from './PixelCharacterSprite';
import { PixelCharacterGlyph, PixelCloseGlyph } from './PixelUi';

interface CharacterStudioDrawerProps {
  open: boolean;
  onClose: () => void;
  profile: CharacterProfile;
  onChange: (next: CharacterProfile) => void;
  isPlaying: boolean;
  beatPulse: number;
}

type StudioTab = 'face-hair' | 'outfit' | 'extras';
type StagePose = 'idle' | 'wave' | 'dance';

const TOTAL_SEGMENTS = 20;
const LOADING_DURATION_MS = 1700;
const COMPLETE_HOLD_MS = 220;
const FADE_OUT_MS = 260;

const FACE_STYLES: Array<{ id: FaceStyle; label: string }> = [
  { id: 'cozy', label: 'Cozy' },
  { id: 'happy', label: 'Happy' },
  { id: 'sleepy', label: 'Sleepy' },
  { id: 'wink', label: 'Wink' },
  { id: 'starry', label: 'Starry' },
  { id: 'freckles', label: 'Freckles' },
  { id: 'cool', label: 'Cool' },
];

const HAIR_STYLES: Array<{ id: HairStyle; label: string }> = [
  { id: 'tousled', label: 'Tousled' },
  { id: 'short', label: 'Short' },
  { id: 'bob', label: 'Bob' },
  { id: 'curly', label: 'Curly' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'long', label: 'Long' },
  { id: 'bun', label: 'Top Bun' },
  { id: 'afro', label: 'Afro' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'braids', label: 'Braids' },
  { id: 'mohawk', label: 'Mohawk' },
  { id: 'wavy', label: 'Wavy' },
];

const OUTFIT_STYLES: Array<{ id: OutfitStyle; label: string }> = [
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'sweater', label: 'Knit Sweater' },
  { id: 'jacket', label: 'Jacket' },
  { id: 'cardigan', label: 'Cardigan' },
  { id: 'apron', label: 'Shop Apron' },
  { id: 'overalls', label: 'Overalls' },
  { id: 'flannel', label: 'Flannel' },
  { id: 'turtleneck', label: 'Turtleneck' },
];

const ACCESSORIES: Array<{ id: AccessoryType; label: string }> = [
  { id: 'headphones', label: 'Headphones' },
  { id: 'glasses', label: 'Glasses' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'scarf', label: 'Scarf' },
  { id: 'cap', label: 'Cap' },
  { id: 'beret', label: 'Beret' },
  { id: 'bandana', label: 'Bandana' },
  { id: 'none', label: 'None' },
];

const COMPANIONS: Array<{ id: CompanionType; label: string }> = [
  { id: 'tabby-cat', label: 'Tabby Cat' },
  { id: 'black-cat', label: 'Midnight Cat' },
  { id: 'robin', label: 'Songbird' },
  { id: 'shiba', label: 'Shiba Pup' },
  { id: 'bunny', label: 'Bunny' },
  { id: 'none', label: 'None' },
];

const STUDIO_TABS: Array<{ id: StudioTab; label: string }> = [
  { id: 'face-hair', label: 'Face & Hair' },
  { id: 'outfit', label: 'Outfit' },
  { id: 'extras', label: 'Extras' },
];

function PixelDiceGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      <rect x="1" y="1" width="10" height="10" fill="#36180A" />
      <rect x="2" y="2" width="8" height="8" fill="#FFF2E0" />
      <rect x="3" y="3" width="2" height="2" fill="#5C2A11" />
      <rect x="7" y="3" width="2" height="2" fill="#5C2A11" />
      <rect x="5" y="5" width="2" height="2" fill="#C94632" />
      <rect x="3" y="7" width="2" height="2" fill="#5C2A11" />
      <rect x="7" y="7" width="2" height="2" fill="#5C2A11" />
    </svg>
  );
}

function PixelBackArrowGlyph() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      <rect x="5" y="2" width="2" height="2" fill="#36180A" />
      <rect x="3" y="4" width="2" height="2" fill="#36180A" />
      <rect x="1" y="5" width="10" height="2" fill="#36180A" />
      <rect x="3" y="6" width="2" height="2" fill="#36180A" />
      <rect x="5" y="8" width="2" height="2" fill="#36180A" />
    </svg>
  );
}

export function CharacterStudioDrawer({
  open,
  onClose,
  profile,
  onChange,
  isPlaying,
  beatPulse,
}: CharacterStudioDrawerProps) {
  const [phase, setPhase] = useState<'loading' | 'studio'>('loading');
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingFadingOut, setLoadingFadingOut] = useState(false);
  const [dotCount, setDotCount] = useState(1);

  const [activeTab, setActiveTab] = useState<StudioTab>('face-hair');
  const [pose, setPose] = useState<StagePose>('idle');
  const [facingLeft, setFacingLeft] = useState(false);
  const [sparkleBurst, setSparkleBurst] = useState(false);

  // Trigger dance loading sequence every time the studio opens
  useEffect(() => {
    if (!open) {
      setPhase('loading');
      setLoadingProgress(0);
      setLoadingFadingOut(false);
      return;
    }

    setPhase('loading');
    setLoadingProgress(0);
    setLoadingFadingOut(false);
    setPose('idle');

    let rafId = 0;
    let holdTimer: number | null = null;
    let doneTimer: number | null = null;
    const startMs = performance.now();

    const dotTimer = window.setInterval(() => {
      setDotCount((d) => (d % 3) + 1);
    }, 320);

    const tick = (now: number) => {
      const raw = Math.min(1, (now - startMs) / LOADING_DURATION_MS);
      const eased = 1 - Math.pow(1 - raw, 1.5);
      setLoadingProgress(Math.round(eased * 100));

      if (raw < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setLoadingProgress(100);
        holdTimer = window.setTimeout(() => {
          setLoadingFadingOut(true);
          doneTimer = window.setTimeout(() => {
            setPhase('studio');
            setLoadingFadingOut(false);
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
  }, [open]);

  const triggerSparkle = () => {
    setSparkleBurst(true);
    window.setTimeout(() => setSparkleBurst(false), 380);
  };

  const applyChange = (patch: Partial<CharacterProfile>, playClick = true) => {
    if (playClick) soundscapeEngine.playLampClickSfx();
    onChange({ ...profile, ...patch });
    triggerSparkle();
  };

  const handleRandomize = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    soundscapeEngine.playLampClickSfx();
    onChange({
      ...profile,
      skinTone: pick(SKIN_TONES).value,
      faceStyle: pick(FACE_STYLES).id,
      hairStyle: pick(HAIR_STYLES).id,
      hairColor: pick(HAIR_COLORS).value,
      outfitStyle: pick(OUTFIT_STYLES).id,
      outfitColor: pick(OUTFIT_COLORS).value,
      pantsColor: pick(PANTS_COLORS).value,
      accessory: pick(ACCESSORIES).id,
      companion: pick(COMPANIONS).id,
    });
    triggerSparkle();
  };

  const handleClose = () => {
    soundscapeEngine.playLampClickSfx();
    onClose();
  };

  if (!open) return null;

  const filledSegments = Math.round((loadingProgress / 100) * TOTAL_SEGMENTS);
  const dots = '.'.repeat(dotCount);
  const currentFace = profile.faceStyle ?? 'cozy';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cozy Walk-In Closet Character Studio"
      className="fixed inset-0 z-50 overflow-hidden bg-[#190F0B] select-none"
    >
      {/* Full-Screen Cozy Walk-In Closet Backdrop */}
      <img
        src={cozyClosetImg}
        alt="Cozy 16-bit walk-in closet studio"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-left pixel-art"
      />

      {/* Warm Lantern Ambient Wash across the closet */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 65% 60% at 34% 38%, rgba(255, 200, 118, 0.16) 0%, rgba(28, 14, 8, 0.12) 64%, rgba(16, 8, 5, 0.44) 100%)',
        }}
      />

      {/* Main Walk-In Closet Studio Layout (Left Closet Stage + Right 16-Bit Menu) */}
      <div
        className={`relative z-10 w-full h-full flex flex-col md:flex-row transition-opacity duration-300 ${
          phase === 'studio' ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* LEFT STAGE: Cozy Walk-In Closet with Standing Character & Companion */}
        <div className="relative flex-1 min-h-[44vh] md:min-h-0 flex flex-col justify-between p-4 sm:p-6">
          {/* Top-Left Navigation Bar */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={handleClose}
                className="pixel-chip-btn flex items-center gap-2 px-3.5 py-2 font-pixel text-xs font-bold text-[#36180A] cursor-pointer whitespace-nowrap"
              >
                <PixelBackArrowGlyph />
                <span>Back to Room</span>
              </button>

              <div className="pixel-bar hidden sm:flex items-center gap-2.5 px-3.5 py-1.5">
                <PixelCharacterGlyph profile={profile} />
                <div>
                  <p className="font-pixel text-[10px] uppercase tracking-[0.14em] text-[#7C3C18] leading-tight">
                    Character Studio
                  </p>
                  <p className="font-pixel text-xs font-bold text-[#36180A] leading-tight">
                    Cozy Walk-In Closet
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Character Standing Naturally on the Braided Rug in Front of the Mirror */}
          <div className="relative flex-1 w-full pointer-events-none">
            <div
              className="absolute -translate-x-1/2 flex flex-col items-center pointer-events-auto"
              style={{
                left: '43%',
                bottom: '4%',
              }}
            >
              {/* Soft warm sparkle burst when switching styles */}
              {sparkleBurst && (
                <div
                  aria-hidden="true"
                  className="absolute -inset-6 pointer-events-none z-20 animate-pulse"
                >
                  <span className="absolute top-2 left-4 w-2.5 h-2.5 bg-[#FFF2BE] shadow-[0_0_0_2px_#7C3C18]" />
                  <span className="absolute top-6 right-2 w-2 h-2 bg-[#F7C072] shadow-[0_0_0_2px_#7C3C18]" />
                  <span className="absolute bottom-14 left-0 w-2 h-2 bg-[#FFE69E] shadow-[0_0_0_2px_#7C3C18]" />
                  <span className="absolute bottom-20 right-4 w-2.5 h-2.5 bg-[#FFF2BE] shadow-[0_0_0_2px_#7C3C18]" />
                </div>
              )}

              {/* Grounded warm contact shadow under character & pet on the braided rug */}
              <div
                aria-hidden="true"
                className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-[150px] sm:w-[190px] h-5 rounded-full"
                style={{
                  background:
                    'radial-gradient(ellipse at center, rgba(38, 16, 6, 0.52) 0%, rgba(38, 16, 6, 0.22) 55%, rgba(38, 16, 6, 0) 80%)',
                }}
              />

              {/* Live Full-Scale 16-Bit Character Sprite + Companion */}
              <div className="relative z-10 hidden sm:block">
                <PixelCharacterSprite
                  profile={profile}
                  isPlaying={isPlaying}
                  beatPulse={beatPulse}
                  waving={pose === 'wave'}
                  dancing={pose === 'dance'}
                  facingLeft={facingLeft}
                  timeOfDay="sunset"
                  warmLight
                  size={188}
                />
              </div>
              <div className="relative z-10 block sm:hidden">
                <PixelCharacterSprite
                  profile={profile}
                  isPlaying={isPlaying}
                  beatPulse={beatPulse}
                  waving={pose === 'wave'}
                  dancing={pose === 'dance'}
                  facingLeft={facingLeft}
                  timeOfDay="sunset"
                  warmLight
                  size={122}
                />
              </div>
            </div>
          </div>

          {/* Bottom-Center 16-Bit Stage Pose Switcher & Nameplate */}
          <div className="flex items-center justify-center">
            <div className="pixel-bar px-3 py-2 flex items-center gap-2 sm:gap-3 flex-wrap justify-center">
              <span className="font-pixel text-xs font-bold text-[#36180A] px-1.5 border-r-2 border-[#B37C4F] pr-3 whitespace-nowrap">
                {profile.name.trim() || 'Listener'}
              </span>

              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'idle', label: 'Idle' },
                    { id: 'wave', label: 'Wave' },
                    { id: 'dance', label: 'Dance' },
                  ] as const
                ).map((item) => {
                  const active = pose === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        soundscapeEngine.playLampClickSfx();
                        setPose(item.id);
                      }}
                      className="font-pixel text-[11px] font-bold px-2.5 py-1 cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                      style={{
                        backgroundColor: active ? '#F7C072' : '#F3D2AB',
                        color: '#36180A',
                        border: '2px solid #5C2A11',
                        boxShadow: active
                          ? 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C'
                          : 'inset 0 2px 0 0 #FFF3DF, inset 0 -2px 0 0 #D8A97A',
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    soundscapeEngine.playLampClickSfx();
                    setFacingLeft((f) => !f);
                  }}
                  title="Flip facing direction"
                  className="font-pixel text-[11px] font-bold px-2.5 py-1 cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                  style={{
                    backgroundColor: '#F3D2AB',
                    color: '#36180A',
                    border: '2px solid #5C2A11',
                    boxShadow: 'inset 0 2px 0 0 #FFF3DF, inset 0 -2px 0 0 #D8A97A',
                  }}
                >
                  Flip
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: 16-Bit SNES Wood & Parchment Customization Menu */}
        <aside
          aria-label="Character Customization Controls"
          className="w-full md:w-[432px] lg:w-[468px] h-[56vh] md:h-full flex flex-col shrink-0"
          style={{
            backgroundColor: '#FDE2C4',
            borderTop: '4px solid #36180A',
            borderLeft: '4px solid #36180A',
            boxShadow: '-8px 0 24px rgba(20, 8, 2, 0.45), inset 4px 0 0 0 #FFF2E0',
          }}
        >
          {/* Wooden 16-Bit Header */}
          <div
            className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: '#6B3515',
              borderBottom: '4px solid #36180A',
              boxShadow: 'inset 0 3px 0 0 #8C471E, inset 0 -3px 0 0 #4B210B',
            }}
          >
            <div className="min-w-0">
              <h2 className="font-pixel text-sm sm:text-base font-bold text-[#FFF2E0] tracking-wide truncate">
                CHARACTER STUDIO
              </h2>
              <p className="font-pixel text-[10px] text-[#F5CBA0] tracking-wide mt-0.5 truncate">
                Walk-In Closet Wardrobe
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRandomize}
                className="flex items-center gap-1.5 px-2.5 py-1.5 font-pixel text-[11px] font-bold text-[#36180A] cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                style={{
                  backgroundColor: '#F7C072',
                  border: '2px solid #36180A',
                  boxShadow:
                    'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C, 0 2px 0 0 #260E05',
                }}
              >
                <PixelDiceGlyph />
                <span>Random</span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close character studio"
                className="w-8 h-8 flex items-center justify-center cursor-pointer transition-transform active:translate-y-[1px]"
                style={{
                  backgroundColor: '#B84A32',
                  border: '2px solid #36180A',
                  boxShadow:
                    'inset 0 2px 0 0 #E0785E, inset 0 -2px 0 0 #7E2918, 0 2px 0 0 #260E05',
                }}
              >
                <PixelCloseGlyph />
              </button>
            </div>
          </div>

          {/* 16-Bit Category Tabs */}
          <div
            className="px-4 pt-3 pb-2.5 grid grid-cols-3 gap-2 shrink-0"
            style={{
              backgroundColor: '#EFCA9F',
              borderBottom: '3px solid #7C3C18',
            }}
          >
            {STUDIO_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    soundscapeEngine.playLampClickSfx();
                    setActiveTab(tab.id);
                  }}
                  className="font-pixel text-[11px] sm:text-xs font-bold py-2 px-2 text-center cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                  style={{
                    backgroundColor: active ? '#F7C072' : '#FDE2C4',
                    color: '#36180A',
                    border: active ? '2px solid #36180A' : '2px solid #8C4E27',
                    boxShadow: active
                      ? 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C, 0 2px 0 0 #36180A'
                      : 'inset 0 2px 0 0 #FFF5E7, inset 0 -2px 0 0 #DFB689',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Scrollable 16-Bit Options Content */}
          <div className="flex-1 overflow-y-auto pixel-scroll px-4 py-4 space-y-4">
            {activeTab === 'face-hair' && (
              <>
                {/* Character Name */}
                <section
                  className="p-3"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <label
                    htmlFor="character-name-input"
                    className="block font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11] mb-2"
                  >
                    Character Name
                  </label>
                  <input
                    id="character-name-input"
                    type="text"
                    maxLength={18}
                    value={profile.name}
                    onChange={(e) => onChange({ ...profile, name: e.target.value })}
                    placeholder="Milo"
                    className="w-full px-3 py-2 font-pixel text-sm font-bold text-[#36180A] placeholder:text-[#9E6E47] focus:outline-none"
                    style={{
                      backgroundColor: '#FFF5E7',
                      border: '2px solid #5C2A11',
                      boxShadow: 'inset 0 2px 0 0 #E5C39C',
                    }}
                  />
                </section>

                {/* Skin Tone */}
                <section
                  className="p-3"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Skin Tone
                    </p>
                    <span className="font-pixel text-[10px] font-bold text-[#7C3C18]">
                      {SKIN_TONES.find((t) => t.value === profile.skinTone)?.label ?? 'Custom'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {SKIN_TONES.map((tone) => {
                      const active = profile.skinTone === tone.value;
                      return (
                        <button
                          key={tone.value}
                          type="button"
                          title={tone.label}
                          aria-label={`Skin tone ${tone.label}`}
                          onClick={() => applyChange({ skinTone: tone.value })}
                          className="w-9 h-9 cursor-pointer transition-transform hover:-translate-y-0.5"
                          style={{
                            backgroundColor: tone.value,
                            border: active ? '3px solid #36180A' : '2px solid #7C3C18',
                            boxShadow: active
                              ? '0 0 0 2px #FFF1CA, 0 3px 0 0 #36180A'
                              : 'inset 0 2px 0 0 rgba(255,255,255,0.35), inset 0 -2px 0 0 rgba(0,0,0,0.2)',
                          }}
                        />
                      );
                    })}
                  </div>
                </section>

                {/* Face Expression (NEW!) */}
                <section
                  className="p-3"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Face Style
                    </p>
                    <span className="font-pixel text-[10px] font-bold text-[#7C3C18]">
                      {FACE_STYLES.length} looks
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {FACE_STYLES.map((face) => {
                      const active = currentFace === face.id;
                      return (
                        <button
                          key={face.id}
                          type="button"
                          onClick={() => applyChange({ faceStyle: face.id })}
                          className="font-pixel text-[11px] font-bold py-2 px-2 text-center cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                          style={{
                            backgroundColor: active ? '#F7C072' : '#FFF3E1',
                            color: '#36180A',
                            border: active ? '2px solid #36180A' : '2px solid #8C4E27',
                            boxShadow: active
                              ? 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C'
                              : 'inset 0 2px 0 0 #FFFFFF, inset 0 -2px 0 0 #E0BA8E',
                          }}
                        >
                          {face.label}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Hairstyle (12 Styles!) */}
                <section
                  className="p-3"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Hairstyle
                    </p>
                    <span className="font-pixel text-[10px] font-bold text-[#7C3C18]">
                      {HAIR_STYLES.length} cuts
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {HAIR_STYLES.map((style) => {
                      const active = profile.hairStyle === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => applyChange({ hairStyle: style.id })}
                          className="font-pixel text-[11px] font-bold py-2 px-1.5 text-center cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                          style={{
                            backgroundColor: active ? '#F7C072' : '#FFF3E1',
                            color: '#36180A',
                            border: active ? '2px solid #36180A' : '2px solid #8C4E27',
                            boxShadow: active
                              ? 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C'
                              : 'inset 0 2px 0 0 #FFFFFF, inset 0 -2px 0 0 #E0BA8E',
                          }}
                        >
                          {style.label}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Hair Color */}
                <section
                  className="p-3"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Hair Color
                    </p>
                    <span className="font-pixel text-[10px] font-bold text-[#7C3C18]">
                      {HAIR_COLORS.find((c) => c.value === profile.hairColor)?.label ?? 'Custom'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {HAIR_COLORS.map((color) => {
                      const active = profile.hairColor === color.value;
                      return (
                        <button
                          key={color.value}
                          type="button"
                          title={color.label}
                          aria-label={`Hair color ${color.label}`}
                          onClick={() => applyChange({ hairColor: color.value })}
                          className="w-8 h-8 cursor-pointer transition-transform hover:-translate-y-0.5"
                          style={{
                            backgroundColor: color.value,
                            border: active ? '3px solid #36180A' : '2px solid #7C3C18',
                            boxShadow: active
                              ? '0 0 0 2px #FFF1CA, 0 3px 0 0 #36180A'
                              : 'inset 0 2px 0 0 rgba(255,255,255,0.28), inset 0 -2px 0 0 rgba(0,0,0,0.25)',
                          }}
                        />
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {activeTab === 'outfit' && (
              <>
                {/* Cozy Outfit Style (8 Styles!) */}
                <section
                  className="p-3"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Cozy Outfit
                    </p>
                    <span className="font-pixel text-[10px] font-bold text-[#7C3C18]">
                      {OUTFIT_STYLES.length} pieces
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {OUTFIT_STYLES.map((style) => {
                      const active = profile.outfitStyle === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => applyChange({ outfitStyle: style.id })}
                          className="font-pixel text-xs font-bold py-2.5 px-2.5 text-center cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                          style={{
                            backgroundColor: active ? '#F7C072' : '#FFF3E1',
                            color: '#36180A',
                            border: active ? '2px solid #36180A' : '2px solid #8C4E27',
                            boxShadow: active
                              ? 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C'
                              : 'inset 0 2px 0 0 #FFFFFF, inset 0 -2px 0 0 #E0BA8E',
                          }}
                        >
                          {style.label}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Outfit Color */}
                <section
                  className="p-3"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Top Color
                    </p>
                    <span className="font-pixel text-[10px] font-bold text-[#7C3C18]">
                      {OUTFIT_COLORS.find((c) => c.value === profile.outfitColor)?.label ?? 'Custom'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {OUTFIT_COLORS.map((color) => {
                      const active = profile.outfitColor === color.value;
                      return (
                        <button
                          key={color.value}
                          type="button"
                          title={color.label}
                          aria-label={`Outfit color ${color.label}`}
                          onClick={() => applyChange({ outfitColor: color.value })}
                          className="w-9 h-9 cursor-pointer transition-transform hover:-translate-y-0.5"
                          style={{
                            backgroundColor: color.value,
                            border: active ? '3px solid #36180A' : '2px solid #7C3C18',
                            boxShadow: active
                              ? '0 0 0 2px #FFF1CA, 0 3px 0 0 #36180A'
                              : 'inset 0 2px 0 0 rgba(255,255,255,0.28), inset 0 -2px 0 0 rgba(0,0,0,0.25)',
                          }}
                        />
                      );
                    })}
                  </div>
                </section>

                {/* Pants Color */}
                <section
                  className="p-3"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Pants Color
                    </p>
                    <span className="font-pixel text-[10px] font-bold text-[#7C3C18]">
                      {PANTS_COLORS.find((c) => c.value === profile.pantsColor)?.label ?? 'Custom'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {PANTS_COLORS.map((color) => {
                      const active = profile.pantsColor === color.value;
                      return (
                        <button
                          key={color.value}
                          type="button"
                          title={color.label}
                          aria-label={`Pants color ${color.label}`}
                          onClick={() => applyChange({ pantsColor: color.value })}
                          className="w-9 h-9 cursor-pointer transition-transform hover:-translate-y-0.5"
                          style={{
                            backgroundColor: color.value,
                            border: active ? '3px solid #36180A' : '2px solid #7C3C18',
                            boxShadow: active
                              ? '0 0 0 2px #FFF1CA, 0 3px 0 0 #36180A'
                              : 'inset 0 2px 0 0 rgba(255,255,255,0.28), inset 0 -2px 0 0 rgba(0,0,0,0.25)',
                          }}
                        />
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {activeTab === 'extras' && (
              <>
                {/* Accessories (8 Options!) */}
                <section
                  className="p-3"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Accessories
                    </p>
                    <span className="font-pixel text-[10px] font-bold text-[#7C3C18]">
                      {ACCESSORIES.length} items
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {ACCESSORIES.map((item) => {
                      const active = profile.accessory === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => applyChange({ accessory: item.id })}
                          className="font-pixel text-xs font-bold py-2.5 px-2.5 text-center cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                          style={{
                            backgroundColor: active ? '#F7C072' : '#FFF3E1',
                            color: '#36180A',
                            border: active ? '2px solid #36180A' : '2px solid #8C4E27',
                            boxShadow: active
                              ? 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C'
                              : 'inset 0 2px 0 0 #FFFFFF, inset 0 -2px 0 0 #E0BA8E',
                          }}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Companions (6 Options!) */}
                <section
                  className="p-3"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Companion
                    </p>
                    <span className="font-pixel text-[10px] font-bold text-[#7C3C18]">
                      Follows everywhere
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {COMPANIONS.map((pet) => {
                      const active = profile.companion === pet.id;
                      return (
                        <button
                          key={pet.id}
                          type="button"
                          onClick={() => applyChange({ companion: pet.id })}
                          className="font-pixel text-xs font-bold py-2.5 px-2.5 text-center cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                          style={{
                            backgroundColor: active ? '#F7C072' : '#FFF3E1',
                            color: '#36180A',
                            border: active ? '2px solid #36180A' : '2px solid #8C4E27',
                            boxShadow: active
                              ? 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C'
                              : 'inset 0 2px 0 0 #FFFFFF, inset 0 -2px 0 0 #E0BA8E',
                          }}
                        >
                          {pet.label}
                        </button>
                      );
                    })}
                  </div>
                </section>
              </>
            )}
          </div>

          {/* Bottom Action Footer */}
          <div
            className="px-4 py-3 shrink-0"
            style={{
              backgroundColor: '#E9C194',
              borderTop: '3px solid #7C3C18',
              boxShadow: 'inset 0 2px 0 0 #FFE6C4',
            }}
          >
            <button
              type="button"
              onClick={handleClose}
              className="w-full py-2.5 px-4 font-pixel text-xs sm:text-sm font-bold text-[#36180A] cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
              style={{
                backgroundColor: '#F7C072',
                border: '3px solid #36180A',
                boxShadow:
                  'inset 0 3px 0 0 #FFF1CA, inset 0 -3px 0 0 #CF8A3C, 0 3px 0 0 #36180A',
              }}
            >
              Done & Return to Room
            </button>
          </div>
        </aside>
      </div>

      {/* ENTRANCE DANCE LOADING OVERLAY ("Now customizing character") */}
      {phase === 'loading' && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Now customizing character"
          className={`absolute inset-0 z-30 flex flex-col items-center justify-between overflow-hidden transition-opacity duration-250 ${
            loadingFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          {/* Dimmed closet backdrop + warm retro vignette + subtle scanlines */}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(28, 14, 8, 0.42) 0%, rgba(18, 9, 6, 0.8) 70%, rgba(10, 5, 4, 0.94) 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, rgba(0,0,0,0.65) 0px, rgba(0,0,0,0.65) 2px, transparent 2px, transparent 4px)',
            }}
          />

          {/* Top Walk-In Closet Crest */}
          <div className="relative z-10 mt-8 sm:mt-10 flex items-center gap-3 px-4 py-2 pixel-bar">
            <PixelCharacterGlyph profile={profile} />
            <div>
              <p className="font-pixel text-[10px] uppercase tracking-[0.16em] text-[#7C3C18]">
                Walk-In Closet
              </p>
              <p className="font-pixel text-xs sm:text-sm font-bold text-[#36180A]">
                Character Studio
              </p>
            </div>
          </div>

          {/* Center Dancing Character Showcase */}
          <div className="relative z-10 flex flex-col items-center justify-center">
            <div className="relative flex flex-col items-center">
              {/* Warm golden spotlight under dancing character */}
              <div
                aria-hidden="true"
                className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-36 h-6 rounded-full"
                style={{
                  background:
                    'radial-gradient(ellipse at center, rgba(247, 192, 114, 0.45) 0%, rgba(247, 192, 114, 0) 75%)',
                }}
              />
              <PixelCharacterSprite
                profile={profile}
                isPlaying={isPlaying}
                beatPulse={beatPulse}
                dancing
                timeOfDay="sunset"
                warmLight
                size={128}
              />
            </div>
          </div>

          {/* Bottom 16-Bit Segmented Progress Box */}
          <div className="relative z-10 w-[min(90vw,620px)] mb-10 sm:mb-12">
            <div className="pixel-panel px-4 sm:px-6 py-4">
              {/* Segmented 16-Bit Golden Progress Bar */}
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

              {/* Caption: "Now customizing character" + % readout */}
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="font-pixel text-xs sm:text-sm font-bold text-[#36180A] tracking-wide">
                  Now customizing character
                  <span className="inline-block w-6 text-left">{dots}</span>
                </p>
                <span className="font-pixel text-xs sm:text-sm font-bold text-[#7C3C18] tabular-nums shrink-0">
                  {loadingProgress}%
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
