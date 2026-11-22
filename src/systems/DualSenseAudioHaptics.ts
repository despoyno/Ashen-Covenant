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
    type: OscillatorType = 'sine'
  ): void {
    if (!this.isReady || !this.ctx || !this.merger) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    const dur = durationMs / 1000;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(10, freqEnd), now + dur);

    gain.gain.setValueAtTime(gainLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + dur);

    osc.connect(gain);
    gain.connect(this.merger, 0, 2);
    gain.connect(this.merger, 0, 3);

    osc.start(now);
    osc.stop(now + dur);
  }

  public playDamage(): void {
    this.playWave(180, 40, 120, 0.9, 'triangle');
  }
  public playUlt(): void {
    this.playWave(35, 120, 650, 1.0, 'sine');
  }
  public playPoison(): void {
    this.playWave(38, 30, 200, 0.65, 'sine');
  }
  public playCold(): void {
    this.playWave(240, 210, 140, 0.75, 'sawtooth');
  }
  public playVoid(): void {
    this.playWave(55, 25, 300, 0.85, 'square');
  }
  public playBossSlam(): void {
    this.playWave(50, 20, 450, 1.0, 'square');
  }
}
