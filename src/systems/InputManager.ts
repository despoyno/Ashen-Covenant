import * as THREE from 'three';
import type { InputDevice } from '../core/types';

export interface InputState {
  moveX: number;
  moveZ: number;
  aimX: number;
  aimZ: number;
  aimWorldX: number;
  aimWorldZ: number;
  mouseNdcX: number;
  mouseNdcY: number;
  hasAim: boolean;
  fireHeld: boolean;
  dashPressed: boolean;
  interactPressed: boolean;
  clickWorldPressed: boolean;
  ultPressed: boolean;
  pausePressed: boolean;
  quickSavePressed: boolean;
  zoomDelta: number;
  activeInput: InputDevice;
}

export class InputManager {
  private keys = new Set<string>();
  private mouseNdc = new THREE.Vector2(0, 0);
  private mouseMoved = false;
  private mouseDown = false;
  private dashQueued = false;
  private interactQueued = false;
  private clickWorldQueued = false;
  private ultQueued = false;
  private pauseQueued = false;
  private quickSaveQueued = false;
  private zoomQueued = 0;

  private prevGamepadUlt = false;
  private prevGamepadDash = false;
  private prevGamepadInteract = false;
  private prevGamepadPause = false;
  private prevGamepadL1 = false;
  private prevGamepadR1 = false;

  private uiMode = false;
  private activeInput: InputDevice = 'kbm';

  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private rayHit = new THREE.Vector3();

