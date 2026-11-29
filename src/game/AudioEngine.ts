/**
 * 100% Procedural Web Audio API sound synthesizer for Stormpass.
 * Synthesizes engine harmonics, nitro turbine surge, wind/road roar,
 * near-miss Doppler whoosh + ascending chime, guardrail sparks scrape, and crash crunch.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOscA: OscillatorNode | null = null;
  private engineOscB: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private windNoiseSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private scrapeNoiseSource: AudioBufferSourceNode | null = null;
  private scrapeGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private initialized = false;
  private activeRunning = false;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : 0.42;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /**
   * Must be called inside a user gesture (click / keydown) to unlock browser audio.
   */
  unlock(): void {
    if (!this.initialized) {
      this.setupGraph();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private setupGraph(): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Shared 2-second white noise buffer
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = noiseBuffer;

      // Continuous engine dual-oscillator drone
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 260;
      engFilter.Q.value = 2.2;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0;
      engFilter.connect(engGain);
      engGain.connect(master);

      const oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.value = 62;
      oscA.connect(engFilter);

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 124;
      oscB.connect(engFilter);

      oscA.start();
      oscB.start();

      this.engineOscA = oscA;
      this.engineOscB = oscB;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Continuous wind / nitro roar loop
      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 420;
      windFilter.Q.value = 0.7;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.0;

      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSource.start();

      this.windNoiseSource = windSource;
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Continuous metallic rail scrape channel (gated via gain)
      const scrapeSource = ctx.createBufferSource();
      scrapeSource.buffer = noiseBuffer;
      scrapeSource.loop = true;

      const scrapeFilter = ctx.createBiquadFilter();
      scrapeFilter.type = 'bandpass';
      scrapeFilter.frequency.value = 2100;
      scrapeFilter.Q.value = 4.2;

      const scrapeGain = ctx.createGain();
      scrapeGain.gain.value = 0.0;

      scrapeSource.connect(scrapeFilter);
      scrapeFilter.connect(scrapeGain);
      scrapeGain.connect(master);
      scrapeSource.start();

      this.scrapeNoiseSource = scrapeSource;
      this.scrapeGain = scrapeGain;

      this.initialized = true;
    } catch {
      // Gracefully operate silently if AudioContext cannot initialize
    }
  }

  /**
   * Modulates continuous engine/wind/scrape synth per frame.
   */
  updateContinuous(
    speedRatio: number,
    nitroActive: boolean,
    scrapingRail: boolean,
    isPlaying: boolean,
  ): void {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    if (!isPlaying) {
      if (this.activeRunning) {
        this.activeRunning = false;
        this.engineGain?.gain.setTargetAtTime(0, now, 0.08);
        this.windGain?.gain.setTargetAtTime(0, now, 0.08);
        this.scrapeGain?.gain.setTargetAtTime(0, now, 0.04);
      }
      return;
    }

    this.activeRunning = true;
    const clamped = Math.max(0, Math.min(1.4, speedRatio));
    const baseFreq = 58 + clamped * 96 + (nitroActive ? 34 : 0);

    this.engineOscA?.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineOscB?.frequency.setTargetAtTime(baseFreq * 1.995, now, 0.05);
    this.engineFilter?.frequency.setTargetAtTime(
      220 + clamped * 520 + (nitroActive ? 450 : 0),
      now,
      0.06,
    );
    this.engineGain?.gain.setTargetAtTime(
      0.13 + clamped * 0.07 + (nitroActive ? 0.05 : 0),
      now,
      0.06,
    );

    // Wind & nitro whoosh
    this.windFilter?.frequency.setTargetAtTime(
      340 + clamped * 680 + (nitroActive ? 920 : 0),
      now,
      0.08,
    );
    this.windGain?.gain.setTargetAtTime(
      0.03 + clamped * 0.09 + (nitroActive ? 0.14 : 0),
      now,
      0.06,
    );

    // Metallic rail scrape
    this.scrapeGain?.gain.setTargetAtTime(scrapingRail ? 0.24 : 0, now, 0.025);
  }

  /**
   * Synthesized Doppler air-whoosh + crisp harmonic chime rising in pitch with combo.
   */
  playNearMiss(combo: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Air Doppler whoosh
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.26);

    const whooshGain = this.ctx.createGain();
    whooshGain.gain.setValueAtTime(0.001, now);
    whooshGain.gain.linearRampToValueAtTime(0.28, now + 0.045);
    whooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    noise.connect(filter);
    filter.connect(whooshGain);
    whooshGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.3);

    // 2. Harmonic combo chime (pentatonic rise)
    const semitones = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
    const step = semitones[Math.min(combo - 1, semitones.length - 1)] ?? 0;
    const freq = 523.25 * Math.pow(2, step / 12);

    const chimeOsc = this.ctx.createOscillator();
    chimeOsc.type = 'triangle';
    chimeOsc.frequency.setValueAtTime(freq, now);
    chimeOsc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.12);

    const chimeGain = this.ctx.createGain();
    chimeGain.gain.setValueAtTime(0.001, now);
    chimeGain.gain.linearRampToValueAtTime(0.24, now + 0.015);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    chimeOsc.connect(chimeGain);
    chimeGain.connect(this.masterGain);
    chimeOsc.start(now);
    chimeOsc.stop(now + 0.38);
  }

  /**
   * Low-end metallic impact crunch on traffic crash.
   */
  playCrash(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Low impact thud
    const subOsc = this.ctx.createOscillator();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(115, now);
    subOsc.frequency.exponentialRampToValueAtTime(26, now + 0.42);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.55, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.5);

    // Broadband metallic crunch
    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1850, now);
    filter.frequency.exponentialRampToValueAtTime(190, now + 0.55);

    const crunchGain = this.ctx.createGain();
    crunchGain.gain.setValueAtTime(0.6, now);
    crunchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    crunch.connect(filter);
    filter.connect(crunchGain);
    crunchGain.connect(this.masterGain);
    crunch.start(now);
    crunch.stop(now + 0.6);
  }

  dispose(): void {
    try {
      this.engineOscA?.stop();
      this.engineOscB?.stop();
      this.windNoiseSource?.stop();
      this.scrapeNoiseSource?.stop();
    } catch {
      // Already stopped
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
