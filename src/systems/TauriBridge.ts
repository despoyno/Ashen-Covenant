import { DualSenseAudioHaptics } from './DualSenseAudioHaptics';

export type HapticEventType = 'damage' | 'ult' | 'poison' | 'cold' | 'void' | 'boss_slam' | 'dash' | 'interact';

interface TauriInternalsWindow extends Window {
  __TAURI_INTERNALS__?: {
    invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
  };
}

class TauriBridge {
  public audioHaptics = new DualSenseAudioHaptics();

  isTauriDesktop(): boolean {
    const win = window as TauriInternalsWindow;
    return typeof win.__TAURI_INTERNALS__?.invoke === 'function';
  }

  getActiveGamepad(): Gamepad | null {
    if (!navigator.getGamepads) return null;
    const gps = navigator.getGamepads();
    for (let i = 0; i < gps.length; i++) {
      const g = gps[i];
      if (g && g.connected) return g;
    }
    return null;
  }

  triggerHaptic(type: HapticEventType): void {
    let strong = 0;
    let weak = 0;
    let duration = 120;
    let r2 = 0;
    let l2 = 0;

    if (type === 'damage') {
      strong = 220;
      weak = 180;
      duration = 160;
      this.audioHaptics.playDamage();
    } else if (type === 'ult') {
      strong = 255;
      weak = 255;
      duration = 450;
      r2 = 220;
      l2 = 220;
      this.audioHaptics.playUlt();
    } else if (type === 'boss_slam') {
      strong = 255;
      weak = 200;
      duration = 350;
      this.audioHaptics.playBossSlam();
    } else if (type === 'poison') {
      strong = 80;
      weak = 40;
      duration = 120;
      this.audioHaptics.playPoison();
    } else if (type === 'cold') {
      strong = 50;
      weak = 120;
      duration = 100;
      r2 = 160;
      this.audioHaptics.playCold();
    } else if (type === 'void') {
      strong = 150;
      weak = 150;
      duration = 200;
      r2 = 255;
      l2 = 255;
      this.audioHaptics.playVoid();
    } else if (type === 'dash') {
      strong = 90;
      weak = 140;
      duration = 80;
    } else if (type === 'interact') {
      strong = 60;
      weak = 100;
      duration = 70;
    }

    // 1. Standard browser Gamepad rumble (works in AI Studio Preview & Chromium)
    const gp = this.getActiveGamepad() as (Gamepad & {
      vibrationActuator?: {
        playEffect?: (type: string, params: Record<string, number>) => Promise<void>;
      };
    }) | null;
    if (gp?.vibrationActuator?.playEffect) {
      gp.vibrationActuator
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration,
          weakMagnitude: weak / 255,
          strongMagnitude: strong / 255,
        })
        .catch(() => {});
    }

    // 2. Native Tauri HID bridge when compiled to .exe
    const win = window as TauriInternalsWindow;
    if (win.__TAURI_INTERNALS__?.invoke) {
      win.__TAURI_INTERNALS__
        .invoke('trigger_dualsense_haptic', {
          strong,
          weak,
          r2Resistance: r2,
          l2Resistance: l2,
        })
        .catch(() => {});
    }
  }

  async testHapticsDiagnostic(): Promise<string> {
    const audioReady = await this.audioHaptics.init();
    this.triggerHaptic('ult');
    const gp = this.getActiveGamepad();
    const tauri = this.isTauriDesktop();
    const gpPart = gp ? `Gamepad: ${gp.id.slice(0, 28)}` : 'Gamepad: не обнаружен (нажмите кнопку)';
    const audioPart = audioReady ? `DS Audio: ${this.audioHaptics.deviceName}` : 'DS Audio: fallback';
    const nativePart = tauri ? 'Tauri HID: Active' : 'Web Preview Mode';
    return `${gpPart} · ${audioPart} · ${nativePart}`;
  }

  exitApp(): boolean {
    const win = window as TauriInternalsWindow;
    if (win.__TAURI_INTERNALS__?.invoke) {
      win.__TAURI_INTERNALS__.invoke('exit_app').catch(() => {});
      return true;
    }
    try {
      window.close();
    } catch {
      // Browser tab may block script window.close()
    }
    return false;
  }
}

export const tauriBridge = new TauriBridge();
