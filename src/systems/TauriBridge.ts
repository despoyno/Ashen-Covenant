import type { GamePhase, HeroId, Language, ZoneDebuffType } from '../core/types';
import { DualSenseAudioHaptics } from './DualSenseAudioHaptics';
import { DualSenseHidDriver, type DualSenseHidState, type TriggerEffectConfig } from './DualSenseHid';
import { exitFullscreenIfActive } from './Fullscreen';

export type HapticEventType =
  | 'damage'
  | 'ult'
  | 'poison'
  | 'cold'
  | 'void'
  | 'boss_slam'
  | 'dash'
  | 'interact'
  | 'attack_swing'
  | 'hit_light'
  | 'hit_crit'
  | 'kill_elite'
  | 'shield_block'
  | 'level_up'
  | 'chest'
  | 'heal'
  | 'ui_move'
  | 'ui_confirm'
  | 'ui_back'
  | 'ui_error';

export interface HapticPulseStep {
  delayMs: number;
  durationMs: number;
  strong: number; // Left heavy low-freq motor (0..255)
  weak: number;   // Right crisp high-freq motor (0..255)
  r2?: number;
  l2?: number;
}

export interface HapticProfile {
  cooldownMs: number;
  priority: number;
  steps: HapticPulseStep[];
  lightbarFlash?: [number, number, number];
}

export interface DualSenseContextState {
  heroId: HeroId;
  phase: GamePhase;
  debuffType: ZoneDebuffType;
  hpRatio: number;
  ultReady: boolean;
  hapticsEnabled: boolean;
}

