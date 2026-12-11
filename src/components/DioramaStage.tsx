import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import type {
  AmbientChannelId,
  AmbientLevels,
  CharacterActivity,
  CharacterProfile,
  CraftedDrinkRecord,
  CrateGenreId,
  HotspotAction,
  SceneConfig,
  SceneHotspot,
  ScenePropsState,
  SpotifyCrateAlbum,
  TimeOfDay,
  TrackItem,
} from '../types/bitdepth';
import { PixelAlbumCover } from './PixelAlbumCover';
import { PixelCharacterSprite } from './PixelCharacterSprite';
import {
  RecordPlayerSprite,
  type TurntablePlacementPhase,
  type TurntableRecordVisual,
} from './RecordPlayerSprite';
import {
  PixelCharacterGlyph,
  PixelMapGlyph,
  PixelSlidersGlyph,
  PixelSpeakerGlyph,
  PixelTimeGlyph,
  PixelVerticalSlider,
} from './PixelUi';
import { SoundscapeDropdown } from './SoundscapeDropdown';
import {
  BRIDGE_LEFT_CLIP,
  BRIDGE_VISIBLE_W,
  createInitialTrainState,
  dispatchHorizontalTrain,
  drawRightBridgeExtension,
  renderTrainSprite,
  SPRITE_BEAM_PAD,
  STAGE_H,
  STAGE_W,
  stepHorizontalTrain,
  TRAIN_SPRITE_H,
  TRAIN_SPRITE_TOP_Y,
  TRAIN_SPRITE_W,
  type HorizontalTrainState,
} from './cityscapeTrain';

interface DioramaStageProps {
  scene: SceneConfig;
  mapOpen: boolean;
  onOpenMap: () => void;
  timeOfDay: TimeOfDay;
  onCycleTimeOfDay: () => void;
  character: CharacterProfile;
  activeTrack: TrackItem | null;
  isPlaying: boolean;
  beatPulse: number;
  ambientLevels: AmbientLevels;
  ambientMaster: number;
  ambientMuted: boolean;
  musicVolume: number;
  musicMuted: boolean;
  onChangeMusicVolume: (vol: number) => void;
  onToggleMusicMute: () => void;
  onChangeAmbientChannel: (channel: AmbientChannelId, value: number) => void;
  onChangeAmbientMaster: (vol: number) => void;
  onToggleAmbientMute: () => void;
  onResetAmbient: () => void;
  soundscapeOpen: boolean;
  onToggleSoundscape: () => void;
  onCloseSoundscape: () => void;
  sceneProps: ScenePropsState;
  onHotspotAction: (action: HotspotAction) => void;
  onOpenCharacterStudio: () => void;
  spotifyConnected: boolean;
  spotifyDisplayName?: string;
  onOpenSpotify: () => void;
  sceneNotice: string | null;
  carriedAlbum?: SpotifyCrateAlbum | null;
  carryToTurntableRequest?: {
    id: number;
    album: SpotifyCrateAlbum;
    tracks?: TrackItem[];
    startTrackIndex?: number;
  } | null;
  recordPlaceRequest?: {
    id: number;
    track: TrackItem;
    nextQueue?: TrackItem[];
    playOnNeedleDrop?: boolean;
  } | null;
  onDeliverCarriedAlbum?: (
    album: SpotifyCrateAlbum,
    tracks?: TrackItem[],
    startTrackIndex?: number
  ) => void;
  onCommitPlacedTrack?: (track: TrackItem, nextQueue?: TrackItem[]) => void;
  onDropCarriedAlbum?: () => void;
  onQuickPlayCarriedAlbum?: () => void;
  heldDrink?: CraftedDrinkRecord | null;
}

const GENRE_SLEEVE_COLOR: Record<CrateGenreId, string> = {
  jazz: '#3D6D9E',
  rnb: '#8C3F6E',
  rap: '#B8422C',
  pop: '#C95A82',
  country: '#A6632E',
  indie: '#558768',
  rock: '#9E372A',
  metal: '#4C5266',
};

interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

const CANVAS_W = 480;
const CANVAS_H = 270;

