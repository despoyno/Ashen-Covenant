import type { InputDevice } from '../core/types';
import { tauriBridge } from './TauriBridge';

export type NavDirection = 'up' | 'down' | 'left' | 'right';

export interface SpatialRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export function findBestSpatialCandidate(
  current: SpatialRect,
  candidates: SpatialRect[],
  dir: NavDirection,
  currentIndex = -1
): number {
  const cx = current.left + current.width * 0.5;
  const cy = current.top + current.height * 0.5;
  let bestIdx = -1;
  let bestScore = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    if (i === currentIndex) continue;
    const r = candidates[i];
    if (r.width <= 0 || r.height <= 0) continue;

    const tx = r.left + r.width * 0.5;
    const ty = r.top + r.height * 0.5;
    const dx = tx - cx;
    const dy = ty - cy;

    let primary = 0;
    let ortho = 0;
    let overlap = false;

    if (dir === 'right') {
      if (dx <= 6) continue;
      primary = dx;
      ortho = Math.abs(dy);
      overlap = Math.min(current.bottom, r.bottom) - Math.max(current.top, r.top) > -4;
    } else if (dir === 'left') {
      if (dx >= -6) continue;
      primary = -dx;
      ortho = Math.abs(dy);
      overlap = Math.min(current.bottom, r.bottom) - Math.max(current.top, r.top) > -4;
    } else if (dir === 'down') {
      if (dy <= 6) continue;
      primary = dy;
      ortho = Math.abs(dx);
      overlap = Math.min(current.right, r.right) - Math.max(current.left, r.left) > -4;
    } else {
      if (dy >= -6) continue;
      primary = -dy;
      ortho = Math.abs(dx);
      overlap = Math.min(current.right, r.right) - Math.max(current.left, r.left) > -4;
    }

    // Strongly prefer items aligned in the same row/column before drifting diagonally
    const score = (primary + ortho * 2.15) * (overlap ? 0.62 : 1.0);
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

export function stepRangeValue(current: number, min: number, max: number, step: number, dir: -1 | 1): number {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) ? max : 100;
  const delta = Math.max(1, step) * dir;
  return Math.max(safeMin, Math.min(safeMax, Math.round(current + delta)));
}

function isElementEffectivelyVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  if (el instanceof HTMLButtonElement && el.disabled) return false;
  if (el instanceof HTMLInputElement && el.disabled) return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;

  const rect = el.getBoundingClientRect();
  if (rect.width < 6 || rect.height < 6) return false;

  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') {
    return false;
  }
  if (parseFloat(style.opacity || '1') <= 0.05) return false;

  // Reject elements whose parent section is hidden
  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.body) {
    const cs = window.getComputedStyle(cur);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    cur = cur.parentElement;
  }
  return true;
}

export function getVisibleFocusableElements(): HTMLElement[] {
  const nodes = document.querySelectorAll<HTMLElement>(
    'button:not([disabled]), input[type="range"]:not([disabled]), [data-pad-focusable="true"]'
  );
  const out: HTMLElement[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    if (isElementEffectivelyVisible(el)) {
      out.push(el);
    }
  }
  return out;
}

