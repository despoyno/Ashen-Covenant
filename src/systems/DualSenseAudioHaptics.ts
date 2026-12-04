export class DualSenseAudioHaptics {
  private ctx: AudioContext | null = null;
  private merger: ChannelMergerNode | null = null;
  public isReady = false;
  public deviceName = 'Disabled';

  public async init(): Promise<boolean> {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) {
        this.isReady = false;
        this.deviceName = 'MediaDevices API unavailable';
        return false;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      } catch {
        // Ignore mic permission decline and attempt device enumeration anyway
      }

      const devices = await navigator.mediaDevices.enumerateDevices();
      const dsAudio = devices.find(
        (d) =>
          d.kind === 'audiooutput' &&
          d.label.length > 0 &&
          (d.label.toLowerCase().includes('wireless controller') ||
            d.label.toLowerCase().includes('dualsense'))
      );

      if (!dsAudio) {
        this.isReady = false;
        this.deviceName = 'DualSense USB Audio not detected (Standard Audio Safe)';
        return false;
      }

      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      const ctxWithSink = this.ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
      if (typeof ctxWithSink.setSinkId === 'function') {
        await ctxWithSink.setSinkId(dsAudio.deviceId);
      }

      // Route to discrete channels 3 & 4 (DualSense haptic voice-coil channels)
      this.ctx.destination.channelCount = 4;
      this.ctx.destination.channelCountMode = 'explicit';
      this.ctx.destination.channelInterpretation = 'discrete';

      this.merger = this.ctx.createChannelMerger(4);
      this.merger.connect(this.ctx.destination);

      this.isReady = true;
      this.deviceName = dsAudio.label;
      return true;
    } catch {
      this.isReady = false;
      return false;
    }
  }

  private playWave(
    freqStart: number,
    freqEnd: number,
    durationMs: number,
    gainLevel: number,
    type: OscillatorType = 'sine',
    delayMs = 0
  ): void {
    if (!this.isReady || !this.ctx || !this.merger) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime + Math.max(0, delayMs) / 1000;
    const dur = Math.max(0.015, durationMs / 1000);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(12, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(12, freqEnd), now + dur);

    gain.gain.setValueAtTime(Math.max(0.01, gainLevel), now);
    gain.gain.exponentialRampToValueAtTime(0.008, now + dur);

    osc.connect(gain);
    gain.connect(this.merger, 0, 2);
    gain.connect(this.merger, 0, 3);

    osc.start(now);
    osc.stop(now + dur);
  }

  public playDamage(): void {
    this.playWave(180, 40, 120, 0.9, 'triangle');
    this.playWave(85, 32, 100, 0.75, 'sine', 95);
  }
  public playUlt(): void {
    this.playWave(35, 130, 520, 1.0, 'sine');
    this.playWave(150, 55, 220, 0.85, 'triangle', 140);
  }
  public playPoison(): void {
    this.playWave(38, 30, 140, 0.55, 'sine');
    this.playWave(46, 32, 160, 0.5, 'sine', 160);
  }
  public playCold(): void {
    this.playWave(240, 200, 110, 0.65, 'sawtooth');
    this.playWave(270, 220, 100, 0.5, 'sawtooth', 125);
  }
  public playVoid(): void {
    this.playWave(55, 24, 240, 0.85, 'square');
    this.playWave(42, 22, 180, 0.75, 'sine', 150);
  }
  public playBossSlam(): void {
    this.playWave(54, 20, 420, 1.0, 'square');
    this.playWave(36, 18, 280, 0.9, 'sine', 120);
  }
  public playAttackSwing(): void {
    this.playWave(115, 72, 48, 0.35, 'triangle');
  }
  public playHitLight(): void {
    this.playWave(145, 92, 42, 0.4, 'triangle');
  }
  public playHitCrit(): void {
    this.playWave(235, 65, 85, 0.82, 'sawtooth');
    this.playWave(92, 48, 95, 0.78, 'triangle', 45);
  }
  public playKillElite(): void {
    this.playWave(165, 58, 120, 0.85, 'triangle');
    this.playWave(78, 34, 200, 0.95, 'sine', 90);
  }
  public playShieldBlock(): void {
    this.playWave(210, 140, 90, 0.85, 'square');
    this.playWave(320, 180, 75, 0.55, 'triangle', 40);
  }
  public playLevelUp(): void {
    this.playWave(110, 165, 85, 0.55, 'sine', 0);
    this.playWave(145, 220, 95, 0.68, 'sine', 100);
    this.playWave(185, 280, 150, 0.85, 'triangle', 200);
  }
  public playChest(): void {
    this.playWave(95, 140, 100, 0.65, 'triangle', 0);
    this.playWave(160, 260, 180, 0.85, 'sine', 120);
  }
  public playDash(): void {
    this.playWave(190, 88, 72, 0.55, 'sine');
  }
  public playInteract(): void {
    this.playWave(170, 230, 58, 0.45, 'triangle');
  }
  public playHeal(): void {
    this.playWave(92, 132, 120, 0.45, 'sine', 0);
    this.playWave(118, 156, 130, 0.45, 'sine', 110);
  }
  public playUiMove(): void {
    this.playWave(215, 240, 22, 0.22, 'sine');
  }
  public playUiConfirm(): void {
    this.playWave(180, 260, 38, 0.34, 'triangle');
  }
  public playUiBack(): void {
    this.playWave(155, 105, 42, 0.3, 'sine');
  }
  public playUiError(): void {
    this.playWave(74, 58, 55, 0.45, 'sawtooth', 0);
    this.playWave(70, 52, 55, 0.42, 'sawtooth', 85);
  }
}