export const HAPTIC_PROFILES: Record<HapticEventType, HapticProfile> = {
  // Subtle crisp UI feedback (right high-freq motor only or tiny tap)
  ui_move: {
    cooldownMs: 42,
    priority: 1,
    steps: [{ delayMs: 0, durationMs: 20, strong: 0, weak: 46 }],
  },
  ui_confirm: {
    cooldownMs: 55,
    priority: 2,
    steps: [{ delayMs: 0, durationMs: 36, strong: 36, weak: 92 }],
  },
  ui_back: {
    cooldownMs: 55,
    priority: 2,
    steps: [{ delayMs: 0, durationMs: 40, strong: 68, weak: 30 }],
  },
  ui_error: {
    cooldownMs: 120,
    priority: 3,
    lightbarFlash: [220, 48, 56],
    steps: [
      { delayMs: 0, durationMs: 45, strong: 110, weak: 90 },
      { delayMs: 75, durationMs: 55, strong: 130, weak: 70 },
    ],
  },

  // Combat primary & precision hits (modulated left/right envelopes so each weapon/hit feels unique)
  attack_swing: {
    cooldownMs: 125,
    priority: 2,
    steps: [{ delayMs: 0, durationMs: 44, strong: 52, weak: 82 }],
  },
  hit_light: {
    cooldownMs: 95,
    priority: 2,
    steps: [{ delayMs: 0, durationMs: 38, strong: 34, weak: 96 }],
  },
  hit_crit: {
    cooldownMs: 115,
    priority: 4,
    lightbarFlash: [255, 214, 118],
    steps: [
      { delayMs: 0, durationMs: 55, strong: 115, weak: 215, r2: 145 },
      { delayMs: 65, durationMs: 95, strong: 185, weak: 95 },
    ],
  },
  kill_elite: {
    cooldownMs: 160,
    priority: 5,
    lightbarFlash: [248, 198, 92],
    steps: [
      { delayMs: 0, durationMs: 65, strong: 150, weak: 225 },
      { delayMs: 85, durationMs: 145, strong: 225, weak: 120 },
    ],
  },
  shield_block: {
    cooldownMs: 140,
    priority: 5,
    lightbarFlash: [120, 216, 255],
    steps: [
      { delayMs: 0, durationMs: 50, strong: 195, weak: 235, l2: 205 },
      { delayMs: 70, durationMs: 80, strong: 85, weak: 165 },
    ],
  },

  // Movement & interactions
  dash: {
    cooldownMs: 120,
    priority: 3,
    steps: [
      { delayMs: 0, durationMs: 45, strong: 72, weak: 165 },
      { delayMs: 55, durationMs: 45, strong: 110, weak: 65 },
    ],
  },
  interact: {
    cooldownMs: 90,
    priority: 3,
    steps: [
      { delayMs: 0, durationMs: 36, strong: 48, weak: 115 },
      { delayMs: 55, durationMs: 45, strong: 72, weak: 85 },
    ],
  },
  heal: {
    cooldownMs: 180,
    priority: 2,
    lightbarFlash: [130, 224, 152],
    steps: [
      { delayMs: 0, durationMs: 75, strong: 36, weak: 72 },
      { delayMs: 105, durationMs: 95, strong: 52, weak: 88 },
    ],
  },

  // Milestones & rewards
  level_up: {
    cooldownMs: 250,
    priority: 6,
    lightbarFlash: [255, 226, 138],
    steps: [
      { delayMs: 0, durationMs: 65, strong: 58, weak: 118 },
      { delayMs: 95, durationMs: 75, strong: 105, weak: 162 },
      { delayMs: 195, durationMs: 130, strong: 175, weak: 215 },
    ],
  },
  chest: {
    cooldownMs: 250,
    priority: 6,
    lightbarFlash: [246, 206, 112],
    steps: [
      { delayMs: 0, durationMs: 75, strong: 125, weak: 95 },
      { delayMs: 110, durationMs: 150, strong: 155, weak: 215 },
    ],
  },

  // Damage & environmental curses (clearly distinct sensory signatures)
  damage: {
    cooldownMs: 130,
    priority: 6,
    lightbarFlash: [255, 36, 48],
    steps: [
      { delayMs: 0, durationMs: 95, strong: 235, weak: 190 },
      { delayMs: 110, durationMs: 95, strong: 145, weak: 75 },
    ],
  },
  poison: {
    cooldownMs: 650,
    priority: 3,
    lightbarFlash: [94, 212, 108],
    steps: [
      { delayMs: 0, durationMs: 120, strong: 95, weak: 28 },
      { delayMs: 170, durationMs: 110, strong: 75, weak: 22 },
    ],
  },
  cold: {
    cooldownMs: 650,
    priority: 3,
    lightbarFlash: [122, 186, 255],
    steps: [
      { delayMs: 0, durationMs: 65, strong: 36, weak: 140, r2: 165 },
      { delayMs: 110, durationMs: 65, strong: 42, weak: 155, r2: 165 },
      { delayMs: 220, durationMs: 65, strong: 32, weak: 120, r2: 145 },
    ],
  },
  void: {
    cooldownMs: 380,
    priority: 5,
    lightbarFlash: [168, 74, 255],
    steps: [
      { delayMs: 0, durationMs: 120, strong: 195, weak: 155, r2: 245, l2: 245 },
      { delayMs: 150, durationMs: 110, strong: 120, weak: 185, r2: 210, l2: 210 },
    ],
  },

  // Signatures: Ultimate & Boss Impact
  ult: {
    cooldownMs: 280,
    priority: 8,
    lightbarFlash: [255, 240, 178],
    steps: [
      { delayMs: 0, durationMs: 110, strong: 180, weak: 245, r2: 230, l2: 230 },
      { delayMs: 130, durationMs: 210, strong: 255, weak: 255, r2: 240, l2: 240 },
      { delayMs: 360, durationMs: 140, strong: 165, weak: 110 },
    ],
  },
  boss_slam: {
    cooldownMs: 240,
    priority: 7,
    lightbarFlash: [255, 92, 68],
    steps: [
      { delayMs: 0, durationMs: 180, strong: 255, weak: 210 },
      { delayMs: 205, durationMs: 150, strong: 175, weak: 95 },
    ],
  },
};

export function canTriggerHapticWithCooldown(
  lastTimes: Map<HapticEventType, number>,
  type: HapticEventType,
  nowMs: number
): boolean {
  const profile = HAPTIC_PROFILES[type];
  const prev = lastTimes.get(type) ?? -Infinity;
  if (nowMs - prev < profile.cooldownMs) return false;
  lastTimes.set(type, nowMs);
  return true;
}

function getBaseHeroLightbar(heroId: HeroId): [number, number, number] {
  if (heroId === 'saint') return [244, 196, 78];
  if (heroId === 'astrologer') return [75, 163, 255];
  return [232, 59, 76];
}

