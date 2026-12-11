import type { EqBandGains, TubeAmpEqState } from '../types/bitdepth';

const EQ_BAND_SPECS: Array<{ freq: number; type: BiquadFilterType; q: number }> = [
  { freq: 60, type: 'lowshelf', q: 0.7 },
  { freq: 250, type: 'peaking', q: 1.1 },
  { freq: 1000, type: 'peaking', q: 1.1 },
  { freq: 4000, type: 'peaking', q: 1.1 },
  { freq: 12000, type: 'highshelf', q: 0.7 },
];

function createTubeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const k = Math.max(0, Math.min(100, amount)) * 0.36;
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / samples - 1;
    if (k <= 0.1) {
      curve[i] = x;
    } else {
      const driven = ((1 + k * 0.25) * x) / (1 + k * 0.25 * Math.abs(x));
      curve[i] = Math.max(-1, Math.min(1, driven + 0.012 * (k / 36) * x * x));
    }
  }
  return curve;
}

/**
 * Single unified Web Audio master bus for all Bitdepth application audio:
 * built-in music playback, room ambient soundscapes, interactive SFX,
 * minigame audio, and HTML5 preview streams all sum here before passing
 * through the 5-band Tube Amp EQ, vacuum-tube warmth stage, limiter, and analyser.
 */
class MasterAudioBus {
  private ctx: AudioContext | null = null;
  private masterInput: GainNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private tubeShaper: WaveShaperNode | null = null;
  private tubeSheenFilter: BiquadFilterNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaElementSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

  private eqEnabled = true;
  private eqBands: EqBandGains = [0, 0, 0, 0, 0];
  private tubeWarmth = 15;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterInput = this.ctx.createGain();
      this.masterInput.gain.value = 1;

      this.eqFilters = EQ_BAND_SPECS.map((spec) => {
        const filter = this.ctx!.createBiquadFilter();
        filter.type = spec.type;
        filter.frequency.value = spec.freq;
        filter.Q.value = spec.q;
        filter.gain.value = 0;
        return filter;
      });

      this.tubeShaper = this.ctx.createWaveShaper();
      this.tubeShaper.oversample = '2x';
      this.tubeShaper.curve = createTubeDriveCurve(this.eqEnabled ? this.tubeWarmth : 0);

      // Gentle analog high-frequency sheen filter controlled by Tube Warmth
      this.tubeSheenFilter = this.ctx.createBiquadFilter();
      this.tubeSheenFilter.type = 'lowpass';
      this.tubeSheenFilter.frequency.value = 18000;
      this.tubeSheenFilter.Q.value = 0.5;

      // Soft master limiter so +12 dB EQ boosts on summed streams never clip
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -3;
      this.limiter.knee.value = 12;
      this.limiter.ratio.value = 6;
      this.limiter.attack.value = 0.005;
      this.limiter.release.value = 0.12;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.78;

      // Unified chain: masterInput -> 5-band EQ -> tubeShaper -> tubeSheen -> limiter -> analyser -> speakers
      let tail: AudioNode = this.masterInput;
      for (const eqNode of this.eqFilters) {
        tail.connect(eqNode);
        tail = eqNode;
      }
      tail.connect(this.tubeShaper);
      this.tubeShaper.connect(this.tubeSheenFilter);
      this.tubeSheenFilter.connect(this.limiter);
      this.limiter.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.syncEqNodes();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getInputNode(): GainNode {
    this.ensureContext();
    return this.masterInput!;
  }

  /**
   * Routes an HTMLAudioElement (e.g. preview playback) into the unified master EQ bus.
   * Returns true if attached successfully.
   */
  public connectMediaElement(el: HTMLMediaElement): boolean {
    try {
      const ctx = this.ensureContext();
      let source = this.mediaElementSources.get(el);
      if (!source) {
        source = ctx.createMediaElementSource(el);
        this.mediaElementSources.set(el, source);
      }
      source.connect(this.masterInput!);
      return true;
    } catch {
      return false;
    }
  }

  private syncEqNodes(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    this.eqFilters.forEach((filter, idx) => {
      const targetDb = this.eqEnabled
        ? Math.max(-12, Math.min(12, this.eqBands[idx] ?? 0))
        : 0;
      filter.gain.setTargetAtTime(targetDb, now, 0.04);
    });

    if (this.tubeShaper) {
      this.tubeShaper.curve = createTubeDriveCurve(this.eqEnabled ? this.tubeWarmth : 0);
    }

    if (this.tubeSheenFilter) {
      // Smoothly rolls ultra-highs slightly at high warmth while staying open when treble is boosted
      const trebleBoost = this.eqEnabled ? Math.max(0, this.eqBands[3], this.eqBands[4]) : 0;
      const baseCutoff = this.eqEnabled
        ? 18500 - (this.tubeWarmth / 100) * 8500 + trebleBoost * 450
        : 20000;
      const clampedCutoff = Math.max(4500, Math.min(20000, baseCutoff));
      this.tubeSheenFilter.frequency.setTargetAtTime(clampedCutoff, now, 0.08);
    }
  }

  public applyEqState(eq: Pick<TubeAmpEqState, 'enabled' | 'bands' | 'tubeWarmth'>): void {
    this.eqEnabled = eq.enabled;
    this.eqBands = [...eq.bands] as EqBandGains;
    this.tubeWarmth = Math.max(0, Math.min(100, eq.tubeWarmth));
    this.syncEqNodes();
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.ctx || this.ctx.state !== 'running') return false;
    this.analyser.getByteFrequencyData(target);
    // Check if there is any audible energy on the unified bus
    let sum = 0;
    for (let i = 0; i < target.length; i += 1) {
      sum += target[i];
    }
    return sum > 0;
  }
}

export const masterAudioBus = new MasterAudioBus();
