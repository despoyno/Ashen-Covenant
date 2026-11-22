import * as THREE from 'three/webgpu';

interface FloatingDamage {
  el: HTMLDivElement;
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
  private pool: FloatingDamage[] = [];
  private maxPool = 70;

  constructor(container: HTMLDivElement) {
    this.container = container;
    for (let i = 0; i < this.maxPool; i++) {
      const el = document.createElement('div');
      el.className = 'dmg-float';
      el.style.display = 'none';
      this.container.appendChild(el);
      this.pool.push({
        el,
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

    const el = slot.el;
    el.textContent = String(amount);
    el.style.display = 'block';
    if (tier === 'super') {
      el.style.color = '#ff385c';
      el.style.fontSize = '21px';
    } else if (tier === 'crit') {
      el.style.color = '#ff9d3b';
      el.style.fontSize = '17px';
    } else if (tier === 'heal') {
      el.style.color = '#52e38c';
      el.style.fontSize = '15px';
    } else if (tier === 'block') {
      el.style.color = '#70d6ff';
      el.style.fontSize = '14px';
    } else {
      el.style.color = '#f2ede4';
      el.style.fontSize = '14px';
    }
  }

  update(dt: number, camera: THREE.Camera, width: number, height: number): void {
    for (let i = 0; i < this.pool.length; i++) {
      const item = this.pool[i];
      if (!item.active) continue;

      item.age += dt;
      item.worldY += dt * 1.65;
      if (item.age >= item.lifetime) {
        item.active = false;
        item.el.style.display = 'none';
        continue;
      }

      _proj.set(item.worldX, item.worldY, item.worldZ).project(camera);
      if (_proj.z > 1) {
        item.el.style.display = 'none';
        continue;
      }

      const sx = (_proj.x * 0.5 + 0.5) * width;
      const sy = (-_proj.y * 0.5 + 0.5) * height;
      const alpha = 1 - Math.pow(item.age / item.lifetime, 2);
      item.el.style.display = 'block';
      item.el.style.left = `${sx}px`;
      item.el.style.top = `${sy}px`;
      item.el.style.opacity = alpha.toFixed(2);
    }
  }

  clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].active = false;
      this.pool[i].el.style.display = 'none';
    }
  }

  dispose(): void {
    this.container.innerHTML = '';
    this.pool.length = 0;
  }
}