function triggerReactRangeChange(input: HTMLInputElement, nextVal: number): void {
  const proto = window.HTMLInputElement?.prototype;
  const setter = proto ? Object.getOwnPropertyDescriptor(proto, 'value')?.set : undefined;
  if (setter) {
    setter.call(input, String(nextVal));
  } else {
    input.value = String(nextVal);
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

export interface GamepadUiNavigatorOptions {
  isActive: () => boolean;
  isHapticsEnabled: () => boolean;
  onRotate3d?: (deltaRad: number) => void;
  onActiveInputChange?: (device: InputDevice) => void;
}

export class GamepadUiNavigator {
  private opts: GamepadUiNavigatorOptions;
  private rafId = 0;
  private lastTickMs = 0;
  private focusedEl: HTMLElement | null = null;
  private gamepadUiActive = false;

  private prevDir: NavDirection | null = null;
  private dirNextRepeatAt = 0;

  private prevCross = false;
  private prevCircle = false;
  private prevSquare = false;
  private prevL1 = false;
  private prevR1 = false;
  private prevL2 = false;
  private prevR2 = false;
  private prevStart = false;
  private wasActive = false;

  constructor(opts: GamepadUiNavigatorOptions) {
    this.opts = opts;
    window.addEventListener('mousemove', this.onKbmActivity, { passive: true });
    window.addEventListener('mousedown', this.onKbmActivity, { passive: true });
    window.addEventListener('pointerdown', this.onKbmActivity, { passive: true });
    window.addEventListener('keydown', this.onKbmActivity, { passive: true });
    this.lastTickMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private pickActiveGamepad(pads: ArrayLike<Gamepad | null>): Gamepad | null {
    let firstConnected: Gamepad | null = null;
    let firstStandardOrActuator: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!p || !p.connected) continue;
      if (!firstConnected) firstConnected = p;
      const hasInput =
        Math.abs(p.axes[0] ?? 0) > 0.2 ||
        Math.abs(p.axes[1] ?? 0) > 0.2 ||
        Math.abs(p.axes[2] ?? 0) > 0.2 ||
        Math.abs(p.axes[3] ?? 0) > 0.2 ||
        p.buttons.some((b) => b.pressed || b.value > 0.35);
      if (hasInput) return p;

      const ext = p as Gamepad & {
        vibrationActuator?: { playEffect?: unknown };
        hapticActuators?: unknown[];
      };
      if (
        !firstStandardOrActuator &&
        (p.mapping === 'standard' ||
          typeof ext.vibrationActuator?.playEffect === 'function' ||
          (ext.hapticActuators && ext.hapticActuators.length > 0))
      ) {
        firstStandardOrActuator = p;
      }
    }
    return firstStandardOrActuator ?? firstConnected;
  }

  private syncButtonsFromPad(pad: Gamepad): void {
    this.prevCross = pad.buttons[0]?.pressed ?? false;
    this.prevCircle = pad.buttons[1]?.pressed ?? false;
    this.prevSquare = pad.buttons[2]?.pressed ?? false;
    this.prevL1 = pad.buttons[4]?.pressed ?? false;
    this.prevR1 = pad.buttons[5]?.pressed ?? false;
    this.prevL2 = pad.buttons[6]?.pressed || (pad.buttons[6]?.value ?? 0) > 0.45;
    this.prevR2 = pad.buttons[7]?.pressed || (pad.buttons[7]?.value ?? 0) > 0.45;
    this.prevStart = pad.buttons[9]?.pressed ?? false;
    this.prevDir = null;
  }

  private onKbmActivity = () => {
    if (this.gamepadUiActive) {
      this.gamepadUiActive = false;
      this.clearFocusVisual();
      this.opts.onActiveInputChange?.('kbm');
    }
  };

  private clearFocusVisual(): void {
    const prev = document.querySelectorAll<HTMLElement>('[data-pad-focused="true"]');
    for (let i = 0; i < prev.length; i++) {
      prev[i].removeAttribute('data-pad-focused');
    }
  }

  private applyFocus(el: HTMLElement | null, scrollIntoView = true): void {
    this.clearFocusVisual();
    this.focusedEl = el;
    if (!el || !this.gamepadUiActive) return;
    el.setAttribute('data-pad-focused', 'true');
    if (scrollIntoView) {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  private ensureInitialFocus(candidates: HTMLElement[]): HTMLElement | null {
    if (this.focusedEl && candidates.includes(this.focusedEl)) {
      if (this.gamepadUiActive && this.focusedEl.getAttribute('data-pad-focused') !== 'true') {
        this.focusedEl.setAttribute('data-pad-focused', 'true');
      }
      return this.focusedEl;
    }

    const preferred =
      candidates.find((c) => c.getAttribute('data-pad-default') === 'true') ??
      candidates.find((c) => c.getAttribute('data-pad-back') !== 'true') ??
      candidates[0] ??
      null;

    this.applyFocus(preferred, false);
    return preferred;
  }

  private playUiHaptic(type: 'ui_move' | 'ui_confirm' | 'ui_back' | 'ui_error'): void {
    if (!this.opts.isHapticsEnabled()) return;
    tauriBridge.triggerHaptic(type);
  }

  private cycleTabGroup(selector: string, dir: -1 | 1): boolean {
    const groups = document.querySelectorAll<HTMLElement>(selector);
    for (let g = 0; g < groups.length; g++) {
      const group = groups[g];
      if (!isElementEffectivelyVisible(group)) continue;
      const btns = Array.from(group.querySelectorAll<HTMLButtonElement>('button:not([disabled])')).filter(
        (b) => isElementEffectivelyVisible(b)
      );
      if (btns.length < 2) continue;
      let activeIdx = btns.findIndex((b) => b.getAttribute('data-pad-tab-active') === 'true');
      if (activeIdx < 0) activeIdx = 0;
      const nextBtn = btns[(activeIdx + dir + btns.length) % btns.length];
      nextBtn.click();
      this.applyFocus(nextBtn, true);
      this.playUiHaptic('ui_move');
      return true;
    }
    return false;
  }

  private scrollDetailPane(dy: number, dt: number): void {
    const scrollers = Array.from(document.querySelectorAll<HTMLElement>('[data-ui-scroll]')).filter((el) =>
      isElementEffectivelyVisible(el)
    );
    if (scrollers.length === 0) return;

    // Prefer scrollable panel that can actually scroll (and pick secondary/detail panel when two exist)
    const scrollable = scrollers.filter((el) => el.scrollHeight > el.clientHeight + 4);
    if (scrollable.length === 0) return;

    const target = scrollable[scrollable.length - 1];
    target.scrollTop += dy * dt * 620;
  }

  private handleDirection(dir: NavDirection, candidates: HTMLElement[]): void {
    if (candidates.length === 0) return;
    const cur = this.ensureInitialFocus(candidates);
    if (!cur) return;

    // Left / Right adjusts focused range slider value smoothly
    if (cur instanceof HTMLInputElement && cur.type === 'range' && (dir === 'left' || dir === 'right')) {
      const min = Number(cur.min || '0');
      const max = Number(cur.max || '100');
      const next = stepRangeValue(Number(cur.value || '0'), min, max, 5, dir === 'right' ? 1 : -1);
      if (next !== Number(cur.value)) {
        triggerReactRangeChange(cur, next);
        this.playUiHaptic('ui_move');
      }
      return;
    }

    const rects: SpatialRect[] = candidates.map((c) => c.getBoundingClientRect());
    const curIdx = candidates.indexOf(cur);
    const curRect = rects[curIdx] ?? cur.getBoundingClientRect();
    const nextIdx = findBestSpatialCandidate(curRect, rects, dir, curIdx);
    if (nextIdx >= 0) {
      this.applyFocus(candidates[nextIdx], true);
      this.playUiHaptic('ui_move');
    }
  }

  private loop = (nowMs: number) => {
    const dt = Math.min(0.05, Math.max(0.004, (nowMs - this.lastTickMs) / 1000));
    this.lastTickMs = nowMs;

    try {
      if (!this.opts.isActive()) {
        this.wasActive = false;
        if (this.focusedEl || document.querySelector('[data-pad-focused="true"]')) {
          this.focusedEl = null;
          this.clearFocusVisual();
        }
        this.prevDir = null;
        this.rafId = requestAnimationFrame(this.loop);
        return;
      }

      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = this.pickActiveGamepad(pads);

      if (!pad) {
        this.rafId = requestAnimationFrame(this.loop);
        return;
      }

    if (!this.wasActive) {
      this.wasActive = true;
      this.syncButtonsFromPad(pad);
      this.focusedEl = null;
    }

    const lx = pad.axes[0] ?? 0;
    const ly = pad.axes[1] ?? 0;
    const rx = Math.abs(pad.axes[2] ?? 0) > 0.16 ? pad.axes[2] : 0;
    const ry = Math.abs(pad.axes[3] ?? 0) > 0.16 ? pad.axes[3] : 0;

    const dUp = pad.buttons[12]?.pressed ?? false;
    const dDown = pad.buttons[13]?.pressed ?? false;
    const dLeft = pad.buttons[14]?.pressed ?? false;
    const dRight = pad.buttons[15]?.pressed ?? false;

    const cross = pad.buttons[0]?.pressed ?? false;
    const circle = pad.buttons[1]?.pressed ?? false;
    const square = pad.buttons[2]?.pressed ?? false;
    const l1 = pad.buttons[4]?.pressed ?? false;
    const r1 = pad.buttons[5]?.pressed ?? false;
    const l2 = pad.buttons[6]?.pressed || (pad.buttons[6]?.value ?? 0) > 0.45;
    const r2 = pad.buttons[7]?.pressed || (pad.buttons[7]?.value ?? 0) > 0.45;
    const start = pad.buttons[9]?.pressed ?? false;

    let dir: NavDirection | null = null;
    if (dUp || ly < -0.52) dir = 'up';
    else if (dDown || ly > 0.52) dir = 'down';
    else if (dLeft || lx < -0.52) dir = 'left';
    else if (dRight || lx > 0.52) dir = 'right';

    const anyActivity =
      dir !== null ||
      rx !== 0 ||
      ry !== 0 ||
      cross ||
      circle ||
      square ||
      l1 ||
      r1 ||
      l2 ||
      r2 ||
      start ||
      pad.buttons.some((b) => b.pressed);

    if (anyActivity && !this.gamepadUiActive) {
      this.gamepadUiActive = true;
      this.opts.onActiveInputChange?.('gamepad');
    }

    const candidates = getVisibleFocusableElements();
    if (this.gamepadUiActive) {
      this.ensureInitialFocus(candidates);
    }

    if (dir !== null) {
      if (dir !== this.prevDir) {
        this.handleDirection(dir, candidates);
        this.prevDir = dir;
        this.dirNextRepeatAt = nowMs + 320;
      } else if (nowMs >= this.dirNextRepeatAt) {
        this.handleDirection(dir, candidates);
        this.dirNextRepeatAt = nowMs + 115;
      }
    } else {
      this.prevDir = null;
    }

    if (cross && !this.prevCross) {
      const target = this.ensureInitialFocus(candidates);
      if (target && !(target instanceof HTMLInputElement)) {
        target.click();
        this.playUiHaptic('ui_confirm');
      } else if (!target) {
        this.playUiHaptic('ui_error');
      }
    }

    if (circle && !this.prevCircle) {
      const backBtn = document.querySelector<HTMLButtonElement>('[data-pad-back="true"]:not([disabled])');
      if (backBtn && isElementEffectivelyVisible(backBtn)) {
        backBtn.click();
        this.playUiHaptic('ui_back');
      }
    }

    if (square && !this.prevSquare) {
      const secondaryBtn = document.querySelector<HTMLButtonElement>('[data-pad-secondary="true"]:not([disabled])');
      if (secondaryBtn && isElementEffectivelyVisible(secondaryBtn)) {
        secondaryBtn.click();
        this.playUiHaptic('ui_confirm');
      }
    }

    if (l1 && !this.prevL1) {
      if (!this.cycleTabGroup('[data-pad-tab-group="true"]', -1)) {
        const heroPrev = document.querySelector<HTMLButtonElement>('[data-pad-hero-prev="true"]:not([disabled])');
        if (heroPrev && isElementEffectivelyVisible(heroPrev)) {
          heroPrev.click();
          this.playUiHaptic('ui_move');
        }
      }
    }
    if (r1 && !this.prevR1) {
      if (!this.cycleTabGroup('[data-pad-tab-group="true"]', 1)) {
        const heroNext = document.querySelector<HTMLButtonElement>('[data-pad-hero-next="true"]:not([disabled])');
        if (heroNext && isElementEffectivelyVisible(heroNext)) {
          heroNext.click();
          this.playUiHaptic('ui_move');
        }
      }
    }

    if (l2 && !this.prevL2) {
      const heroPrev = document.querySelector<HTMLButtonElement>('[data-pad-hero-prev="true"]:not([disabled])');
      if (heroPrev && isElementEffectivelyVisible(heroPrev)) {
        heroPrev.click();
        this.playUiHaptic('ui_move');
      } else {
        this.cycleTabGroup('[data-pad-subtab-group="true"]', -1);
      }
    }
    if (r2 && !this.prevR2) {
      const heroNext = document.querySelector<HTMLButtonElement>('[data-pad-hero-next="true"]:not([disabled])');
      if (heroNext && isElementEffectivelyVisible(heroNext)) {
        heroNext.click();
        this.playUiHaptic('ui_move');
      } else {
        this.cycleTabGroup('[data-pad-subtab-group="true"]', 1);
      }
    }

    if (start && !this.prevStart) {
      const settingsBtn = document.querySelector<HTMLButtonElement>('[data-pad-settings="true"]:not([disabled])');
      const backBtn = document.querySelector<HTMLButtonElement>('[data-pad-back="true"]:not([disabled])');
      if (settingsBtn && isElementEffectivelyVisible(settingsBtn)) {
        settingsBtn.click();
        this.playUiHaptic('ui_confirm');
      } else if (backBtn && isElementEffectivelyVisible(backBtn)) {
        backBtn.click();
        this.playUiHaptic('ui_back');
      }
    }

    if (Math.abs(rx) > 0.16 && this.opts.onRotate3d) {
      this.opts.onRotate3d(-rx * dt * 2.5);
    }

    if (Math.abs(ry) > 0.16) {
      this.scrollDetailPane(ry, dt);
    }

    this.prevCross = cross;
    this.prevCircle = circle;
    this.prevSquare = square;
    this.prevL1 = l1;
    this.prevR1 = r1;
    this.prevL2 = l2;
    this.prevR2 = r2;
    this.prevStart = start;
    } catch {
      // Keep UI navigation loop alive even if a transient DOM query fails
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('mousemove', this.onKbmActivity);
    window.removeEventListener('mousedown', this.onKbmActivity);
    window.removeEventListener('pointerdown', this.onKbmActivity);
    window.removeEventListener('keydown', this.onKbmActivity);
    this.clearFocusVisual();
  }
}
