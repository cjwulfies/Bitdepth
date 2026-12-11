import type { AmbientChannelId, AmbientLevels } from '../types/bitdepth';
import { masterAudioBus } from './masterAudioBus';

class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private channelGains: Partial<Record<AmbientChannelId, GainNode>> = {};
  private isStarted = false;
  private isMuted = false;
  private masterVolume = 0.55;
  private currentLevels: AmbientLevels = {
    rain: 0,
    wind: 0,
    cityHum: 0,
    chatter: 0,
    vinylCrackle: 0,
    crickets: 0,
  };
  private cricketInterval: number | null = null;

  private ensureContext(): AudioContext {
    const ctx = masterAudioBus.ensureContext();
    this.ctx = ctx;
    return ctx;
  }

  private getBusTarget(): AudioNode {
    return masterAudioBus.getInputNode();
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    seconds: number,
    color: 'pink' | 'brown' | 'crackle'
  ): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (color === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.2;
      }
    } else if (color === 'pink') {
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
        b6 = white * 0.115926;
      }
    } else {
      for (let i = 0; i < length; i++) {
        let sample = (Math.random() * 2 - 1) * 0.012;
        const r = Math.random();
        if (r < 0.00045) {
          sample += (Math.random() * 2 - 1) * 0.42;
        } else if (r < 0.0022) {
          sample += (Math.random() * 2 - 1) * 0.14;
        }
        data[i] = sample;
      }
    }

    return buffer;
  }

  public initAndStart(levels: AmbientLevels, masterVol: number): void {
    this.currentLevels = { ...levels };
    this.masterVolume = masterVol;
    const ctx = this.ensureContext();

    if (this.isStarted) {
      this.applyLevels(levels);
      this.setMasterVolume(masterVol);
      return;
    }

    this.isStarted = true;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.isMuted ? 0 : masterVol;
    // Feed all ambient channels into the unified app MasterAudioBus
    this.masterGain.connect(this.getBusTarget());

    const pinkBuf = this.createNoiseBuffer(ctx, 4, 'pink');
    const brownBuf = this.createNoiseBuffer(ctx, 4, 'brown');
    const crackleBuf = this.createNoiseBuffer(ctx, 5, 'crackle');

    // 1. Window Rain
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = pinkBuf;
    rainSrc.loop = true;
    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 650;
    const rainLp = ctx.createBiquadFilter();
    rainLp.type = 'lowpass';
    rainLp.frequency.value = 3400;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainHp).connect(rainLp).connect(rainGain).connect(this.masterGain);
    rainSrc.start();
    this.channelGains.rain = rainGain;

    // 2. Evening Breeze
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = pinkBuf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 1.6;
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.13;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 160;
    windLfo.connect(windLfoGain).connect(windFilter.frequency);
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter).connect(windGain).connect(this.masterGain);
    windSrc.start();
    windLfo.start();
    this.channelGains.wind = windGain;

    // 3. Distant City Hum
    const citySrc = ctx.createBufferSource();
    citySrc.buffer = brownBuf;
    citySrc.loop = true;
    const cityLp = ctx.createBiquadFilter();
    cityLp.type = 'lowpass';
    cityLp.frequency.value = 210;
    const cityGain = ctx.createGain();
    cityGain.gain.value = 0;
    citySrc.connect(cityLp).connect(cityGain).connect(this.masterGain);
    citySrc.start();
    this.channelGains.cityHum = cityGain;

    // 4. Café Murmur
    const chatterSrc = ctx.createBufferSource();
    chatterSrc.buffer = pinkBuf;
    chatterSrc.loop = true;
    const chatterBp = ctx.createBiquadFilter();
    chatterBp.type = 'bandpass';
    chatterBp.frequency.value = 720;
    chatterBp.Q.value = 0.9;
    const chatterLfo = ctx.createOscillator();
    chatterLfo.frequency.value = 0.45;
    const chatterLfoGain = ctx.createGain();
    chatterLfoGain.gain.value = 180;
    chatterLfo.connect(chatterLfoGain).connect(chatterBp.frequency);
    const chatterGain = ctx.createGain();
    chatterGain.gain.value = 0;
    chatterSrc.connect(chatterBp).connect(chatterGain).connect(this.masterGain);
    chatterSrc.start();
    chatterLfo.start();
    this.channelGains.chatter = chatterGain;

    // 5. Analog Vinyl Crackle
    const crackleSrc = ctx.createBufferSource();
    crackleSrc.buffer = crackleBuf;
    crackleSrc.loop = true;
    const crackleHp = ctx.createBiquadFilter();
    crackleHp.type = 'highpass';
    crackleHp.frequency.value = 1200;
    const crackleGain = ctx.createGain();
    crackleGain.gain.value = 0;
    crackleSrc.connect(crackleHp).connect(crackleGain).connect(this.masterGain);
    crackleSrc.start();
    this.channelGains.vinylCrackle = crackleGain;

    // 6. Hill Crickets
    const cricketGain = ctx.createGain();
    cricketGain.gain.value = 0;
    cricketGain.connect(this.masterGain);
    this.channelGains.crickets = cricketGain;

    this.cricketInterval = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const lvl = this.currentLevels.crickets;
      if (lvl <= 0.02 || this.isMuted) return;
      if (Math.random() > 0.65) return;

      const now = this.ctx.currentTime;
      const pulses = 2 + Math.floor(Math.random() * 2);
      const baseFreq = 3950 + Math.random() * 350;
      for (let p = 0; p < pulses; p++) {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq, now + p * 0.075);
        env.gain.setValueAtTime(0.0001, now + p * 0.075);
        env.gain.linearRampToValueAtTime(0.032, now + p * 0.075 + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, now + p * 0.075 + 0.055);
        osc.connect(env).connect(cricketGain);
        osc.start(now + p * 0.075);
        osc.stop(now + p * 0.075 + 0.06);
      }
    }, 850);

    this.applyLevels(levels);
  }

  public applyLevels(levels: AmbientLevels): void {
    this.currentLevels = { ...levels };
    if (!this.ctx || !this.isStarted) return;

    const now = this.ctx.currentTime;
    const scales: Record<AmbientChannelId, number> = {
      rain: 0.42,
      wind: 0.5,
      cityHum: 0.48,
      chatter: 0.34,
      vinylCrackle: 0.32,
      crickets: 0.85,
    };

    (Object.keys(levels) as AmbientChannelId[]).forEach((ch) => {
      const node = this.channelGains[ch];
      if (node) {
        const target = Math.max(0, Math.min(1, levels[ch])) * scales[ch];
        node.gain.cancelScheduledValues(now);
        node.gain.setTargetAtTime(target, now, 0.22);
      }
    });
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.masterVolume, now, 0.08);
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    this.setMasterVolume(this.masterVolume);
  }

  // --- Cozy Synthesized One-Shot Sound Effects (routed through unified MasterAudioBus) ---

  public playVinylDropSfx(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(this.getBusTarget());
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playCrateFlipSfx(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.045);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.35;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    noise.connect(bp).connect(gain).connect(this.getBusTarget());
    noise.start(now);
  }

  public playLampClickSfx(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.045);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain).connect(this.getBusTarget());
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playTelescopeClickSfx(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    [520, 680].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.07, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.09);
      osc.connect(gain).connect(this.getBusTarget());
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.1);
    });
  }

  public playEspressoSteamSfx(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const buf = this.createNoiseBuffer(ctx, 1.4, 'pink');
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.frequency.linearRampToValueAtTime(3400, now + 0.7);
    bp.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    src.connect(bp).connect(gain).connect(this.getBusTarget());
    src.start(now);
    src.stop(now + 1.4);
  }

  public playTrainRumbleSfx(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const buf = this.createNoiseBuffer(ctx, 2.2, 'brown');
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.15);
    src.connect(lp).connect(gain).connect(this.getBusTarget());
    src.start(now);
    src.stop(now + 2.2);
  }

  public playBeanGrindSfx(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const dur = 0.72;
    // Rhythmic burr grinder buzz + crunchy bean granules
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.linearRampToValueAtTime(142, now + 0.14);
    osc.frequency.linearRampToValueAtTime(126, now + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 540;
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.085, now + 0.08);
    oscGain.gain.setValueAtTime(0.08, now + dur - 0.14);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(lp).connect(oscGain).connect(this.getBusTarget());
    osc.start(now);
    osc.stop(now + dur + 0.02);

    const buf = this.createNoiseBuffer(ctx, dur, 'crackle');
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450;
    bp.Q.value = 1.1;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.26, now + 0.06);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp).connect(nGain).connect(this.getBusTarget());
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  public playLiquidPourSfx(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const dur = 0.85;
    const buf = this.createNoiseBuffer(ctx, dur, 'pink');
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.frequency.exponentialRampToValueAtTime(1280, now + dur);
    bp.Q.value = 2.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.1);
    gain.gain.setValueAtTime(0.16, now + dur - 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp).connect(gain).connect(this.getBusTarget());
    src.start(now);
    src.stop(now + dur + 0.03);
  }

  public playMilkSteamSfx(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const dur = 1.05;
    const buf = this.createNoiseBuffer(ctx, dur, 'pink');
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.exponentialRampToValueAtTime(1550, now + dur);
    bp.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.12);
    gain.gain.setValueAtTime(0.13, now + dur - 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp).connect(gain).connect(this.getBusTarget());
    src.start(now);
    src.stop(now + dur + 0.03);
  }

  public playToppingSprinkleSfx(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    [740, 980, 1240].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(0.06, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.075);
      osc.connect(gain).connect(this.getBusTarget());
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.085);
    });
  }

  public playCupServeSfx(): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    // Cozy 16-bit SNES café ding + warm major triad chime
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      gain.gain.setValueAtTime(0.001, now + idx * 0.065);
      gain.gain.linearRampToValueAtTime(0.09, now + idx * 0.065 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.24);
      osc.connect(gain).connect(this.getBusTarget());
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.26);
    });
  }

  public dispose(): void {
    if (this.cricketInterval !== null) {
      window.clearInterval(this.cricketInterval);
      this.cricketInterval = null;
    }
    this.isStarted = false;
  }
}

export const soundscapeEngine = new SoundscapeEngine();
