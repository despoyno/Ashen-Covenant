import * as THREE from 'three';

interface FloatingDamage {
  text: string;
  color: string;
  fontPx: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  age: number;
  lifetime: number;
  active: boolean;
}

const _proj = new THREE.Vector3();

export class DamageNumbers {
  private container: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private pool: FloatingDamage[] = [];
  private maxPool = 96;
  private lastW = 0;
  private lastH = 0;

  constructor(container: HTMLDivElement) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.style.position = 'absolute';
    this.canvas.style.inset = '0';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.pointerEvents = 'none';
    this.container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    for (let i = 0; i < this.maxPool; i++) {
      this.pool.push({
        text: '',
        color: '#f2ede4',
        fontPx: 14,
        worldX: 0,
        worldY: 0,
        worldZ: 0,
        age: 0,
        lifetime: 0.65,
        active: false,
      });
    }
  }

  spawn(
    x: number,
    y: number,
    z: number,
    amount: number | string,
    tier: 'normal' | 'crit' | 'super' | 'heal' | 'block' = 'normal'
  ): void {
    let slot: FloatingDamage | null = null;
    for (let i = 0; i < this.pool.length; i++) {
      if (!this.pool[i].active) {
        slot = this.pool[i];
        break;
      }
    }
    if (!slot) {
      slot = this.pool[0];
    }

    slot.active = true;
    slot.age = 0;
    slot.lifetime = tier === 'super' ? 0.9 : 0.65;
    slot.worldX = x + (Math.random() - 0.5) * 0.5;
    slot.worldY = y;
    slot.worldZ = z + (Math.random() - 0.5) * 0.5;
    slot.text = String(amount);

    if (tier === 'super') {
      slot.color = '#ff385c';
      slot.fontPx = 23;
    } else if (tier === 'crit') {
      slot.color = '#ff9d3b';
      slot.fontPx = 18;
    } else if (tier === 'heal') {
      slot.color = '#52e38c';
      slot.fontPx = 15;
    } else if (tier === 'block') {
      slot.color = '#70d6ff';
      slot.fontPx = 14;
    } else {
      slot.color = '#f2ede4';
      slot.fontPx = 14;
    }
  }

  update(dt: number, camera: THREE.Camera, width: number, height: number): void {
    if (!this.ctx) return;
    if (width !== this.lastW || height !== this.lastH) {
      this.lastW = width;
      this.lastH = height;
      this.canvas.width = Math.max(1, Math.floor(width));
      this.canvas.height = Math.max(1, Math.floor(height));
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    for (let i = 0; i < this.pool.length; i++) {
      const item = this.pool[i];
      if (!item.active) continue;

      item.age += dt;
      item.worldY += dt * 1.65;
      if (item.age >= item.lifetime) {
        item.active = false;
        continue;
      }

      _proj.set(item.worldX, item.worldY, item.worldZ).project(camera);
      if (_proj.z > 1) continue;

      const sx = (_proj.x * 0.5 + 0.5) * width;
      const sy = (-_proj.y * 0.5 + 0.5) * height;
      const alpha = Math.max(0, 1 - Math.pow(item.age / item.lifetime, 2));
      const pop = item.age < 0.08 ? 1 + (1 - item.age / 0.08) * 0.35 : 1;

      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(item.fontPx * pop)}px "JetBrains Mono", monospace`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(8, 6, 5, 0.92)';
      ctx.strokeText(item.text, sx, sy);
      ctx.fillStyle = item.color;
      ctx.fillText(item.text, sx, sy);
    }
    ctx.globalAlpha = 1;
  }

  clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].active = false;
    }
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  dispose(): void {
    this.container.innerHTML = '';
    this.pool.length = 0;
    this.ctx = null;
  }
}
