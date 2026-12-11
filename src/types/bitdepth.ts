export type LocationId = 'cityscape' | 'hilltop' | 'coffee-shop' | 'record-store';

export type TimeOfDay = 'day' | 'sunset' | 'midnight';

export type FaceStyle =
  | 'cozy'
  | 'happy'
  | 'sleepy'
  | 'wink'
  | 'starry'
  | 'freckles'
  | 'cool';

export type HairStyle =
  | 'tousled'
  | 'bob'
  | 'curly'
  | 'ponytail'
  | 'short'
  | 'long'
  | 'bun'
  | 'afro'
  | 'spiky'
  | 'braids'
  | 'mohawk'
  | 'wavy';

export type OutfitStyle =
  | 'hoodie'
  | 'sweater'
  | 'jacket'
  | 'cardigan'
  | 'apron'
  | 'overalls'
  | 'flannel'
  | 'turtleneck';

export type AccessoryType =
  | 'headphones'
  | 'glasses'
  | 'beanie'
  | 'scarf'
  | 'cap'
  | 'beret'
  | 'bandana'
  | 'none';

export type CompanionType =
  | 'tabby-cat'
  | 'black-cat'
  | 'robin'
  | 'shiba'
  | 'bunny'
  | 'none';

export interface CharacterProfile {
  name: string;
  skinTone: string;
  faceStyle: FaceStyle;
  hairStyle: HairStyle;
  hairColor: string;
  outfitStyle: OutfitStyle;
  outfitColor: string;
  pantsColor: string;
  accessory: AccessoryType;
  companion: CompanionType;
}

export type AmbientChannelId =
  | 'rain'
  | 'wind'
  | 'cityHum'
  | 'chatter'
  | 'vinylCrackle'
  | 'crickets';

export type AmbientLevels = Record<AmbientChannelId, number>;

export type CharacterActivity =
  | 'idle'
  | 'turntable'
  | 'telescope'
  | 'crates'
  | 'brewing'
  | 'sitting-booth'
  | 'lights'
  | 'lantern'
  | 'window'
  | 'train'
  | 'amp';

export type HotspotAction =
  | 'open-telescope'
  | 'open-turntable'
  | 'open-crates'
  | 'open-saved-crate'
  | 'toggle-lights'
  | 'brew-espresso'
  | 'sit-booth'
  | 'toggle-rain'
  | 'toggle-lantern'
  | 'trigger-train'
  | 'toggle-amp';

export interface HotspotInteractTarget {
  waypoints?: Array<{ x: number; y: number }>;
  x: number;
  y: number;
  facingLeft: boolean;
  activity: CharacterActivity;
  seated?: boolean;
  scaleMultiplier?: number;
  tuckBottomPercent?: number;
  actionDelayMs?: number;
  activityDurationMs?: number;
  persistActivity?: boolean;
  returnWaypoints?: Array<{ x: number; y: number }>;
}

export interface SceneHotspot {
  id: string;
  label: string;
  action: HotspotAction;
  x: number; // percent 0..100
  y: number;
  w: number;
  h: number;
  /** Exact closed object silhouette polygons in stage percentage coordinates [x, y] (0..100) */
  outlinePolygons?: Array<Array<[number, number]>>;
  /** Optional open pixel polylines (e.g. hanging string-light wires) in stage percentage coordinates */
  outlineLines?: Array<Array<[number, number]>>;
  /** Where to anchor the 16-bit action label box relative to the hotspot */
  labelPosition?: 'top' | 'bottom';
  interactTarget?: HotspotInteractTarget;
}

export interface WalkBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface SceneConfig {
  id: LocationId;
  name: string;
  shortName: string;
  subtitle: string;
  images: Record<TimeOfDay, string>;
  fallbackGradients: Record<TimeOfDay, string>;
  defaultCharacterPos: { x: number; y: number };
  characterScale: number;
  characterSeated: boolean;
  walkBounds: WalkBounds;
  defaultAmbient: AmbientLevels;
  hotspots: SceneHotspot[];
  hasTelescope: boolean;
}

export interface ScenePropsState {
  rainActive: boolean;
  lightsWarm: boolean;
  espressoBrewing: boolean;
  lanternLit: boolean;
  ampWarm: boolean;
  trainBoost: number;
}

