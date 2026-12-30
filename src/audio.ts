import { STORAGE_MUTE_KEY } from './themes';

class ChooserAudioEngine {
  private audioCtx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;

  constructor() {
    let initial = false;
    try {
      initial = localStorage.getItem(STORAGE_MUTE_KEY) === '1';
    } catch {
      initial = false;
    }
    this.muted = initial;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      try {
        this.audioCtx = new Ctx();
      } catch {
        return null;
      }
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.audioCtx) {
      try {
        const length = Math.floor(this.audioCtx.sampleRate * 0.04);
        const buffer = this.audioCtx.createBuffer(1, length, this.audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
        }
        this.noiseBuffer = buffer;
      } catch {
        this.noiseBuffer = null;
      }
    }
    return this.audioCtx;
  }

  private vibrate(pattern: number | number[]) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Gracefully no-op on unsupported browsers (e.g., iOS Safari)
      }
    }
  }

  unlock() {
    this.ensureContext();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(value: boolean) {
    this.muted = Boolean(value);
    try {
      localStorage.setItem(STORAGE_MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }

  playPlace(indexHint = 0) {
    this.vibrate(10);
    if (this.muted) return;
    const ac = this.ensureContext();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const baseFreq = 260 + (indexHint % 5) * 26;

      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq * 1.4, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.038);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.055);

      if (this.noiseBuffer) {
        const src = ac.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ac.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1550, now);
        filter.Q.setValueAtTime(2.2, now);
        const nGain = ac.createGain();
        nGain.gain.setValueAtTime(0.07, now);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
        src.connect(filter);
        filter.connect(nGain);
        nGain.connect(ac.destination);
        src.start(now);
      }
    } catch {
      // Ignore audio failures
    }
  }

  playLift() {
    if (this.muted) return;
    const ac = this.ensureContext();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(118, now + 0.032);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.05, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.04);
    } catch {
      // Ignore audio failures
    }
  }

  playTick(step: number) {
    this.vibrate(step === 1 ? 20 : 12);
    if (this.muted) return;
    const ac = this.ensureContext();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const freqMap: Record<number, number> = { 3: 493.88, 2: 587.33, 1: 659.25 };
      const freq = freqMap[step] ?? 523.25;

      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.97, now + 0.055);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1750, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(step === 1 ? 0.12 : 0.09, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.072);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } catch {
      // Ignore audio failures
    }
  }

  playLock(count: number) {
    this.vibrate([24, 34, 42]);
    if (this.muted) return;
    const ac = this.ensureContext();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const notes =
        count === 1
          ? [523.25, 783.99]
          : count === 2
            ? [523.25, 659.25, 783.99]
            : [523.25, 659.25, 783.99, 1046.5];

      notes.forEach((freq, i) => {
        const start = now + i * 0.032;
        const osc = ac.createOscillator();
        const harmonic = ac.createOscillator();
        const gain = ac.createGain();
        const hGain = ac.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        harmonic.type = 'triangle';
        harmonic.frequency.setValueAtTime(freq * 2, start);

        const peak = 0.11 / Math.sqrt(notes.length);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(peak, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.72);

        hGain.gain.setValueAtTime(0.0001, start);
        hGain.gain.linearRampToValueAtTime(peak * 0.14, start + 0.008);
        hGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);

        osc.connect(gain);
        harmonic.connect(hGain);
        hGain.connect(gain);
        gain.connect(ac.destination);

        osc.start(start);
        harmonic.start(start);
        osc.stop(start + 0.76);
        harmonic.stop(start + 0.28);
      });
    } catch {
      // Ignore audio failures
    }
  }

  playOrderCascade(count: number) {
    this.vibrate([20, 28, 30]);
    if (this.muted) return;
    const ac = this.ensureContext();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const scale = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5];
      const steps = Math.min(count, scale.length);
      for (let i = 0; i < steps; i++) {
        const start = now + i * 0.065;
        const freq = scale[i];
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, start);
        const peak = i === 0 ? 0.12 : 0.075;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(peak, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + (i === 0 ? 0.44 : 0.28));
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(start);
        osc.stop(start + 0.48);
      }
    } catch {
      // Ignore audio failures
    }
  }
}

export const audioEngine = new ChooserAudioEngine();
