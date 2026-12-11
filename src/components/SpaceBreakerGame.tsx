import { useCallback, useEffect, useRef, useState } from 'react';
import { masterAudioBus } from '../audio/masterAudioBus';

type GameState = 'TITLE_MENU' | 'READY' | 'PLAYING' | 'PAUSED' | 'WAVE_CLEAR' | 'GAME_OVER';
type PowerUpKind = 'WIDE' | 'MULTI' | 'SLOW' | 'SHIELD';

interface Star {
  x: number;
  y: number;
  speed: number;
  size: number;
  color: string;
  twinklePhase: number;
}

interface Brick {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  color: string;
  hiColor: string;
  shadeColor: string;
  points: number;
  flashTimer: number;
  kind: 'crystal' | 'asteroid' | 'satellite' | 'armor' | 'core';
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  trail: Array<{ x: number; y: number }>;
}

interface PowerUpCapsule {
  x: number;
  y: number;
  vy: number;
  w: number;
  h: number;
  kind: PowerUpKind;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface HudSnapshot {
  gameState: GameState;
  score: number;
  highScore: number;
  sector: number;
  sectorName: string;
  lives: number;
  combo: number;
  bricksRemaining: number;
  wideSec: number;
  slowSec: number;
  shieldActive: boolean;
}

interface SpaceBreakerGameProps {
  active: boolean;
}

const LOGICAL_W = 448;
const LOGICAL_H = 288;
const PADDLE_BASE_W = 68;
const PADDLE_WIDE_W = 104;
const PADDLE_H = 10;
const PADDLE_Y = LOGICAL_H - 24;
const BALL_RADIUS = 4;
const BASE_BALL_SPEED = 185;
const HI_SCORE_KEY = 'bitdepth_space_breaker_hi_v1';

interface SectorBlueprint {
  name: string;
  rows: string[];
}

const SECTOR_BLUEPRINTS: SectorBlueprint[] = [
  {
    name: 'ASTEROID BELT',
    rows: [
      '..AAAAAAA..',
      '.BCCCCCCCB.',
      'CDDDDDDDDDC',
      'CEEEEEEEEEE',
      '.FFFFFFFFF.',
    ],
  },
  {
    name: 'SATURN RING',
    rows: [
      '....GGG....',
      '..AABBBAA..',
      '.CCDGGGDCC.',
      'EEEDGGGDEEE',
      '.CCDBBBDCC.',
      '....AAA....',
    ],
  },
  {
    name: 'INVADER ARMADA',
    rows: [
      '..C.....C..',
      '...C...C...',
      '..GGGGGGG..',
      '.GG.GGG.GG.',
      'BBBBBBBBBBB',
      'B.BBBBBBB.B',
      'B.B.....B.B',
    ],
  },
  {
    name: 'WARP FORTRESS',
    rows: [
      'AA.GGGGG.AA',
      'AC.GAAAG.CA',
      'AD.GEEEG.DA',
      'AA.GAAAG.AA',
      '.BBBBBBBBB.',
      '..CCCCCCC..',
    ],
  },
];

// Legend for blueprint chars
const BRICK_PALETTE: Record<
  string,
  {
    hp: number;
    color: string;
    hiColor: string;
    shadeColor: string;
    points: number;
    kind: Brick['kind'];
  }
> = {
  A: {
    hp: 2,
    color: '#6E7FA8',
    hiColor: '#A9BBE6',
    shadeColor: '#3A466B',
    points: 120,
    kind: 'armor',
  },
  B: {
    hp: 2,
    color: '#D8973C',
    hiColor: '#FBE09B',
    shadeColor: '#8A571A',
    points: 100,
    kind: 'satellite',
  },
  C: {
    hp: 1,
    color: '#52B4E8',
    hiColor: '#A9ECFF',
    shadeColor: '#256794',
    points: 70,
    kind: 'crystal',
  },
  D: {
    hp: 1,
    color: '#916CE6',
    hiColor: '#CBB8FF',
    shadeColor: '#523494',
    points: 60,
    kind: 'crystal',
  },
  E: {
    hp: 1,
    color: '#E06C75',
    hiColor: '#FFADB5',
    shadeColor: '#8E353E',
    points: 50,
    kind: 'asteroid',
  },
  F: {
    hp: 1,
    color: '#4CC38A',
    hiColor: '#9AF2C4',
    shadeColor: '#23734E',
    points: 40,
    kind: 'crystal',
  },
  G: {
    hp: 3,
    color: '#F2C14E',
    hiColor: '#FFF0B8',
    shadeColor: '#9E6E15',
    points: 180,
    kind: 'core',
  },
};

const POWERUP_META: Record<
  PowerUpKind,
  { code: string; label: string; bg: string; hi: string; shade: string; text: string }
> = {
  WIDE: {
    code: 'W',
    label: 'WIDE BEAM',
    bg: '#4ECDF5',
    hi: '#B8F3FF',
    shade: '#1B6F94',
    text: '#071422',
  },
  MULTI: {
    code: 'M',
    label: 'MULTI-ORB',
    bg: '#F4C152',
    hi: '#FFF0B8',
    shade: '#9A6916',
    text: '#1C1104',
  },
  SLOW: {
    code: 'S',
    label: 'SLOW FIELD',
    bg: '#A583F7',
    hi: '#DFCEFF',
    shade: '#593CA1',
    text: '#120826',
  },
  SHIELD: {
    code: 'B',
    label: 'SHIELD WALL',
    bg: '#4FD191',
    hi: '#AEFAD3',
    shade: '#1D784B',
    text: '#051C11',
  },
};

function readStoredHighScore(): number {
  try {
    const raw = window.localStorage.getItem(HI_SCORE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredHighScore(score: number): void {
  try {
    window.localStorage.setItem(HI_SCORE_KEY, String(Math.floor(score)));
  } catch {
    // Ignore storage quota errors
  }
}

function createStarfield(): Star[] {
  const colors = ['#EEF4FF', '#9BB5F5', '#FCE39D', '#7FD8FF', '#C4A7FF'];
  const stars: Star[] = [];
  for (let i = 0; i < 64; i += 1) {
    const layer = i % 3;
    stars.push({
      x: Math.floor(((i * 73 + 19) % LOGICAL_W)),
      y: Math.floor(((i * 41 + 11) % LOGICAL_H)),
      speed: layer === 0 ? 6 : layer === 1 ? 13 : 22,
      size: layer === 2 ? 2 : 1,
      color: colors[i % colors.length],
      twinklePhase: (i * 0.7) % (Math.PI * 2),
    });
  }
  return stars;
}

function buildSectorBricks(sectorNumber: number): { name: string; bricks: Brick[] } {
  const blueprint = SECTOR_BLUEPRINTS[(sectorNumber - 1) % SECTOR_BLUEPRINTS.length];
  const loopTier = Math.floor((sectorNumber - 1) / SECTOR_BLUEPRINTS.length);
  const cols = blueprint.rows[0]?.length ?? 11;
  const marginX = 24;
  const gapX = 4;
  const gapY = 4;
  const totalGapX = gapX * (cols - 1);
  const brickW = Math.floor((LOGICAL_W - marginX * 2 - totalGapX) / cols);
  const brickH = 14;
  const startX = Math.floor((LOGICAL_W - (brickW * cols + totalGapX)) / 2);
  const startY = 30;

  const bricks: Brick[] = [];
  let nextId = 1;

  blueprint.rows.forEach((rowStr, rIdx) => {
    for (let cIdx = 0; cIdx < rowStr.length; cIdx += 1) {
      const ch = rowStr[cIdx];
      const spec = BRICK_PALETTE[ch];
      if (!spec) continue;
      const bonusHp = loopTier > 0 && spec.hp === 1 && (rIdx + cIdx) % 3 === 0 ? 1 : 0;
      const totalHp = Math.min(3, spec.hp + bonusHp);
      bricks.push({
        id: nextId++,
        x: startX + cIdx * (brickW + gapX),
        y: startY + rIdx * (brickH + gapY),
        w: brickW,
        h: brickH,
        hp: totalHp,
        maxHp: totalHp,
        color: spec.color,
        hiColor: spec.hiColor,
        shadeColor: spec.shadeColor,
        points: spec.points + loopTier * 30,
        flashTimer: 0,
        kind: spec.kind,
      });
    }
  });

  const displayName =
    loopTier > 0 ? `${blueprint.name} +${loopTier}` : blueprint.name;
  return { name: displayName, bricks };
}

class RetroArcadeSynth {
  public muted = false;

  private playTone(
    freq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0
  ): void {
    if (this.muted || typeof window === 'undefined') return;
    const ctx = masterAudioBus.ensureContext();
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);
    osc.connect(gain);
    gain.connect(masterAudioBus.getInputNode());
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  public paddleHit(): void {
    this.playTone(340, 520, 0.065, 'square', 0.055);
  }

  public wallHit(): void {
    this.playTone(210, 180, 0.04, 'triangle', 0.04);
  }

  public brickArmorHit(): void {
    this.playTone(280, 220, 0.06, 'sawtooth', 0.045);
  }

  public brickBreak(combo: number): void {
    const pitchBoost = Math.min(combo, 8) * 52;
    this.playTone(420 + pitchBoost, 660 + pitchBoost, 0.085, 'square', 0.055);
  }

  public powerUp(): void {
    this.playTone(523, 523, 0.06, 'square', 0.05, 0);
    this.playTone(659, 659, 0.06, 'square', 0.05, 0.055);
    this.playTone(784, 1046, 0.11, 'square', 0.055, 0.11);
  }

  public shieldBounce(): void {
    this.playTone(260, 620, 0.14, 'triangle', 0.065);
  }

  public loseLife(): void {
    this.playTone(320, 140, 0.18, 'sawtooth', 0.06, 0);
    this.playTone(190, 88, 0.24, 'sawtooth', 0.055, 0.14);
  }

  public waveClear(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.1, 'square', 0.055, idx * 0.075);
    });
  }

  public dispose(): void {
    // Shared masterAudioBus remains active for the rest of the application
  }
}

export function SpaceBreakerGame({ active }: SpaceBreakerGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const synthRef = useRef<RetroArcadeSynth | null>(null);
  const [sfxMuted, setSfxMuted] = useState(false);

  const initialHigh = readStoredHighScore();
  const [hud, setHud] = useState<HudSnapshot>({
    gameState: 'TITLE_MENU',
    score: 0,
    highScore: initialHigh,
    sector: 1,
    sectorName: SECTOR_BLUEPRINTS[0].name,
    lives: 3,
    combo: 0,
    bricksRemaining: 0,
    wideSec: 0,
    slowSec: 0,
    shieldActive: false,
  });

  // Mutable simulation state kept in ref for smooth 60fps loop without React re-renders per frame
  const simRef = useRef({
    gameState: 'TITLE_MENU' as GameState,
    score: 0,
    highScore: initialHigh,
    sector: 1,
    sectorName: SECTOR_BLUEPRINTS[0].name,
    lives: 3,
    combo: 0,
    paddleX: (LOGICAL_W - PADDLE_BASE_W) / 2,
    paddleW: PADDLE_BASE_W,
    keys: { left: false, right: false },
    pointerTargetX: null as number | null,
    bricks: buildSectorBricks(1).bricks,
    balls: [] as Ball[],
    powerUps: [] as PowerUpCapsule[],
    particles: [] as Particle[],
    popups: [] as FloatingPopup[],
    stars: createStarfield(),
    wideTimer: 0,
    slowTimer: 0,
    shieldActive: false,
    shakeTimer: 0,
    waveClearTimer: 0,
    elapsed: 0,
    lastHudSync: 0,
  });

  const syncHudNow = useCallback(() => {
    const s = simRef.current;
    setHud({
      gameState: s.gameState,
      score: s.score,
      highScore: s.highScore,
      sector: s.sector,
      sectorName: s.sectorName,
      lives: s.lives,
      combo: s.combo,
      bricksRemaining: s.bricks.length,
      wideSec: Math.ceil(s.wideTimer),
      slowSec: Math.ceil(s.slowTimer),
      shieldActive: s.shieldActive,
    });
  }, []);

  const spawnDockedBall = useCallback(() => {
    const s = simRef.current;
    s.balls = [
      {
        x: s.paddleX + s.paddleW / 2,
        y: PADDLE_Y - BALL_RADIUS - 2,
        vx: 0,
        vy: 0,
        r: BALL_RADIUS,
        trail: [],
      },
    ];
  }, []);

  const launchDockedBall = useCallback(() => {
    const s = simRef.current;
    if (s.gameState !== 'READY') return;
    const speed =
      (BASE_BALL_SPEED + Math.min(60, (s.sector - 1) * 14)) *
      (s.slowTimer > 0 ? 0.75 : 1);
    const angle = -Math.PI / 2 + (Math.random() * 0.56 - 0.28);
    if (s.balls.length === 0) {
      spawnDockedBall();
    }
    const ball = s.balls[0];
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    s.gameState = 'PLAYING';
    synthRef.current?.paddleHit();
    syncHudNow();
  }, [spawnDockedBall, syncHudNow]);

  const loadSector = useCallback(
    (sectorNumber: number, nextState: GameState) => {
      const s = simRef.current;
      const built = buildSectorBricks(sectorNumber);
      s.sector = sectorNumber;
      s.sectorName = built.name;
      s.bricks = built.bricks;
      s.powerUps = [];
      s.particles = [];
      s.popups = [];
      s.combo = 0;
      s.paddleW = PADDLE_BASE_W;
      s.paddleX = (LOGICAL_W - s.paddleW) / 2;
      s.wideTimer = 0;
      s.slowTimer = 0;
      s.pointerTargetX = null;
      s.gameState = nextState;
      spawnDockedBall();
      syncHudNow();
    },
    [spawnDockedBall, syncHudNow]
  );

  const startNewGame = useCallback(() => {
    const s = simRef.current;
    s.score = 0;
    s.lives = 3;
    s.shieldActive = false;
    loadSector(1, 'READY');
    synthRef.current?.powerUp();
  }, [loadSector]);

  const togglePause = useCallback(() => {
    const s = simRef.current;
    if (s.gameState === 'PLAYING') {
      s.gameState = 'PAUSED';
      syncHudNow();
    } else if (s.gameState === 'PAUSED') {
      s.gameState = 'PLAYING';
      syncHudNow();
    }
  }, [syncHudNow]);

  const handleToggleSfx = useCallback(() => {
    setSfxMuted((prev) => {
      const next = !prev;
      if (synthRef.current) {
        synthRef.current.muted = next;
      }
      return next;
    });
  }, []);

  // Initialize & dispose Web Audio synth
  useEffect(() => {
    const synth = new RetroArcadeSynth();
    synth.muted = sfxMuted;
    synthRef.current = synth;
    return () => {
      synth.dispose();
      synthRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (synthRef.current) {
      synthRef.current.muted = sfxMuted;
    }
  }, [sfxMuted]);

  // Auto-pause if user switches back to NASA APOD tab while playing
  useEffect(() => {
    if (!active && simRef.current.gameState === 'PLAYING') {
      simRef.current.gameState = 'PAUSED';
      syncHudNow();
    }
  }, [active, syncHudNow]);

  // Keyboard controls when Space Breaker tab is active
  useEffect(() => {
    if (!active) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const s = simRef.current;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        s.keys.left = true;
        s.pointerTargetX = null;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        s.keys.right = true;
        s.pointerTargetX = null;
      } else if (e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        if (s.gameState === 'TITLE_MENU' || s.gameState === 'GAME_OVER') {
          startNewGame();
        } else if (s.gameState === 'READY') {
          launchDockedBall();
        } else if (s.gameState === 'PLAYING' || s.gameState === 'PAUSED') {
          togglePause();
        }
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        togglePause();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        startNewGame();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const s = simRef.current;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        s.keys.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        s.keys.right = false;
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp);
      simRef.current.keys.left = false;
      simRef.current.keys.right = false;
    };
  }, [active, launchDockedBall, startNewGame, togglePause]);

