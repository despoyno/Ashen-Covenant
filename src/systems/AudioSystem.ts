import type { HeroId } from '../core/types';
import { ASSET_SLOTS, type SfxSlotKey } from '../config/AssetSlots';

export type MusicMood = 'menu' | 'combat' | 'paused';
export type MenuTrackId = 'main_menu' | 'shop';

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private volume = 0.55;
  private musicVolume = 0.7;
  private sfxVolume = 0.85;
  private lastSoundTime = new Map<string, number>();

  // Pickup pitch escalation (1.0 -> 2.2, resets after 0.35s idle)
  private pickupStreakPitch = 1.0;
  private lastPickupMs = 0;

  // Global SFX polyphony guard (max 6 SFX voices per 50ms window)
  private sfxWindowStartMs = 0;
  private sfxWindowCount = 0;

  private musicMood: MusicMood = 'menu';
  private musicStarted = false;
  private musicTimer = 0;
  private stepIdx = 0;
  private forgeActive = false;
  private forgeTimer = 0;
  private bulletTimeActive = false;

  private activeMenuTrack: MenuTrackId | null = null;
  private menuTracks = new Map<MenuTrackId, HTMLAudioElement>();
  private menuAudioFadeTimer = 0;

  private activeMoodTrackKey: string | null = null;
  private moodTracks = new Map<string, HTMLAudioElement>();
  private failedMoodTracks = new Set<string>();
  private sfxPool = new Map<string, HTMLAudioElement[]>();

  private getMenuAudioTargetVolume(): number {
    return Math.max(0, Math.min(1, this.volume * this.musicVolume * 0.42));
  }

  private getOrCreateMenuTrack(track: MenuTrackId): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    const primarySrc = ASSET_SLOTS.music.menu[track];
    const fallbackSrc = ASSET_SLOTS.music.menuFallback?.[track] ?? null;
    const src = primarySrc ?? fallbackSrc;
    if (!src) return null;
    let el = this.menuTracks.get(track);
    if (!el) {
      el = new Audio(src);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      let usedFallback = !primarySrc;
      el.addEventListener('error', () => {
        if (!usedFallback && fallbackSrc && el) {
          usedFallback = true;
          el.src = fallbackSrc;
          if (this.activeMenuTrack === track && this.volume > 0.01 && this.musicVolume > 0.01) {
            void el.play().catch(() => {});
          }
        }
      });
      this.menuTracks.set(track, el);
    }
    return el;
  }

  private getOrCreateMoodTrack(key: string, src: string): HTMLAudioElement | null {
    if (typeof Audio === 'undefined' || this.failedMoodTracks.has(key)) return null;
    let el = this.moodTracks.get(key);
    if (!el) {
      el = new Audio(src);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      el.addEventListener('error', () => {
        this.failedMoodTracks.add(key);
        if (this.activeMoodTrackKey === key) {
          this.activeMoodTrackKey = null;
        }
        el?.pause();
      });
      this.moodTracks.set(key, el);
    }
    return el;
  }

  private syncMenuAudioVolumes(): void {
    const target = this.getMenuAudioTargetVolume();
    for (const [id, el] of this.menuTracks.entries()) {
      if (id === this.activeMenuTrack) {
        el.volume = target;
      } else {
        el.volume = 0;
        if (!el.paused) el.pause();
      }
    }
    const moodTarget = this.musicMood === 'paused' ? target * 0.38 : target;
    for (const [k, el] of this.moodTracks.entries()) {
      if (k === this.activeMoodTrackKey && this.musicMood !== 'menu' && !this.failedMoodTracks.has(k)) {
        el.volume = moodTarget;
      } else {
        el.volume = 0;
        if (!el.paused) el.pause();
      }
    }
  }

  private tryPlayCustomSfx(slotKey: SfxSlotKey, volMult = 1.0): boolean {
    const src = ASSET_SLOTS.sfx[slotKey];
    if (!src || typeof Audio === 'undefined' || this.volume <= 0.01 || this.sfxVolume <= 0.01) {
      return false;
    }
    let pool = this.sfxPool.get(slotKey);
    if (!pool) {
      pool = [];
      this.sfxPool.set(slotKey, pool);
    }
    let el = pool.find((item) => item.paused || item.ended);
    if (!el && pool.length < 4) {
      el = new Audio(src);
      el.preload = 'auto';
      pool.push(el);
    }
    if (!el) el = pool[0];
    if (!el) return false;
    el.currentTime = 0;
    el.volume = Math.max(0, Math.min(1, this.volume * this.sfxVolume * volMult));
    void el.play().catch(() => {});
    return true;
  }

  setMenuTrack(track: MenuTrackId | null): void {
    if (this.activeMenuTrack === track) return;
    this.activeMenuTrack = track;
    if (track) {
      const el = this.getOrCreateMenuTrack(track);
      if (el && el.paused && this.volume > 0.01 && this.musicVolume > 0.01) {
        void el.play().catch(() => {});
      }
    }
    clearInterval(this.menuAudioFadeTimer);
    let ticks = 0;
    this.menuAudioFadeTimer = window.setInterval(() => {
      ticks++;
      const target = this.getMenuAudioTargetVolume();
      let done = true;
      for (const [id, el] of this.menuTracks.entries()) {
        const goal = id === this.activeMenuTrack ? target : 0;
        const next = el.volume + (goal - el.volume) * 0.28;
        el.volume = Math.max(0, Math.min(1, Math.abs(next - goal) < 0.005 ? goal : next));
        if (Math.abs(el.volume - goal) > 0.006) done = false;
        if (id !== this.activeMenuTrack && el.volume <= 0.005 && !el.paused) {
          el.pause();
        }
      }
      if (done || ticks >= 18) {
        clearInterval(this.menuAudioFadeTimer);
        this.syncMenuAudioVolumes();
      }
    }, 45);
  }

  private getTargetMusicGain(): number {
    const base = this.musicMood === 'paused' ? 0.14 : this.musicMood === 'combat' ? 0.3 : 0.22;
    return base * this.musicVolume;
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.06);
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.getTargetMusicGain(), this.ctx.currentTime, 0.25);
    }
    this.syncMenuAudioVolumes();
  }

  setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.getTargetMusicGain(), this.ctx.currentTime, 0.08);
    }
    this.syncMenuAudioVolumes();
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.06);
    }
  }

  setMusicMood(mood: MusicMood, _zoneId = 1): void {
    this.musicMood = mood;
    let nextMoodKey: string | null = null;
    if (mood === 'combat') {
      const src = ASSET_SLOTS.music.combat;
      if (src && !this.failedMoodTracks.has('combat')) {
        nextMoodKey = 'combat';
        const el = this.getOrCreateMoodTrack(nextMoodKey, src);
        if (el && el.paused && this.volume > 0.01 && this.musicVolume > 0.01) {
          el.volume = this.getMenuAudioTargetVolume();
          void el.play().catch(() => {});
        }
      }
    } else if (mood === 'paused') {
      const pausedSrc = ASSET_SLOTS.music.paused;
      const combatSrc = ASSET_SLOTS.music.combat;
      if (pausedSrc && !this.failedMoodTracks.has('paused')) {
        nextMoodKey = 'paused';
        const el = this.getOrCreateMoodTrack(nextMoodKey, pausedSrc);
        if (el && el.paused && this.volume > 0.01 && this.musicVolume > 0.01) {
          el.volume = this.getMenuAudioTargetVolume() * 0.55;
          void el.play().catch(() => {});
        }
      } else if (combatSrc && !this.failedMoodTracks.has('combat')) {
        nextMoodKey = 'combat';
      }
    }
    this.activeMoodTrackKey = nextMoodKey;
    this.syncMenuAudioVolumes();
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.getTargetMusicGain(), this.ctx.currentTime, 0.4);
    }
  }

  setBulletTime(active: boolean): void {
    if (this.bulletTimeActive === active) return;
    this.bulletTimeActive = active;
    if (!this.ctx || !this.masterFilter) return;
    const now = this.ctx.currentTime;
    const targetFreq = active ? 420 : 20000;
    this.masterFilter.frequency.cancelScheduledValues(now);
    this.masterFilter.frequency.setTargetAtTime(targetFreq, now, active ? 0.045 : 0.08);
  }

  unlockAndStartAmbient(): void {
    if (this.activeMenuTrack) {
      const el = this.getOrCreateMenuTrack(this.activeMenuTrack);
      if (el && el.paused && this.volume > 0.01 && this.musicVolume > 0.01) {
        el.volume = this.getMenuAudioTargetVolume();
        void el.play().catch(() => {});
      }
    }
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

      this.masterFilter = this.ctx.createBiquadFilter();
      this.masterFilter.type = 'lowpass';
      this.masterFilter.frequency.value = this.bulletTimeActive ? 420 : 20000;
      this.masterFilter.Q.value = 0.7;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.masterFilter.connect(this.masterGain);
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
      this.reverbNode.connect(this.masterFilter);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.masterFilter);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.getTargetMusicGain();
      this.musicGain.connect(this.masterFilter);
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
    // Do not overlap WebAudio drones with dedicated custom/menu tracks
    const customTrackActive =
      (this.musicMood === 'menu' && Boolean(this.activeMenuTrack)) ||
      (this.musicMood !== 'menu' && Boolean(this.activeMoodTrackKey));
    if (ctx && bus && this.volume > 0.01 && ctx.state === 'running' && !customTrackActive) {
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

  private canPlay(key: string, minIntervalMs: number, checkPolyphony = true): boolean {
    const now = performance.now();
    const prev = this.lastSoundTime.get(key) ?? 0;
    if (now - prev < minIntervalMs) return false;
    if (checkPolyphony) {
      if (now - this.sfxWindowStartMs > 50) {
        this.sfxWindowStartMs = now;
        this.sfxWindowCount = 0;
      }
      if (this.sfxWindowCount >= 6) return false;
      this.sfxWindowCount++;
    }
    this.lastSoundTime.set(key, now);
    return true;
  }

  private outNode(ctx: AudioContext): AudioNode {
    return this.sfxGain ?? this.masterFilter ?? this.masterGain ?? ctx.destination;
  }

  playMenuOpen(): void {
    if (this.tryPlayCustomSfx('menu_open', 0.85)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playFilteredNoise(ctx, 0.14, 'bandpass', 500, 220, 0.04, 0.35, 1.8);
    this.playWarmVoice(ctx, 146.83, 0.55, 0.06, 360, 0.05, 0);
  }

  playHeroSwitch(heroId: HeroId): void {
    if (!this.canPlay('hero_switch', 90, false)) return;
    if (heroId === 'paladin' && this.tryPlayCustomSfx('hero_switch_paladin', 0.9)) return;
    if (heroId === 'saint' && this.tryPlayCustomSfx('hero_switch_saint', 0.9)) return;
    if (heroId === 'astrologer' && this.tryPlayCustomSfx('hero_switch_astrologer', 0.9)) return;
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
    this.playFilteredNoise(ctx, 0.16, 'bandpass', 2400, 1200, 0.055, 0.35, 2.2);
    this.playWarmVoice(ctx, 164.81, 0.9, 0.065, 580, 0.05, 0.04);
    this.playWarmVoice(ctx, 246.94, 0.9, 0.045, 720, 0.08, 0.08);
  }

  playBookSlam(): void {
    if (this.tryPlayCustomSfx('book_slam', 0.9)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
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
    if (this.tryPlayCustomSfx('forge_craft', 0.95)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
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
    if (!this.canPlay('shield_knock', 140, false)) return;
    if (this.tryPlayCustomSfx('shield_knock', 0.85)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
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
    if (this.tryPlayCustomSfx('victory', 0.95)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    [146.83, 220, 293.66, 369.99].forEach((freq, idx) => {
      this.playWarmVoice(ctx, freq, 1.6, 0.08, 720, 0.08, idx * 0.14);
    });
  }

  playDefeat(): void {
    if (this.tryPlayCustomSfx('defeat', 0.95)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    [146.83, 130.81, 110.0, 98.0].forEach((freq, idx) => {
      this.playWarmVoice(ctx, freq, 1.3, 0.08, 280, 0.1, idx * 0.22);
    });
  }

  playSlash(): void {
    if (!this.canPlay('slash', 95)) return;
    if (this.tryPlayCustomSfx('slash', 0.8)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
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
    if (this.tryPlayCustomSfx('shoot', 0.72)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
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
    if (this.tryPlayCustomSfx(isCrit ? 'crit_hit' : 'hit', isCrit ? 0.85 : 0.7)) return;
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
    if (!this.canPlay('pickup', 38)) return;
    if (this.tryPlayCustomSfx('pickup', 0.65)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPickupMs > 350) {
      this.pickupStreakPitch = 1.0;
    } else {
      this.pickupStreakPitch = Math.min(2.2, this.pickupStreakPitch + 0.065);
    }
    this.lastPickupMs = nowMs;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = 490 * this.pickupStreakPitch;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.065);
    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.outNode(ctx));
    if (this.reverbSend) gain.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playLevelUp(): void {
    if (this.tryPlayCustomSfx('level_up', 0.9)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    [220, 293.66, 349.23, 440].forEach((freq, idx) => {
      this.playWarmVoice(ctx, freq, 0.8, 0.065, 780, 0.04, idx * 0.07);
    });
  }

  playHeavyImpact(): void {
    if (!this.canPlay('impact', 120, false)) return;
    if (this.tryPlayCustomSfx('heavy_impact', 0.9)) return;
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
    if (!this.canPlay('hover', 65, false)) return;
    if (this.tryPlayCustomSfx('ui_hover', 0.45)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Soft muffled lowpass velvet transient
    this.playFilteredNoise(ctx, 0.024, 'lowpass', 440, 210, 0.011, 0, 0.65);
  }

  playClick(): void {
    if (!this.canPlay('click', 55, false)) return;
    if (this.tryPlayCustomSfx('ui_click', 0.8)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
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
    if (!this.canPlay('dash', 150, false)) return;
    if (this.tryPlayCustomSfx('dash', 0.8)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playFilteredNoise(ctx, 0.16, 'bandpass', 950, 320, 0.08, 0.25, 1.5);
  }

  playBreak(): void {
    if (!this.canPlay('break', 70)) return;
    if (this.tryPlayCustomSfx('break_prop', 0.85)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playFilteredNoise(ctx, 0.16, 'bandpass', 720, 190, 0.11, 0.3, 1.2);
  }

  stopSessionAudio(): void {
    this.setMenuTrack(null);
    this.stopForgeAmbience();
    this.musicStarted = false;
    this.activeMoodTrackKey = null;
    clearTimeout(this.musicTimer);
    for (const el of this.menuTracks.values()) {
      el.volume = 0;
      if (!el.paused) el.pause();
    }
    for (const el of this.moodTracks.values()) {
      el.volume = 0;
      if (!el.paused) el.pause();
    }
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  dispose(): void {
    this.musicStarted = false;
    this.forgeActive = false;
    this.activeMenuTrack = null;
    this.activeMoodTrackKey = null;
    clearTimeout(this.musicTimer);
    clearTimeout(this.forgeTimer);
    clearInterval(this.menuAudioFadeTimer);
    for (const el of this.menuTracks.values()) {
      el.pause();
      el.src = '';
    }
    this.menuTracks.clear();
    for (const el of this.moodTracks.values()) {
      el.pause();
      el.src = '';
    }
    this.moodTracks.clear();
    for (const pool of this.sfxPool.values()) {
      for (const el of pool) {
        el.pause();
        el.src = '';
      }
    }
    this.sfxPool.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
