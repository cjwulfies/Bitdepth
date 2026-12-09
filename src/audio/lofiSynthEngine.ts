import type { TrackItem } from '../types/bitdepth';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class LofiSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private warmthFilter: BiquadFilterNode | null = null;
  private stepTimer: number | null = null;
  private currentTrack: TrackItem | null = null;
  private isPlaying = false;
  private stepIndex = 0;
  private elapsedMs = 0;
  private lastTickTime = 0;
  private volume = 0.68;
  private onBeatCallback: (() => void) | null = null;
  private onTrackEndCallback: (() => void) | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.warmthFilter = this.ctx.createBiquadFilter();
      this.warmthFilter.type = 'lowpass';
      this.warmthFilter.frequency.value = 1400;
      this.warmthFilter.Q.value = 0.6;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.warmthFilter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setCallbacks(onBeat: () => void, onTrackEnd: () => void): void {
    this.onBeatCallback = onBeat;
    this.onTrackEndCallback = onTrackEnd;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public setAmpWarmthBoost(boosted: boolean): void {
    if (!this.ctx || !this.warmthFilter) return;
    const baseHz = this.currentTrack?.lofiPreset?.warmthHz ?? 1400;
    this.warmthFilter.frequency.setTargetAtTime(
      boosted ? baseHz * 1.35 : baseHz,
      this.ctx.currentTime,
      0.15
    );
  }

  public getProgressMs(): number {
    if (!this.currentTrack) return 0;
    if (!this.isPlaying) return this.elapsedMs;
    const delta = performance.now() - this.lastTickTime;
    return Math.min(this.currentTrack.durationMs, this.elapsedMs + delta);
  }

  public seek(ms: number): void {
    if (!this.currentTrack) return;
    this.elapsedMs = Math.max(0, Math.min(this.currentTrack.durationMs, ms));
    this.lastTickTime = performance.now();
    const bpm = this.currentTrack.lofiPreset?.bpm ?? 74;
    const eighthMs = (60 / bpm / 2) * 1000;
    this.stepIndex = Math.floor(this.elapsedMs / eighthMs) % 32;
  }

  public play(track: TrackItem, resetPosition = true): void {
    const ctx = this.ensureContext();
    this.currentTrack = track;
    if (resetPosition) {
      this.elapsedMs = 0;
      this.stepIndex = 0;
    }

    const preset = track.lofiPreset;
    if (preset && this.warmthFilter) {
      this.warmthFilter.frequency.setTargetAtTime(preset.warmthHz, ctx.currentTime, 0.1);
    }

    this.isPlaying = true;
    this.lastTickTime = performance.now();
    this.scheduleNextStep();
  }

  public pause(): void {
    if (this.isPlaying) {
      this.elapsedMs = this.getProgressMs();
    }
    this.isPlaying = false;
    if (this.stepTimer !== null) {
      window.clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
  }

  public resume(): void {
    if (!this.currentTrack) return;
    this.play(this.currentTrack, false);
  }

  private scheduleNextStep(): void {
    if (this.stepTimer !== null) {
      window.clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
    if (!this.isPlaying || !this.currentTrack?.lofiPreset) return;

    const preset = this.currentTrack.lofiPreset;
    const baseEighthMs = (60 / preset.bpm / 2) * 1000;
    const isOffbeat = this.stepIndex % 2 === 1;
    const stepDurationMs = isOffbeat
      ? baseEighthMs * (1 - preset.swing)
      : baseEighthMs * (1 + preset.swing);

    this.triggerStep(this.stepIndex, preset);

    if (this.stepIndex % 2 === 0 && this.onBeatCallback) {
      this.onBeatCallback();
    }

    this.stepIndex = (this.stepIndex + 1) % 32;

    this.stepTimer = window.setTimeout(() => {
      if (!this.isPlaying || !this.currentTrack) return;
      const now = performance.now();
      this.elapsedMs += now - this.lastTickTime;
      this.lastTickTime = now;

      if (this.elapsedMs >= this.currentTrack.durationMs) {
        this.elapsedMs = 0;
        this.stepIndex = 0;
        if (this.onTrackEndCallback) {
          this.onTrackEndCallback();
        }
        return;
      }

      this.scheduleNextStep();
    }, stepDurationMs);
  }

  private triggerStep(step: number, preset: NonNullable<TrackItem['lofiPreset']>): void {
    if (!this.ctx || !this.warmthFilter) return;
    const now = this.ctx.currentTime;
    const beatSec = 60 / preset.bpm;

    // 1. Warm Rhodes chord every 8 eighth-notes (1 bar)
    if (step % 8 === 0) {
      const chordIdx = Math.floor(step / 8) % preset.chords.length;
      const chord = preset.chords[chordIdx];
      chord.forEach((midi, i) => {
        this.playRhodesNote(midi, now + i * 0.022, beatSec * 3.7, 0.068);
      });
      // Warm deep bass root
      this.playBassNote(chord[0] - 12, now, beatSec * 3.4, 0.16);
    } else if (step % 8 === 5) {
      // Gentle syncopated bass walk
      const chordIdx = Math.floor(step / 8) % preset.chords.length;
      const chord = preset.chords[chordIdx];
      this.playBassNote(chord[0] - 5, now, beatSec * 1.1, 0.11);
    }

    // 2. 16-bit cozy chime/electric melody
    const melodyNote = preset.melodyPattern[step % preset.melodyPattern.length];
    if (melodyNote !== null && melodyNote !== undefined) {
      const octaveJitter = step >= 16 && step % 4 === 0 ? 0 : 0;
      this.playMelodyNote(melodyNote + octaveJitter, now, beatSec * 0.9, 0.055);
    }

    // 3. Dusty lo-fi drums
    const d = preset.drumIntensity;
    if (d > 0.05) {
      const barStep = step % 8;
      if (barStep === 0 || (barStep === 5 && step % 16 < 8)) {
        this.playKick(now, 0.24 * d);
      }
      if (barStep === 2 || barStep === 6) {
        this.playSoftSnare(now, 0.11 * d);
      }
      if (barStep % 2 === 1 || barStep === 0) {
        this.playHiHat(now, (barStep % 2 === 1 ? 0.045 : 0.028) * d);
      }
    }
  }

  private playRhodesNote(midi: number, start: number, duration: number, peak: number): void {
    if (!this.ctx || !this.warmthFilter) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const freq = midiToFreq(midi);
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, start);
    // Slight warm analog detune
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 1.0025, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.035);
    gain.gain.exponentialRampToValueAtTime(peak * 0.45, start + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.warmthFilter);

    osc1.start(start);
    osc2.start(start);
    osc1.stop(start + duration + 0.05);
    osc2.stop(start + duration + 0.05);
  }

  private playMelodyNote(midi: number, start: number, duration: number, peak: number): void {
    if (!this.ctx || !this.warmthFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    // Subtle SNES 16-bit pulse-triangle character softened by the warmth lowpass
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(midiToFreq(midi), start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain).connect(this.warmthFilter);
    osc.start(start);
    osc.stop(start + duration + 0.04);
  }

  private playBassNote(midi: number, start: number, duration: number, peak: number): void {
    if (!this.ctx || !this.warmthFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi), start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain).connect(this.warmthFilter);
    osc.start(start);
    osc.stop(start + duration + 0.04);
  }

  private playKick(start: number, peak: number): void {
    if (!this.ctx || !this.warmthFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, start);
    osc.frequency.exponentialRampToValueAtTime(42, start + 0.14);

    gain.gain.setValueAtTime(peak, start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.24);

    osc.connect(gain).connect(this.warmthFilter);
    osc.start(start);
    osc.stop(start + 0.25);
  }

  private playSoftSnare(start: number, peak: number): void {
    if (!this.ctx || !this.warmthFilter) return;
    const bufLen = Math.floor(this.ctx.sampleRate * 0.14);
    const buffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.28));
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1350;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peak, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);

    src.connect(bp).connect(gain).connect(this.warmthFilter);
    src.start(start);
  }

  private playHiHat(start: number, peak: number): void {
    if (!this.ctx || !this.warmthFilter) return;
    const bufLen = Math.floor(this.ctx.sampleRate * 0.045);
    const buffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.22));
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peak, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.045);

    src.connect(hp).connect(gain).connect(this.warmthFilter);
    src.start(start);
  }
}

export const lofiSynthEngine = new LofiSynthEngine();