export function computeContextLightbar(ctx: DualSenseContextState): [number, number, number] {
  const [baseR, baseG, baseB] = getBaseHeroLightbar(ctx.heroId);
  if (ctx.phase !== 'PLAYING') {
    return [Math.round(baseR * 0.72), Math.round(baseG * 0.72), Math.round(baseB * 0.72)];
  }
  if (ctx.hpRatio > 0 && ctx.hpRatio < 0.28) {
    return [245, 32, 42];
  }
  if (ctx.debuffType === 'miasma') {
    return [Math.round(baseR * 0.4 + 48), Math.round(baseG * 0.4 + 148), Math.round(baseB * 0.4 + 48)];
  }
  if (ctx.debuffType === 'curse') {
    return [Math.round(baseR * 0.45 + 68), Math.round(baseG * 0.45 + 98), Math.round(baseB * 0.45 + 145)];
  }
  if (ctx.debuffType === 'void_one_hit') {
    return [185, 34, 118];
  }
  if (ctx.ultReady) {
    return [
      Math.min(255, Math.round(baseR * 1.15 + 32)),
      Math.min(255, Math.round(baseG * 1.15 + 32)),
      Math.min(255, Math.round(baseB * 1.15 + 32)),
    ];
  }
  return [baseR, baseG, baseB];
}

export function computeContextTriggers(ctx: DualSenseContextState): {
  l2: TriggerEffectConfig;
  r2: TriggerEffectConfig;
} {
  if (!ctx.hapticsEnabled || ctx.phase !== 'PLAYING') {
    return { l2: { kind: 'off' }, r2: { kind: 'off' } };
  }

  let r2: TriggerEffectConfig;
  if (ctx.debuffType === 'void_one_hit') {
    r2 = { kind: 'continuous', param1: 35, param2: 205 };
  } else if (ctx.debuffType === 'curse') {
    r2 = { kind: 'continuous', param1: 45, param2: 155 };
  } else if (ctx.heroId === 'paladin') {
    r2 = { kind: 'weapon', param1: 58, param2: 168, param3: 205 };
  } else if (ctx.heroId === 'saint') {
    r2 = { kind: 'feedback', param1: 72, param2: 132 };
  } else {
    r2 = { kind: 'vibration', param1: 58, param2: 112, param3: 148 };
  }

  const l2: TriggerEffectConfig = ctx.ultReady
    ? { kind: 'weapon', param1: 42, param2: 148, param3: 230 }
    : { kind: 'feedback', param1: 110, param2: 75 };

  return { l2, r2 };
}

interface TauriInternalsWindow extends Window {
  __TAURI_INTERNALS__?: {
    invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
  };
}

class TauriBridge {
  public audioHaptics = new DualSenseAudioHaptics();
  public hid = new DualSenseHidDriver();

  private lastTriggerTimes = new Map<HapticEventType, number>();
  private activeTimers: number[] = [];
  private activePriority = 0;
  private context: DualSenseContextState = {
    heroId: 'paladin',
    phase: 'HUB',
    debuffType: 'none',
    hpRatio: 1,
    ultReady: false,
    hapticsEnabled: true,
  };

  constructor() {
    if (typeof navigator !== 'undefined') {
      void this.hid.tryAutoReconnect().then((ok) => {
        if (ok) this.applyContextToHid();
      });
    }
  }

  isTauriDesktop(): boolean {
    const win = window as TauriInternalsWindow;
    return typeof win.__TAURI_INTERNALS__?.invoke === 'function';
  }

  private getConnectedGamepadsWithActuators(): Gamepad[] {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
    const gps = navigator.getGamepads();
    const withActuator: Gamepad[] = [];
    const others: Gamepad[] = [];
    for (let i = 0; i < gps.length; i++) {
      const g = gps[i];
      if (!g || !g.connected) continue;
      const ext = g as Gamepad & {
        vibrationActuator?: { playEffect?: unknown };
        hapticActuators?: Array<{ pulse?: unknown }>;
      };
      if (
        typeof ext.vibrationActuator?.playEffect === 'function' ||
        (ext.hapticActuators && ext.hapticActuators.length > 0)
      ) {
        withActuator.push(g);
      } else {
        others.push(g);
      }
    }
    return withActuator.length > 0 ? withActuator : others;
  }

  getActiveGamepad(): Gamepad | null {
    const gps = this.getConnectedGamepadsWithActuators();
    return gps[0] ?? null;
  }

