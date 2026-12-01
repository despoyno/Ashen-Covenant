import * as THREE from 'three/webgpu';

export interface ProceduralTexturePack {
  stoneFloor: THREE.CanvasTexture;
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
  dispose: () => void;
}

function createAnimeFaceTexture(
  skinHex: string,
  eyeHex: string,
  eyeDeepHex: string,
  browHex: string,
  blushHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Warm peach skin tone calibrated for ACES Filmic exposure
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 512, 512);

  // Soft jaw & temple ambient shading
  const jawGrad = ctx.createRadialGradient(256, 260, 50, 256, 285, 200);
  jawGrad.addColorStop(0, 'rgba(255,255,255,0.03)');
  jawGrad.addColorStop(0.65, 'rgba(0,0,0,0)');
  jawGrad.addColorStop(1, 'rgba(120,75,62,0.22)');
  ctx.fillStyle = jawGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle rosy cheeks
  for (const cx of [204, 308]) {
    const blush = ctx.createRadialGradient(cx, 304, 3, cx, 304, 28);
    blush.addColorStop(0, blushHex);
    blush.addColorStop(1, 'rgba(255,140,140,0)');
    ctx.fillStyle = blush;
    ctx.fillRect(cx - 30, 274, 60, 60);
  }

  // Expressive stylized anime eyes (front center x = 256, y = 264)
  for (const side of [-1, 1]) {
    const ex = 256 + side * 31;
    const ey = 264;

    // Soft upper eyelid shadow
    ctx.fillStyle = 'rgba(120, 76, 66, 0.24)';
    ctx.beginPath();
    ctx.ellipse(ex, ey - 4, 20, 17, 0, Math.PI, 0);
    ctx.fill();

    // Sclera
    ctx.fillStyle = '#f5f1ee';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 17, 15.5, side * -0.05, 0, Math.PI * 2);
    ctx.fill();

    // Iris gradient
    const irisGrad = ctx.createLinearGradient(ex, ey - 13, ex, ey + 13);
    irisGrad.addColorStop(0, eyeDeepHex);
    irisGrad.addColorStop(0.58, eyeHex);
    irisGrad.addColorStop(1, '#cfd7e3');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(ex - side * 1.5, ey + 0.5, 11.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#181a22';
    ctx.beginPath();
    ctx.ellipse(ex - side * 1.5, ey + 0.5, 5.4, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Specular anime catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - side * 1.5 - 4.5, ey - 4.8, 3.8, 0, Math.PI * 2);
    ctx.arc(ex - side * 1.5 + 3.5, ey + 5.2, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Crisp upper eyelash arch with subtle outer wing
    ctx.strokeStyle = '#241d19';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - side * 18, ey + 2);
    ctx.quadraticCurveTo(ex, ey - 18, ex + side * 19.5, ey - 3.5);
    ctx.stroke();

    // Delicate lower lash hint
    ctx.strokeStyle = 'rgba(58, 44, 40, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(ex - side * 11, ey + 14.5);
    ctx.quadraticCurveTo(ex, ey + 16.5, ex + side * 12, ey + 13);
    ctx.stroke();

    // Eyebrow
    ctx.strokeStyle = browHex;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(ex - side * 15, ey - 24);
    ctx.quadraticCurveTo(ex, ey - 30, ex + side * 16, ey - 25);
    ctx.stroke();
  }

  // Subtle nose shadow
  ctx.fillStyle = 'rgba(150, 96, 80, 0.52)';
  ctx.beginPath();
  ctx.moveTo(254.5, 300);
  ctx.lineTo(258, 308);
  ctx.lineTo(253.5, 310);
  ctx.closePath();
  ctx.fill();

  // Gentle warm smile
  ctx.strokeStyle = '#a8635a';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(243, 334);
  ctx.quadraticCurveTo(256, 340.5, 269, 334);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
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
    const rg = rx.createRadialGradient(64, 64, 6, 64, 64, 58);
    rg.addColorStop(0, 'rgba(255, 240, 175, 0.52)');
    rg.addColorStop(0.6, 'rgba(244, 198, 92, 0.16)');
    rg.addColorStop(1, 'rgba(244, 198, 92, 0)');
    rx.fillStyle = rg;
    rx.fillRect(0, 0, 128, 128);

    rx.strokeStyle = '#fff5cf';
    rx.lineWidth = 6;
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

  // 11. Stylized Anime Faces for Saint & Astrologer
  const saintFace = createAnimeFaceTexture(
    '#e8cbb9',
    '#748494',
    '#414c59',
    '#8b7252',
    'rgba(225, 125, 118, 0.38)',
    maxAnisotropy
  );
  const astroFace = createAnimeFaceTexture(
    '#e4c7c0',
    '#5e8ef0',
    '#2a469c',
    '#3e3760',
    'rgba(205, 118, 155, 0.34)',
    maxAnisotropy
  );

  return {
    stoneFloor,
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
    dispose: () => {
      stoneFloor.dispose();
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
    },
  };
}
