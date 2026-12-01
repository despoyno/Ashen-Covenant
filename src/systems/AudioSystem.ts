import type { HeroId } from '../core/types';

export type MusicMood = 'menu' | 'combat' | 'paused';

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private volume = 0.55;
  private lastSoundTime = new Map<string, number>();

  private musicMood: MusicMood = 'menu';
  private musicStarted = false;
  private musicTimer = 0;
  private stepIdx = 0;
  private forgeActive = false;
  private forgeTimer = 0;

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.06);
    }
    if (this.musicGain && this.ctx) {
      const target = this.musicMood === 'paused' ? 0.14 : this.musicMood === 'combat' ? 0.28 : 0.22;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
  }

  setMusicMood(mood: MusicMood): void {
    this.musicMood = mood;
    if (this.musicGain && this.ctx) {
      const target = mood === 'paused' ? 0.12 : mood === 'combat' ? 0.3 : 0.22;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
    }
  }

  unlockAndStartAmbient(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.musicStarted) return;
    this.musicStarted = true;
    this.scheduleMusicStep();
  }

  private ensureContext(): AudioContext | null {
    if (this.volume <= 0.01) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Cathedral impulse reverb for orchestral / serious acoustic depth
      const irLen = Math.floor(this.ctx.sampleRate * 2.2);
      const irBuf = this.ctx.createBuffer(2, irLen, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = irBuf.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < irLen; i++) {
          const decay = Math.pow(1 - i / irLen, 2.6);
          const white = Math.random() * 2 - 1;
          lp = lp * 0.72 + white * 0.28; // warm dark hall tail
          data[i] = lp * decay * 0.6;
        }
      }
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = irBuf;
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.42;
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.22;
      this.musicGain.connect(this.masterGain);
      this.musicGain.connect(this.reverbSend);

      // Reusable 1-second noise buffer for foley impacts & steel whooshes
      const nLen = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
      const nData = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < nLen; i++) {
        nData[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playFilteredNoise(
    ctx: AudioContext,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    reverbAmt = 0.25,
    q = 1.4
  ): void {
    if (!this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.015, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    src.connect(filter).connect(g);
    g.connect(this.outNode(ctx));
    if (this.reverbSend && reverbAmt > 0) {
      const rg = ctx.createGain();
      rg.gain.value = reverbAmt;
      g.connect(rg).connect(this.reverbSend);
    }

    src.start(now);
    src.stop(now + duration + 0.02);
  }

  private playWarmVoice(
    ctx: AudioContext,
    freq: number,
    duration: number,
    gainPeak: number,
    cutoff = 420,
    attack = 0.45,
    delay = 0,
    bus?: AudioNode
  ): void {
    const now = ctx.currentTime + delay;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq * 0.997, now);
    o2.frequency.setValueAtTime(freq * 1.003, now);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoff, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    o1.connect(lp);
    o2.connect(lp);
    lp.connect(g).connect(bus ?? this.outNode(ctx));

    o1.start(now);
    o2.start(now);
    o1.stop(now + duration + 0.05);
    o2.stop(now + duration + 0.05);
  }

  private scheduleMusicStep = (): void => {
    if (!this.musicStarted) return;
    const ctx = this.ctx;
    const bus = this.musicGain;
    if (ctx && bus && this.volume > 0.01 && ctx.state === 'running') {
      // Solemn dark orchestral progression (D minor -> C -> Bb -> A)
      const chords: Array<[number, number, number]> = [
        [73.42, 110.0, 174.61],
        [65.41, 98.0, 164.81],
        [58.27, 87.31, 146.83],
        [55.0, 82.41, 138.59],
      ];
      const chord = chords[Math.floor(this.stepIdx / 4) % chords.length];

      if (this.stepIdx % 4 === 0) {
        const cutoff = this.musicMood === 'combat' ? 460 : this.musicMood === 'paused' ? 240 : 320;
        this.playWarmVoice(ctx, chord[0], 4.2, 0.14, cutoff, 0.9, 0, bus);
        this.playWarmVoice(ctx, chord[1], 4.0, 0.09, cutoff, 1.0, 0.06, bus);
        if (this.musicMood !== 'paused') {
          this.playWarmVoice(ctx, chord[2], 3.8, 0.06, cutoff + 120, 1.1, 0.14, bus);
        }
      }

      // Distant solemn cathedral bell / bowed harmonic every 4 steps in menu & combat
      if (this.musicMood !== 'paused' && this.stepIdx % 4 === 2) {
        const now = ctx.currentTime;
        const bell = ctx.createOscillator();
        const bellSub = ctx.createOscillator();
        const bg = ctx.createGain();
        bell.type = 'sine';
        bellSub.type = 'sine';
        bell.frequency.setValueAtTime(chord[2] * 2, now);
        bellSub.frequency.setValueAtTime(chord[2] * 3.01, now);
        bg.gain.setValueAtTime(0.0008, now);
        bg.gain.linearRampToValueAtTime(0.032, now + 0.04);
        bg.gain.exponentialRampToValueAtTime(0.0008, now + 2.4);
        bell.connect(bg);
        bellSub.connect(bg);
        bg.connect(bus);
        bell.start(now);
        bellSub.start(now);
        bell.stop(now + 2.5);
        bellSub.stop(now + 2.5);
      }

      // Deep cinematic war-drum heartbeat in combat
      if (this.musicMood === 'combat' && this.stepIdx % 2 === 0) {
        const now = ctx.currentTime;
        const drum = ctx.createOscillator();
        const dg = ctx.createGain();
        drum.type = 'sine';
        drum.frequency.setValueAtTime(78, now);
        drum.frequency.exponentialRampToValueAtTime(34, now + 0.22);
        dg.gain.setValueAtTime(0.16, now);
        dg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        drum.connect(dg).connect(bus);
        drum.start(now);
        drum.stop(now + 0.26);
      }

      this.stepIdx++;
    }

    const interval = this.musicMood === 'combat' ? 540 : 1050;
    this.musicTimer = window.setTimeout(this.scheduleMusicStep, interval);
  };

  private canPlay(key: string, minIntervalMs: number): boolean {
    const now = performance.now();
    const prev = this.lastSoundTime.get(key) ?? 0;
    if (now - prev < minIntervalMs) return false;
    this.lastSoundTime.set(key, now);
    return true;
  }

  private outNode(ctx: AudioContext): AudioNode {
    return this.masterGain ?? ctx.destination;
  }

  playMenuOpen(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Soft stone seal open + low warm resonance
    this.playFilteredNoise(ctx, 0.14, 'bandpass', 500, 220, 0.04, 0.35, 1.8);
    this.playWarmVoice(ctx, 146.83, 0.55, 0.06, 360, 0.05, 0);
  }

  playHeroSwitch(heroId: HeroId): void {
    if (!this.canPlay('hero_switch', 90)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (heroId === 'paladin') {
      this.playSwordSalute(ctx);
    } else if (heroId === 'saint') {
      this.playSaintChime(ctx);
    } else {
      this.playGrimoireOpen(ctx);
    }
  }

  private playSwordSalute(ctx: AudioContext): void {
    const now = ctx.currentTime;
    // Heavy metallic blade draw + armor lock
    this.playFilteredNoise(ctx, 0.24, 'bandpass', 2600, 1100, 0.08, 0.4, 3.0);
    this.playWarmVoice(ctx, 146.83, 0.85, 0.075, 420, 0.04, 0);
    const ring = ctx.createOscillator();
    const rg = ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(1180, now);
    ring.frequency.exponentialRampToValueAtTime(920, now + 0.35);
    rg.gain.setValueAtTime(0.032, now);
    rg.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);
    ring.connect(rg).connect(this.outNode(ctx));
    if (this.reverbSend) rg.connect(this.reverbSend);
    ring.start(now);
    ring.stop(now + 0.4);
  }

  private playSaintChime(ctx: AudioContext): void {
    const now = ctx.currentTime;
    // Sacred cathedral chime + warm choir harmonic
    this.playWarmVoice(ctx, 174.61, 1.0, 0.07, 520, 0.06, 0);
    [523.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      g.gain.setValueAtTime(0.03 / (i + 1), now + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.85);
      osc.connect(g).connect(this.outNode(ctx));
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(now + i * 0.045);
      osc.stop(now + 0.9);
    });
  }

  private playGrimoireOpen(ctx: AudioContext): void {
    // Fluttering parchment pages + arcane star shimmer
    this.playFilteredNoise(ctx, 0.16, 'bandpass', 2400, 1200, 0.055, 0.35, 2.2);
    this.playWarmVoice(ctx, 164.81, 0.9, 0.065, 580, 0.05, 0.04);
    this.playWarmVoice(ctx, 246.94, 0.9, 0.045, 720, 0.08, 0.08);
  }

  playBookSlam(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp leather cover slap + heavy tome thump + short cathedral tail
    this.playFilteredNoise(ctx, 0.065, 'bandpass', 1450, 340, 0.18, 0.42, 1.3);
    this.playFilteredNoise(ctx, 0.04, 'highpass', 2200, 900, 0.1, 0.25, 0.9);
    const thump = ctx.createOscillator();
    const tg = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(165, now);
    thump.frequency.exponentialRampToValueAtTime(48, now + 0.09);
    tg.gain.setValueAtTime(0.22, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    thump.connect(tg).connect(this.outNode(ctx));
    if (this.reverbSend) tg.connect(this.reverbSend);
    thump.start(now);
    thump.stop(now + 0.12);
  }

  playForge(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Metallic anvil ring + hammer thud
    this.playFilteredNoise(ctx, 0.08, 'lowpass', 1800, 320, 0.12, 0.4, 1.0);
    [618, 946, 1522].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.055 / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
      osc.connect(g).connect(this.outNode(ctx));
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(now);
      osc.stop(now + 0.75);
    });
  }

  playShieldKnock(): void {
    if (!this.canPlay('shield_knock', 140)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Tactile gauntleted knock against heavy steel-trimmed oak tower shield
    this.playFilteredNoise(ctx, 0.055, 'bandpass', 620, 220, 0.09, 0.34, 1.5);
    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(165, now);
    body.frequency.exponentialRampToValueAtTime(72, now + 0.085);
    bg.gain.setValueAtTime(0.11, now);
    bg.gain.exponentialRampToValueAtTime(0.0008, now + 0.1);
    body.connect(bg).connect(this.outNode(ctx));
    if (this.reverbSend) bg.connect(this.reverbSend);
    body.start(now);
    body.stop(now + 0.11);

    const clang = ctx.createOscillator();
    const cg = ctx.createGain();
    clang.type = 'sine';
    clang.frequency.setValueAtTime(420, now);
    clang.frequency.exponentialRampToValueAtTime(340, now + 0.18);
    cg.gain.setValueAtTime(0.025, now);
    cg.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);
    clang.connect(cg).connect(this.outNode(ctx));
    if (this.reverbSend) cg.connect(this.reverbSend);
    clang.start(now);
    clang.stop(now + 0.21);
  }

  private scheduleForgeStrike = (): void => {
    if (!this.forgeActive) return;
    const ctx = this.ctx;
    if (ctx && this.volume > 0.01 && ctx.state === 'running') {
      const now = ctx.currentTime;
      const pitchShift = 0.94 + Math.random() * 0.12;
      // Distant blacksmith hammer-on-anvil ring + soft hearth coal hiss
      this.playFilteredNoise(ctx, 0.14, 'bandpass', 1200, 380, 0.045, 0.38, 1.3);
      [560 * pitchShift, 875 * pitchShift, 1390 * pitchShift].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.032 / (idx + 1), now);
        g.gain.exponentialRampToValueAtTime(0.0006, now + 0.65);
        osc.connect(g).connect(this.outNode(ctx));
        if (this.reverbSend) g.connect(this.reverbSend);
        osc.start(now);
        osc.stop(now + 0.68);
      });
    }
    const nextDelay = Math.random() < 0.34 ? 520 + Math.random() * 180 : 1350 + Math.random() * 850;
    this.forgeTimer = window.setTimeout(this.scheduleForgeStrike, nextDelay);
  };

  startForgeAmbience(): void {
    this.ensureContext();
    if (this.forgeActive) return;
    this.forgeActive = true;
    this.forgeTimer = window.setTimeout(this.scheduleForgeStrike, 240);
  }

  stopForgeAmbience(): void {
    this.forgeActive = false;
    clearTimeout(this.forgeTimer);
  }

  playVictory(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [146.83, 220, 293.66, 369.99].forEach((freq, idx) => {
      this.playWarmVoice(ctx, freq, 1.6, 0.08, 720, 0.08, idx * 0.14);
    });
  }

  playDefeat(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [146.83, 130.81, 110.0, 98.0].forEach((freq, idx) => {
      this.playWarmVoice(ctx, freq, 1.3, 0.08, 280, 0.1, idx * 0.22);
    });
  }

  playSlash(): void {
    if (!this.canPlay('slash', 95)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Steel air slice + faint metallic ring
    this.playFilteredNoise(ctx, 0.13, 'bandpass', 1900, 480, 0.085, 0.2, 2.2);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.11);
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g).connect(this.outNode(ctx));
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playShoot(pitch = 420): void {
    if (!this.canPlay('shoot', 65)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Muted arcane whoosh / bow snap rather than laser chirp
    this.playFilteredNoise(ctx, 0.09, 'bandpass', pitch * 1.9, pitch * 0.8, 0.045, 0.25, 2.5);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch * 0.65, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.3, now + 0.08);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.outNode(ctx));
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playHit(isCrit = false): void {
    if (!this.canPlay('hit', 50)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playFilteredNoise(
      ctx,
      isCrit ? 0.09 : 0.055,
      'bandpass',
      isCrit ? 1250 : 780,
      260,
      isCrit ? 0.085 : 0.048,
      0.15,
      1.6
    );
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isCrit ? 145 : 105, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.07);
    gain.gain.setValueAtTime(isCrit ? 0.09 : 0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain).connect(this.outNode(ctx));
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playPickup(): void {
    if (!this.canPlay('pickup', 45)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.07);
    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.outNode(ctx));
    if (this.reverbSend) gain.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playLevelUp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [220, 293.66, 349.23, 440].forEach((freq, idx) => {
      this.playWarmVoice(ctx, freq, 0.8, 0.065, 780, 0.04, idx * 0.07);
    });
  }

  playHeavyImpact(): void {
    if (!this.canPlay('impact', 120)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playFilteredNoise(ctx, 0.24, 'lowpass', 620, 120, 0.16, 0.45, 0.9);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(102, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.36);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain).connect(this.outNode(ctx));
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playSahurThud(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [0, 0.15, 0.3].forEach((offset, i) => {
      const now = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145 - i * 16, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain).connect(this.outNode(ctx));
      if (this.reverbSend) gain.connect(this.reverbSend);
      osc.start(now);
      osc.stop(now + 0.16);
    });
  }

  playHover(): void {
    if (!this.canPlay('hover', 55)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Ultra-subtle parchment / velvet tick — zero chiptune beep
    this.playFilteredNoise(ctx, 0.028, 'bandpass', 950, 720, 0.018, 0.08, 2.6);
  }

  playClick(): void {
    if (!this.canPlay('click', 55)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Deep tactile stone/wood seal click
    this.playFilteredNoise(ctx, 0.045, 'bandpass', 680, 260, 0.042, 0.22, 1.8);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.05);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(this.outNode(ctx));
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playDash(): void {
    if (!this.canPlay('dash', 150)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playFilteredNoise(ctx, 0.16, 'bandpass', 950, 320, 0.08, 0.25, 1.5);
  }

  playBreak(): void {
    if (!this.canPlay('break', 70)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playFilteredNoise(ctx, 0.16, 'bandpass', 720, 190, 0.11, 0.3, 1.2);
  }

  dispose(): void {
    this.musicStarted = false;
    this.forgeActive = false;
    clearTimeout(this.musicTimer);
    clearTimeout(this.forgeTimer);
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