  setDualSenseContext(next: Partial<DualSenseContextState>): void {
    const updated: DualSenseContextState = { ...this.context, ...next };
    const changed =
      updated.heroId !== this.context.heroId ||
      updated.phase !== this.context.phase ||
      updated.debuffType !== this.context.debuffType ||
      Math.abs(updated.hpRatio - this.context.hpRatio) > 0.08 ||
      updated.ultReady !== this.context.ultReady ||
      updated.hapticsEnabled !== this.context.hapticsEnabled;
    this.context = updated;
    if (changed) {
      this.applyContextToHid();
    }
  }

  private applyContextToHid(): void {
    const [r, g, b] = computeContextLightbar(this.context);
    const { l2, r2 } = computeContextTriggers(this.context);
    this.hid.setLightbar(r, g, b);
    this.hid.setTriggers(l2, r2);
  }

  private clearActiveSequence(): void {
    for (let i = 0; i < this.activeTimers.length; i++) {
      window.clearTimeout(this.activeTimers[i]);
    }
    this.activeTimers.length = 0;
    this.activePriority = 0;
  }

  private playAudioChannelWaveform(type: HapticEventType): void {
    switch (type) {
      case 'damage':
        this.audioHaptics.playDamage();
        break;
      case 'ult':
        this.audioHaptics.playUlt();
        break;
      case 'poison':
        this.audioHaptics.playPoison();
        break;
      case 'cold':
        this.audioHaptics.playCold();
        break;
      case 'void':
        this.audioHaptics.playVoid();
        break;
      case 'boss_slam':
        this.audioHaptics.playBossSlam();
        break;
      case 'attack_swing':
        this.audioHaptics.playAttackSwing();
        break;
      case 'hit_light':
        this.audioHaptics.playHitLight();
        break;
      case 'hit_crit':
        this.audioHaptics.playHitCrit();
        break;
      case 'kill_elite':
        this.audioHaptics.playKillElite();
        break;
      case 'shield_block':
        this.audioHaptics.playShieldBlock();
        break;
      case 'level_up':
        this.audioHaptics.playLevelUp();
        break;
      case 'chest':
        this.audioHaptics.playChest();
        break;
      case 'dash':
        this.audioHaptics.playDash();
        break;
      case 'interact':
        this.audioHaptics.playInteract();
        break;
      case 'heal':
        this.audioHaptics.playHeal();
        break;
      case 'ui_move':
        this.audioHaptics.playUiMove();
        break;
      case 'ui_confirm':
        this.audioHaptics.playUiConfirm();
        break;
      case 'ui_back':
        this.audioHaptics.playUiBack();
        break;
      case 'ui_error':
        this.audioHaptics.playUiError();
        break;
    }
  }

  private dispatchStep(step: HapticPulseStep): void {
    const gamepads = this.getConnectedGamepadsWithActuators();
    const duration = Math.max(36, step.durationMs);
    const weakMag = step.weak > 0 ? Math.max(0.18, Math.min(1, step.weak / 255)) : 0;
    const strongMag = step.strong > 0 ? Math.max(0.18, Math.min(1, step.strong / 255)) : 0;

    for (let i = 0; i < gamepads.length; i++) {
      const gp = gamepads[i] as Gamepad & {
        vibrationActuator?: {
          type?: string;
          effects?: string[];
          playEffect?: (type: string, params: Record<string, number>) => Promise<unknown>;
        };
        hapticActuators?: Array<{
          pulse?: (value: number, duration: number) => Promise<boolean>;
        }>;
      };

      if (typeof gp.vibrationActuator?.playEffect === 'function') {
        const effects = gp.vibrationActuator.effects;
        const effectType =
          !effects || effects.includes('dual-rumble')
            ? 'dual-rumble'
            : effects[0] || gp.vibrationActuator.type || 'dual-rumble';
        gp.vibrationActuator
          .playEffect(effectType, {
            startDelay: 0,
            duration,
            weakMagnitude: weakMag,
            strongMagnitude: strongMag,
          })
          .catch(() => {});
      } else if (gp.hapticActuators && gp.hapticActuators.length > 0) {
        const power = Math.max(weakMag, strongMag);
        for (let a = 0; a < gp.hapticActuators.length; a++) {
          gp.hapticActuators[a]?.pulse?.(power, duration)?.catch(() => {});
        }
      }
    }

    this.hid.setMotors(step.strong, step.weak);

    const win = window as TauriInternalsWindow;
    if (win.__TAURI_INTERNALS__?.invoke) {
      win.__TAURI_INTERNALS__
        .invoke('trigger_dualsense_haptic', {
          strong: step.strong,
          weak: step.weak,
          r2Resistance: step.r2 ?? 0,
          l2Resistance: step.l2 ?? 0,
        })
        .catch(() => {});
    }
  }