export function DioramaStage({
  scene,
  mapOpen,
  onOpenMap,
  timeOfDay,
  onCycleTimeOfDay,
  character,
  activeTrack,
  isPlaying,
  beatPulse,
  ambientLevels,
  ambientMaster,
  ambientMuted,
  musicVolume,
  musicMuted,
  onChangeMusicVolume,
  onToggleMusicMute,
  onChangeAmbientChannel,
  onChangeAmbientMaster,
  onToggleAmbientMute,
  onResetAmbient,
  soundscapeOpen,
  onToggleSoundscape,
  onCloseSoundscape,
  sceneProps,
  onHotspotAction,
  onOpenCharacterStudio,
  spotifyConnected,
  spotifyDisplayName,
  onOpenSpotify,
  sceneNotice,
  carriedAlbum = null,
  carryToTurntableRequest = null,
  recordPlaceRequest = null,
  onDeliverCarriedAlbum,
  onCommitPlacedTrack,
  onDropCarriedAlbum,
  onQuickPlayCarriedAlbum,
  heldDrink = null,
}: DioramaStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trainSpriteRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const trainStateRef = useRef<HorizontalTrainState>(createInitialTrainState());
  const trainBoostRef = useRef<number>(sceneProps.trainBoost);
  const sequenceTimersRef = useRef<number[]>([]);
  const charPosRef = useRef(scene.defaultCharacterPos);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const [hoveredHotspotId, setHoveredHotspotId] = useState<string | null>(null);
  const [charPos, setCharPos] = useState(scene.defaultCharacterPos);
  const [walking, setWalking] = useState(false);
  const [walkDurationMs, setWalkDurationMs] = useState(640);
  const [facingLeft, setFacingLeft] = useState(false);
  const [waving, setWaving] = useState(false);
  const [activity, setActivity] = useState<CharacterActivity>('idle');
  const [charSeated, setCharSeated] = useState(scene.characterSeated);
  const [charScaleMult, setCharScaleMult] = useState(1);
  const [charTuckBottom, setCharTuckBottom] = useState(0);
  const [inBoothDepth, setInBoothDepth] = useState(false);
  const [recordPlacingAnim, setRecordPlacingAnim] = useState<{
    record: TurntableRecordVisual;
    phase: 'walking' | 'holding' | 'lowering' | 'needle';
  } | null>(null);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const volumeWrapRef = useRef<HTMLDivElement | null>(null);
  const effectiveMusicVolume = musicMuted ? 0 : musicVolume;

  // Close the upper-right music volume dropdown when clicking outside or pressing Escape
  useEffect(() => {
    if (!volumeOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (volumeWrapRef.current && !volumeWrapRef.current.contains(e.target as Node)) {
        setVolumeOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVolumeOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [volumeOpen]);

  const clearInteractionSequence = () => {
    for (const id of sequenceTimersRef.current) {
      window.clearTimeout(id);
    }
    sequenceTimersRef.current = [];
  };

  const scheduleStep = (fn: () => void, delayMs: number) => {
    const id = window.setTimeout(fn, delayMs);
    sequenceTimersRef.current.push(id);
  };

  // Cleanup any pending walk timers on unmount
  useEffect(() => () => clearInteractionSequence(), []);

  // Render crisp 16-bit train sprite whenever entering Cityscape or switching Day / Sunset / Midnight
  useEffect(() => {
    if (scene.id === 'cityscape' && trainSpriteRef.current) {
      renderTrainSprite(trainSpriteRef.current, trainStateRef.current.dir, timeOfDay);
    }
  }, [scene.id, timeOfDay]);

  // Sync express train boost ref without restarting the animation loop; if waiting between intervals, dispatch now
  useEffect(() => {
    trainBoostRef.current = sceneProps.trainBoost;
    if (sceneProps.trainBoost > 0 && !trainStateRef.current.active) {
      dispatchHorizontalTrain(trainStateRef.current);
      if (trainSpriteRef.current) {
        renderTrainSprite(trainSpriteRef.current, trainStateRef.current.dir, timeOfDay);
      }
    }
  }, [sceneProps.trainBoost, timeOfDay]);

  // Deduplicated list of backdrop images for this scene so all time-of-day variants preload smoothly
  const sceneImageUrls = useMemo(
    () => Array.from(new Set([scene.images.day, scene.images.sunset, scene.images.midnight])),
    [scene]
  );

  const activeImageUrl = scene.images[timeOfDay];

  // Reset character position & interaction state cleanly when switching scenes
  useEffect(() => {
    clearInteractionSequence();
    charPosRef.current = scene.defaultCharacterPos;
    setCharPos(scene.defaultCharacterPos);
    setWalking(false);
    setWalkDurationMs(640);
    setFacingLeft(false);
    setActivity('idle');
    setCharSeated(scene.characterSeated);
    setCharScaleMult(1);
    setCharTuckBottom(0);
    setInBoothDepth(false);
    setHoveredHotspotId(null);
    setRecordPlacingAnim(null);
  }, [scene]);

  // Helper: walk character carrying a vinyl record right up to the active room's record player,
  // hold the LP disc out horizontally, lower it straight onto the spindle, and drop the tonearm needle!
  const onDeliverRef = useRef(onDeliverCarriedAlbum);
  onDeliverRef.current = onDeliverCarriedAlbum;
  const onCommitTrackRef = useRef(onCommitPlacedTrack);
  onCommitTrackRef.current = onCommitPlacedTrack;
  const lastCarryReqIdRef = useRef<number>(0);
  const lastPlaceReqIdRef = useRef<number>(0);

  const runRecordPlacementChoreography = (
    record: TurntableRecordVisual,
    onNeedleTouchdown?: () => void
  ) => {
    const turntableSpot = scene.hotspots.find((h) => h.action === 'open-turntable');
    const target = turntableSpot?.interactTarget;
    clearInteractionSequence();

    if (!target) {
      onNeedleTouchdown?.();
      return;
    }

    // Fine-tuned close-up standing spot beside each room's turntable so the character's hands reach the platter
    const placeSpot =
      scene.id === 'cityscape'
        ? { x: 27.5, y: 91, facingLeft: true, seated: false, scale: 1 }
        : scene.id === 'hilltop'
          ? { x: 45, y: 84, facingLeft: true, seated: true, scale: 1 }
          : scene.id === 'coffee-shop'
            ? { x: 66, y: 92, facingLeft: false, seated: false, scale: 1 }
            : { x: 65.5, y: 81.5, facingLeft: false, seated: false, scale: 0.96 };

    setRecordPlacingAnim({ record, phase: 'walking' });

    const midStep =
      scene.id === 'record-store' && charPosRef.current.x < 54
        ? [{ x: 53, y: 86 }]
        : [];
    const legs: Array<{ x: number; y: number }> = [
      ...midStep,
      ...(target.waypoints ?? []),
      { x: placeSpot.x, y: placeSpot.y },
    ];

    walkAlongPath(
      legs,
      () => {
        setFacingLeft(placeSpot.facingLeft);
        setCharSeated(placeSpot.seated);
        setCharScaleMult(placeSpot.scale);
        setCharTuckBottom(0);
        setActivity('turntable');

        // Phase 1: Lift the bare vinyl LP horizontally in both hands above the record player
        setRecordPlacingAnim({ record, phase: 'holding' });

        // Phase 2: Lean in and lower the vinyl LP straight onto the turntable spindle
        scheduleStep(() => {
          setRecordPlacingAnim({ record, phase: 'lowering' });
        }, 420);

        // Phase 3: Swing tonearm needle from side onto the record plate, drop down & fire playback!
        scheduleStep(() => {
          setRecordPlacingAnim({ record, phase: 'needle' });
          onNeedleTouchdown?.();
        }, 880);

        // Phase 4: Settle cleanly back into idle listening groove after the needle touches down!
        scheduleStep(() => {
          setRecordPlacingAnim(null);
          setActivity('idle');
        }, 1740);
      },
      placeSpot.scale
    );
  };

  // Trigger 1: Carrying a picked album from the Record Store crates to the Listening Turntable
  useEffect(() => {
    if (!carryToTurntableRequest || carryToTurntableRequest.id === lastCarryReqIdRef.current) {
      return;
    }
    lastCarryReqIdRef.current = carryToTurntableRequest.id;

    const { album, tracks, startTrackIndex } = carryToTurntableRequest;
    runRecordPlacementChoreography(
      {
        title: album.title,
        coverUrl: album.coverUrl,
        sleeveColor: GENRE_SLEEVE_COLOR[album.genre],
        labelAccent: '#F3B25B',
      },
      () => {
        onDeliverRef.current?.(album, tracks, startTrackIndex);
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carryToTurntableRequest, scene]);

  // Trigger 2: Putting on any selected Spotify or Bitdepth Originals record in ANY of the 4 rooms
  useEffect(() => {
    if (!recordPlaceRequest || recordPlaceRequest.id === lastPlaceReqIdRef.current) {
      return;
    }
    lastPlaceReqIdRef.current = recordPlaceRequest.id;

    const { track, nextQueue, playOnNeedleDrop } = recordPlaceRequest;
    runRecordPlacementChoreography(
      {
        title: track.title,
        coverUrl: track.coverUrl,
        sleeveColor: track.sleeveColor,
        labelAccent: track.labelAccent,
      },
      playOnNeedleDrop
        ? () => {
            onCommitTrackRef.current?.(track, nextQueue);
          }
        : undefined
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordPlaceRequest, scene]);

  // Real-time 16-bit pixel sky, window weather, and atmospheric particle canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const raindrops: PixelParticle[] = Array.from({ length: 72 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      vx: -0.9,
      vy: 3.4 + Math.random() * 2.2,
      size: 1,
      alpha: 0.35 + Math.random() * 0.4,
      phase: Math.random() * Math.PI * 2,
    }));

    const floaters: PixelParticle[] = Array.from({ length: 28 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * CANVAS_H,
      vx: (Math.random() - 0.5) * 0.22,
      vy: -0.14 - Math.random() * 0.22,
      size: Math.random() > 0.65 ? 2 : 1,
      alpha: 0.4 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
    }));

    const stars: PixelParticle[] = Array.from({ length: 42 }, () => ({
      x: Math.random() * CANVAS_W,
      y: 6 + Math.random() * 98,
      vx: 0,
      vy: 0,
      size: Math.random() > 0.8 ? 2 : 1,
      alpha: 0.32 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2,
    }));

    const dayBirds: PixelParticle[] = Array.from({ length: 4 }, (_, idx) => ({
      x: 40 + idx * 110 + Math.random() * 40,
      y: 26 + idx * 14 + Math.random() * 14,
      vx: 0.22 + Math.random() * 0.14,
      vy: 0,
      size: 1,
      alpha: 0.58,
      phase: idx * 1.4,
    }));

    const notes: PixelParticle[] = [];
    let shootingStar: ShootingStar | null = null;
    let rafId = 0;
    let frame = 0;
    let lastTimeMs = performance.now();

    const turntableOrigin =
      scene.id === 'cityscape'
        ? { x: 64, y: 196 }
        : scene.id === 'hilltop'
          ? { x: 162, y: 152 }
          : scene.id === 'coffee-shop'
            ? { x: 422, y: 194 }
            : { x: 416, y: 158 };

    const render = (nowMs: number) => {
      const deltaMs = nowMs - lastTimeMs;
      lastTimeMs = nowMs;
      frame++;
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      // 1. Outdoor Sky Life: Daytime gliding pixel birds, Sunset emerging stars, Midnight starfield + shooting stars
      if (scene.id === 'cityscape' || scene.id === 'hilltop') {
        if (timeOfDay === 'day') {
          // Tiny 16-bit pixel birds drifting gently across the bright sky
          ctx.fillStyle = 'rgba(42, 56, 86, 0.55)';
          for (const b of dayBirds) {
            b.x += b.vx;
            if (b.x > CANVAS_W + 10) b.x = -12;
            const wingUp = Math.sin(frame * 0.1 + b.phase) > 0;
            const bx = Math.round(b.x);
            const by = Math.round(b.y + Math.sin(frame * 0.03 + b.phase) * 2);
            ctx.fillRect(bx, by, 2, 1);
            ctx.fillRect(bx - 1, wingUp ? by - 1 : by + 1, 1, 1);
            ctx.fillRect(bx + 2, wingUp ? by - 1 : by + 1, 1, 1);
          }
        } else {
          const starBoost = timeOfDay === 'midnight' ? 1 : 0.42;
          for (const s of stars) {
            const twinkle = 0.45 + 0.55 * Math.sin(frame * 0.045 + s.phase);
            ctx.fillStyle = `rgba(255, 245, 224, ${(s.alpha * twinkle * starBoost).toFixed(2)})`;
            ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
          }

          // Occasional pixel shooting star at Midnight
          if (timeOfDay === 'midnight') {
            if (!shootingStar && frame % 260 === 120) {
              shootingStar = {
                x: 110 + Math.random() * 240,
                y: 14 + Math.random() * 34,
                vx: 2.2,
                vy: 0.9,
                life: 0,
                maxLife: 28,
              };
            }
            if (shootingStar) {
              shootingStar.x += shootingStar.vx;
              shootingStar.y += shootingStar.vy;
              shootingStar.life++;
              const progress = shootingStar.life / shootingStar.maxLife;
              const fade = Math.sin(progress * Math.PI);
              for (let t = 0; t < 6; t++) {
                const tx = Math.round(shootingStar.x - shootingStar.vx * t * 1.1);
                const ty = Math.round(shootingStar.y - shootingStar.vy * t * 1.1);
                const ta = fade * (1 - t / 6) * 0.9;
                ctx.fillStyle = `rgba(244, 248, 255, ${ta.toFixed(2)})`;
                ctx.fillRect(tx, ty, t === 0 ? 2 : 1, t === 0 ? 2 : 1);
              }
              if (shootingStar.life >= shootingStar.maxLife) {
                shootingStar = null;
              }
            }
          }
        }
      }

      // 2. Cityscape horizontal bridge extension + GPU-composited delta-time commuter train (60-90s intervals)
      if (scene.id === 'cityscape') {
        drawRightBridgeExtension(ctx, timeOfDay);
        const state = trainStateRef.current;
        const stateChanged = stepHorizontalTrain(state, deltaMs, trainBoostRef.current > 0);
        const trainEl = trainSpriteRef.current;
        if (trainEl) {
          if (stateChanged && state.active) {
            renderTrainSprite(trainEl, state.dir, timeOfDay);
          }
          if (state.active) {
            const spriteLeftStageX = state.x - SPRITE_BEAM_PAD;
            const txPercent = ((spriteLeftStageX - BRIDGE_LEFT_CLIP) / TRAIN_SPRITE_W) * 100;
            trainEl.style.opacity = '1';
            trainEl.style.transform = `translate3d(${txPercent.toFixed(4)}%, 0, 0)`;
          } else {
            trainEl.style.opacity = '0';
          }
        }
      }

      // 3. Raindrops (outside scenes or framed on the Coffee Shop / Record Store windows)
      const rainIntensity = Math.max(ambientLevels.rain, sceneProps.rainActive ? 0.55 : 0);
      if (rainIntensity > 0.08) {
        const activeCount = Math.floor(raindrops.length * Math.min(1, rainIntensity * 1.15));
        ctx.fillStyle =
          timeOfDay === 'day'
            ? 'rgba(232, 242, 255, 0.55)'
            : timeOfDay === 'midnight'
              ? 'rgba(176, 204, 246, 0.56)'
              : 'rgba(218, 210, 238, 0.50)';

        for (let i = 0; i < activeCount; i++) {
          const r = raindrops[i];
          r.x += r.vx;
          r.y += r.vy;
          if (r.y > CANVAS_H) {
            r.y = -4;
            r.x = Math.random() * CANVAS_W;
          }
          if (r.x < 0) r.x = CANVAS_W;

          if (scene.id === 'coffee-shop') {
            const inTopTransom = r.y > 60 && r.y < 76;
            const inMainPane = r.y > 87 && r.y < 166;
            const inLeftGlass = r.x > 124 && r.x < 190 && (inTopTransom || inMainPane);
            const inCenterGlass = r.x > 201 && r.x < 277 && (inTopTransom || inMainPane);
            const inRightGlass =
              r.x > 288 && r.x < 350 && (inTopTransom || (r.y > 87 && r.y < 146));
            if (inLeftGlass || inCenterGlass || inRightGlass) {
              ctx.fillRect(Math.round(r.x), Math.round(r.y), 1, 5);
            }
          } else if (scene.id === 'record-store') {
            const inMainWindow = r.x > 206 && r.x < 311 && r.y > 39 && r.y < 98;
            const inDoorGlass =
              r.x > 322 && r.x < 367 && ((r.y > 14 && r.y < 43) || (r.y > 53 && r.y < 96));
            if (inMainWindow || inDoorGlass) {
              ctx.fillRect(Math.round(r.x), Math.round(r.y), 1, 4);
            }
          } else {
            ctx.fillRect(Math.round(r.x), Math.round(r.y), 1, 5);
          }
        }
      }

      // 4. Scene-specific cozy floating particles
      if (scene.id === 'hilltop') {
        const isFirefly = timeOfDay !== 'day';
        for (const f of floaters) {
          f.x += Math.sin(frame * 0.02 + f.phase) * 0.25 + (isFirefly ? 0 : 0.35);
          f.y += Math.cos(frame * 0.025 + f.phase) * 0.16;
          if (f.x > CANVAS_W) f.x = 0;
          if (f.x < 0) f.x = CANVAS_W;
          if (f.y < 125) f.y = 250;
          if (f.y > 260) f.y = 140;

          const glow = 0.35 + 0.65 * Math.abs(Math.sin(frame * 0.04 + f.phase));
          if (isFirefly) {
            const fireflyAlpha = timeOfDay === 'midnight' ? glow * 0.92 : glow * 0.68;
            ctx.fillStyle = `rgba(248, 218, 120, ${fireflyAlpha.toFixed(2)})`;
            ctx.fillRect(Math.round(f.x), Math.round(f.y), 2, 2);
          } else {
            ctx.fillStyle = 'rgba(255, 252, 236, 0.62)';
            ctx.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
          }
        }
      } else if (scene.id === 'coffee-shop') {
        const steamSpeed = sceneProps.espressoBrewing ? 0.55 : 0.24;
        const steamSources = [
          { x: 46, y: 154 },
          { x: 64, y: 156 },
          { x: 62, y: 205 },
          { x: 84, y: 204 },
        ];
        for (let i = 0; i < (sceneProps.espressoBrewing ? 22 : 12); i++) {
          const src = steamSources[i % steamSources.length];
          const progress = ((frame * steamSpeed + i * 19) % 42) / 42;
          const sx = src.x + Math.sin(progress * 6 + i) * 3.5;
          const sy = src.y - progress * (sceneProps.espressoBrewing ? 34 : 22);
          const alpha = (1 - progress) * (sceneProps.espressoBrewing ? 0.65 : 0.38);
          ctx.fillStyle = `rgba(255, 245, 228, ${alpha.toFixed(2)})`;
          ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
        }
      } else if (scene.id === 'record-store') {
        for (let i = 0; i < 16; i++) {
          const f = floaters[i];
          f.x += f.vx * 0.6;
          f.y += f.vy * 0.45;
          if (f.y < 60) {
            f.y = 220;
            f.x = 120 + Math.random() * 280;
          }
          ctx.fillStyle =
            timeOfDay === 'day'
              ? `rgba(255, 246, 222, ${(0.3 + 0.28 * Math.sin(frame * 0.03 + f.phase)).toFixed(2)})`
              : `rgba(246, 206, 134, ${(0.25 + 0.3 * Math.sin(frame * 0.03 + f.phase)).toFixed(2)})`;
          ctx.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
        }
      }

      // 5. Floating pixel music notes drifting from active turntable when playing
      if (isPlaying && frame % 34 === 0 && notes.length < 8) {
        notes.push({
          x: turntableOrigin.x + (Math.random() - 0.5) * 18,
          y: turntableOrigin.y,
          vx: (Math.random() - 0.5) * 0.2,
          vy: -0.45 - Math.random() * 0.25,
          size: 2,
          alpha: 0.9,
          phase: Math.random() * Math.PI * 2,
        });
      }

      for (let i = notes.length - 1; i >= 0; i--) {
        const n = notes[i];
        n.x += Math.sin(frame * 0.06 + n.phase) * 0.28;
        n.y += n.vy;
        n.alpha -= 0.011;
        if (n.alpha <= 0) {
          notes.splice(i, 1);
          continue;
        }
        const nx = Math.round(n.x);
        const ny = Math.round(n.y);
        ctx.fillStyle = `rgba(242, 184, 96, ${n.alpha.toFixed(2)})`;
        ctx.fillRect(nx, ny + 3, 2, 2);
        ctx.fillRect(nx + 1, ny, 1, 4);
        ctx.fillRect(nx + 2, ny, 2, 1);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    scene.id,
    timeOfDay,
    ambientLevels.rain,
    sceneProps.rainActive,
    sceneProps.espressoBrewing,
    isPlaying,
  ]);

  // Walk smoothly along one or more waypoints and run an arrival callback
  const walkAlongPath = (
    legs: Array<{ x: number; y: number }>,
    onArrive: () => void,
    finalScale = 1
  ) => {
    const startPos = { ...charPosRef.current };
    const routedLegs = [...legs];

    // Step cleanly through the coffee counter stand gap or out of the cedar booth before crossing the café
    if (scene.id === 'coffee-shop' && routedLegs.length > 0) {
      const first = routedLegs[0];
      if (startPos.x < 32 && Math.hypot(first.x - 35, first.y - 79) > 5 && first.x > 30) {
        routedLegs.unshift({ x: 35, y: 79 });
      } else if (
        startPos.x > 63 &&
        startPos.y <= 76 &&
        Math.hypot(first.x - 58, first.y - 80) > 5 &&
        (first.x < 64 || first.y > 76)
      ) {
        routedLegs.unshift({ x: 58, y: 80 });
      }
    }

    let cursor = startPos;
    let elapsedMs = 0;

    setActivity('idle');
    setCharSeated(false);
    setCharTuckBottom(0);

    const activeLegs = routedLegs.filter((pt) => {
      const d = Math.hypot(pt.x - cursor.x, pt.y - cursor.y);
      if (d < 1.2) return false;
      cursor = pt;
      return true;
    });

    if (activeLegs.length === 0) {
      setWalking(false);
      onArrive();
      return;
    }

    let prev = startPos;
    activeLegs.forEach((leg, idx) => {
      const dist = Math.hypot(leg.x - prev.x, leg.y - prev.y);
      const legMs = Math.max(260, Math.min(760, Math.round(dist * 17)));
      const legFromX = prev.x;
      const legFromY = prev.y;
      const isLast = idx === activeLegs.length - 1;
      const enteringBooth = scene.id === 'coffee-shop' && leg.x > 63 && leg.y <= 76;
      const leavingBooth = scene.id === 'coffee-shop' && legFromX > 63 && legFromY <= 76 && leg.x <= 61;

      scheduleStep(() => {
        setFacingLeft(leg.x < legFromX);
        setWalkDurationMs(legMs);
        setWalking(true);
        setCharScaleMult(isLast ? finalScale : 0.96);
        if (enteringBooth) {
          setInBoothDepth(true);
        }
        charPosRef.current = leg;
        setCharPos(leg);
      }, elapsedMs);

      if (leavingBooth) {
        scheduleStep(() => {
          setInBoothDepth(false);
        }, elapsedMs + Math.round(legMs * 0.65));
      }

      elapsedMs += legMs;
      prev = leg;
    });

    scheduleStep(() => {
      setWalking(false);
      onArrive();
    }, elapsedMs + 20);
  };

  const handleHotspotClick = (spot: SceneHotspot) => {
    clearInteractionSequence();
    const target = spot.interactTarget;
    if (!target) {
      onHotspotAction(spot.action);
      return;
    }

    const legs: Array<{ x: number; y: number }> = [
      ...(target.waypoints ?? []),
      { x: target.x, y: target.y },
    ];

    walkAlongPath(
      legs,
      () => {
        setFacingLeft(target.facingLeft);
        setCharSeated(Boolean(target.seated));
        setCharScaleMult(target.scaleMultiplier ?? 1);
        setCharTuckBottom(target.tuckBottomPercent ?? 0);
        setInBoothDepth(scene.id === 'coffee-shop' && target.activity === 'sitting-booth');
        setActivity(target.activity);

        // Trigger the sound / panel / state effect right as the character visibly performs the animation
        scheduleStep(() => {
          onHotspotAction(spot.action);
        }, target.actionDelayMs ?? 180);

        if (!target.persistActivity) {
          scheduleStep(() => {
            if (target.returnWaypoints && target.returnWaypoints.length > 0) {
              walkAlongPath(
                target.returnWaypoints,
                () => {
                  setActivity('idle');
                  setCharScaleMult(1);
                  setCharTuckBottom(0);
                },
                1
              );
            } else {
              setActivity('idle');
            }
          }, target.activityDurationMs ?? 2000);
        }
      },
      target.scaleMultiplier ?? 1
    );
  };

  const handleStageFloorClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * 100;
    const clickY = ((e.clientY - rect.top) / rect.height) * 100;

    const { minX, maxX, minY, maxY } = scene.walkBounds;
    if (clickX >= minX && clickX <= maxX && clickY >= minY - 12 && clickY <= maxY + 6) {
      const targetX = Math.max(minX, Math.min(maxX, clickX));
      const targetY = Math.max(minY, Math.min(maxY, clickY));
      clearInteractionSequence();
      walkAlongPath([{ x: targetX, y: targetY }], () => {
        const sitOnHillBlanket = scene.id === 'hilltop' && targetX <= 54 && targetY >= 78;
        setCharSeated(sitOnHillBlanket);
        setCharScaleMult(1);
        setCharTuckBottom(0);
        setActivity('idle');
      });
    }
  };

  const handleCharacterClick = (e: MouseEvent) => {
    e.stopPropagation();
    setWaving(true);
    window.setTimeout(() => setWaving(false), 1100);
    onOpenCharacterStudio();
  };

  const warmLampGlowActive =
    (scene.id === 'hilltop' && sceneProps.lanternLit) ||
    (scene.id !== 'hilltop' && sceneProps.lightsWarm);

  const lampGlowOpacity =
    !warmLampGlowActive ? 0 : timeOfDay === 'day' ? 0.14 : timeOfDay === 'midnight' ? 0.82 : 0.56;

  const nextTimeLabel =
    timeOfDay === 'day' ? 'Sunset' : timeOfDay === 'sunset' ? 'Midnight' : 'Day';
  const currentTimeLabel =
    timeOfDay === 'day' ? 'Day' : timeOfDay === 'sunset' ? 'Sunset' : 'Midnight';

  return (
    <section
      aria-label={`${scene.name} interactive 16-bit scene`}
      className="fixed inset-0 w-screen h-screen overflow-hidden select-none transition-[background] duration-700"
      style={{ background: scene.fallbackGradients[timeOfDay] }}
    >
      {/* Borderless Full-Screen 16:9 Cover Stage (zero borders, 100% sub-pixel hotspot & occlusion alignment) */}
      <div
        ref={stageRef}
        onClick={handleStageFloorClick}
        style={{
          width: 'max(100vw, calc(100vh * 16 / 9))',
          height: 'max(100vh, calc(100vw * 9 / 16))',
        }}
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden"
      >
        {/* 1. Bespoke 16-bit SNES Pixel Art Backdrops (preloaded & smoothly crossfaded per Day / Sunset / Midnight) */}
        {sceneImageUrls.map((url) => {
          if (failedUrls[url]) return null;
          const isCurrent = url === activeImageUrl;
          return (
            <img
              key={url}
              src={url}
              alt={`${scene.name} (${timeOfDay})`}
              referrerPolicy="no-referrer"
              onError={() => setFailedUrls((prev) => ({ ...prev, [url]: true }))}
              className={`absolute inset-0 w-full h-full object-cover pixel-art transition-opacity duration-700 ease-in-out ${
                isCurrent ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            />
          );
        })}

        {/* 2. Real-time HTML5 Pixel Particle & Window Sky Canvas */}
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="absolute inset-0 w-full h-full pointer-events-none pixel-art"
        />

        {/* 3b. Silky GPU-Composited 2D Horizontal Elevated Train Layer (Cityscape only) */}
        {scene.id === 'cityscape' && (
          <div
            aria-hidden="true"
            className="absolute pointer-events-none overflow-hidden"
            style={{
              left: `${(BRIDGE_LEFT_CLIP / STAGE_W) * 100}%`,
              right: 0,
              top: `${(TRAIN_SPRITE_TOP_Y / STAGE_H) * 100}%`,
              height: `${(TRAIN_SPRITE_H / STAGE_H) * 100}%`,
            }}
          >
            <canvas
              ref={trainSpriteRef}
              width={TRAIN_SPRITE_W}
              height={TRAIN_SPRITE_H}
              className="absolute top-0 left-0 h-full pixel-art will-change-transform"
              style={{
                width: `${(TRAIN_SPRITE_W / BRIDGE_VISIBLE_W) * 100}%`,
                opacity: 0,
              }}
            />
          </div>
        )}

        {/* 4. Interactive Object Hotspots (clean hit targets with zero outline; text box avoids character & HUD edges) */}
        {scene.hotspots.map((spot) => (
          <button
            key={spot.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleHotspotClick(spot);
            }}
            onMouseEnter={() => setHoveredHotspotId(spot.id)}
            onMouseLeave={() => setHoveredHotspotId(null)}
            onFocus={() => setHoveredHotspotId(spot.id)}
            onBlur={() => setHoveredHotspotId(null)}
            aria-label={spot.label}
            style={{
              left: `${spot.x}%`,
              top: `${spot.y}%`,
              width: `${spot.w}%`,
              height: `${spot.h}%`,
            }}
            className="absolute z-[18] cursor-pointer focus:outline-none"
          />
        ))}

        {/* 4b. Floating 16-Bit Action Text Box positioned cleanly away from the character & screen edges */}
        {(() => {
          const spot = scene.hotspots.find((s) => s.id === hoveredHotspotId);
          if (!spot) return null;

          const displayLabel =
            scene.id === 'record-store' &&
            spot.action === 'open-turntable' &&
            carriedAlbum
              ? `Spin "${carriedAlbum.title}"`
              : spot.label;

          // Estimate label box dimensions in stage percentage units
          const labelW = Math.min(34, Math.max(12, displayLabel.length * 0.72 + 4.5));
          const labelH = 5.4;
          const halfW = labelW / 2;
          const halfH = labelH / 2;

          // Live character bounding box in stage percentages (with comfortable safety margin)
          const charW = 8.0 * scene.characterScale * charScaleMult;
          const charH = charW * (16 / 9) * (charSeated && !walking ? 0.92 : 1.12);
          const charLeft = charPos.x - charW * 0.56 - 2.0;
          const charRight = charPos.x + charW * 0.56 + 2.0;
          const charTop = charPos.y - charH * 0.88 - 2.5;
          const charBottom = charPos.y + charH * 0.14 + 2.0;

          const overlapsChar = (cx: number, cy: number) =>
            cx + halfW > charLeft &&
            cx - halfW < charRight &&
            cy + halfH > charTop &&
            cy - halfH < charBottom;

          const clampX = (cx: number) => Math.max(halfW + 2, Math.min(98 - halfW, cx));
          const clampY = (cy: number) => Math.max(12.5, Math.min(84, cy));

          const spotCenterX = clampX(spot.x + spot.w / 2);
          const topY = clampY(spot.y - 3.6);
          const bottomY = clampY(spot.y + spot.h + 3.8);
          const aboveCharY = clampY(charTop - halfH - 1.5);
          const awayLeftX = clampX(charLeft - halfW - 1.5);
          const awayRightX = clampX(charRight + halfW + 1.5);

          const preferred =
            spot.labelPosition === 'bottom'
              ? { x: spotCenterX, y: bottomY }
              : { x: spotCenterX, y: topY };

          const candidates = [
            preferred,
            { x: spotCenterX, y: aboveCharY },
            charPos.x >= spotCenterX
              ? { x: awayLeftX, y: preferred.y }
              : { x: awayRightX, y: preferred.y },
            charPos.x >= spotCenterX
              ? { x: awayRightX, y: preferred.y }
              : { x: awayLeftX, y: preferred.y },
            spot.labelPosition === 'bottom'
              ? { x: spotCenterX, y: topY }
              : { x: spotCenterX, y: bottomY },
          ];

          const chosen = candidates.find((c) => !overlapsChar(c.x, c.y)) ?? candidates[1];

          return (
            <div
              aria-hidden="true"
              style={{
                left: `${chosen.x.toFixed(2)}%`,
                top: `${chosen.y.toFixed(2)}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className="pointer-events-none absolute z-[24] px-2.5 py-1 pixel-chip-btn font-pixel text-[10px] font-bold tracking-wide whitespace-nowrap"
            >
              {displayLabel}
            </div>
          );
        })()}

        {/* 5. Drop-In Customizable 16-Bit Character (stage-proportional scale so it fits each room naturally) */}
        <button
          type="button"
          onClick={handleCharacterClick}
          title={`Customize ${character.name}`}
          aria-label={`Customize ${character.name}`}
          style={{
            left: `${charPos.x}%`,
            top: `${charPos.y}%`,
            width: `${(8.0 * scene.characterScale).toFixed(2)}%`,
            transform: `translate(-50%, -88%) scale(${charScaleMult})`,
            transitionDuration: `${walkDurationMs}ms`,
          }}
          className={`group absolute cursor-pointer transition-[left,top,transform] ease-linear focus:outline-none ${
            recordPlacingAnim && recordPlacingAnim.phase !== 'walking' ? 'z-[16]' : 'z-10'
          }`}
        >
          <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-8 px-2 py-0.5 pixel-chip-btn font-pixel text-[10px] font-bold tracking-wide whitespace-nowrap opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150">
            {character.name} · Edit
          </span>

          {/* Floating 16-Bit Mini Record Carry Badge while walking a picked record to the player */}
          {recordPlacingAnim?.phase === 'walking' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-14 z-30 flex items-center gap-1.5 px-2 py-1 pixel-chip-btn whitespace-nowrap"
            >
              <div className="relative w-7 h-7 shrink-0 pr-1">
                <div
                  className="absolute top-1/2 -translate-y-1/2 right-0 w-5 h-5"
                  style={{
                    borderRadius: '9999px',
                    backgroundColor: '#1B1624',
                    border: '1px solid #0B0810',
                  }}
                />
                {recordPlacingAnim.record.coverUrl ? (
                  <PixelAlbumCover
                    src={recordPlacingAnim.record.coverUrl}
                    alt=""
                    resolution={32}
                    className="relative w-6 h-6 object-cover"
                    style={{ border: '1.5px solid #36180A' }}
                  />
                ) : (
                  <div
                    className="relative w-6 h-6"
                    style={{
                      backgroundColor: recordPlacingAnim.record.sleeveColor,
                      border: '1.5px solid #36180A',
                    }}
                  />
                )}
              </div>
              <div className="text-left">
                <p className="font-pixel text-[8px] font-bold uppercase text-[#7C3C18] leading-none">
                  Putting On Record…
                </p>
                <p className="font-pixel text-[9px] font-bold text-[#2A1308] max-w-[130px] truncate mt-0.5">
                  {recordPlacingAnim.record.title}
                </p>
              </div>
            </div>
          )}

          <PixelCharacterSprite
            profile={character}
            isPlaying={isPlaying}
            beatPulse={beatPulse}
            seated={charSeated && !walking}
            holdingMug={Boolean(heldDrink) || (scene.id === 'coffee-shop' && sceneProps.espressoBrewing)}
            heldDrink={heldDrink}
            waving={waving}
            walking={walking}
            facingLeft={facingLeft}
            activity={activity}
            tuckBottomPercent={charTuckBottom}
            hideCompanion={
              scene.id === 'coffee-shop' && (charPos.x < 35 || inBoothDepth || activity === 'sitting-booth')
            }
            responsiveWidth
            timeOfDay={timeOfDay}
            warmLight={warmLampGlowActive}
            carryingRecord={
              recordPlacingAnim?.phase === 'walking' ||
              (scene.id === 'record-store' && Boolean(carriedAlbum))
            }
            carriedRecordColor={
              recordPlacingAnim
                ? recordPlacingAnim.record.sleeveColor
                : carriedAlbum
                  ? GENRE_SLEEVE_COLOR[carriedAlbum.genre]
                  : activeTrack?.sleeveColor
            }
            carriedRecordAccent={
              recordPlacingAnim
                ? recordPlacingAnim.record.labelAccent
                : activeTrack?.labelAccent ?? '#F3B25B'
            }
            placingRecordStage={
              recordPlacingAnim && recordPlacingAnim.phase !== 'walking'
                ? recordPlacingAnim.phase
                : 'none'
            }
          />
        </button>

        {/* 5b. True 2.5D Foreground Furniture Occlusion Layer (character's body passes genuinely behind counter & booth table) */}
        {scene.id === 'coffee-shop' && (
          <>
            {/* Front wooden coffee counter + colorful mugs + two cake plates */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[15]"
              style={{
                clipPath:
                  'polygon(0% 85.2%, 7.6% 79.6%, 8.2% 76.6%, 11.4% 74.5%, 13.6% 72.5%, 16.4% 72.5%, 20.0% 71.2%, 22.2% 71.0%, 22.5% 67.7%, 26.0% 67.7%, 26.4% 71.0%, 27.4% 71.0%, 27.6% 67.6%, 31.1% 67.6%, 31.6% 71.0%, 34.6% 71.2%, 34.6% 100%, 0% 100%)',
              }}
            >
              {sceneImageUrls.map((url) => {
                if (failedUrls[url]) return null;
                const isCurrent = url === activeImageUrl;
                return (
                  <img
                    key={`fg-counter-${url}`}
                    src={url}
                    alt=""
                    referrerPolicy="no-referrer"
                    className={`absolute inset-0 w-full h-full object-cover pixel-art transition-opacity duration-700 ease-in-out ${
                      isCurrent ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                );
              })}
            </div>

            {/* Foreground cedar booth bench & right vinyl turntable sideboard */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[15]"
              style={{
                clipPath:
                  'polygon(68.6% 80.5%, 71.5% 68.1%, 86.2% 68.1%, 86.0% 58.2%, 97.6% 61.5%, 100% 68.5%, 100% 100%, 69.5% 100%)',
              }}
            >
              {sceneImageUrls.map((url) => {
                if (failedUrls[url]) return null;
                const isCurrent = url === activeImageUrl;
                return (
                  <img
                    key={`fg-sideboard-${url}`}
                    src={url}
                    alt=""
                    referrerPolicy="no-referrer"
                    className={`absolute inset-0 w-full h-full object-cover pixel-art transition-opacity duration-700 ease-in-out ${
                      isCurrent ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                );
              })}
            </div>

            {/* Cedar booth table + patterned tablecloth + menu + glowing candle (active while sliding into & sitting in booth) */}
            {(inBoothDepth || activity === 'sitting-booth') && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[15]"
                style={{
                  clipPath:
                    'polygon(63.2% 63.6%, 74.6% 63.6%, 74.9% 58.8%, 76.4% 58.8%, 76.7% 63.6%, 86.8% 63.8%, 88.0% 85.0%, 66.2% 85.0%, 66.2% 72.8%, 64.5% 71.8%)',
                }}
              >
                {sceneImageUrls.map((url) => {
                  if (failedUrls[url]) return null;
                  const isCurrent = url === activeImageUrl;
                  return (
                    <img
                      key={`fg-table-${url}`}
                      src={url}
                      alt=""
                      referrerPolicy="no-referrer"
                      className={`absolute inset-0 w-full h-full object-cover pixel-art transition-opacity duration-700 ease-in-out ${
                        isCurrent ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Record Store nearest foreground vinyl crates & listening counter edges */}
        {scene.id === 'record-store' && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[15]"
              style={{
                clipPath:
                  'polygon(0% 56%, 27% 66%, 35% 77%, 27% 100%, 0% 100%)',
              }}
            >
              {sceneImageUrls.map((url) => {
                if (failedUrls[url]) return null;
                const isCurrent = url === activeImageUrl;
                return (
                  <img
                    key={`fg-rec-left-${url}`}
                    src={url}
                    alt=""
                    referrerPolicy="no-referrer"
                    className={`absolute inset-0 w-full h-full object-cover pixel-art transition-opacity duration-700 ease-in-out ${
                      isCurrent ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                );
              })}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[15]"
              style={{
                clipPath:
                  'polygon(73% 62%, 84% 43%, 100% 50%, 100% 100%, 73% 100%)',
              }}
            >
              {sceneImageUrls.map((url) => {
                if (failedUrls[url]) return null;
                const isCurrent = url === activeImageUrl;
                return (
                  <img
                    key={`fg-rec-right-${url}`}
                    src={url}
                    alt=""
                    referrerPolicy="no-referrer"
                    className={`absolute inset-0 w-full h-full object-cover pixel-art transition-opacity duration-700 ease-in-out ${
                      isCurrent ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                );
              })}
            </div>
          </>
        )}

        {/* 5b-ii. Standalone 16-Bit Record Player Sprite on top of the clean turntable base plate */}
        <RecordPlayerSprite
          locationId={scene.id}
          activeTrack={activeTrack}
          pendingRecord={recordPlacingAnim?.record ?? null}
          isPlaying={isPlaying}
          placementPhase={
            (recordPlacingAnim?.phase === 'holding'
              ? 'lifting'
              : recordPlacingAnim?.phase === 'lowering'
                ? 'dropping'
                : recordPlacingAnim?.phase === 'needle'
                  ? 'needle'
                  : 'idle') as TurntablePlacementPhase
          }
          timeOfDay={timeOfDay}
          zIndexClass={scene.id === 'hilltop' ? 'z-[9]' : 'z-[16]'}
        />

        {/* 5c. Evenly Spread Full-Area Warm Lamp Illumination Layer (sits at z-[17] ABOVE foreground furniture, character & record player sprite so all glow washes naturally OVER the turntable) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-[17] pointer-events-none transition-opacity duration-500"
          style={{
            opacity: lampGlowOpacity,
            mixBlendMode: 'screen',
            background:
              scene.id === 'record-store'
                ? 'radial-gradient(ellipse 92% 85% at 22% 20%, rgba(255, 198, 108, 0.22) 0%, rgba(246, 174, 84, 0.11) 42%, rgba(238, 156, 68, 0.04) 76%, transparent 100%), radial-gradient(ellipse 68% 74% at 88% 30%, rgba(255, 192, 102, 0.20) 0%, rgba(246, 170, 82, 0.11) 46%, rgba(236, 150, 64, 0.04) 80%, transparent 100%)'
                : scene.id === 'coffee-shop'
                  ? 'radial-gradient(ellipse 95% 90% at 48% 36%, rgba(255, 196, 106, 0.22) 0%, rgba(246, 174, 84, 0.12) 42%, rgba(238, 156, 68, 0.05) 75%, transparent 100%), radial-gradient(ellipse 65% 65% at 22% 34%, rgba(255, 198, 112, 0.12) 0%, transparent 72%), radial-gradient(ellipse 46% 52% at 74% 38%, rgba(255, 208, 122, 0.20) 0%, rgba(248, 176, 88, 0.10) 48%, transparent 86%)'
                  : scene.id === 'hilltop'
                    ? 'radial-gradient(ellipse 72% 72% at 82% 64%, rgba(255, 200, 106, 0.30) 0%, rgba(246, 178, 84, 0.15) 28%, rgba(238, 158, 70, 0.06) 58%, transparent 92%)'
                    : 'radial-gradient(ellipse 85% 75% at 34% 26%, rgba(255, 194, 102, 0.22) 0%, rgba(246, 170, 82, 0.11) 38%, rgba(236, 150, 68, 0.04) 72%, transparent 100%)',
          }}
        />

        {/* 5d. Dedicated Coffee Shop Foreground Sunbeam & Hanging Edison Glow (always at z-[17] ABOVE RecordPlayerSprite so golden window light washes naturally OVER the turntable) */}
        {scene.id === 'coffee-shop' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 z-[17] pointer-events-none transition-opacity duration-700"
            style={{
              mixBlendMode: 'screen',
              background:
                timeOfDay === 'midnight'
                  ? 'radial-gradient(ellipse 42% 48% at 75% 40%, rgba(255, 204, 118, 0.16) 0%, rgba(246, 172, 86, 0.07) 52%, transparent 88%)'
                  : 'linear-gradient(128deg, transparent 52%, rgba(255, 214, 134, 0.15) 62%, rgba(255, 204, 120, 0.08) 70%, transparent 79%), radial-gradient(ellipse 40% 46% at 75% 40%, rgba(255, 210, 126, 0.12) 0%, transparent 80%)',
            }}
          />
        )}

        {/* 5e. Dedicated Hilltop Midnight Full-Scene Moonlight Wash (sits at z-[17] ABOVE RecordPlayerSprite & meadow so the cool blue moonlight cohesively covers the ENTIRE record player and hillside) */}
        {scene.id === 'hilltop' && timeOfDay === 'midnight' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 z-[17] pointer-events-none transition-opacity duration-700"
            style={{
              mixBlendMode: 'screen',
              background:
                'radial-gradient(ellipse 96% 90% at 74% 22%, rgba(126, 172, 240, 0.15) 0%, rgba(100, 146, 222, 0.11) 48%, rgba(78, 122, 202, 0.08) 80%, rgba(62, 102, 180, 0.04) 100%)',
            }}
          />
        )}
      </div>

      {/* 6. Floating Top-Left Square 16-Bit Map · Time Cycle · Spotify Buttons */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed top-4 left-4 z-30 flex items-center gap-3"
      >
        <button
          type="button"
          data-active={mapOpen}
          onClick={onOpenMap}
          title={`World Map · Currently at ${scene.name}`}
          aria-label={`Open World Map (currently at ${scene.name})`}
          className="pixel-square-btn w-11 h-11 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
        >
          <PixelMapGlyph />
        </button>

        {/* Single Square Time-of-Day Cycle Button (Day -> Sunset -> Midnight) */}
        <button
          type="button"
          onClick={onCycleTimeOfDay}
          title={`${currentTimeLabel} — Click for ${nextTimeLabel}`}
          aria-label={`Time of day: ${currentTimeLabel}. Switch to ${nextTimeLabel}`}
          className="pixel-square-btn w-11 h-11 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
        >
          <PixelTimeGlyph timeOfDay={timeOfDay} />
        </button>

        <button
          type="button"
          onClick={onOpenSpotify}
          className="h-11 px-3 font-pixel text-[11px] font-bold tracking-wide uppercase whitespace-nowrap shrink-0 cursor-pointer transition-transform active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
          style={{
            backgroundColor: spotifyConnected ? '#6CC48E' : '#F3B25B',
            color: '#2A1308',
            border: '3px solid #36180A',
            boxShadow: spotifyConnected
              ? 'inset 0 2px 0 0 #9AE5B6, inset 0 -3px 0 0 #459666, 0 0 0 2px #7C3C18, 0 0 0 4px #36180A, 0 4px 0 2px rgba(18, 8, 4, 0.45)'
              : 'inset 0 2px 0 0 #FFD79A, inset 0 -3px 0 0 #C87F2D, 0 0 0 2px #7C3C18, 0 0 0 4px #36180A, 0 4px 0 2px rgba(18, 8, 4, 0.45)',
          }}
        >
          {spotifyConnected ? spotifyDisplayName || 'Spotify' : 'Spotify'}
        </button>
      </div>

      {/* 7. Floating Top-Right Square 16-Bit Glyph Controls (Character Portrait · Soundscape Dropdown · Volume Slider) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed top-4 right-4 z-30 flex items-center gap-3 select-none"
      >
        {/* Square Character Customization Button displaying live pixel glyph of the character */}
        <button
          type="button"
          onClick={onOpenCharacterStudio}
          title={`Customize ${character.name}`}
          aria-label={`Customize ${character.name}`}
          className="pixel-square-btn w-11 h-11 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
        >
          <PixelCharacterGlyph profile={character} />
        </button>

        {/* Square Soundscape Mixer Button + Anchored 16-Bit Options Dropdown */}
        <div className="relative">
          <button
            type="button"
            data-soundscape-trigger="true"
            data-active={soundscapeOpen}
            onClick={() => {
              setVolumeOpen(false);
              onToggleSoundscape();
            }}
            title="Soundscape settings"
            aria-label="Toggle soundscape settings"
            aria-expanded={soundscapeOpen}
            className="pixel-square-btn w-11 h-11 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
          >
            <PixelSlidersGlyph />
          </button>

          <SoundscapeDropdown
            open={soundscapeOpen}
            onClose={onCloseSoundscape}
            sceneName={scene.name}
            levels={ambientLevels}
            masterVolume={ambientMaster}
            muted={ambientMuted}
            onChangeChannel={onChangeAmbientChannel}
            onChangeMasterVolume={onChangeAmbientMaster}
            onToggleMute={onToggleAmbientMute}
            onResetSceneDefaults={onResetAmbient}
          />
        </div>

        {/* Square Music Volume Button with Pop-Down Vertical 16-Bit Slider */}
        <div ref={volumeWrapRef} className="relative">
          <button
            type="button"
            data-active={volumeOpen}
            onClick={() => {
              if (soundscapeOpen) onCloseSoundscape();
              setVolumeOpen((open) => !open);
            }}
            title={`Volume: ${Math.round(effectiveMusicVolume * 100)}%`}
            aria-label="Toggle volume slider"
            aria-expanded={volumeOpen}
            className="pixel-square-btn w-11 h-11 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
          >
            <PixelSpeakerGlyph muted={musicMuted || musicVolume === 0} />
          </button>

          {volumeOpen && (
            <div
              role="dialog"
              aria-label="Music volume slider"
              className="pixel-panel absolute top-[calc(100%+14px)] right-0 w-12 py-3 px-2 flex flex-col items-center gap-2.5"
            >
              <span className="font-pixel text-[9px] font-bold text-[#5C2A11] tabular-nums leading-none">
                {Math.round(effectiveMusicVolume * 100)}%
              </span>

              <PixelVerticalSlider
                value={effectiveMusicVolume}
                min={0}
                max={1}
                step={0.01}
                height={124}
                onChange={onChangeMusicVolume}
                ariaLabel="Music volume"
              />

              <button
                type="button"
                onClick={onToggleMusicMute}
                title={musicMuted || musicVolume === 0 ? 'Unmute music' : 'Mute music'}
                aria-label={musicMuted || musicVolume === 0 ? 'Unmute music' : 'Mute music'}
                className="w-7 h-7 flex items-center justify-center cursor-pointer hover:bg-[#FFF2E0] active:translate-y-0.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E89B4C]"
                style={{
                  backgroundColor: musicMuted || musicVolume === 0 ? '#F3B25B' : '#F6CFA2',
                  border: '2px solid #5C2A11',
                }}
              >
                <PixelSpeakerGlyph muted={musicMuted || musicVolume === 0} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Transient Cozy 16-Bit Feedback Toast above floating media player */}
      {sceneNotice && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 pixel-chip-btn font-pixel text-[11px] font-bold tracking-wide whitespace-nowrap">
          {sceneNotice}
        </div>
      )}
    </section>
  );
}
