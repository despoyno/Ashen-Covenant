import * as THREE from 'three/webgpu';

export interface ProceduralTexturePack {
  stoneFloor: THREE.CanvasTexture;
  carvedStone: THREE.CanvasTexture;
  woodGrain: THREE.CanvasTexture;
  metalBrushed: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  // 1. Stone flagstone floor texture
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 512;
  floorCanvas.height = 512;
  const fctx = floorCanvas.getContext('2d')!;
  fctx.fillStyle = '#2a2b34';
  fctx.fillRect(0, 0, 512, 512);

  const tileSize = 64;
  for (let row = 0; row < 8; row++) {
    const offset = (row % 2) * (tileSize / 2);
    for (let col = -1; col < 9; col++) {
      const x = col * tileSize + offset;
      const y = row * tileSize;
      const shade = 36 + Math.floor(Math.random() * 18);
      fctx.fillStyle = `rgb(${shade}, ${shade + 1}, ${shade + 7})`;
      fctx.fillRect(x + 2, y + 2, tileSize - 4, tileSize - 4);
      // Subtle weathered specks
      fctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let s = 0; s < 5; s++) {
        fctx.fillRect(
          x + 4 + Math.random() * (tileSize - 10),
          y + 4 + Math.random() * (tileSize - 10),
          2 + Math.random() * 4,
          2
        );
      }
    }
  }
  const stoneFloor = new THREE.CanvasTexture(floorCanvas);
  stoneFloor.colorSpace = THREE.SRGBColorSpace;
  stoneFloor.wrapS = THREE.RepeatWrapping;
  stoneFloor.wrapT = THREE.RepeatWrapping;
  stoneFloor.repeat.set(16, 16);
  stoneFloor.anisotropy = maxAnisotropy;

  // 2. Carved gothic stone for pillars & obelisks
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = 256;
  stoneCanvas.height = 256;
  const sctx = stoneCanvas.getContext('2d')!;
  sctx.fillStyle = '#40424e';
  sctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    sctx.fillStyle = 'rgba(0,0,0,0.35)';
    sctx.fillRect(0, y, 256, 3);
    sctx.fillStyle = 'rgba(255,255,255,0.06)';
    sctx.fillRect(0, y + 3, 256, 2);
  }
  for (let i = 0; i < 240; i++) {
    const v = 45 + Math.floor(Math.random() * 35);
    sctx.fillStyle = `rgba(${v},${v},${v + 6},0.25)`;
    sctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
  }
  const carvedStone = new THREE.CanvasTexture(stoneCanvas);
  carvedStone.colorSpace = THREE.SRGBColorSpace;
  carvedStone.wrapS = THREE.RepeatWrapping;
  carvedStone.wrapT = THREE.RepeatWrapping;
  carvedStone.anisotropy = maxAnisotropy;

  // 3. Wood grain texture (crates, chests, Sahur wooden body!)
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 256;
  woodCanvas.height = 256;
  const wctx = woodCanvas.getContext('2d')!;
  wctx.fillStyle = '#73482a';
  wctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const y = Math.random() * 256;
    wctx.fillStyle = i % 2 === 0 ? 'rgba(42,22,10,0.28)' : 'rgba(155,105,65,0.2)';
    wctx.fillRect(0, y, 256, 2 + Math.random() * 4);
  }
  const woodGrain = new THREE.CanvasTexture(woodCanvas);
  woodGrain.colorSpace = THREE.SRGBColorSpace;
  woodGrain.wrapS = THREE.RepeatWrapping;
  woodGrain.wrapT = THREE.RepeatWrapping;
  woodGrain.anisotropy = maxAnisotropy;

  // 4. Brushed steel / armor texture
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 256;
  metalCanvas.height = 256;
  const mctx = metalCanvas.getContext('2d')!;
  mctx.fillStyle = '#7b8494';
  mctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    mctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
    mctx.fillRect(0, Math.random() * 256, 256, 1.5);
  }
  const metalBrushed = new THREE.CanvasTexture(metalCanvas);
  metalBrushed.colorSpace = THREE.SRGBColorSpace;
  metalBrushed.wrapS = THREE.RepeatWrapping;
  metalBrushed.wrapT = THREE.RepeatWrapping;
  metalBrushed.anisotropy = maxAnisotropy;

  return {
    stoneFloor,
    carvedStone,
    woodGrain,
    metalBrushed,
    dispose: () => {
      stoneFloor.dispose();
      carvedStone.dispose();
      woodGrain.dispose();
      metalBrushed.dispose();
    },
  };
}