  triggerHaptic(type: HapticEventType): void {
    const profile = HAPTIC_PROFILES[type];
    if (!profile) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!canTriggerHapticWithCooldown(this.lastTriggerTimes, type, nowMs)) {
      return;
    }

    this.playAudioChannelWaveform(type);

    // Avoid drowning high-priority impact pulses with tiny low-priority ticks
    if (this.activeTimers.length > 0 && profile.priority < this.activePriority) {
      return;
    }

    this.clearActiveSequence();
    this.activePriority = profile.priority;

    if (profile.lightbarFlash) {
      const [fr, fg, fb] = profile.lightbarFlash;
      this.hid.setLightbar(fr, fg, fb);
    }

    let maxEndMs = 0;
    for (let i = 0; i < profile.steps.length; i++) {
      const step = profile.steps[i];
      const endMs = step.delayMs + step.durationMs;
      if (endMs > maxEndMs) maxEndMs = endMs;

      if (step.delayMs <= 0) {
        this.dispatchStep(step);
      } else {
        const tid = window.setTimeout(() => {
          this.dispatchStep(step);
        }, step.delayMs);
        this.activeTimers.push(tid);
      }
    }

    const cleanupTid = window.setTimeout(() => {
      this.hid.setMotors(0, 0);
      this.applyContextToHid();
      this.activeTimers.length = 0;
      this.activePriority = 0;
    }, maxEndMs + 12);
    this.activeTimers.push(cleanupTid);
  }

  async connectDualSenseHid(): Promise<DualSenseHidState> {
    const state = await this.hid.requestConnect();
    if (state.connected) {
      this.applyContextToHid();
      this.triggerHaptic('level_up');
    }
    return state;
  }

  getDualSenseSummary(lang: Language): string {
    const ru = lang === 'ru';
    const gp = this.getActiveGamepad() as (Gamepad & {
      vibrationActuator?: { playEffect?: unknown };
      hapticActuators?: unknown[];
    }) | null;
    const hidState = this.hid.getState();
    const tauri = this.isTauriDesktop();
    const gpPart = gp
      ? gp.id.slice(0, 26)
      : ru
      ? 'Геймпад не активен (нажмите любую кнопку)'
      : 'No gamepad active (press any button)';
    const hidPart = hidState.connected
      ? `HID ${hidState.transport.toUpperCase()}`
      : hidState.error === 'iframe_policy'
      ? ru
        ? 'HID заблокирован превью-iframe (откройте в новой вкладке)'
        : 'HID blocked by iframe (open in new tab)'
      : tauri
      ? 'Tauri HID'
      : ru
      ? 'HID не привязан'
      : 'HID not paired';
    const hasGamepadRumble = Boolean(
      typeof gp?.vibrationActuator?.playEffect === 'function' ||
        (gp?.hapticActuators && gp.hapticActuators.length > 0)
    );
    const rumblePart = this.audioHaptics.isReady
      ? 'Audio Ch3/4 ON'
      : hasGamepadRumble
      ? 'Dual-Rumble OK'
      : gp
      ? ru
        ? 'Браузер не видит мотор геймпада (подкл. по USB / откройте в отдельной вкладке)'
        : 'Browser sees no rumble motor (use USB / open in new tab)'
      : 'Dual-Rumble';
    return `${gpPart} · ${hidPart} · ${rumblePart}`;
  }

  async testHapticsDiagnostic(): Promise<string> {
    this.lastTriggerTimes.clear();
    this.triggerHaptic('hit_crit');
    window.setTimeout(() => this.triggerHaptic('shield_block'), 260);
    window.setTimeout(() => this.triggerHaptic('ult'), 560);
    await this.audioHaptics.init();
    return this.getDualSenseSummary('ru');
  }

  exitApp(): boolean {
    void exitFullscreenIfActive();
    const win = window as TauriInternalsWindow;
    if (win.__TAURI_INTERNALS__?.invoke) {
      win.__TAURI_INTERNALS__.invoke('exit_app').catch(() => {});
      return true;
    }
    try {
      window.close();
      return Boolean(window.closed);
    } catch {
      // Browser tab may block script window.close()
    }
    return false;
  }
}

export const tauriBridge = new TauriBridge();
