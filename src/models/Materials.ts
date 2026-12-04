import * as THREE from 'three';

export interface ProceduralTexturePack {
  stoneFloor: THREE.CanvasTexture;
  swampFloor: THREE.CanvasTexture;
  graveyardFloor: THREE.CanvasTexture;
  templeFloor: THREE.CanvasTexture;
  throneFloor: THREE.CanvasTexture;
  carvedStone: THREE.CanvasTexture;
  woodGrain: THREE.CanvasTexture;
  metalBrushed: THREE.CanvasTexture;
  runeDisc: THREE.CanvasTexture;
  saintUltCircle: THREE.CanvasTexture;
  runeGlyphs: THREE.CanvasTexture[];
  leatherGrain: THREE.CanvasTexture;
  radialGlow: THREE.CanvasTexture;
  featheredBokeh: THREE.CanvasTexture;
  cobbleRoad: THREE.CanvasTexture;
  beamGradient: THREE.CanvasTexture;
  paladinTabard: THREE.CanvasTexture;
  paladinArmor: THREE.CanvasTexture;
  saintFace: THREE.CanvasTexture;
  saintCloth: THREE.CanvasTexture;
  astroFace: THREE.CanvasTexture;
  templePaintings: THREE.CanvasTexture[];
  dispose: () => void;
}