  // Pointer & touch movement directly on the pixel canvas
  const updatePointerFromClientX = useCallback((clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const normalizedX = ((clientX - rect.left) / rect.width) * LOGICAL_W;
    simRef.current.pointerTargetX = normalizedX;
  }, []);

  const handleCanvasPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      updatePointerFromClientX(e.clientX);
    },
    [updatePointerFromClientX]
  );

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      updatePointerFromClientX(e.clientX);
      const s = simRef.current;
      if (s.gameState === 'TITLE_MENU' || s.gameState === 'GAME_OVER') {
        startNewGame();
      } else if (s.gameState === 'READY') {
        launchDockedBall();
      } else if (s.gameState === 'PAUSED') {
        togglePause();
      }
    },
    [launchDockedBall, startNewGame, togglePause, updatePointerFromClientX]
  );

  // Main requestAnimationFrame physics + 16-bit pixel-art canvas renderer
  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const addParticles = (x: number, y: number, color: string, count: number) => {
      const s = simRef.current;
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 35 + Math.random() * 115;
        s.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.32 + Math.random() * 0.25,
          maxLife: 0.55,
          size: Math.random() > 0.45 ? 2 : 3,
          color,
        });
      }
    };

    const addPopup = (x: number, y: number, text: string, color: string) => {
      simRef.current.popups.push({
        x,
        y,
        text,
        color,
        life: 0.78,
        maxLife: 0.78,
      });
    };

    const awardPoints = (pts: number, x: number, y: number, labelColor = '#FCE39D') => {
      const s = simRef.current;
      s.score += pts;
      if (s.score > s.highScore) {
        s.highScore = s.score;
        writeStoredHighScore(s.highScore);
      }
      addPopup(x, y, `+${pts}`, labelColor);
    };

    const maybeDropPowerUp = (x: number, y: number) => {
      const s = simRef.current;
      if (s.powerUps.length >= 3) return;
      if (Math.random() > 0.22) return;
      const roll = Math.random();
      const kind: PowerUpKind =
        roll < 0.32 ? 'WIDE' : roll < 0.62 ? 'MULTI' : roll < 0.84 ? 'SLOW' : 'SHIELD';
      s.powerUps.push({
        x: x - 11,
        y,
        vy: 74,
        w: 22,
        h: 10,
        kind,
      });
    };

    const applyPowerUp = (kind: PowerUpKind, x: number, y: number) => {
      const s = simRef.current;
      synthRef.current?.powerUp();
      const meta = POWERUP_META[kind];
      addPopup(x, y - 8, meta.label, meta.hi);

      if (kind === 'WIDE') {
        s.wideTimer = 14;
        const center = s.paddleX + s.paddleW / 2;
        s.paddleW = PADDLE_WIDE_W;
        s.paddleX = Math.max(8, Math.min(LOGICAL_W - s.paddleW - 8, center - s.paddleW / 2));
      } else if (kind === 'SLOW') {
        s.slowTimer = 12;
        s.balls.forEach((b) => {
          b.vx *= 0.82;
          b.vy *= 0.82;
        });
      } else if (kind === 'SHIELD') {
        s.shieldActive = true;
      } else if (kind === 'MULTI') {
        const source = s.balls[0];
        if (source && s.balls.length < 6) {
          const baseSpeed = Math.hypot(source.vx, source.vy) || BASE_BALL_SPEED;
          const baseAngle = Math.atan2(source.vy || -baseSpeed, source.vx || 40);
          [-0.36, 0.36].forEach((offset) => {
            if (s.balls.length >= 6) return;
            const ang = baseAngle + offset;
            s.balls.push({
              x: source.x,
              y: source.y,
              vx: Math.cos(ang) * baseSpeed,
              vy: Math.sin(ang) * baseSpeed,
              r: BALL_RADIUS,
              trail: [],
            });
          });
        }
      }
      syncHudNow();
    };

    const stepSimulation = (dt: number) => {
      const s = simRef.current;
      s.elapsed += dt;

      // Always drift background stars gently
      for (const star of s.stars) {
        star.y += star.speed * dt;
        if (star.y >= LOGICAL_H) {
          star.y = -2;
          star.x = (star.x + 37) % LOGICAL_W;
        }
      }

      if (s.shakeTimer > 0) {
        s.shakeTimer = Math.max(0, s.shakeTimer - dt);
      }

      // Update particles & popups even during wave clear
      for (let i = s.particles.length - 1; i >= 0; i -= 1) {
        const p = s.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 90 * dt;
        p.life -= dt;
        if (p.life <= 0) s.particles.splice(i, 1);
      }
      for (let i = s.popups.length - 1; i >= 0; i -= 1) {
        const pop = s.popups[i];
        pop.y -= 24 * dt;
        pop.life -= dt;
        if (pop.life <= 0) s.popups.splice(i, 1);
      }

      if (s.gameState === 'WAVE_CLEAR') {
        s.waveClearTimer -= dt;
        if (s.waveClearTimer <= 0) {
          loadSector(s.sector + 1, 'READY');
        }
        return;
      }

      if (s.gameState !== 'PLAYING' && s.gameState !== 'READY') {
        return;
      }

      // Power-up countdown timers
      if (s.wideTimer > 0) {
        s.wideTimer = Math.max(0, s.wideTimer - dt);
        if (s.wideTimer === 0 && s.paddleW !== PADDLE_BASE_W) {
          const center = s.paddleX + s.paddleW / 2;
          s.paddleW = PADDLE_BASE_W;
          s.paddleX = Math.max(8, Math.min(LOGICAL_W - s.paddleW - 8, center - s.paddleW / 2));
        }
      }
      if (s.slowTimer > 0) {
        s.slowTimer = Math.max(0, s.slowTimer - dt);
      }

      // Paddle movement (keyboard or pointer)
      const paddleSpeed = 290;
      if (s.keys.left && !s.keys.right) {
        s.paddleX -= paddleSpeed * dt;
      } else if (s.keys.right && !s.keys.left) {
        s.paddleX += paddleSpeed * dt;
      } else if (s.pointerTargetX !== null) {
        const desiredX = s.pointerTargetX - s.paddleW / 2;
        const diff = desiredX - s.paddleX;
        s.paddleX += diff * Math.min(1, dt * 24);
      }
      s.paddleX = Math.max(8, Math.min(LOGICAL_W - s.paddleW - 8, s.paddleX));

      // Keep docked ball riding on starship nose during READY state
      if (s.gameState === 'READY') {
        if (s.balls[0]) {
          s.balls[0].x = s.paddleX + s.paddleW / 2;
          s.balls[0].y = PADDLE_Y - BALL_RADIUS - 2;
          s.balls[0].trail = [];
        }
        return;
      }

      // Brick hit flash decay
      for (const brick of s.bricks) {
        if (brick.flashTimer > 0) {
          brick.flashTimer = Math.max(0, brick.flashTimer - dt);
        }
      }

      // Update falling power-up capsules
      for (let i = s.powerUps.length - 1; i >= 0; i -= 1) {
        const cap = s.powerUps[i];
        cap.y += cap.vy * dt;
        const hitsPaddle =
          cap.x + cap.w >= s.paddleX &&
          cap.x <= s.paddleX + s.paddleW &&
          cap.y + cap.h >= PADDLE_Y &&
          cap.y <= PADDLE_Y + PADDLE_H;
        if (hitsPaddle) {
          applyPowerUp(cap.kind, cap.x + cap.w / 2, PADDLE_Y);
          s.powerUps.splice(i, 1);
        } else if (cap.y > LOGICAL_H + 12) {
          s.powerUps.splice(i, 1);
        }
      }

      // Update plasma orbs
      const targetSpeed =
        (BASE_BALL_SPEED + Math.min(68, (s.sector - 1) * 14)) *
        (s.slowTimer > 0 ? 0.76 : 1);

      for (let bIdx = s.balls.length - 1; bIdx >= 0; bIdx -= 1) {
        const ball = s.balls[bIdx];
        ball.trail.unshift({ x: ball.x, y: ball.y });
        if (ball.trail.length > 6) ball.trail.pop();

        // Gently normalize orb speed toward targetSpeed
        const curSpeed = Math.hypot(ball.vx, ball.vy) || targetSpeed;
        const blendedSpeed = curSpeed + (targetSpeed - curSpeed) * Math.min(1, dt * 3);
        ball.vx = (ball.vx / curSpeed) * blendedSpeed;
        ball.vy = (ball.vy / curSpeed) * blendedSpeed;

        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        // Arena wall collisions
        if (ball.x - ball.r < 6) {
          ball.x = 6 + ball.r;
          ball.vx = Math.abs(ball.vx);
          synthRef.current?.wallHit();
        } else if (ball.x + ball.r > LOGICAL_W - 6) {
          ball.x = LOGICAL_W - 6 - ball.r;
          ball.vx = -Math.abs(ball.vx);
          synthRef.current?.wallHit();
        }
        if (ball.y - ball.r < 6) {
          ball.y = 6 + ball.r;
          ball.vy = Math.abs(ball.vy);
          synthRef.current?.wallHit();
        }

        // Paddle collision
        if (
          ball.vy > 0 &&
          ball.y + ball.r >= PADDLE_Y &&
          ball.y - ball.r <= PADDLE_Y + PADDLE_H &&
          ball.x + ball.r >= s.paddleX - 2 &&
          ball.x - ball.r <= s.paddleX + s.paddleW + 2
        ) {
          const hitOffset = (ball.x - (s.paddleX + s.paddleW / 2)) / (s.paddleW / 2);
          const clamped = Math.max(-0.92, Math.min(0.92, hitOffset));
          const bounceAngle = -Math.PI / 2 + clamped * 1.08;
          ball.vx = Math.cos(bounceAngle) * blendedSpeed;
          ball.vy = Math.sin(bounceAngle) * blendedSpeed;
          ball.y = PADDLE_Y - ball.r - 0.5;
          s.combo = 0;
          addParticles(ball.x, PADDLE_Y, '#6CE5FF', 5);
          synthRef.current?.paddleHit();
        }

        // Bottom shield barrier or ship loss
        if (ball.y + ball.r >= LOGICAL_H - 5) {
          if (s.shieldActive) {
            s.shieldActive = false;
            ball.y = LOGICAL_H - 6 - ball.r;
            ball.vy = -Math.abs(ball.vy);
            addParticles(ball.x, LOGICAL_H - 6, '#4FD191', 12);
            addPopup(ball.x, LOGICAL_H - 22, 'SHIELD SAVED!', '#AEFAD3');
            synthRef.current?.shieldBounce();
            syncHudNow();
          } else if (ball.y - ball.r > LOGICAL_H + 6) {
            s.balls.splice(bIdx, 1);
            continue;
          }
        }

        // Brick collisions
        for (let k = s.bricks.length - 1; k >= 0; k -= 1) {
          const brick = s.bricks[k];
          const closestX = Math.max(brick.x, Math.min(ball.x, brick.x + brick.w));
          const closestY = Math.max(brick.y, Math.min(ball.y, brick.y + brick.h));
          const dx = ball.x - closestX;
          const dy = ball.y - closestY;
          if (dx * dx + dy * dy <= ball.r * ball.r) {
            // Determine reflection axis
            const overlapLeft = ball.x + ball.r - brick.x;
            const overlapRight = brick.x + brick.w - (ball.x - ball.r);
            const overlapTop = ball.y + ball.r - brick.y;
            const overlapBottom = brick.y + brick.h - (ball.y - ball.r);
            const minOverlapX = Math.min(overlapLeft, overlapRight);
            const minOverlapY = Math.min(overlapTop, overlapBottom);

            if (minOverlapX < minOverlapY) {
              ball.vx = -ball.vx;
            } else {
              ball.vy = -ball.vy;
            }

            // Prevent ultra-shallow near-horizontal infinite loops
            if (Math.abs(ball.vy) < 42) {
              ball.vy = ball.vy >= 0 ? 48 : -48;
            }

            brick.hp -= 1;
            brick.flashTimer = 0.12;

            if (brick.hp <= 0) {
              s.combo = Math.min(5, s.combo + 1);
              const earned = brick.points * s.combo;
              const cx = brick.x + brick.w / 2;
              const cy = brick.y + brick.h / 2;
              awardPoints(earned, cx, cy, s.combo >= 3 ? '#6CE5FF' : '#FCE39D');
              addParticles(cx, cy, brick.hiColor, 10);
              addParticles(cx, cy, brick.color, 6);
              if (brick.maxHp >= 2) {
                s.shakeTimer = 0.1;
              }
              maybeDropPowerUp(cx, cy);
              s.bricks.splice(k, 1);
              synthRef.current?.brickBreak(s.combo);
            } else {
              addParticles(closestX, closestY, '#FFFFFF', 4);
              synthRef.current?.brickArmorHit();
            }
            break;
          }
        }
      }

      // All balls lost -> lose a life
      if (s.balls.length === 0) {
        s.lives -= 1;
        s.combo = 0;
        s.shakeTimer = 0.22;
        synthRef.current?.loseLife();
        if (s.lives <= 0) {
          s.gameState = 'GAME_OVER';
          syncHudNow();
        } else {
          s.paddleW = PADDLE_BASE_W;
          s.wideTimer = 0;
          s.slowTimer = 0;
          s.gameState = 'READY';
          spawnDockedBall();
          syncHudNow();
        }
        return;
      }

      // All bricks destroyed -> Wave Clear!
      if (s.bricks.length === 0) {
        const waveBonus = 500 * s.sector;
        awardPoints(waveBonus, LOGICAL_W / 2, LOGICAL_H / 2 - 12, '#AEFAD3');
        s.gameState = 'WAVE_CLEAR';
        s.waveClearTimer = 1.85;
        synthRef.current?.waveClear();
        syncHudNow();
        return;
      }

      // Periodic lightweight HUD sync (~6Hz) for score/timers without React jank
      if (s.elapsed - s.lastHudSync >= 0.16) {
        s.lastHudSync = s.elapsed;
        syncHudNow();
      }
    };

    const drawPixelFrame = () => {
      const s = simRef.current;
      ctx.save();
      ctx.imageSmoothingEnabled = false;

      if (s.shakeTimer > 0) {
        const sx = Math.round((Math.random() - 0.5) * 4);
        const sy = Math.round((Math.random() - 0.5) * 4);
        ctx.translate(sx, sy);
      }

      // 1. Deep-space pixel sky backdrop
      ctx.fillStyle = '#060917';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Subtle stepped pixel nebula bands
      ctx.fillStyle = '#0B1230';
      ctx.fillRect(0, 32, LOGICAL_W, 84);
      ctx.fillStyle = '#11183D';
      ctx.fillRect(28, 56, 176, 36);
      ctx.fillRect(244, 132, 168, 42);
      ctx.fillStyle = '#191842';
      ctx.fillRect(140, 88, 152, 24);

      // Distant ringed pixel planet in upper-right background
      const px = 376;
      const py = 58;
      ctx.fillStyle = '#253369';
      ctx.fillRect(px - 10, py - 10, 20, 20);
      ctx.fillStyle = '#374B8F';
      ctx.fillRect(px - 8, py - 8, 12, 12);
      ctx.fillStyle = '#6C84C9';
      ctx.fillRect(px - 18, py - 1, 36, 3);
      ctx.fillStyle = '#374B8F';
      ctx.fillRect(px - 14, py + 2, 28, 2);

      // 2. Twinkling parallax starfield
      for (const star of s.stars) {
        const twinkle = Math.sin(s.elapsed * 3.4 + star.twinklePhase);
        ctx.globalAlpha = twinkle > 0.45 ? 1 : twinkle > -0.2 ? 0.65 : 0.35;
        ctx.fillStyle = star.color;
        ctx.fillRect(Math.round(star.x), Math.round(star.y), star.size, star.size);
      }
      ctx.globalAlpha = 1;

      // Crisp 16-bit arena border walls
      ctx.fillStyle = '#1F2C59';
      ctx.fillRect(0, 0, LOGICAL_W, 5);
      ctx.fillRect(0, 0, 5, LOGICAL_H);
      ctx.fillRect(LOGICAL_W - 5, 0, 5, LOGICAL_H);
      ctx.fillStyle = '#4B63AB';
      ctx.fillRect(5, 5, LOGICAL_W - 10, 1);
      ctx.fillRect(5, 5, 1, LOGICAL_H - 5);
      ctx.fillRect(LOGICAL_W - 6, 5, 1, LOGICAL_H - 5);

      // Optional bottom energy shield barrier
      if (s.shieldActive) {
        const pulse = Math.sin(s.elapsed * 10) > 0;
        ctx.fillStyle = pulse ? '#4FD191' : '#2C9E68';
        ctx.fillRect(6, LOGICAL_H - 5, LOGICAL_W - 12, 3);
        ctx.fillStyle = '#C9FFE3';
        ctx.fillRect(6, LOGICAL_H - 4, LOGICAL_W - 12, 1);
      }

      // 3. Space Bricks (pixel beveled with rivets & damage cracks)
      for (const brick of s.bricks) {
        const bx = Math.round(brick.x);
        const by = Math.round(brick.y);
        const flash = brick.flashTimer > 0;

        // Outer dark pixel outline
        ctx.fillStyle = '#050814';
        ctx.fillRect(bx - 1, by - 1, brick.w + 2, brick.h + 2);

        // Main brick body
        ctx.fillStyle = flash ? '#FFFFFF' : brick.color;
        ctx.fillRect(bx, by, brick.w, brick.h);

        if (!flash) {
          // Top & left pixel highlight
          ctx.fillStyle = brick.hiColor;
          ctx.fillRect(bx, by, brick.w, 2);
          ctx.fillRect(bx, by, 2, brick.h);

          // Bottom & right pixel shade
          ctx.fillStyle = brick.shadeColor;
          ctx.fillRect(bx, by + brick.h - 2, brick.w, 2);
          ctx.fillRect(bx + brick.w - 2, by, 2, brick.h);

          // Armor / core rivets
          if (brick.kind === 'armor' || brick.kind === 'core' || brick.kind === 'satellite') {
            ctx.fillStyle = '#0A1024';
            ctx.fillRect(bx + 3, by + 3, 2, 2);
            ctx.fillRect(bx + brick.w - 5, by + 3, 2, 2);
          }

          // Center crystal gleam
          if (brick.kind === 'core') {
            ctx.fillStyle = '#FFF9DB';
            ctx.fillRect(bx + Math.floor(brick.w / 2) - 2, by + 5, 4, 4);
          }

          // Visible pixel cracks when damaged
          if (brick.hp < brick.maxHp) {
            ctx.fillStyle = '#080C1C';
            const cx = bx + Math.floor(brick.w / 2);
            ctx.fillRect(cx - 2, by + 2, 2, 3);
            ctx.fillRect(cx, by + 5, 2, 3);
            ctx.fillRect(cx - 1, by + 8, 2, 3);
            if (brick.maxHp - brick.hp >= 2) {
              ctx.fillRect(cx + 3, by + 3, 2, 4);
              ctx.fillRect(cx - 5, by + 6, 3, 2);
            }
          }
        }
      }

      // 4. Falling Power-Up Capsules
      for (const cap of s.powerUps) {
        const meta = POWERUP_META[cap.kind];
        const cx = Math.round(cap.x);
        const cy = Math.round(cap.y);
        ctx.fillStyle = '#050814';
        ctx.fillRect(cx - 1, cy - 1, cap.w + 2, cap.h + 2);
        ctx.fillStyle = meta.bg;
        ctx.fillRect(cx, cy, cap.w, cap.h);
        ctx.fillStyle = meta.hi;
        ctx.fillRect(cx, cy, cap.w, 2);
        ctx.fillStyle = meta.shade;
        ctx.fillRect(cx, cy + cap.h - 2, cap.w, 2);
        ctx.fillStyle = meta.text;
        ctx.font = 'bold 8px Silkscreen, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.code, cx + cap.w / 2, cy + cap.h / 2 + 0.5);
      }

      // 5. Pixel Starship Paddle
      const padX = Math.round(s.paddleX);
      const padY = PADDLE_Y;
      const padW = Math.round(s.paddleW);
      const wideActive = s.wideTimer > 0;

      // Twin animated pixel thruster flames underneath paddle
      const flameH = Math.sin(s.elapsed * 32) > 0 ? 5 : 3;
      const leftThruster = padX + 10;
      const rightThruster = padX + padW - 14;
      ctx.fillStyle = '#E87335';
      ctx.fillRect(leftThruster, padY + PADDLE_H, 4, flameH);
      ctx.fillRect(rightThruster, padY + PADDLE_H, 4, flameH);
      ctx.fillStyle = '#FFE07A';
      ctx.fillRect(leftThruster + 1, padY + PADDLE_H, 2, Math.max(2, flameH - 2));
      ctx.fillRect(rightThruster + 1, padY + PADDLE_H, 2, Math.max(2, flameH - 2));

      // Paddle dark outline
      ctx.fillStyle = '#04060F';
      ctx.fillRect(padX - 1, padY - 1, padW + 2, PADDLE_H + 2);

      // Metallic hull body
      ctx.fillStyle = '#5367A3';
      ctx.fillRect(padX, padY, padW, PADDLE_H);
      ctx.fillStyle = '#97B0F0';
      ctx.fillRect(padX + 2, padY + 2, padW - 4, 3);
      ctx.fillStyle = '#2A3661';
      ctx.fillRect(padX, padY + PADDLE_H - 3, padW, 3);

      // Brass wingtips
      ctx.fillStyle = '#E8B254';
      ctx.fillRect(padX, padY, 7, PADDLE_H);
      ctx.fillRect(padX + padW - 7, padY, 7, PADDLE_H);
      ctx.fillStyle = '#FCE09B';
      ctx.fillRect(padX + 1, padY + 1, 4, 2);
      ctx.fillRect(padX + padW - 5, padY + 1, 4, 2);

      // Glowing top deflector bar
      ctx.fillStyle = wideActive ? '#6CE5FF' : '#96ECFF';
      ctx.fillRect(padX + 8, padY, padW - 16, 2);

      // 6. Plasma Comet Orbs + Trails
      for (const ball of s.balls) {
        // Tapered pixel trail
        for (let t = ball.trail.length - 1; t >= 0; t -= 1) {
          const pt = ball.trail[t];
          const alpha = (1 - (t + 1) / (ball.trail.length + 1)) * 0.55;
          const sz = Math.max(2, Math.round(ball.r * 1.4 - t * 0.7));
          ctx.globalAlpha = alpha;
          ctx.fillStyle = s.slowTimer > 0 ? '#B79AFF' : '#58D7FF';
          ctx.fillRect(Math.round(pt.x - sz / 2), Math.round(pt.y - sz / 2), sz, sz);
        }
        ctx.globalAlpha = 1;

        const bx = Math.round(ball.x);
        const by = Math.round(ball.y);
        // Pixel orb halo + bright core
        ctx.fillStyle = s.slowTimer > 0 ? '#A583F7' : '#4ECDF5';
        ctx.fillRect(bx - 4, by - 3, 8, 6);
        ctx.fillRect(bx - 3, by - 4, 6, 8);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(bx - 2, by - 2, 4, 4);
      }

      // 7. Pixel Debris Particles
      for (const p of s.particles) {
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      ctx.globalAlpha = 1;

      // 8. Floating Pixel Score Popups
      ctx.font = 'bold 8px Silkscreen, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const pop of s.popups) {
        ctx.globalAlpha = Math.max(0, Math.min(1, pop.life / pop.maxLife));
        ctx.fillStyle = '#050814';
        ctx.fillText(pop.text, Math.round(pop.x) + 1, Math.round(pop.y) + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y));
      }
      ctx.globalAlpha = 1;

      // Subtle launch prompt directly above paddle during READY state
      if (s.gameState === 'READY') {
        const blink = Math.sin(s.elapsed * 6) > -0.25;
        if (blink) {
          ctx.font = 'bold 9px Silkscreen, monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#050814';
          ctx.fillText('CLICK OR PRESS SPACE TO LAUNCH', LOGICAL_W / 2 + 1, PADDLE_Y - 27);
          ctx.fillStyle = '#FCE39D';
          ctx.fillText('CLICK OR PRESS SPACE TO LAUNCH', LOGICAL_W / 2, PADDLE_Y - 28);
        }
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      stepSimulation(dt);
      drawPixelFrame();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [active, loadSector, spawnDockedBall, syncHudNow]);

  return (
    <div className="space-y-3">
      {/* Compact 16-Bit Arcade Telemetry HUD Bar (Unobtrusive, Never Overlays Playfield) */}
      <div className="pixel-space-card px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-pixel tabular-nums">
          <div className="flex items-center gap-1.5">
            <span className="text-[#8CA0D6]">SCORE</span>
            <span className="text-[#FCE39D]">{String(hud.score).padStart(6, '0')}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[#8CA0D6]">BEST</span>
            <span className="text-[#6CE5FF]">{String(hud.highScore).padStart(6, '0')}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[#8CA0D6]">SECTOR</span>
            <span className="text-[#EEF4FF]">
              {hud.sector} · {hud.sectorName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Lives (Pixel Hearts + Numeric Count) */}
          <div
            className="flex items-center gap-1 pr-1"
            aria-label={`${hud.lives} ships remaining`}
          >
            {Array.from({ length: 3 }).map((_, idx) => (
              <svg
                key={idx}
                viewBox="0 0 9 8"
                className="w-3.5 h-3.5 pixel-art"
                shapeRendering="crispEdges"
                aria-hidden="true"
              >
                <path
                  d="M1 1h2v1h1v1h1V2h1V1h2v3H7v1H6v1H5v1H4V6H3V5H2V4H1V1z"
                  fill={idx < hud.lives ? '#FF6B7A' : '#25315A'}
                />
                {idx < hud.lives && <rect x="2" y="2" width="1" height="1" fill="#FFD0D6" />}
              </svg>
            ))}
            <span className="text-[10px] font-pixel text-[#B6C5ED] tabular-nums ml-0.5">
              ×{hud.lives}
            </span>
          </div>

          <button
            type="button"
            onClick={handleToggleSfx}
            aria-label={sfxMuted ? 'Unmute arcade sound effects' : 'Mute arcade sound effects'}
            className="pixel-space-btn px-2 py-1 text-[10px] font-pixel whitespace-nowrap cursor-pointer"
          >
            {sfxMuted ? 'SFX OFF' : 'SFX ON'}
          </button>

          {(hud.gameState === 'PLAYING' || hud.gameState === 'PAUSED') && (
            <button
              type="button"
              onClick={togglePause}
              className="pixel-space-btn px-2 py-1 text-[10px] font-pixel whitespace-nowrap cursor-pointer"
            >
              {hud.gameState === 'PAUSED' ? 'RESUME' : 'PAUSE'}
            </button>
          )}

          {hud.gameState !== 'TITLE_MENU' && (
            <button
              type="button"
              onClick={startNewGame}
              className="pixel-space-btn px-2 py-1 text-[10px] font-pixel whitespace-nowrap cursor-pointer"
            >
              RESET
            </button>
          )}
        </div>
      </div>

      {/* 16-Bit Pixel Playfield Viewport */}
      <div className="relative w-full aspect-[14/9] pixel-space-viewport overflow-hidden select-none">
        <canvas
          ref={canvasRef}
          width={LOGICAL_W}
          height={LOGICAL_H}
          onPointerMove={handleCanvasPointerMove}
          onPointerDown={handleCanvasPointerDown}
          className="w-full h-full block pixel-art touch-none cursor-crosshair"
        />

        {/* State Overlay: Title Menu */}
        {hud.gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-[#060916]/78 flex flex-col items-center justify-center p-5 text-center">
            <p className="text-[10px] font-pixel tracking-widest uppercase text-[#6CE5FF] mb-1">
              OBSERVATORY ARCADE MODULE
            </p>
            <h3 className="text-xl sm:text-2xl font-pixel text-[#FCE39D] tracking-wide mb-2">
              SPACE BREAKER
            </h3>
            <p className="text-xs sm:text-sm text-[#C8D4F4] max-w-md leading-relaxed mb-4">
              Deflect the plasma comet with your starship to clear asteroid belts, alien armadas,
              and warp fortresses. Catch falling power cores for Wide Beam, Multi-Orb, Slow Field,
              and Shield Wall.
            </p>
            <button
              type="button"
              onClick={startNewGame}
              className="pixel-space-btn-gold px-5 py-2 text-xs font-pixel tracking-wider uppercase cursor-pointer"
            >
              START MISSION
            </button>
            <p className="text-[11px] text-[#8CA0D6] mt-3">
              Move with Mouse, Touch, or A / D / Arrows · Space to Launch
            </p>
          </div>
        )}

        {/* State Overlay: Paused */}
        {hud.gameState === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#060916]/74 flex flex-col items-center justify-center p-5 text-center gap-3">
            <h3 className="text-lg font-pixel text-[#FCE39D] tracking-wider">MISSION PAUSED</h3>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={togglePause}
                className="pixel-space-btn-gold px-4 py-1.5 text-xs font-pixel cursor-pointer"
              >
                RESUME
              </button>
              <button
                type="button"
                onClick={startNewGame}
                className="pixel-space-btn px-4 py-1.5 text-xs font-pixel cursor-pointer"
              >
                RESTART
              </button>
            </div>
          </div>
        )}

        {/* State Overlay: Sector Cleared */}
        {hud.gameState === 'WAVE_CLEAR' && (
          <div className="absolute inset-0 bg-[#060916]/62 flex flex-col items-center justify-center p-5 text-center pointer-events-none">
            <p className="text-[10px] font-pixel uppercase tracking-widest text-[#6CE5FF]">
              SECTOR {hud.sector} CLEARED
            </p>
            <h3 className="text-lg sm:text-xl font-pixel text-[#AEFAD3] mt-1">
              WARPING TO NEXT SECTOR…
            </h3>
          </div>
        )}

        {/* State Overlay: Game Over */}
        {hud.gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-[#060916]/82 flex flex-col items-center justify-center p-5 text-center">
            <p className="text-[10px] font-pixel uppercase tracking-widest text-[#FF8C98] mb-1">
              HULL BREACHED
            </p>
            <h3 className="text-xl font-pixel text-[#FCE39D] mb-2">GAME OVER</h3>
            <div className="flex items-center gap-4 text-xs font-pixel tabular-nums text-[#EEF4FF] mb-4">
              <span>SCORE {hud.score}</span>
              <span className="text-[#56689E]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#6CE5FF]">BEST {hud.highScore}</span>
              <span className="text-[#56689E]" aria-hidden="true">
                ·
              </span>
              <span>SECTOR {hud.sector}</span>
            </div>
            <button
              type="button"
              onClick={startNewGame}
              className="pixel-space-btn-gold px-5 py-2 text-xs font-pixel uppercase tracking-wider cursor-pointer"
            >
              PLAY AGAIN
            </button>
          </div>
        )}
      </div>

      {/* Bottom Status & Controls Footer (Clean Single Line, Zero Pill Clutter) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9BAAD4] px-0.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-pixel text-[10px]">
          <span>MOUSE / A·D: STEER</span>
          <span className="text-[#4B5E94]" aria-hidden="true">
            ·
          </span>
          <span>SPACE: LAUNCH / PAUSE</span>
          {hud.combo >= 2 && (
            <>
              <span className="text-[#4B5E94]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#6CE5FF]">COMBO ×{hud.combo}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 font-pixel text-[10px] tabular-nums">
          {hud.wideSec > 0 && <span className="text-[#6CE5FF]">WIDE {hud.wideSec}s</span>}
          {hud.slowSec > 0 && <span className="text-[#CBB8FF]">SLOW {hud.slowSec}s</span>}
          {hud.shieldActive && <span className="text-[#7FF0B6]">SHIELD READY</span>}
          {hud.wideSec === 0 && hud.slowSec === 0 && !hud.shieldActive && (
            <span className="text-[#788AC0]">W: WIDE · M: MULTI · S: SLOW · B: SHIELD</span>
          )}
        </div>
      </div>
    </div>
  );
}
