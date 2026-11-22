// Zero-GC 2D Spatial Hash Grid for high-density enemies and projectiles
export interface SpatialEntity {
  x: number;
  z: number;
  radius: number;
}

export class SpatialGrid<T extends SpatialEntity> {
  private cellSize: number;
  private buckets = new Map<number, T[]>();
  private pool: T[][] = [];
  private poolIdx = 0;

  constructor(cellSize = 4) {
    this.cellSize = cellSize;
  }

  private hash(cx: number, cz: number): number {
    // Pack signed integer grid coords into safe integer key
    return ((cx + 512) << 11) | (cz + 512);
  }

  clear(): void {
    for (const arr of this.buckets.values()) {
      arr.length = 0;
      this.pool.push(arr);
    }
    this.buckets.clear();
    this.poolIdx = 0;
  }

  insert(entity: T): void {
    const cx = Math.floor(entity.x / this.cellSize);
    const cz = Math.floor(entity.z / this.cellSize);
    const key = this.hash(cx, cz);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = this.poolIdx < this.pool.length ? this.pool[this.poolIdx++] : [];
      if (this.poolIdx > this.pool.length) this.pool.length = 0;
      this.buckets.set(key, bucket);
    }
    bucket.push(entity);
  }

  queryRadius(x: number, z: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const minX = Math.floor((x - radius) / this.cellSize);
    const maxX = Math.floor((x + radius) / this.cellSize);
    const minZ = Math.floor((z - radius) / this.cellSize);
    const maxZ = Math.floor((z + radius) / this.cellSize);

    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const bucket = this.buckets.get(this.hash(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          out.push(bucket[i]);
        }
      }
    }
    return out;
  }
}