  private isUiTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return !!target.closest('button, input, select, textarea, a, [data-ui-interactive]');
  }

  public setUiMode(active: boolean): void {
    if (this.uiMode === active) return;
    this.uiMode = active;
    // Sync current gamepad buttons & drop stale triggers on transition so UI presses never leak into combat
    this.syncGamepadEdgesFromHardware();
    this.clearTransient();
  }

  public notifyGamepadActive(): boolean {
    if (this.activeInput === 'gamepad') return false;
    this.activeInput = 'gamepad';
    return true;
  }

  public getActiveInput(): InputDevice {
    return this.activeInput;
  }

  private pickGamepad(pads: ArrayLike<Gamepad | null>): Gamepad | null {
    let firstConnected: Gamepad | null = null;
    let firstStandardOrActuator: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad || !pad.connected) continue;
      if (!firstConnected) firstConnected = pad;
      const hasInput =
        Math.abs(pad.axes[0] ?? 0) > 0.2 ||
        Math.abs(pad.axes[1] ?? 0) > 0.2 ||
        Math.abs(pad.axes[2] ?? 0) > 0.2 ||
        Math.abs(pad.axes[3] ?? 0) > 0.2 ||
        pad.buttons.some((b) => b.pressed || b.value > 0.35);
      if (hasInput) return pad;

      const ext = pad as Gamepad & {
        vibrationActuator?: { playEffect?: unknown };
        hapticActuators?: unknown[];
      };
      if (
        !firstStandardOrActuator &&
        (pad.mapping === 'standard' ||
          typeof ext.vibrationActuator?.playEffect === 'function' ||
          (ext.hapticActuators && ext.hapticActuators.length > 0))
      ) {
        firstStandardOrActuator = pad;
      }
    }
    return firstStandardOrActuator ?? firstConnected;
  }

  private syncGamepadEdgesFromHardware(): void {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pad = this.pickGamepad(navigator.getGamepads());
    if (!pad) return;
    const crossBtn = pad.buttons[0]?.pressed ?? false;
    const squareBtn = pad.buttons[2]?.pressed ?? false;
    const triangleBtn = pad.buttons[3]?.pressed ?? false;
    const l1 = pad.buttons[4]?.pressed ?? false;
    const r1 = pad.buttons[5]?.pressed ?? false;
    const l2 = pad.buttons[6]?.pressed || (pad.buttons[6]?.value ?? 0) > 0.35;
    const startBtn = pad.buttons[9]?.pressed ?? false;

    this.prevGamepadDash = crossBtn;
    this.prevGamepadInteract = squareBtn;
    this.prevGamepadUlt = l2 || triangleBtn;
    this.prevGamepadPause = startBtn;
    this.prevGamepadL1 = l1;
    this.prevGamepadR1 = r1;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    this.keys.add(code);
    if (this.activeInput !== 'kbm') this.activeInput = 'kbm';
    if (this.uiMode) return;
    if (code === 'Space' && !e.repeat) {
      this.dashQueued = true;
    }
    if ((code === 'KeyE' || code === 'KeyF') && !e.repeat) {
      this.interactQueued = true;
    }
    if ((code === 'KeyQ' || code === 'KeyR') && !e.repeat) {
      this.ultQueued = true;
    }
    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      this.pauseQueued = true;
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    this.mouseNdc.x = (e.clientX / w) * 2 - 1;
    this.mouseNdc.y = -(e.clientY / h) * 2 + 1;
    this.mouseMoved = true;
    if (this.activeInput !== 'kbm') this.activeInput = 'kbm';
  };

  private onMouseDown = (e: MouseEvent) => {
    this.activeInput = 'kbm';
    if (this.uiMode || this.isUiTarget(e.target)) return;
    if (e.button === 0) {
      this.mouseDown = true;
      this.clickWorldQueued = true;
    } else if (e.button === 2) {
      this.ultQueued = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDown = false;
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent) => {
    if (e.target instanceof HTMLElement && e.target.closest('[data-ui-scroll]')) return;
    this.zoomQueued += Math.sign(e.deltaY);
  };

  private onBlur = () => {
    this.clearTransient();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.clearTransient();
    }
  };

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  poll(camera: THREE.Camera, playerX: number, playerZ: number): InputState {
    let moveX = 0;
    let moveZ = 0;
    if (!this.uiMode) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    }

    let aimX = 0;
    let aimZ = 1;
    let aimWorldX = playerX;
    let aimWorldZ = playerZ + 5;
    let hasAim = false;
    let fireHeld = !this.uiMode && this.mouseDown;

    if (!this.uiMode && this.mouseMoved) {
      this.raycaster.setFromCamera(this.mouseNdc, camera);
      if (this.raycaster.ray.intersectPlane(this.groundPlane, this.rayHit)) {
        aimWorldX = this.rayHit.x;
        aimWorldZ = this.rayHit.z;
        const dx = this.rayHit.x - playerX;
        const dz = this.rayHit.z - playerZ;
        const len = Math.hypot(dx, dz);
        if (len > 0.1) {
          aimX = dx / len;
          aimZ = dz / len;
          hasAim = true;
        }
      }
    }

    // Gamepad / DualSense Twin-Stick Hotplug check (scan all slots, prefer active/standard pad)
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = this.pickGamepad(pads);
    if (pad) {
      const lx = Math.abs(pad.axes[0] ?? 0) > 0.16 ? pad.axes[0] : 0;
      const ly = Math.abs(pad.axes[1] ?? 0) > 0.16 ? pad.axes[1] : 0;
      const rx = Math.abs(pad.axes[2] ?? 0) > 0.18 ? pad.axes[2] : 0;
      const ry = Math.abs(pad.axes[3] ?? 0) > 0.18 ? pad.axes[3] : 0;
      const crossBtn = pad.buttons[0]?.pressed ?? false;
      const squareBtn = pad.buttons[2]?.pressed ?? false;
      const triangleBtn = pad.buttons[3]?.pressed ?? false;
      const l1 = pad.buttons[4]?.pressed ?? false;
      const r1 = pad.buttons[5]?.pressed ?? false;
      const r2 = pad.buttons[7]?.pressed || (pad.buttons[7]?.value ?? 0) > 0.35;
      const l2 = pad.buttons[6]?.pressed || (pad.buttons[6]?.value ?? 0) > 0.35;
      const startBtn = pad.buttons[9]?.pressed ?? false;

      const anyPadInput =
        lx !== 0 || ly !== 0 || rx !== 0 || ry !== 0 || r2 || l2 || pad.buttons.some((b) => b.pressed);
      if (anyPadInput) {
        this.activeInput = 'gamepad';
      }

      if (!this.uiMode) {
        if (lx !== 0 || ly !== 0) {
          moveX = lx;
          moveZ = ly;
        }
        if (rx !== 0 || ry !== 0) {
          const rLen = Math.hypot(rx, ry);
          aimX = rx / rLen;
          aimZ = ry / rLen;
          aimWorldX = playerX + aimX * 6;
          aimWorldZ = playerZ + aimZ * 6;
          hasAim = true;
        }
        if (r2) fireHeld = true;
        if (crossBtn && !this.prevGamepadDash) this.dashQueued = true;
        if (squareBtn && !this.prevGamepadInteract) this.interactQueued = true;
        if ((l2 || triangleBtn) && !this.prevGamepadUlt) this.ultQueued = true;
        if (startBtn && !this.prevGamepadPause) this.pauseQueued = true;
        if (l1 && !this.prevGamepadL1) this.zoomQueued -= 0.16;
        if (r1 && !this.prevGamepadR1) this.zoomQueued += 0.16;
      }

      this.prevGamepadDash = crossBtn;
      this.prevGamepadInteract = squareBtn;
      this.prevGamepadUlt = l2 || triangleBtn;
      this.prevGamepadPause = startBtn;
      this.prevGamepadL1 = l1;
      this.prevGamepadR1 = r1;
    }

    // Normalize keyboard diagonal
    const moveLen = Math.hypot(moveX, moveZ);
    if (moveLen > 1) {
      moveX /= moveLen;
      moveZ /= moveLen;
    }

    const dashPressed = this.dashQueued;
    const interactPressed = this.interactQueued;
    const clickWorldPressed = this.clickWorldQueued;
    const ultPressed = this.ultQueued;
    const pausePressed = this.pauseQueued;
    const quickSavePressed = this.quickSaveQueued;
    const zoomDelta = this.zoomQueued;
    this.dashQueued = false;
    this.interactQueued = false;
    this.clickWorldQueued = false;
    this.ultQueued = false;
    this.pauseQueued = false;
    this.quickSaveQueued = false;
    this.zoomQueued = 0;

    return {
      moveX,
      moveZ,
      aimX,
      aimZ,
      aimWorldX,
      aimWorldZ,
      mouseNdcX: this.mouseNdc.x,
      mouseNdcY: this.mouseNdc.y,
      hasAim,
      fireHeld,
      dashPressed,
      interactPressed,
      clickWorldPressed,
      ultPressed,
      pausePressed,
      quickSavePressed,
      zoomDelta,
      activeInput: this.activeInput,
    };
  }

  clearTransient(): void {
    this.keys.clear();
    this.mouseDown = false;
    this.dashQueued = false;
    this.interactQueued = false;
    this.clickWorldQueued = false;
    this.ultQueued = false;
    this.pauseQueued = false;
    this.quickSaveQueued = false;
    this.zoomQueued = 0;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }
}