function createAnimeFaceTexture(
  skinHex: string,
  eyeHex: string,
  eyeDeepHex: string,
  browHex: string,
  blushHex: string,
  lipHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Warm peach skin tone calibrated for ACES Filmic exposure
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 512, 512);

  // Soft jaw, cheekbone & temple ambient contour shading
  const jawGrad = ctx.createRadialGradient(256, 255, 42, 256, 285, 205);
  jawGrad.addColorStop(0, 'rgba(255,248,242,0.06)');
  jawGrad.addColorStop(0.58, 'rgba(0,0,0,0)');
  jawGrad.addColorStop(1, 'rgba(116,70,58,0.28)');
  ctx.fillStyle = jawGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle nose bridge & forehead soft specular highlight
  const bridgeGrad = ctx.createLinearGradient(256, 212, 256, 305);
  bridgeGrad.addColorStop(0, 'rgba(255,248,242,0.0)');
  bridgeGrad.addColorStop(0.45, 'rgba(255,248,242,0.12)');
  bridgeGrad.addColorStop(1, 'rgba(255,248,242,0.0)');
  ctx.fillStyle = bridgeGrad;
  ctx.beginPath();
  ctx.ellipse(256, 268, 7, 36, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle rosy cheeks with soft highlight dot
  for (const cx of [203, 309]) {
    const blush = ctx.createRadialGradient(cx, 302, 2, cx, 302, 30);
    blush.addColorStop(0, blushHex);
    blush.addColorStop(1, 'rgba(255,140,140,0)');
    ctx.fillStyle = blush;
    ctx.fillRect(cx - 32, 270, 64, 64);

    ctx.fillStyle = 'rgba(255, 238, 234, 0.16)';
    ctx.beginPath();
    ctx.ellipse(cx + (cx < 256 ? 4 : -4), 295, 5.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expressive high-detail anime eyes (front center x = 256, y = 263)
  for (const side of [-1, 1]) {
    const ex = 256 + side * 31;
    const ey = 263;

    // Soft upper eyelid shadow
    ctx.fillStyle = 'rgba(115, 70, 60, 0.28)';
    ctx.beginPath();
    ctx.ellipse(ex, ey - 4.5, 21, 18, 0, Math.PI, 0);
    ctx.fill();

    // Delicate double-eyelid crease line above eye
    ctx.strokeStyle = 'rgba(116, 68, 56, 0.58)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(ex - side * 16, ey - 15.5);
    ctx.quadraticCurveTo(ex, ey - 24, ex + side * 18, ey - 14);
    ctx.stroke();

    // Sclera with subtle top shadow
    ctx.fillStyle = '#faf6f3';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 19, 17.5, side * -0.05, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, ey, 19, 17.5, side * -0.05, 0, Math.PI * 2);
    ctx.clip();

    // Sclera upper shadow band
    ctx.fillStyle = 'rgba(136, 134, 158, 0.30)';
    ctx.fillRect(ex - 22, ey - 18, 44, 9);

    // Rich multi-stop iris gradient + limbal outer ring
    const irisX = ex - side * 1.4;
    const irisY = ey + 0.8;
    const irisGrad = ctx.createRadialGradient(irisX, irisY + 3, 2, irisX, irisY, 15.5);
    irisGrad.addColorStop(0, eyeHex);
    irisGrad.addColorStop(0.55, eyeDeepHex);
    irisGrad.addColorStop(0.86, eyeDeepHex);
    irisGrad.addColorStop(1, '#12141e');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(irisX, irisY, 13.0, 15.0, 0, 0, Math.PI * 2);
    ctx.fill();

    // Luminous lower iris crescent
    ctx.fillStyle = 'rgba(235, 246, 255, 0.44)';
    ctx.beginPath();
    ctx.ellipse(irisX, irisY + 7.2, 8.4, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fine radial iris striations
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.1;
    for (let r = 0; r < 10; r++) {
      const a = (r * Math.PI * 2) / 10;
      ctx.beginPath();
      ctx.moveTo(irisX + Math.cos(a) * 4.5, irisY + Math.sin(a) * 5.2);
      ctx.lineTo(irisX + Math.cos(a) * 11.4, irisY + Math.sin(a) * 13.0);
      ctx.stroke();
    }

    // Crisp dark pupil
    ctx.fillStyle = '#10121c';
    ctx.beginPath();
    ctx.ellipse(irisX, irisY - 0.3, 5.8, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Primary, secondary & glint specular catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(irisX - 4.8, irisY - 5.6, 4.2, 0, Math.PI * 2);
    ctx.arc(irisX + 3.8, irisY + 5.2, 2.1, 0, Math.PI * 2);
    ctx.arc(irisX + 5.2, irisY - 3.8, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp tapered upper eyelash arch with corner wing & tiny lash accents
    ctx.strokeStyle = '#181211';
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - side * 20, ey + 2.5);
    ctx.quadraticCurveTo(ex, ey - 20.5, ex + side * 22.5, ey - 4.5);
    ctx.stroke();

    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(ex + side * 19, ey - 6.5);
    ctx.lineTo(ex + side * 24.5, ey - 10.5);
    ctx.stroke();

    // Delicate lower lash line
    ctx.strokeStyle = 'rgba(46, 32, 30, 0.72)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(ex - side * 12, ey + 15.8);
    ctx.quadraticCurveTo(ex, ey + 18.2, ex + side * 13.5, ey + 14.2);
    ctx.stroke();

    // Tapered expressive eyebrow
    ctx.strokeStyle = browHex;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(ex - side * 16.5, ey - 26);
    ctx.quadraticCurveTo(ex - side * 1, ey - 32.5, ex + side * 18, ey - 27);
    ctx.stroke();
  }

  // Soft nose contour shadow & delicate highlight dot
  ctx.fillStyle = 'rgba(136, 78, 66, 0.56)';
  ctx.beginPath();
  ctx.moveTo(254.6, 298);
  ctx.lineTo(259.2, 308);
  ctx.lineTo(253.0, 310);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 245, 238, 0.45)';
  ctx.beginPath();
  ctx.arc(255.8, 303.5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Sculpted two-tone anime lips with soft parting & highlight
  ctx.fillStyle = lipHex;
  ctx.beginPath();
  ctx.ellipse(256, 336.5, 12.5, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#7e3b38';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(243, 334.5);
  ctx.quadraticCurveTo(256, 338.8, 269, 334.5);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 232, 228, 0.45)';
  ctx.beginPath();
  ctx.ellipse(256, 337.2, 4.2, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createTempleFrescoTextures(maxAnisotropy: number): THREE.CanvasTexture[] {
  const specs = [
    { bg0: '#1c1528', bg1: '#2e223d', accent: '#e5b856', accent2: '#fff2be', motif: 'seraph' },
    { bg0: '#181928', bg1: '#262942', accent: '#75a6f0', accent2: '#f0cc6c', motif: 'eclipse' },
    { bg0: '#261420', bg1: '#3b1e2e', accent: '#d95462', accent2: '#e8c47a', motif: 'oath' },
  ] as const;

  return specs.map((spec) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 384;
    const ctx = c.getContext('2d')!;

    const bg = ctx.createLinearGradient(0, 0, 0, 384);
    bg.addColorStop(0, spec.bg0);
    bg.addColorStop(1, spec.bg1);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 384);

    // Subtle plaster weathering cracks & aged stone patina
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,240,210,0.03)' : 'rgba(8,6,12,0.16)';
      ctx.fillRect((i * 53) % 250, (i * 89) % 378, 3 + (i % 5), 2 + (i % 4));
    }

    // Ornate gilded gothic arch border
    ctx.strokeStyle = spec.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 232, 360);
    ctx.strokeStyle = spec.accent2;
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 216, 344);

    ctx.beginPath();
    ctx.moveTo(32, 120);
    ctx.quadraticCurveTo(32, 36, 128, 30);
    ctx.quadraticCurveTo(224, 36, 224, 120);
    ctx.lineTo(224, 352);
    ctx.lineTo(32, 352);
    ctx.closePath();
    ctx.strokeStyle = spec.accent;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Central fresco motif
    ctx.save();
    ctx.translate(128, 178);
    if (spec.motif === 'seraph') {
      const halo = ctx.createRadialGradient(0, -45, 4, 0, -45, 76);
      halo.addColorStop(0, 'rgba(255,235,165,0.68)');
      halo.addColorStop(1, 'rgba(255,235,165,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, -45, 76, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = spec.accent2;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -52, 36, 0, Math.PI * 2);
      ctx.stroke();

      // Spread wings & figure silhouette
      ctx.fillStyle = spec.accent;
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.quadraticCurveTo(-78, -56, -86, 18);
      ctx.quadraticCurveTo(-45, 2, -16, 16);
      ctx.lineTo(-22, 118);
      ctx.lineTo(22, 118);
      ctx.lineTo(16, 16);
      ctx.quadraticCurveTo(45, 2, 86, 18);
      ctx.quadraticCurveTo(78, -56, 0, -28);
      ctx.fill();

      ctx.fillStyle = spec.accent2;
      ctx.beginPath();
      ctx.arc(0, -52, 14, 0, Math.PI * 2);
      ctx.fill();
    } else if (spec.motif === 'eclipse') {
      // Twin eclipse & cathedral spires
      ctx.strokeStyle = spec.accent2;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -68, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#11121e';
      ctx.beginPath();
      ctx.arc(8, -68, 32, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = spec.accent;
      for (const sx of [-42, 0, 42]) {
        const h = sx === 0 ? 115 : 85;
        ctx.beginPath();
        ctx.moveTo(sx - 16, 125);
        ctx.lineTo(sx, 125 - h);
        ctx.lineTo(sx + 16, 125);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Sacred sword & crimson astral seal
      ctx.strokeStyle = spec.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -10, 62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = spec.accent2;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, -110);
      ctx.lineTo(0, 120);
      ctx.moveTo(-40, -45);
      ctx.lineTo(40, -45);
      ctx.stroke();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return tex;
  });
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

  // 1b. Zone 2 Swamp Mire Floor Texture (mossy peat mud + damp mire patches)
  const swampCanvas = document.createElement('canvas');
  swampCanvas.width = 512;
  swampCanvas.height = 512;
  const swctx = swampCanvas.getContext('2d')!;
  swctx.fillStyle = '#242a1b';
  swctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 42; i++) {
    const px = ((i * 137) % 512);
    const py = ((i * 223) % 512);
    const r = 24 + (i % 5) * 14;
    const g = swctx.createRadialGradient(px, py, 4, px, py, r);
    g.addColorStop(0, i % 3 === 0 ? 'rgba(66, 98, 42, 0.42)' : 'rgba(26, 38, 19, 0.48)');
    g.addColorStop(1, 'rgba(36, 42, 27, 0)');
    swctx.fillStyle = g;
    swctx.fillRect(px - r, py - r, r * 2, r * 2);
  }
  for (let i = 0; i < 280; i++) {
    swctx.fillStyle = i % 2 === 0 ? 'rgba(84, 114, 48, 0.22)' : 'rgba(18, 22, 14, 0.28)';
    swctx.fillRect((i * 73) % 510, (i * 151) % 510, 4 + (i % 6), 2 + (i % 4));
  }
  const swampFloor = new THREE.CanvasTexture(swampCanvas);
  swampFloor.colorSpace = THREE.SRGBColorSpace;
  swampFloor.wrapS = THREE.RepeatWrapping;
  swampFloor.wrapT = THREE.RepeatWrapping;
  swampFloor.repeat.set(14, 14);
  swampFloor.anisotropy = maxAnisotropy;

  // 1c. Zone 3 Graveyard Ash & Slate Flagstones
  const graveCanvas = document.createElement('canvas');
  graveCanvas.width = 512;
  graveCanvas.height = 512;
  const grctx = graveCanvas.getContext('2d')!;
  grctx.fillStyle = '#26252b';
  grctx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 8; r++) {
    const off = (r % 2) * 32;
    for (let c = -1; c < 9; c++) {
      const gx = c * 64 + off;
      const gy = r * 64;
      const v = 38 + ((r * 13 + c * 29) % 16);
      grctx.fillStyle = `rgb(${v}, ${v}, ${v + 5})`;
      grctx.fillRect(gx + 3, gy + 3, 58, 58);
      if ((r + c) % 3 === 0) {
        grctx.strokeStyle = 'rgba(16, 15, 20, 0.55)';
        grctx.lineWidth = 2;
        grctx.beginPath();
        grctx.moveTo(gx + 8, gy + 12);
        grctx.lineTo(gx + 34, gy + 38);
        grctx.lineTo(gx + 52, gy + 48);
        grctx.stroke();
      }
    }
  }
  for (let i = 0; i < 18; i++) {
    const ax = (i * 113) % 512;
    const ay = (i * 197) % 512;
    const ag = grctx.createRadialGradient(ax, ay, 4, ax, ay, 56);
    ag.addColorStop(0, 'rgba(130, 128, 142, 0.22)');
    ag.addColorStop(1, 'rgba(38, 37, 43, 0)');
    grctx.fillStyle = ag;
    grctx.fillRect(ax - 56, ay - 56, 112, 112);
  }
  const graveyardFloor = new THREE.CanvasTexture(graveCanvas);
  graveyardFloor.colorSpace = THREE.SRGBColorSpace;
  graveyardFloor.wrapS = THREE.RepeatWrapping;
  graveyardFloor.wrapT = THREE.RepeatWrapping;
  graveyardFloor.repeat.set(16, 16);
  graveyardFloor.anisotropy = maxAnisotropy;

  // 1d. Zone 4 Ancestor Temple Engraved Marble Tiles
  const templeCanvas = document.createElement('canvas');
  templeCanvas.width = 512;
  templeCanvas.height = 512;
  const tmctx = templeCanvas.getContext('2d')!;
  tmctx.fillStyle = '#292638';
  tmctx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const tx = c * 128;
      const ty = r * 128;
      const v = (r + c) % 2 === 0 ? 48 : 40;
      tmctx.fillStyle = `rgb(${v + 4}, ${v}, ${v + 18})`;
      tmctx.fillRect(tx + 3, ty + 3, 122, 122);
      tmctx.strokeStyle = 'rgba(204, 162, 82, 0.34)';
      tmctx.lineWidth = 2;
      tmctx.strokeRect(tx + 12, ty + 12, 104, 104);
      tmctx.beginPath();
      tmctx.moveTo(tx + 64, ty + 20);
      tmctx.lineTo(tx + 108, ty + 64);
      tmctx.lineTo(tx + 64, ty + 108);
      tmctx.lineTo(tx + 20, ty + 64);
      tmctx.closePath();
      tmctx.stroke();
    }
  }
  const templeFloor = new THREE.CanvasTexture(templeCanvas);
  templeFloor.colorSpace = THREE.SRGBColorSpace;
  templeFloor.wrapS = THREE.RepeatWrapping;
  templeFloor.wrapT = THREE.RepeatWrapping;
  templeFloor.repeat.set(10, 10);
  templeFloor.anisotropy = maxAnisotropy;

  // 1e. Zone 5 Plague Throne Hall Obsidian & Crimson Marble
  const throneCanvas = document.createElement('canvas');
  throneCanvas.width = 512;
  throneCanvas.height = 512;
  const thctx = throneCanvas.getContext('2d')!;
  thctx.fillStyle = '#15101d';
  thctx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const tx = c * 128;
      const ty = r * 128;
      thctx.fillStyle = (r + c) % 2 === 0 ? '#1d1429' : '#171021';
      thctx.fillRect(tx + 2, ty + 2, 124, 124);
      thctx.strokeStyle = 'rgba(176, 48, 76, 0.36)';
      thctx.lineWidth = 2;
      thctx.strokeRect(tx + 8, ty + 8, 112, 112);
    }
  }
  thctx.strokeStyle = 'rgba(195, 58, 86, 0.22)';
  thctx.lineWidth = 2.5;
  for (let v = 0; v < 10; v++) {
    const sy = v * 52;
    thctx.beginPath();
    thctx.moveTo(0, sy);
    thctx.bezierCurveTo(160, sy + 28, 340, sy - 24, 512, sy + 12);
    thctx.stroke();
  }
  const throneFloor = new THREE.CanvasTexture(throneCanvas);
  throneFloor.colorSpace = THREE.SRGBColorSpace;
  throneFloor.wrapS = THREE.RepeatWrapping;
  throneFloor.wrapT = THREE.RepeatWrapping;
  throneFloor.repeat.set(10, 10);
  throneFloor.anisotropy = maxAnisotropy;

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

  // 3. Wood grain texture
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

  // 5. Arcane Rune Disc Texture
  const runeCanvas = document.createElement('canvas');
  runeCanvas.width = 512;
  runeCanvas.height = 512;
  const rctx = runeCanvas.getContext('2d')!;
  rctx.clearRect(0, 0, 512, 512);
  rctx.translate(256, 256);
  rctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  rctx.fillStyle = 'rgba(255, 255, 255, 0.85)';

  [235, 212, 178, 134, 82].forEach((rad, i) => {
    rctx.lineWidth = i % 2 === 0 ? 4 : 2;
    rctx.beginPath();
    rctx.arc(0, 0, rad, 0, Math.PI * 2);
    rctx.stroke();
  });

  for (let k = 0; k < 2; k++) {
    rctx.save();
    rctx.rotate((k * Math.PI) / 4);
    rctx.lineWidth = 2.5;
    rctx.strokeRect(-148, -148, 296, 296);
    rctx.restore();
  }
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    rctx.save();
    rctx.rotate(a);
    rctx.lineWidth = i % 3 === 0 ? 3.5 : 1.5;
    rctx.beginPath();
    rctx.moveTo(0, -182);
    rctx.lineTo(0, i % 3 === 0 ? -208 : -196);
    rctx.stroke();
    if (i % 2 === 0) {
      rctx.beginPath();
      rctx.moveTo(-6, -155);
      rctx.lineTo(0, -168);
      rctx.lineTo(6, -155);
      rctx.moveTo(0, -168);
      rctx.lineTo(0, -146);
      rctx.stroke();
    }
    rctx.restore();
  }
  const runeDisc = new THREE.CanvasTexture(runeCanvas);
  runeDisc.colorSpace = THREE.SRGBColorSpace;
  runeDisc.anisotropy = maxAnisotropy;

  // 5b. Hand-Drawn Crystal-Clear Saint Ultimate Sacred Magic Circle (1024x1024)
  const ultCanvas = document.createElement('canvas');
  ultCanvas.width = 1024;
  ultCanvas.height = 1024;
  const uctx = ultCanvas.getContext('2d')!;
  uctx.clearRect(0, 0, 1024, 1024);
  uctx.save();
  uctx.translate(512, 512);

  // Soft golden inner aura glow without blurring geometric lines
  const coreGlow = uctx.createRadialGradient(0, 0, 30, 0, 0, 460);
  coreGlow.addColorStop(0, 'rgba(255, 244, 196, 0.34)');
  coreGlow.addColorStop(0.55, 'rgba(244, 198, 92, 0.14)');
  coreGlow.addColorStop(0.88, 'rgba(244, 198, 92, 0.06)');
  coreGlow.addColorStop(1, 'rgba(244, 198, 92, 0)');
  uctx.fillStyle = coreGlow;
  uctx.beginPath();
  uctx.arc(0, 0, 460, 0, Math.PI * 2);
  uctx.fill();

  uctx.strokeStyle = '#fff3c4';
  uctx.fillStyle = '#ffe596';
  uctx.lineCap = 'round';
  uctx.lineJoin = 'round';

  // Crisp double outer ring & inner ring
  const ringSpec: Array<[number, number, string]> = [
    [474, 8, '#ffe394'],
    [452, 4, '#fff6d6'],
    [358, 6, '#ffe394'],
    [340, 3, '#fff6d6'],
    [224, 5, '#ffe394'],
    [104, 4, '#fff6d6'],
  ];
  for (const [rad, lw, col] of ringSpec) {
    uctx.strokeStyle = col;
    uctx.lineWidth = lw;
    uctx.beginPath();
    uctx.arc(0, 0, rad, 0, Math.PI * 2);
    uctx.stroke();
  }

  // Two interlocking crisp squares forming a clean 8-point sacred octagram star
  for (let k = 0; k < 2; k++) {
    uctx.save();
    uctx.rotate((k * Math.PI) / 4);
    uctx.strokeStyle = '#ffe8a3';
    uctx.lineWidth = 5;
    uctx.strokeRect(-240, -240, 480, 480);
    uctx.strokeStyle = '#fff9e6';
    uctx.lineWidth = 2.5;
    uctx.strokeRect(-228, -228, 456, 456);
    uctx.restore();
  }

  // 8 Cardinal & Diagonal Geometric Medallions + Sacred Cross Rays
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    uctx.save();
    uctx.rotate(a);

    // Clear spoke ray
    uctx.strokeStyle = i % 2 === 0 ? '#fff7da' : 'rgba(255, 229, 150, 0.72)';
    uctx.lineWidth = i % 2 === 0 ? 5 : 3;
    uctx.beginPath();
    uctx.moveTo(0, -104);
    uctx.lineTo(0, -340);
    uctx.stroke();

    // Diamond medallion on perimeter ring
    uctx.fillStyle = '#fff5cf';
    uctx.strokeStyle = '#ffcb66';
    uctx.lineWidth = 3;
    uctx.beginPath();
    uctx.arc(0, -405, i % 2 === 0 ? 28 : 20, 0, Math.PI * 2);
    uctx.stroke();

    // Crisp hand-drawn sacred sigil inside each outer band sector
    uctx.strokeStyle = '#fff9e4';
    uctx.lineWidth = 4;
    uctx.beginPath();
    if (i % 2 === 0) {
      // Crossed halo sigil
      uctx.moveTo(0, -424);
      uctx.lineTo(0, -386);
      uctx.moveTo(-14, -405);
      uctx.lineTo(14, -405);
    } else {
      // Diamond arrow sigil
      uctx.moveTo(0, -420);
      uctx.lineTo(11, -405);
      uctx.lineTo(0, -390);
      uctx.lineTo(-11, -405);
      uctx.closePath();
    }
    uctx.stroke();
    uctx.restore();
  }

  // 16 clear perimeter geometric rune ticks between medallions
  for (let i = 0; i < 16; i++) {
    if (i % 2 === 0) continue;
    const a = (i * Math.PI) / 8;
    uctx.save();
    uctx.rotate(a);
    uctx.strokeStyle = '#ffe59c';
    uctx.lineWidth = 4;
    uctx.beginPath();
    uctx.moveTo(-9, -418);
    uctx.lineTo(0, -396);
    uctx.lineTo(9, -418);
    uctx.moveTo(0, -396);
    uctx.lineTo(0, -378);
    uctx.stroke();
    uctx.restore();
  }

  // Central legible sacred cross sun emblem
  uctx.strokeStyle = '#ffffff';
  uctx.lineWidth = 6;
  uctx.beginPath();
  uctx.moveTo(0, -76);
  uctx.lineTo(0, 76);
  uctx.moveTo(-62, -16);
  uctx.lineTo(62, -16);
  uctx.stroke();
  uctx.restore();

  const saintUltCircle = new THREE.CanvasTexture(ultCanvas);
  saintUltCircle.colorSpace = THREE.SRGBColorSpace;
  saintUltCircle.anisotropy = maxAnisotropy;

  // 5c. 4 Crisp Carved Rune Glyph Textures (for flying runes out of Saint's Grimoire)
  const runeGlyphs: THREE.CanvasTexture[] = [];
  for (let gIdx = 0; gIdx < 4; gIdx++) {
    const rc = document.createElement('canvas');
    rc.width = 128;
    rc.height = 128;
    const rx = rc.getContext('2d')!;
    rx.clearRect(0, 0, 128, 128);
    const rg = rx.createRadialGradient(64, 64, 8, 64, 64, 60);
    rg.addColorStop(0, 'rgba(155, 226, 255, 0.72)');
    rg.addColorStop(0.55, 'rgba(68, 162, 255, 0.28)');
    rg.addColorStop(1, 'rgba(32, 108, 224, 0)');
    rx.fillStyle = rg;
    rx.fillRect(0, 0, 128, 128);

    rx.shadowColor = 'rgba(82, 184, 255, 0.95)';
    rx.shadowBlur = 10;
    rx.strokeStyle = '#e8f7ff';
    rx.lineWidth = 7.5;
    rx.lineCap = 'round';
    rx.lineJoin = 'round';
    rx.beginPath();
    if (gIdx === 0) {
      // Othala-like sacred crest
      rx.moveTo(42, 98);
      rx.lineTo(86, 52);
      rx.lineTo(64, 24);
      rx.lineTo(42, 52);
      rx.lineTo(86, 98);
    } else if (gIdx === 1) {
      // Algiz-style radiant ward rune
      rx.moveTo(64, 22);
      rx.lineTo(64, 106);
      rx.moveTo(34, 48);
      rx.lineTo(64, 72);
      rx.lineTo(94, 48);
    } else if (gIdx === 2) {
      // Solar diamond + bar
      rx.moveTo(64, 20);
      rx.lineTo(92, 64);
      rx.lineTo(64, 108);
      rx.lineTo(36, 64);
      rx.closePath();
      rx.moveTo(46, 64);
      rx.lineTo(82, 64);
    } else {
      // Crescent-cross sigil
      rx.moveTo(64, 20);
      rx.lineTo(64, 106);
      rx.moveTo(40, 46);
      rx.lineTo(88, 46);
      rx.moveTo(46, 84);
      rx.quadraticCurveTo(64, 98, 82, 84);
    }
    rx.stroke();
    const rTex = new THREE.CanvasTexture(rc);
    rTex.colorSpace = THREE.SRGBColorSpace;
    runeGlyphs.push(rTex);
  }

  // 5d. Tactile Stitched Leather Grain Texture (for Witch It-style straps, boots & grimoire)
  const lCanvas = document.createElement('canvas');
  lCanvas.width = 256;
  lCanvas.height = 256;
  const lctx = lCanvas.getContext('2d')!;
  lctx.fillStyle = '#3b281e';
  lctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 480; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    lctx.fillStyle = i % 2 === 0 ? 'rgba(255,215,180,0.045)' : 'rgba(12,6,4,0.16)';
    lctx.fillRect(x, y, 3 + Math.random() * 5, 2 + Math.random() * 4);
  }
  lctx.strokeStyle = 'rgba(205, 168, 112, 0.25)';
  lctx.setLineDash([6, 5]);
  lctx.lineWidth = 2;
  lctx.strokeRect(8, 8, 240, 240);
  const leatherGrain = new THREE.CanvasTexture(lCanvas);
  leatherGrain.colorSpace = THREE.SRGBColorSpace;
  leatherGrain.wrapS = THREE.RepeatWrapping;
  leatherGrain.wrapT = THREE.RepeatWrapping;
  leatherGrain.anisotropy = maxAnisotropy;

  // 6. Soft Radial Glow Texture
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 256;
  glowCanvas.height = 256;
  const gctx = glowCanvas.getContext('2d')!;
  const grad = gctx.createRadialGradient(128, 128, 6, 128, 128, 126);
  grad.addColorStop(0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0.0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 256, 256);
  const radialGlow = new THREE.CanvasTexture(glowCanvas);
  radialGlow.colorSpace = THREE.SRGBColorSpace;

  // 6b. Soft Feathered Circular Bokeh / Snow Particle Texture (smooth Gaussian-like falloff, zero square edge)
  const bokehCanvas = document.createElement('canvas');
  bokehCanvas.width = 128;
  bokehCanvas.height = 128;
  const bkctx = bokehCanvas.getContext('2d')!;
  const bkGrad = bkctx.createRadialGradient(64, 64, 0, 64, 64, 62);
  bkGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  bkGrad.addColorStop(0.22, 'rgba(255, 255, 255, 0.84)');
  bkGrad.addColorStop(0.48, 'rgba(255, 255, 255, 0.36)');
  bkGrad.addColorStop(0.76, 'rgba(255, 255, 255, 0.08)');
  bkGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  bkctx.fillStyle = bkGrad;
  bkctx.fillRect(0, 0, 128, 128);
  const featheredBokeh = new THREE.CanvasTexture(bokehCanvas);
  featheredBokeh.colorSpace = THREE.SRGBColorSpace;

  // 6c. Dota-style Weathered Gothic Cobblestone Road Texture (fine staggered stones + mossy mortar)
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 256;
  roadCanvas.height = 256;
  const rdctx = roadCanvas.getContext('2d')!;
  rdctx.fillStyle = '#23211e';
  rdctx.fillRect(0, 0, 256, 256);
  const cobW = 24;
  const cobH = 18;
  for (let row = 0; row < 15; row++) {
    const shift = (row % 2) * (cobW * 0.5);
    for (let col = -1; col < 12; col++) {
      const x = col * cobW + shift;
      const y = row * cobH;
      const v = 50 + ((row * 19 + col * 37) % 22);
      const moss = ((row * 11 + col * 7) % 9) === 0;
      rdctx.fillStyle = moss ? `rgb(${v - 4}, ${v + 5}, ${v - 8})` : `rgb(${v + 2}, ${v}, ${v - 3})`;
      rdctx.beginPath();
      rdctx.roundRect(x + 1.5, y + 1.5, cobW - 3, cobH - 3, 3.5);
      rdctx.fill();
      rdctx.strokeStyle = 'rgba(14, 13, 12, 0.65)';
      rdctx.lineWidth = 1.4;
      rdctx.stroke();
    }
  }
  const cobbleRoad = new THREE.CanvasTexture(roadCanvas);
  cobbleRoad.colorSpace = THREE.SRGBColorSpace;
  cobbleRoad.wrapS = THREE.RepeatWrapping;
  cobbleRoad.wrapT = THREE.RepeatWrapping;
  cobbleRoad.anisotropy = maxAnisotropy;

  // 7. Vertical Light Cone Gradient Texture
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 64;
  beamCanvas.height = 256;
  const bctx = beamCanvas.getContext('2d')!;
  const bGrad = bctx.createLinearGradient(0, 256, 0, 0);
  bGrad.addColorStop(0, 'rgba(255,255,255,0.65)');
  bGrad.addColorStop(0.22, 'rgba(255,255,255,0.28)');
  bGrad.addColorStop(0.55, 'rgba(255,255,255,0.05)');
  bGrad.addColorStop(0.85, 'rgba(255,255,255,0.0)');
  bGrad.addColorStop(1, 'rgba(255,255,255,0.0)');
  bctx.fillStyle = bGrad;
  bctx.fillRect(0, 0, 64, 256);
  const beamGradient = new THREE.CanvasTexture(beamCanvas);
  beamGradient.colorSpace = THREE.SRGBColorSpace;

  // 8. Paladin hammered dark forged armor plate texture (distinct bevel highlights, riveted seams, zero flat black)
  const palArmorCanvas = document.createElement('canvas');
  palArmorCanvas.width = 256;
  palArmorCanvas.height = 256;
  const pactx = palArmorCanvas.getContext('2d')!;
  const armorGrad = pactx.createLinearGradient(0, 0, 256, 256);
  armorGrad.addColorStop(0, '#454954');
  armorGrad.addColorStop(0.5, '#373b44');
  armorGrad.addColorStop(1, '#2b2e36');
  pactx.fillStyle = armorGrad;
  pactx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    pactx.fillStyle = i % 3 === 0 ? 'rgba(205,216,232,0.065)' : 'rgba(10,11,15,0.09)';
    pactx.fillRect(px, py, 2 + Math.random() * 5, 2 + Math.random() * 5);
  }
  // Subtle weathered battle scratches & forged edge sheen
  pactx.strokeStyle = 'rgba(210, 222, 238, 0.12)';
  pactx.lineWidth = 1;
  for (let s = 0; s < 28; s++) {
    const sx = Math.random() * 240;
    const sy = Math.random() * 240;
    pactx.beginPath();
    pactx.moveTo(sx, sy);
    pactx.lineTo(sx + (Math.random() - 0.5) * 26, sy + (Math.random() - 0.5) * 16);
    pactx.stroke();
  }
  pactx.strokeStyle = 'rgba(180, 192, 210, 0.16)';
  pactx.lineWidth = 2;
  pactx.strokeRect(4, 4, 248, 248);

  const paladinArmor = new THREE.CanvasTexture(palArmorCanvas);
  paladinArmor.colorSpace = THREE.SRGBColorSpace;
  paladinArmor.wrapS = THREE.RepeatWrapping;
  paladinArmor.wrapT = THREE.RepeatWrapping;
  paladinArmor.anisotropy = maxAnisotropy;

  // 9. Paladin weathered dark charcoal-burgundy tabard with gothic trim & distressed bronze cross
  const tabCanvas = document.createElement('canvas');
  tabCanvas.width = 256;
  tabCanvas.height = 512;
  const tctx = tabCanvas.getContext('2d')!;
  const tabGrad = tctx.createLinearGradient(0, 0, 0, 512);
  tabGrad.addColorStop(0, '#3a1d22');
  tabGrad.addColorStop(0.55, '#2b161a');
  tabGrad.addColorStop(1, '#1a1114');
  tctx.fillStyle = tabGrad;
  tctx.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 3) {
    tctx.fillStyle = y % 6 === 0 ? 'rgba(0,0,0,0.18)' : 'rgba(255,220,210,0.035)';
    tctx.fillRect(0, y, 256, 1.5);
  }
  // Distressed gothic border filigree
  tctx.strokeStyle = 'rgba(154, 126, 86, 0.62)';
  tctx.lineWidth = 5;
  tctx.strokeRect(12, 12, 232, 488);
  tctx.strokeStyle = 'rgba(110, 86, 56, 0.45)';
  tctx.lineWidth = 2;
  tctx.strokeRect(20, 20, 216, 472);

  // Distressed antique bronze Gothic cross
  tctx.fillStyle = '#9c835d';
  tctx.strokeStyle = '#3a2d1e';
  tctx.lineWidth = 3;
  tctx.beginPath();
  tctx.moveTo(116, 138);
  tctx.lineTo(140, 138);
  tctx.lineTo(136, 206);
  tctx.lineTo(192, 200);
  tctx.lineTo(192, 228);
  tctx.lineTo(136, 222);
  tctx.lineTo(142, 378);
  tctx.lineTo(114, 378);
  tctx.lineTo(120, 222);
  tctx.lineTo(64, 228);
  tctx.lineTo(64, 200);
  tctx.lineTo(120, 206);
  tctx.closePath();
  tctx.fill();
  tctx.stroke();

  const paladinTabard = new THREE.CanvasTexture(tabCanvas);
  paladinTabard.colorSpace = THREE.SRGBColorSpace;
  paladinTabard.anisotropy = maxAnisotropy;

  // 10. Saint ivory cloth with subtle weave & vertical fold shadows
  const scCanvas = document.createElement('canvas');
  scCanvas.width = 256;
  scCanvas.height = 512;
  const scctx = scCanvas.getContext('2d')!;
  const scGrad = scctx.createLinearGradient(0, 0, 256, 0);
  scGrad.addColorStop(0, '#e5dfd3');
  scGrad.addColorStop(0.5, '#f6f3ec');
  scGrad.addColorStop(1, '#e5dfd3');
  scctx.fillStyle = scGrad;
  scctx.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 4) {
    scctx.fillStyle = 'rgba(130, 118, 98, 0.04)';
    scctx.fillRect(0, y, 256, 1);
  }
  const saintCloth = new THREE.CanvasTexture(scCanvas);
  saintCloth.colorSpace = THREE.SRGBColorSpace;
  saintCloth.anisotropy = maxAnisotropy;

  // 11. Stylized High-Detail Anime Faces for Saint & Astrologer
  const saintFace = createAnimeFaceTexture(
    '#e8cbb9',
    '#7990a6',
    '#3d4d63',
    '#8b7252',
    'rgba(225, 125, 118, 0.40)',
    'rgba(204, 120, 114, 0.48)',
    maxAnisotropy
  );
  const astroFace = createAnimeFaceTexture(
    '#e4c7c0',
    '#5294f2',
    '#23439c',
    '#342f59',
    'rgba(205, 118, 155, 0.36)',
    'rgba(196, 110, 130, 0.46)',
    maxAnisotropy
  );
  const templePaintings = createTempleFrescoTextures(maxAnisotropy);

  return {
    stoneFloor,
    swampFloor,
    graveyardFloor,
    templeFloor,
    throneFloor,
    carvedStone,
    woodGrain,
    metalBrushed,
    runeDisc,
    saintUltCircle,
    runeGlyphs,
    leatherGrain,
    radialGlow,
    featheredBokeh,
    cobbleRoad,
    beamGradient,
    paladinTabard,
    paladinArmor,
    saintFace,
    saintCloth,
    astroFace,
    templePaintings,
    dispose: () => {
      stoneFloor.dispose();
      swampFloor.dispose();
      graveyardFloor.dispose();
      templeFloor.dispose();
      throneFloor.dispose();
      carvedStone.dispose();
      woodGrain.dispose();
      metalBrushed.dispose();
      runeDisc.dispose();
      saintUltCircle.dispose();
      runeGlyphs.forEach((g) => g.dispose());
      leatherGrain.dispose();
      radialGlow.dispose();
      featheredBokeh.dispose();
      cobbleRoad.dispose();
      beamGradient.dispose();
      paladinTabard.dispose();
      paladinArmor.dispose();
      saintFace.dispose();
      saintCloth.dispose();
      astroFace.dispose();
      templePaintings.forEach((p) => p.dispose());
    },
  };
}
