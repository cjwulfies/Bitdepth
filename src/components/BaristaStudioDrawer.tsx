import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundscapeEngine } from '../audio/soundscapeEngine';
import type {
  CharacterProfile,
  CraftedDrinkRecord,
  CupVessel,
  DrinkBaseType,
  DrinkToppingId,
  LatteArtPattern,
  MilkKind,
  TeaVariety,
} from '../types/bitdepth';
import {
  BaristaWorkstationCanvas,
  type BaristaActiveAnim,
} from './BaristaWorkstationCanvas';
import { PixelCharacterSprite } from './PixelCharacterSprite';
import { PixelCloseGlyph } from './PixelUi';

interface BaristaStudioDrawerProps {
  open: boolean;
  onClose: () => void;
  onServeDrink: (drink: CraftedDrinkRecord) => void;
  heldDrink?: CraftedDrinkRecord | null;
  onClearHeldDrink?: () => void;
  profile: CharacterProfile;
  isPlaying: boolean;
  beatPulse: number;
}

type BaristaTab = 'brew' | 'toppings' | 'recipes';

const STORAGE_DRINKS_KEY = 'bitdepth_barista_drinks_v1';
const TOTAL_SEGMENTS = 18;
const LOADING_DURATION_MS = 1050;

const TEA_VARIETIES: Array<{ id: TeaVariety; label: string }> = [
  { id: 'matcha', label: 'Matcha' },
  { id: 'earl-grey', label: 'Earl Grey' },
  { id: 'chai', label: 'Chai Spice' },
  { id: 'chamomile', label: 'Chamomile' },
];

const MILK_OPTIONS: Array<{ id: MilkKind; label: string }> = [
  { id: 'whole', label: 'Whole Milk' },
  { id: 'oat', label: 'Oat Milk' },
  { id: 'hot-water', label: 'Hot Water' },
  { id: 'none', label: 'No Milk' },
];

const TOPPING_OPTIONS: Array<{ id: DrinkToppingId; label: string; accent: string }> = [
  { id: 'sugar', label: 'Sugar', accent: '#FFFDF7' },
  { id: 'cream', label: 'Sweet Cream', accent: '#F7E7C8' },
  { id: 'cinnamon', label: 'Cinnamon', accent: '#B85D28' },
  { id: 'whipped-cream', label: 'Whipped Cream', accent: '#FFFFFF' },
  { id: 'cocoa', label: 'Cocoa Dust', accent: '#5A2D18' },
  { id: 'caramel', label: 'Caramel', accent: '#D97B24' },
  { id: 'honey', label: 'Honey', accent: '#F2B632' },
  { id: 'marshmallows', label: 'Marshmallows', accent: '#FFDCE5' },
];

const LATTE_ART_OPTIONS: Array<{ id: LatteArtPattern; label: string }> = [
  { id: 'heart', label: 'Heart' },
  { id: 'rosetta', label: 'Rosetta' },
  { id: 'star', label: 'Star' },
  { id: 'none', label: 'Plain' },
];

interface ClassicRecipe {
  id: string;
  name: string;
  subtitle: string;
  base: DrinkBaseType;
  teaVariety?: TeaVariety;
  espressoShots: number;
  milk: MilkKind;
  milkSteamed: boolean;
  iced: boolean;
  vessel: CupVessel;
  latteArt: LatteArtPattern;
  toppings: DrinkToppingId[];
}

const CLASSIC_RECIPES: ClassicRecipe[] = [
  {
    id: 'classic-latte',
    name: 'Velvet Café Latte',
    subtitle: 'Double espresso + steamed whole milk + heart art',
    base: 'espresso',
    espressoShots: 2,
    milk: 'whole',
    milkSteamed: true,
    iced: false,
    vessel: 'ceramic-mug',
    latteArt: 'heart',
    toppings: [],
  },
  {
    id: 'cinnamon-caramel',
    name: 'Cinnamon Caramel Macchiato',
    subtitle: 'Espresso + steamed oat milk + caramel & cinnamon',
    base: 'espresso',
    espressoShots: 2,
    milk: 'oat',
    milkSteamed: true,
    iced: false,
    vessel: 'ceramic-mug',
    latteArt: 'rosetta',
    toppings: ['caramel', 'cinnamon'],
  },
  {
    id: 'iced-matcha',
    name: 'Iced Honey Matcha Cream',
    subtitle: 'Matcha green tea + oat milk + ice + sweet cream & honey',
    base: 'tea',
    teaVariety: 'matcha',
    espressoShots: 0,
    milk: 'oat',
    milkSteamed: false,
    iced: true,
    vessel: 'cafe-glass',
    latteArt: 'none',
    toppings: ['cream', 'honey'],
  },
  {
    id: 'cozy-cocoa',
    name: 'Spiced Marshmallow Cocoa',
    subtitle: 'Hot chocolate + steamed milk + whip + marshmallows + cinnamon',
    base: 'hot-chocolate',
    espressoShots: 0,
    milk: 'whole',
    milkSteamed: true,
    iced: false,
    vessel: 'ceramic-mug',
    latteArt: 'none',
    toppings: ['whipped-cream', 'marshmallows', 'cinnamon'],
  },
  {
    id: 'london-fog',
    name: 'Creamy Earl Grey Fog',
    subtitle: 'Earl Grey tea + steamed milk + sugar & sweet cream',
    base: 'tea',
    teaVariety: 'earl-grey',
    espressoShots: 0,
    milk: 'whole',
    milkSteamed: true,
    iced: false,
    vessel: 'ceramic-mug',
    latteArt: 'star',
    toppings: ['sugar', 'cream'],
  },
  {
    id: 'iced-americano',
    name: 'Iced Double Americano',
    subtitle: 'Double espresso + chilled water over crisp ice',
    base: 'espresso',
    espressoShots: 2,
    milk: 'hot-water',
    milkSteamed: false,
    iced: true,
    vessel: 'cafe-glass',
    latteArt: 'none',
    toppings: [],
  },
];

