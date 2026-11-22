import * as THREE from 'three';
import type { InputDevice } from '../core/types';

export interface InputState {
  moveX: number;
  moveZ: number;
  aimX: number;
  aimZ: number;
  hasAim: boolean;
  fireHeld: boolean;
  ultPressed: boolean;
  pausePressed: boolean;
  activeInput: InputDevice;
}

export class InputManager {
  private keys = new Set<string>();
  private mouseNdc = new THREE.Vector2(0, 0);
  private mouseMoved = false;
  private mouseDown = false;
  private ultQueued = false;
  private pauseQueued = false;
  private prevGamepadUlt = false;
  private prevGamepadPause = false;
  private activeInput: InputDevice = 'kbm';

  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private rayHit = new THREE.Vector3();

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    this.keys.add(code);
    if (this.activeInput !== 'kbm') this.activeInput = 'kbm';
    if (code === 'KeyQ' || code === 'KeyE') {
      this.ultQueued = true;
    }
    if (code === 'Escape' || code === 'KeyP') {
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
    if (e.button === 0) {
      this.mouseDown = true;
    } else if (e.button === 2) {
      this.ultQueued = true;
    }
    this.activeInput = 'kbm';
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDown = false;
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
  }

  poll(camera: THREE.Camera, playerX: number, playerZ: number): InputState {
    let moveX = 0;
    let moveZ = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;

    let aimX = 0;
    let aimZ = 1;
    let hasAim = false;
    let fireHeld = this.mouseDown || this.keys.has('Space');

    if (this.mouseMoved) {
      this.raycaster.setFromCamera(this.mouseNdc, camera);
      if (this.raycaster.ray.intersectPlane(this.groundPlane, this.rayHit)) {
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

    // Gamepad / DualSense Twin-Stick Hotplug check
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad || !pad.connected) continue;
      const lx = Math.abs(pad.axes[0] ?? 0) > 0.16 ? pad.axes[0] : 0;
      const ly = Math.abs(pad.axes[1] ?? 0) > 0.16 ? pad.axes[1] : 0;
      const rx = Math.abs(pad.axes[2] ?? 0) > 0.18 ? pad.axes[2] : 0;
      const ry = Math.abs(pad.axes[3] ?? 0) > 0.18 ? pad.axes[3] : 0;
      const r2 = pad.buttons[7]?.pressed || (pad.buttons[7]?.value ?? 0) > 0.35;
      const l2 = pad.buttons[6]?.pressed || (pad.buttons[6]?.value ?? 0) > 0.35;
      const startBtn = pad.buttons[9]?.pressed ?? false;

      const anyPadInput =
        lx !== 0 || ly !== 0 || rx !== 0 || ry !== 0 || r2 || l2 || pad.buttons.some((b) => b.pressed);
      if (anyPadInput) {
        this.activeInput = 'gamepad';
      }

      if (lx !== 0 || ly !== 0) {
        moveX = lx;
        moveZ = ly;
      }
      if (rx !== 0 || ry !== 0) {
        const rLen = Math.hypot(rx, ry);
        aimX = rx / rLen;
        aimZ = ry / rLen;
        hasAim = true;
      }
      if (r2) fireHeld = true;
      if (l2 && !this.prevGamepadUlt) this.ultQueued = true;
      if (startBtn && !this.prevGamepadPause) this.pauseQueued = true;
      this.prevGamepadUlt = l2;
      this.prevGamepadPause = startBtn;
      break;
    }

    // Normalize keyboard diagonal
    const moveLen = Math.hypot(moveX, moveZ);
    if (moveLen > 1) {
      moveX /= moveLen;
      moveZ /= moveLen;
    }

    const ultPressed = this.ultQueued;
    const pausePressed = this.pauseQueued;
    this.ultQueued = false;
    this.pauseQueued = false;

    return {
      moveX,
      moveZ,
      aimX,
      aimZ,
      hasAim,
      fireHeld,
      ultPressed,
      pausePressed,
      activeInput: this.activeInput,
    };
  }

  clearTransient(): void {
    this.keys.clear();
    this.mouseDown = false;
    this.ultQueued = false;
    this.pauseQueued = false;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
  }
}