export interface LofiSynthPreset {
  bpm: number;
  rootMidi: number;
  chords: number[][];
  melodyPattern: Array<number | null>;
  swing: number;
  warmthHz: number;
  drumIntensity: number;
}

export interface TrackItem {
  id: string;
  source: 'lofi' | 'spotify';
  title: string;
  artist: string;
  album: string;
  albumId?: string | null;
  durationMs: number;
  bpm: number;
  sleeveColor: string;
  labelAccent: string;
  coverUrl: string | null;
  uri?: string;
  previewUrl?: string | null;
  lofiPreset?: LofiSynthPreset;
}

export interface QueuedTrackItem {
  queueId: string;
  track: TrackItem;
}

export interface PlaylistItem {
  id: string;
  source: 'lofi' | 'spotify';
  name: string;
  description: string;
  locationId?: LocationId;
  coverUrl: string | null;
  trackCount: number;
  tracks?: TrackItem[];
}

export interface SpotifyUser {
  id: string;
  displayName: string;
  product: string;
  imageUrl: string | null;
}

export interface SpotifyStatus {
  configured: boolean;
  connected: boolean;
  user: SpotifyUser | null;
  redirectUri: string;
}

export type ApodVideoKind = 'youtube' | 'vimeo' | 'direct' | 'external';

export interface ApodData {
  date: string;
  title: string;
  explanation: string;
  url: string;
  embedUrl?: string;
  externalUrl?: string;
  thumbnailUrl?: string;
  hdurl?: string;
  media_type: 'image' | 'video' | 'other';
  videoKind?: ApodVideoKind;
  copyright?: string;
  source: 'nasa-live' | 'archive-fallback';
}

export type CrateGenreId =
  | 'jazz'
  | 'rnb'
  | 'rap'
  | 'pop'
  | 'country'
  | 'indie'
  | 'rock'
  | 'metal';

export interface SpotifyCrateAlbum {
  id: string;
  uri: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  releaseYear: string;
  totalTracks: number;
  genre: CrateGenreId;
}

export interface SavedCrateAlbum {
  id: string;
  albumId: string | null;
  trackId: string | null;
  title: string;
  artist: string;
  coverUrl: string | null;
  releaseYear?: string;
  totalTracks?: number;
  sleeveColor?: string;
  labelAccent?: string;
  savedToSpotify: boolean;
  addedAt: number;
  track?: TrackItem;
}

export type EqPresetId =
  | 'flat'
  | 'tube-warm'
  | 'vinyl-lofi'
  | 'bass-boost'
  | 'jazz-club'
  | 'crisp-hifi'
  | 'midnight'
  | 'custom';

/** Gain in dB (-12 to +12) for [60Hz, 250Hz, 1kHz, 4kHz, 12kHz] */
export type EqBandGains = [number, number, number, number, number];

export interface TubeAmpEqState {
  enabled: boolean;
  presetId: EqPresetId;
  bands: EqBandGains;
  customBands: EqBandGains;
  tubeWarmth: number; // 0..100
  customTubeWarmth: number; // 0..100
  applyToAmbient: boolean;
}

export type DrinkBaseType = 'espresso' | 'tea' | 'hot-chocolate';
export type TeaVariety = 'matcha' | 'earl-grey' | 'chai' | 'chamomile';
export type MilkKind = 'none' | 'whole' | 'oat' | 'hot-water';
export type CupVessel = 'ceramic-mug' | 'cafe-glass';
export type LatteArtPattern = 'none' | 'heart' | 'rosetta' | 'star';
export type DrinkToppingId =
  | 'sugar'
  | 'cream'
  | 'cinnamon'
  | 'whipped-cream'
  | 'cocoa'
  | 'caramel'
  | 'honey'
  | 'marshmallows';

export interface CraftedDrinkRecord {
  id: string;
  name: string;
  base: DrinkBaseType;
  teaVariety?: TeaVariety;
  espressoShots: number;
  milk: MilkKind;
  milkSteamed: boolean;
  iced: boolean;
  vessel: CupVessel;
  latteArt: LatteArtPattern;
  toppings: DrinkToppingId[];
  createdAt: number;
}