function loadSavedDrinks(): CraftedDrinkRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_DRINKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CraftedDrinkRecord[]).slice(0, 12) : [];
  } catch {
    return [];
  }
}

function saveDrinksList(drinks: CraftedDrinkRecord[]): void {
  try {
    localStorage.setItem(STORAGE_DRINKS_KEY, JSON.stringify(drinks.slice(0, 12)));
  } catch {
    // ignore quota errors
  }
}

function inferDrinkName(params: {
  base: DrinkBaseType;
  teaVariety: TeaVariety;
  espressoShots: number;
  milk: MilkKind;
  milkPoured: boolean;
  iced: boolean;
  toppings: DrinkToppingId[];
}): string {
  const { base, teaVariety, espressoShots, milk, milkPoured, iced, toppings } = params;
  const prefix = iced ? 'Iced ' : '';
  const hasCinnamon = toppings.includes('cinnamon');
  const hasCaramel = toppings.includes('caramel');
  const hasHoney = toppings.includes('honey');
  const hasCocoa = toppings.includes('cocoa');
  const hasWhip = toppings.includes('whipped-cream');
  const hasMarsh = toppings.includes('marshmallows');
  const hasCream = toppings.includes('cream');

  const flavorTag = hasCaramel
    ? 'Caramel '
    : hasCinnamon
      ? 'Cinnamon '
      : hasHoney
        ? 'Honey '
        : '';

  if (base === 'espresso') {
    if (!milkPoured || milk === 'none') {
      if (hasWhip) return `${prefix}Espresso Con Panna`;
      return espressoShots >= 2 ? `${prefix}Double Espresso` : `${prefix}Espresso`;
    }
    if (milk === 'hot-water') {
      return `${prefix}${flavorTag}Americano`;
    }
    const milkTag = milk === 'oat' ? 'Oat ' : '';
    if (hasCocoa || hasMarsh) return `${prefix}${flavorTag}${milkTag}Mocha`;
    return `${prefix}${flavorTag}${milkTag}Latte`;
  }

  if (base === 'hot-chocolate') {
    if (hasMarsh) return `${prefix}${flavorTag}Marshmallow Cocoa`;
    if (hasWhip) return `${prefix}${flavorTag}Velvet Hot Chocolate`;
    return `${prefix}${flavorTag}Hot Chocolate`;
  }

  const teaName =
    teaVariety === 'matcha'
      ? 'Matcha'
      : teaVariety === 'earl-grey'
        ? 'Earl Grey'
        : teaVariety === 'chai'
          ? 'Chai'
          : 'Chamomile';

  if (milkPoured && (milk === 'whole' || milk === 'oat')) {
    return `${prefix}${flavorTag}${teaName} Latte`;
  }
  if (hasCream) return `${prefix}${flavorTag}${teaName} Cream Tea`;
  return `${prefix}${flavorTag}${teaName} Tea`;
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

function PixelMugIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 14 14"
      shapeRendering="crispEdges"
      className="pixel-art shrink-0"
      aria-hidden="true"
    >
      <rect x="4" y="1" width="1" height="2" fill="#B37C4F" />
      <rect x="7" y="1" width="1" height="2" fill="#B37C4F" />
      <rect x="2" y="4" width="8" height="8" fill="#36180A" />
      <rect x="3" y="5" width="6" height="6" fill="#FFF2E0" />
      <rect x="3" y="5" width="6" height="2" fill="#7C3C18" />
      <rect x="10" y="6" width="2" height="4" fill="#36180A" />
      <rect x="10" y="7" width="1" height="2" fill="#FFF2E0" />
    </svg>
  );
}

