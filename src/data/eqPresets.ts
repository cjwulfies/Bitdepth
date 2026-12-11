import type { EqBandGains, EqPresetId, TubeAmpEqState } from '../types/bitdepth';

export interface EqBandMeta {
  index: 0 | 1 | 2 | 3 | 4;
  freqLabel: string;
  role: string;
}

export const EQ_BANDS: EqBandMeta[] = [
  { index: 0, freqLabel: '60Hz', role: 'SUB' },
  { index: 1, freqLabel: '250Hz', role: 'WARM' },
  { index: 2, freqLabel: '1kHz', role: 'MID' },
  { index: 3, freqLabel: '4kHz', role: 'PRES' },
  { index: 4, freqLabel: '12kHz', role: 'AIR' },
];

export interface EqPresetDefinition {
  id: Exclude<EqPresetId, 'custom'>;
  name: string;
  description: string;
  bands: EqBandGains;
  tubeWarmth: number;
}

export const EQ_PRESETS: EqPresetDefinition[] = [
  {
    id: 'flat',
    name: 'Flat',
    description: 'Clean studio reference with neutral response.',
    bands: [0, 0, 0, 0, 0],
    tubeWarmth: 15,
  },
  {
    id: 'tube-warm',
    name: 'Tube Warm',
    description: 'Rich vacuum-tube low mids with silky rolled highs.',
    bands: [3, 4.5, 1, -1.5, -3],
    tubeWarmth: 68,
  },
  {
    id: 'vinyl-lofi',
    name: 'Vinyl Lo-Fi',
    description: 'Dusty late-night crate warmth with soft analog roll-off.',
    bands: [2.5, 3.5, -1, -3.5, -6.5],
    tubeWarmth: 84,
  },
  {
    id: 'bass-boost',
    name: 'Bass Boost',
    description: 'Deep sub-bass shelf and punchy warm kick.',
    bands: [8.5, 4, -0.5, 1, 1.5],
    tubeWarmth: 38,
  },
  {
    id: 'jazz-club',
    name: 'Jazz Club',
    description: 'Intimate Rhodes keys, upright bass, and brushed snare.',
    bands: [3.5, 2, 3.5, 1.5, -1],
    tubeWarmth: 52,
  },
  {
    id: 'crisp-hifi',
    name: 'Crisp Hi-Fi',
    description: 'Open upper-mid presence and sparkling treble air.',
    bands: [2, -1, 1, 4.5, 6.5],
    tubeWarmth: 20,
  },
  {
    id: 'midnight',
    name: 'Midnight',
    description: 'Gentle low-volume contour for quiet late-night listening.',
    bands: [4, 2.5, -2.5, -4, -7],
    tubeWarmth: 58,
  },
];

export const DEFAULT_TUBE_AMP_EQ: TubeAmpEqState = {
  enabled: true,
  presetId: 'tube-warm',
  bands: [3, 4.5, 1, -1.5, -3],
  customBands: [3, 4.5, 1, -1.5, -3],
  tubeWarmth: 68,
  customTubeWarmth: 68,
  applyToAmbient: false,
};

export function getEqPresetById(id: Exclude<EqPresetId, 'custom'>): EqPresetDefinition {
  return EQ_PRESETS.find((p) => p.id === id) ?? EQ_PRESETS[0];
}