export function BaristaStudioDrawer({
  open,
  onClose,
  onServeDrink,
  heldDrink = null,
  onClearHeldDrink,
  profile,
  isPlaying,
  beatPulse,
}: BaristaStudioDrawerProps) {
  const [phase, setPhase] = useState<'loading' | 'studio'>('loading');
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingFadingOut, setLoadingFadingOut] = useState(false);
  const [dotCount, setDotCount] = useState(1);

  const [activeTab, setActiveTab] = useState<BaristaTab>('brew');
  const [base, setBase] = useState<DrinkBaseType>('espresso');
  const [teaVariety, setTeaVariety] = useState<TeaVariety>('matcha');
  const [beansGround, setBeansGround] = useState(false);
  const [baseBrewed, setBaseBrewed] = useState(false);
  const [pulledShots, setPulledShots] = useState(0);
  const [espressoShots, setEspressoShots] = useState(0);
  const [milk, setMilk] = useState<MilkKind>('whole');
  const [milkSteamed, setMilkSteamed] = useState(false);
  const [milkPoured, setMilkPoured] = useState(false);
  const [iced, setIced] = useState(false);
  const [vessel, setVessel] = useState<CupVessel>('ceramic-mug');
  const [latteArt, setLatteArt] = useState<LatteArtPattern>('heart');
  const [toppings, setToppings] = useState<DrinkToppingId[]>([]);
  const [customName, setCustomName] = useState('');
  const [activeAnim, setActiveAnim] = useState<BaristaActiveAnim>('idle');
  const [animStartedAt, setAnimStartedAt] = useState<number>(0);
  const [baristaHint, setBaristaHint] = useState<string>(
    'Start by grinding fresh beans, or switch base to Tea or Hot Chocolate.'
  );
  const [savedDrinks, setSavedDrinks] = useState<CraftedDrinkRecord[]>(loadSavedDrinks);

  const animTimeoutRef = useRef<number | null>(null);

  const triggerAnim = useCallback((kind: BaristaActiveAnim, durationMs: number) => {
    if (animTimeoutRef.current !== null) {
      window.clearTimeout(animTimeoutRef.current);
    }
    setAnimStartedAt(performance.now());
    setActiveAnim(kind);
    animTimeoutRef.current = window.setTimeout(() => {
      setActiveAnim('idle');
      animTimeoutRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (animTimeoutRef.current !== null) {
        window.clearTimeout(animTimeoutRef.current);
      }
    };
  }, []);

  // Cozy Character-Studio-style entrance loading overlay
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

    let rafId = 0;
    let holdTimer: number | null = null;
    let doneTimer: number | null = null;
    const startMs = performance.now();

    const dotTimer = window.setInterval(() => {
      setDotCount((d) => (d % 3) + 1);
    }, 280);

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
          }, 220);
        }, 160);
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

  const handleResetCup = useCallback(() => {
    soundscapeEngine.playLampClickSfx();
    setBeansGround(false);
    setBaseBrewed(false);
    setPulledShots(0);
    setEspressoShots(0);
    setMilkSteamed(false);
    setMilkPoured(false);
    setToppings([]);
    setCustomName('');
    setActiveAnim('idle');
    setBaristaHint(
      base === 'espresso'
        ? 'Fresh cup ready! Step 1: Grind beans, Step 2: Pull espresso, Step 3: Pour into cup.'
        : base === 'tea'
          ? 'Fresh cup ready! Steep your chosen tea blend.'
          : 'Fresh cup ready! Melt rich cocoa into your cup.'
    );
  }, [base]);

  const handleSelectBase = (nextBase: DrinkBaseType) => {
    soundscapeEngine.playLampClickSfx();
    setBase(nextBase);
    setBeansGround(false);
    setBaseBrewed(false);
    setPulledShots(0);
    setEspressoShots(0);
    setMilkSteamed(false);
    setMilkPoured(false);
    setToppings([]);
    setCustomName('');
    setBaristaHint(
      nextBase === 'espresso'
        ? 'Step 1: Grind fresh beans on the left steel grinder first.'
        : nextBase === 'tea'
          ? 'Pick your tea leaf and steep a warm aromatic cup.'
          : 'Melt velvety cocoa, then steam milk and pile on toppings!'
    );
  };

  const handleGrindBeans = useCallback(() => {
    if (base !== 'espresso') {
      setBase('espresso');
    }
    soundscapeEngine.playBeanGrindSfx();
    triggerAnim('grinding', 1050);
    setBeansGround(true);
    setBaristaHint('Freshly ground & tamped! Step 2: Pull your espresso shot on the brass machine.');
  }, [base, triggerAnim]);

  const handlePullOrBrewBase = useCallback(() => {
    if (base === 'espresso') {
      if (!beansGround) {
        soundscapeEngine.playLampClickSfx();
        setBaristaHint(
          'Grind fresh beans first! Click 1. Grind Beans or the steel grinder on the left.'
        );
        return;
      }

      const totalShots = espressoShots + pulledShots;
      if (totalShots >= 2) {
        soundscapeEngine.playLampClickSfx();
        setBaristaHint(
          pulledShots > 0
            ? 'Double shot is waiting on the scales! Step 3: Pour Espresso Into Cup.'
            : 'Double shot is already poured in your cup! Steam milk, add toppings, or serve.'
        );
        return;
      }

      soundscapeEngine.playLiquidPourSfx();
      triggerAnim('pulling-espresso', 1050);
      const nextPulled = Math.min(2 - espressoShots, pulledShots + 1);
      setPulledShots(nextPulled);
      setBaristaHint(
        espressoShots + nextPulled === 1
          ? 'Espresso pulled into shot glass! Pull a 2nd shot or click 3. Pour Espresso Into Cup.'
          : 'Double shot ready on the scales! Step 3: Pour Espresso Into Cup.'
      );
      return;
    }

    if (base === 'tea') {
      soundscapeEngine.playLiquidPourSfx();
      triggerAnim('steeping-tea', 1050);
      setBaseBrewed(true);
      const label = TEA_VARIETIES.find((t) => t.id === teaVariety)?.label ?? 'Tea';
      setBaristaHint(`${label} steeped cleanly! Add steamed milk, honey, sugar, or cream.`);
      return;
    }

    soundscapeEngine.playLiquidPourSfx();
    triggerAnim('melting-cocoa', 1050);
    setBaseBrewed(true);
    setBaristaHint('Rich cocoa melted! Steam milk and top with whipped cream & marshmallows.');
  }, [base, beansGround, espressoShots, pulledShots, teaVariety, triggerAnim]);

  const handlePourEspresso = useCallback(() => {
    if (base !== 'espresso') return;
    if (pulledShots <= 0) {
      soundscapeEngine.playLampClickSfx();
      if (!beansGround) {
        setBaristaHint('Step 1 first! Grind fresh beans, then pull espresso before pouring.');
      } else if (espressoShots > 0) {
        setBaristaHint('Espresso is already in your cup! Pull another shot or steam milk next.');
      } else {
        setBaristaHint('Pull an espresso shot on the brass machine first before pouring into your cup.');
      }
      return;
    }

    soundscapeEngine.playLiquidPourSfx();
    triggerAnim('pouring-espresso', 1050);
    const nextInCup = Math.min(2, espressoShots + pulledShots);
    setEspressoShots(nextInCup);
    setPulledShots(0);
    setBaseBrewed(true);
    setBaristaHint(
      nextInCup >= 2
        ? 'Double espresso poured into your cup! Steam & pour milk, add ice, or add toppings.'
        : 'Rich espresso poured into your cup! Pull a 2nd shot, steam milk, or add toppings.'
    );
  }, [base, beansGround, espressoShots, pulledShots, triggerAnim]);

  const handleSteamMilk = useCallback(() => {
    if (milk === 'none' || milk === 'hot-water') {
      setMilk('whole');
    }
    soundscapeEngine.playMilkSteamSfx();
    triggerAnim('steaming-milk', 1100);
    setMilkSteamed(true);
    setIced(false);
    setBaristaHint('Silky microfoam ready! Pour it into the cup to finish your latte.');
  }, [milk, triggerAnim]);

  const handlePourLiquid = useCallback(() => {
    if (milk === 'none') {
      setBaristaHint('Select Whole Milk, Oat Milk, or Hot Water first to pour.');
      return;
    }
    soundscapeEngine.playLiquidPourSfx();
    triggerAnim('pouring-milk', 980);
    setMilkPoured(true);
    setBaristaHint(
      milk === 'hot-water'
        ? 'Water poured! Add toppings or click Serve Drink.'
        : milkSteamed
          ? 'Steamed milk poured with cozy foam! Head to Toppings or Serve Drink.'
          : 'Chilled milk poured! Add ice or toppings, then Serve Drink.'
    );
  }, [milk, milkSteamed, triggerAnim]);

  const handleSteamerClick = useCallback(() => {
    if (milk === 'none') {
      setMilk('whole');
    }
    if (!milkSteamed && !iced && milk !== 'hot-water') {
      handleSteamMilk();
    } else {
      handlePourLiquid();
    }
  }, [handlePourLiquid, handleSteamMilk, iced, milk, milkSteamed]);

  const handleToggleTopping = (id: DrinkToppingId) => {
    const isRemoving = toppings.includes(id);
    if (isRemoving) {
      soundscapeEngine.playLampClickSfx();
      setToppings((prev) => prev.filter((item) => item !== id));
      return;
    }
    soundscapeEngine.playToppingSprinkleSfx();
    const animMap: Record<DrinkToppingId, BaristaActiveAnim> = {
      sugar: 'topping-sugar',
      cream: 'topping-cream',
      cinnamon: 'topping-cinnamon',
      'whipped-cream': 'topping-whipped-cream',
      cocoa: 'topping-cocoa',
      caramel: 'topping-caramel',
      honey: 'topping-honey',
      marshmallows: 'topping-marshmallows',
    };
    triggerAnim(animMap[id], 880);
    setToppings((prev) => [...prev, id]);
    const label = TOPPING_OPTIONS.find((o) => o.id === id)?.label ?? id;
    setBaristaHint(`Added ${label} to your cup!`);
  };

  const handleLoadRecipe = (recipe: ClassicRecipe | CraftedDrinkRecord) => {
    soundscapeEngine.playCupServeSfx();
    setBase(recipe.base);
    if (recipe.teaVariety) setTeaVariety(recipe.teaVariety);
    setBeansGround(recipe.base === 'espresso');
    setBaseBrewed(true);
    setPulledShots(0);
    setEspressoShots(recipe.espressoShots);
    setMilk(recipe.milk);
    setMilkSteamed(recipe.milkSteamed);
    setMilkPoured(recipe.milk !== 'none');
    setIced(recipe.iced);
    setVessel(recipe.vessel);
    setLatteArt(recipe.latteArt);
    setToppings([...recipe.toppings]);
    setCustomName(recipe.name);
    triggerAnim('serving', 800);
    setBaristaHint(`Crafted "${recipe.name}" — customize any detail or serve it right away!`);
  };

  const autoDrinkName = useMemo(
    () =>
      inferDrinkName({
        base,
        teaVariety,
        espressoShots,
        milk,
        milkPoured,
        iced,
        toppings,
      }),
    [base, teaVariety, espressoShots, milk, milkPoured, iced, toppings]
  );

  const finalDrinkName = customName.trim() || autoDrinkName;
  const canServe = baseBrewed || milkPoured;

  const handleServe = () => {
    if (!canServe) {
      setBaristaHint('Brew your base or pour milk first before serving your drink!');
      return;
    }
    soundscapeEngine.playCupServeSfx();
    triggerAnim('serving', 850);

    const record: CraftedDrinkRecord = {
      id: `drink-${Date.now()}`,
      name: finalDrinkName,
      base,
      teaVariety: base === 'tea' ? teaVariety : undefined,
      espressoShots,
      milk,
      milkSteamed,
      iced,
      vessel,
      latteArt,
      toppings: [...toppings],
      createdAt: Date.now(),
    };

    const nextSaved = [record, ...savedDrinks.filter((d) => d.name !== record.name)].slice(0, 12);
    setSavedDrinks(nextSaved);
    saveDrinksList(nextSaved);
    onServeDrink(record);
  };

  const handleDeleteSaved = (id: string) => {
    soundscapeEngine.playLampClickSfx();
    const next = savedDrinks.filter((d) => d.id !== id);
    setSavedDrinks(next);
    saveDrinksList(next);
  };

  const handleClose = () => {
    soundscapeEngine.playLampClickSfx();
    onClose();
  };

  if (!open) return null;

  const filledSegments = Math.round((loadingProgress / 100) * TOTAL_SEGMENTS);
  const dots = '.'.repeat(dotCount);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cozy Café Barista Drink Creator"
      className="fixed inset-0 z-50 overflow-hidden bg-[#26140B] select-none"
    >
      {/* Warm Cozy 16-Bit Café Backdrop Gradient */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 75% 70% at 34% 44%, #573019 0%, #361B0E 58%, #1C0D07 100%)',
        }}
      />

      {/* Main Split Barista Studio Layout (Matches CharacterStudioDrawer) */}
      <div
        className={`relative z-10 w-full h-full flex flex-col md:flex-row transition-opacity duration-250 ${
          phase === 'studio' ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* LEFT STAGE: Full-Bleed Interactive 16-Bit Espresso & Drink Counter */}
        <div className="relative flex-1 min-h-[48vh] md:min-h-0 flex flex-col justify-between p-3 sm:p-4 gap-2.5 overflow-hidden">
          {/* Top-Left Navigation Bar */}
          <div className="flex items-center justify-between gap-3 shrink-0 z-20">
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={handleClose}
                className="pixel-chip-btn flex items-center gap-2 px-3.5 py-2 font-pixel text-xs font-bold text-[#36180A] cursor-pointer whitespace-nowrap"
              >
                <PixelBackArrowGlyph />
                <span>Back to Café</span>
              </button>

              <div className="pixel-bar hidden sm:flex items-center gap-2.5 px-3.5 py-1.5">
                <PixelMugIcon />
                <div>
                  <p className="font-pixel text-[10px] uppercase tracking-[0.14em] text-[#7C3C18] leading-tight">
                    Espresso Bar
                  </p>
                  <p className="font-pixel text-xs font-bold text-[#36180A] leading-tight">
                    Cozy Drink Creator
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {heldDrink && onClearHeldDrink && (
                <button
                  type="button"
                  onClick={onClearHeldDrink}
                  className="pixel-chip-btn px-3 py-2 font-pixel text-[11px] font-bold text-[#6B2814] cursor-pointer whitespace-nowrap"
                >
                  Put Down Drink
                </button>
              )}
              <button
                type="button"
                onClick={handleResetCup}
                className="pixel-chip-btn px-3 py-2 font-pixel text-[11px] font-bold text-[#36180A] cursor-pointer whitespace-nowrap"
              >
                New Cup
              </button>
            </div>
          </div>

          {/* Center Full-Size Interactive 16-Bit Brass Espresso Machine, Grinder & Drink Cup */}
          <div className="flex-1 flex items-center justify-center min-h-0">
            <BaristaWorkstationCanvas
              base={base}
              teaVariety={teaVariety}
              beansGround={beansGround}
              baseBrewed={baseBrewed}
              pulledShots={pulledShots}
              espressoShots={espressoShots}
              milk={milk}
              milkSteamed={milkSteamed}
              milkPoured={milkPoured}
              iced={iced}
              vessel={vessel}
              latteArt={latteArt}
              toppings={toppings}
              activeAnim={activeAnim}
              animStartedAt={animStartedAt}
              onClickGrinder={handleGrindBeans}
              onClickMachine={handlePullOrBrewBase}
              onClickPourEspresso={handlePourEspresso}
              onClickSteamer={handleSteamerClick}
            />
          </div>

          {/* Bottom-Center Live Drink Nameplate & Next-Step Cue */}
          <div className="flex items-center justify-center shrink-0 z-20">
            <div className="pixel-bar px-4 py-2 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 text-center sm:text-left max-w-2xl">
              <span className="font-pixel text-xs font-bold text-[#36180A] sm:border-r-2 sm:border-[#B37C4F] sm:pr-3 whitespace-nowrap">
                {canServe ? finalDrinkName : 'Empty Cup'}
              </span>
              <span className="text-xs text-[#5C2A11] leading-snug">{baristaHint}</span>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: 16-Bit SNES Wood & Parchment Barista Control Deck */}
        <aside
          aria-label="Barista Drink Controls"
          className="w-full md:w-[432px] lg:w-[468px] h-[54vh] md:h-full flex flex-col shrink-0"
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
                BARISTA STATION
              </h2>
              <p className="font-pixel text-[10px] text-[#F5CBA0] tracking-wide mt-0.5 truncate">
                Grind · Brew · Steam · Toppings
              </p>
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close Barista Station"
              className="w-8 h-8 flex items-center justify-center cursor-pointer transition-transform active:translate-y-[1px] shrink-0"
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

          {/* 3-Tab Switcher: Brew | Toppings | Recipes */}
          <div
            className="px-4 pt-3 pb-2.5 grid grid-cols-3 gap-2 shrink-0"
            style={{
              backgroundColor: '#EFCA9F',
              borderBottom: '3px solid #7C3C18',
            }}
          >
            {(
              [
                { id: 'brew', label: 'Brew' },
                { id: 'toppings', label: 'Toppings' },
                { id: 'recipes', label: 'Recipes' },
              ] as const
            ).map((tab) => {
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

          {/* Scrollable 16-Bit Controls Content */}
          <div className="flex-1 overflow-y-auto pixel-scroll px-4 py-4 space-y-4">
            {activeTab === 'brew' && (
              <>
                {/* Drink Base Selector (Espresso, Tea, Hot Chocolate) */}
                <section
                  className="p-3 space-y-2.5"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Drink Base
                    </p>
                    <span className="font-pixel text-[10px] font-bold text-[#7C3C18]">
                      3 Craft Types
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'espresso', label: 'Espresso' },
                        { id: 'tea', label: 'Tea' },
                        { id: 'hot-chocolate', label: 'Hot Cocoa' },
                      ] as const
                    ).map((item) => {
                      const active = base === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectBase(item.id)}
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
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Tea Variety Sub-Selector */}
                  {base === 'tea' && (
                    <div className="pt-1 grid grid-cols-2 gap-1.5">
                      {TEA_VARIETIES.map((tea) => {
                        const active = teaVariety === tea.id;
                        return (
                          <button
                            key={tea.id}
                            type="button"
                            onClick={() => {
                              soundscapeEngine.playLampClickSfx();
                              setTeaVariety(tea.id);
                            }}
                            className="font-pixel text-[11px] font-bold py-1.5 px-2 text-center cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: active ? '#C5DF92' : '#FFF8EE',
                              color: '#36180A',
                              border: active ? '2px solid #36180A' : '2px solid #9B673D',
                            }}
                          >
                            {tea.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Interactive Machine Actions (Grind -> Brew) */}
                <section
                  className="p-3 space-y-2.5"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                    Prep &amp; Brew Station
                  </p>

                  {base === 'espresso' ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={handleGrindBeans}
                          className="font-pixel text-[11px] font-bold py-2.5 px-2 text-center cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                          style={{
                            backgroundColor: beansGround ? '#C5DF92' : '#F7C072',
                            color: '#36180A',
                            border: '2px solid #36180A',
                            boxShadow: beansGround
                              ? 'inset 0 2px 0 0 #E4F5BE, inset 0 -2px 0 0 #7E9E49'
                              : 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C',
                          }}
                        >
                          {beansGround ? '✓ 1. Ground' : '1. Grind Beans'}
                        </button>

                        <button
                          type="button"
                          onClick={handlePullOrBrewBase}
                          className="font-pixel text-[11px] font-bold py-2.5 px-2 text-center cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                          style={{
                            backgroundColor:
                              espressoShots + pulledShots >= 2
                                ? '#C5DF92'
                                : beansGround
                                  ? '#F7C072'
                                  : '#EAD4B5',
                            color: beansGround ? '#36180A' : '#7D5738',
                            border: beansGround ? '2px solid #36180A' : '2px solid #8C5A34',
                            boxShadow:
                              espressoShots + pulledShots >= 2
                                ? 'inset 0 2px 0 0 #E4F5BE, inset 0 -2px 0 0 #7E9E49'
                                : beansGround
                                  ? 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C'
                                  : 'inset 0 2px 0 0 #F7E6CE, inset 0 -2px 0 0 #CFAF86',
                          }}
                        >
                          {espressoShots + pulledShots === 0
                            ? '2. Pull Espresso'
                            : espressoShots + pulledShots === 1
                              ? '✓ 1 Shot (+1)'
                              : '✓ Double Shot'}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handlePourEspresso}
                        className="w-full font-pixel text-[11px] font-bold py-2.5 px-3 text-center cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                        style={{
                          backgroundColor:
                            pulledShots > 0
                              ? '#F7C072'
                              : espressoShots > 0
                                ? '#C5DF92'
                                : '#EAD4B5',
                          color: pulledShots > 0 || espressoShots > 0 ? '#36180A' : '#7D5738',
                          border:
                            pulledShots > 0 || espressoShots > 0
                              ? '2px solid #36180A'
                              : '2px solid #8C5A34',
                          boxShadow:
                            pulledShots > 0
                              ? 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C'
                              : espressoShots > 0
                                ? 'inset 0 2px 0 0 #E4F5BE, inset 0 -2px 0 0 #7E9E49'
                                : 'inset 0 2px 0 0 #F7E6CE, inset 0 -2px 0 0 #CFAF86',
                        }}
                      >
                        {pulledShots === 2
                          ? '3. Pour Double Shot Into Cup'
                          : pulledShots === 1
                            ? '3. Pour Espresso Into Cup'
                            : espressoShots >= 2
                              ? '✓ Double Espresso In Cup'
                              : espressoShots === 1
                                ? '✓ Espresso In Cup'
                                : '3. Pour Espresso Into Cup'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handlePullOrBrewBase}
                      className="w-full font-pixel text-xs font-bold py-2.5 px-3 text-center cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                      style={{
                        backgroundColor: baseBrewed ? '#C5DF92' : '#F7C072',
                        color: '#36180A',
                        border: '2px solid #36180A',
                        boxShadow: baseBrewed
                          ? 'inset 0 2px 0 0 #E4F5BE, inset 0 -2px 0 0 #7E9E49'
                          : 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C',
                      }}
                    >
                      {base === 'tea'
                        ? baseBrewed
                          ? '✓ Tea Steeped (Re-Steep)'
                          : '1. Steep Hot Tea'
                        : baseBrewed
                          ? '✓ Rich Cocoa Melted'
                          : '1. Melt Rich Cocoa'}
                    </button>
                  )}
                </section>

                {/* Milk & Steam Wand Station */}
                <section
                  className="p-3 space-y-2.5"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                    Milk &amp; Steam Wand
                  </p>

                  <div className="grid grid-cols-2 gap-1.5">
                    {MILK_OPTIONS.map((opt) => {
                      const active = milk === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundscapeEngine.playLampClickSfx();
                            setMilk(opt.id);
                            if (opt.id === 'none') {
                              setMilkSteamed(false);
                              setMilkPoured(false);
                            }
                          }}
                          className="font-pixel text-[11px] font-bold py-1.5 px-2 text-center cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: active ? '#F7C072' : '#FFF3E1',
                            color: '#36180A',
                            border: active ? '2px solid #36180A' : '2px solid #8C4E27',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {milk !== 'none' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={milk === 'hot-water'}
                        onClick={handleSteamMilk}
                        className="font-pixel text-[11px] font-bold py-2 px-2 text-center cursor-pointer whitespace-nowrap disabled:opacity-45"
                        style={{
                          backgroundColor: milkSteamed ? '#C5DF92' : '#FFF3E1',
                          color: '#36180A',
                          border: '2px solid #36180A',
                          boxShadow: milkSteamed
                            ? 'inset 0 2px 0 0 #E4F5BE, inset 0 -2px 0 0 #7E9E49'
                            : 'inset 0 2px 0 0 #FFFFFF, inset 0 -2px 0 0 #E0BA8E',
                        }}
                      >
                        {milkSteamed ? '✓ Milk Steamed' : 'Steam Milk'}
                      </button>

                      <button
                        type="button"
                        onClick={handlePourLiquid}
                        className="font-pixel text-[11px] font-bold py-2 px-2 text-center cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: milkPoured ? '#C5DF92' : '#F7C072',
                          color: '#36180A',
                          border: '2px solid #36180A',
                          boxShadow: milkPoured
                            ? 'inset 0 2px 0 0 #E4F5BE, inset 0 -2px 0 0 #7E9E49'
                            : 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C',
                        }}
                      >
                        {milkPoured ? '✓ Poured In' : 'Pour Into Cup'}
                      </button>
                    </div>
                  )}
                </section>

                {/* Cup Style & Temperature */}
                <section
                  className="p-3 space-y-2"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                    Cup &amp; Temperature
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'ceramic-mug', label: 'Mug' },
                          { id: 'cafe-glass', label: 'Glass' },
                        ] as const
                      ).map((v) => {
                        const active = vessel === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => {
                              soundscapeEngine.playLampClickSfx();
                              setVessel(v.id);
                            }}
                            className="font-pixel text-[11px] font-bold py-1.5 text-center cursor-pointer"
                            style={{
                              backgroundColor: active ? '#F7C072' : '#FFF3E1',
                              color: '#36180A',
                              border: active ? '2px solid #36180A' : '2px solid #8C4E27',
                            }}
                          >
                            {v.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { isIced: false, label: 'Hot' },
                          { isIced: true, label: 'Iced' },
                        ] as const
                      ).map((temp) => {
                        const active = iced === temp.isIced;
                        return (
                          <button
                            key={temp.label}
                            type="button"
                            onClick={() => {
                              soundscapeEngine.playLampClickSfx();
                              setIced(temp.isIced);
                              if (temp.isIced) {
                                setVessel('cafe-glass');
                                triggerAnim('adding-ice', 820);
                                setBaristaHint('Tossed crisp ice cubes into your glass!');
                              }
                            }}
                            className="font-pixel text-[11px] font-bold py-1.5 text-center cursor-pointer"
                            style={{
                              backgroundColor: active ? '#F7C072' : '#FFF3E1',
                              color: '#36180A',
                              border: active ? '2px solid #36180A' : '2px solid #8C4E27',
                            }}
                          >
                            {temp.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </>
            )}

            {activeTab === 'toppings' && (
              <>
                {/* Toppings Bar */}
                <section
                  className="p-3 space-y-2.5"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Toppings &amp; Add-Ins
                    </p>
                    <span className="font-pixel text-[10px] font-bold text-[#7C3C18]">
                      {toppings.length} added
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {TOPPING_OPTIONS.map((item) => {
                      const active = toppings.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleToggleTopping(item.id)}
                          className="flex items-center gap-2 font-pixel text-[11px] font-bold py-2 px-2.5 cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px]"
                          style={{
                            backgroundColor: active ? '#F7C072' : '#FFF3E1',
                            color: '#36180A',
                            border: active ? '2px solid #36180A' : '2px solid #8C4E27',
                            boxShadow: active
                              ? 'inset 0 2px 0 0 #FFF1CA, inset 0 -2px 0 0 #CF8A3C'
                              : 'inset 0 2px 0 0 #FFFFFF, inset 0 -2px 0 0 #E0BA8E',
                          }}
                        >
                          <span
                            aria-hidden="true"
                            className="w-3 h-3 shrink-0 border border-[#36180A]"
                            style={{ backgroundColor: item.accent }}
                          />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Latte Art Pattern (visible on ceramic mug with steamed milk) */}
                <section
                  className="p-3 space-y-2"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Latte Art Foam
                    </p>
                    <span className="font-pixel text-[10px] text-[#7C3C18]">Steamed Mug</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {LATTE_ART_OPTIONS.map((art) => {
                      const active = latteArt === art.id;
                      return (
                        <button
                          key={art.id}
                          type="button"
                          onClick={() => {
                            soundscapeEngine.playToppingSprinkleSfx();
                            setLatteArt(art.id);
                            triggerAnim('latte-art', 680);
                          }}
                          className="font-pixel text-[11px] font-bold py-1.5 px-1 text-center cursor-pointer"
                          style={{
                            backgroundColor: active ? '#F7C072' : '#FFF3E1',
                            color: '#36180A',
                            border: active ? '2px solid #36180A' : '2px solid #8C4E27',
                          }}
                        >
                          {art.label}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Custom Drink Name */}
                <section
                  className="p-3"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <label
                    htmlFor="custom-drink-name"
                    className="block font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11] mb-2"
                  >
                    Name Your Creation
                  </label>
                  <input
                    id="custom-drink-name"
                    type="text"
                    maxLength={28}
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder={autoDrinkName}
                    className="w-full px-3 py-2 font-pixel text-xs font-bold text-[#36180A] placeholder:text-[#9E6E47] focus:outline-none"
                    style={{
                      backgroundColor: '#FFF5E7',
                      border: '2px solid #5C2A11',
                      boxShadow: 'inset 0 2px 0 0 #E5C39C',
                    }}
                  />
                </section>
              </>
            )}

            {activeTab === 'recipes' && (
              <>
                {/* Café Classics */}
                <section
                  className="p-3 space-y-2"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                    Café Classics (Quick Brew)
                  </p>
                  <div className="space-y-1.5">
                    {CLASSIC_RECIPES.map((recipe) => (
                      <button
                        key={recipe.id}
                        type="button"
                        onClick={() => handleLoadRecipe(recipe)}
                        className="w-full text-left px-3 py-2 cursor-pointer transition-transform active:translate-y-[1px]"
                        style={{
                          backgroundColor: '#FFF3E1',
                          border: '2px solid #8C4E27',
                          boxShadow: 'inset 0 2px 0 0 #FFFFFF, inset 0 -2px 0 0 #E0BA8E',
                        }}
                      >
                        <div className="font-pixel text-xs font-bold text-[#36180A]">
                          {recipe.name}
                        </div>
                        <div className="text-[11px] text-[#6B3B1E] mt-0.5">{recipe.subtitle}</div>
                      </button>
                    ))}
                  </div>
                </section>

                {/* User's Saved Crafted Drinks */}
                <section
                  className="p-3 space-y-2"
                  style={{
                    backgroundColor: '#F3D2AB',
                    border: '2px solid #7C3C18',
                    boxShadow: 'inset 0 2px 0 0 #FFEBD0',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <p className="font-pixel text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C2A11]">
                      Your Crafted Drinks
                    </p>
                    <span className="font-pixel text-[10px] font-bold text-[#7C3C18]">
                      {savedDrinks.length} saved
                    </span>
                  </div>

                  {savedDrinks.length === 0 ? (
                    <p className="text-xs text-[#6B3B1E] py-2">
                      Serve a drink to save it in your cozy barista recipe book.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {savedDrinks.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-2"
                          style={{
                            backgroundColor: '#FFF3E1',
                            border: '2px solid #8C4E27',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => handleLoadRecipe(item)}
                            className="text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <div className="font-pixel text-xs font-bold text-[#36180A] truncate">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-[#7C3C18] truncate">
                              {item.toppings.length > 0
                                ? item.toppings.join(', ')
                                : 'Classic pour'}
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteSaved(item.id)}
                            aria-label={`Remove ${item.name}`}
                            className="font-pixel text-[10px] font-bold px-2 py-1 text-[#7E2918] hover:bg-[#F3D2AB] cursor-pointer shrink-0"
                          >
                            DEL
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>

          {/* Bottom Serve Action Footer */}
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
              disabled={!canServe}
              onClick={handleServe}
              className="w-full py-2.5 px-4 font-pixel text-xs sm:text-sm font-bold text-[#36180A] cursor-pointer whitespace-nowrap transition-transform active:translate-y-[1px] disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                backgroundColor: '#F7C072',
                border: '3px solid #36180A',
                boxShadow:
                  'inset 0 3px 0 0 #FFF1CA, inset 0 -3px 0 0 #CF8A3C, 0 3px 0 0 #36180A',
              }}
            >
              {canServe ? `Serve ${finalDrinkName}` : 'Brew Your Drink to Serve'}
            </button>
          </div>
        </aside>
      </div>

      {/* COZY ENTRANCE LOADING OVERLAY (Matching CharacterStudioDrawer) */}
      {phase === 'loading' && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Warming up the espresso bar"
          className={`absolute inset-0 z-30 flex flex-col items-center justify-between overflow-hidden transition-opacity duration-200 ${
            loadingFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(44, 22, 11, 0.55) 0%, rgba(20, 10, 6, 0.88) 72%, rgba(12, 6, 4, 0.96) 100%)',
            }}
          />

          <div className="relative z-10 mt-8 sm:mt-10 flex items-center gap-3 px-4 py-2 pixel-bar">
            <PixelMugIcon />
            <div>
              <p className="font-pixel text-[10px] uppercase tracking-[0.16em] text-[#7C3C18]">
                Coffee Shop Counter
              </p>
              <p className="font-pixel text-xs sm:text-sm font-bold text-[#36180A]">
                Barista Drink Studio
              </p>
            </div>
          </div>

          <div className="relative z-10 flex flex-col items-center justify-center">
            <PixelCharacterSprite
              profile={profile}
              isPlaying={isPlaying}
              beatPulse={beatPulse}
              waving
              timeOfDay="sunset"
              warmLight
              size={120}
            />
          </div>

          <div className="relative z-10 w-[min(90vw,580px)] mb-10 sm:mb-12">
            <div className="pixel-panel px-4 sm:px-6 py-4">
              <div
                className="w-full p-1 flex items-center gap-[3px]"
                style={{
                  backgroundColor: '#36180A',
                  border: '3px solid #36180A',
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

              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="font-pixel text-xs sm:text-sm font-bold text-[#36180A] tracking-wide">
                  Warming up the espresso bar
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
