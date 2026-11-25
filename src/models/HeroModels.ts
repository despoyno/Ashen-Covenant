import * as THREE from 'three/webgpu';
import type { HeroId, PartyAnimState, PauseEmoteKind, SkinMode } from '../core/types';
import type { ProceduralTexturePack } from './Materials';
import type { LoadedGlbHero } from './AssetModelLoader';

export interface HeroRig {
  root: THREE.Group;
  proceduralGroup: THREE.Group;
  glbHero: LoadedGlbHero | null;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  cape: THREE.Mesh;
  capeLower: THREE.Mesh;
  braidPivot?: THREE.Group;
  astrolabeRings?: THREE.Mesh[];
  grimoireLeftPivot?: THREE.Group;
  grimoireRightPivot?: THREE.Group;
  grimoireGlowPlane?: THREE.Mesh;
  grimoireRunes?: THREE.Mesh[];
  grimoireOpenness: number;
  weaponPivot: THREE.Group;
  shieldPivot: THREE.Group;
  auraRing: THREE.Group;
  pauseRuneGroup: THREE.Group;
  pauseRuneCrystals: THREE.Mesh[];
  katanaOrbit?: THREE.Group;
  contactShadow: THREE.Mesh;
}

export interface AstralGroundGlow {
  root: THREE.Group;
  underLight: THREE.PointLight;
  floorGlow: THREE.Mesh;
  runeDiscInner: THREE.Mesh;
  beamCone: THREE.Mesh;
  motes: THREE.InstancedMesh;
  moteSeeds: Array<{ angle: number; radius: number; speed: number; phase: number; scale: number }>;
  flareTimer: number;
  accentColor: THREE.Color;
}

function getHeroAccentHex(heroId: HeroId, isHw: boolean): number {
  if (heroId === 'paladin') return isHw ? 0xff7b29 : 0x4ee8ff;
  if (heroId === 'saint') return isHw ? 0xff5a36 : 0xf4cf6b;
  return isHw ? 0xc44dff : 0x62b6ff;
}

export function buildAstralGroundGlow(textures: ProceduralTexturePack): AstralGroundGlow {
  const root = new THREE.Group();
  const accentColor = new THREE.Color(0x4ee8ff);

  // Smooth radial light pool beneath the character's feet (no stone slab / no platform!)
  const floorGlowMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    map: textures.radialGlow,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), floorGlowMat);
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = 0.015;
  root.add(floorGlow);

  // Subtle etched astral ring flat on the void floor
  const runeInnerMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    map: textures.runeDisc,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const runeDiscInner = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 2.65), runeInnerMat);
  runeDiscInner.rotation.x = -Math.PI / 2;
  runeDiscInner.position.y = 0.02;
  root.add(runeDiscInner);

  // Upward light veil bathing the character from below (the "levitation underglow" effect)
  const beamMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    map: textures.beamGradient,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamCone = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 0.95, 2.4, 32, 1, true),
    beamMat
  );
  beamCone.position.y = 1.2;
  root.add(beamCone);

  // Upward under-light illuminating boots, greaves, cape hem & armor edges
  const underLight = new THREE.PointLight(accentColor.getHex(), 4.8, 7.5, 1.7);
  underLight.position.set(0, 0.16, 0.28);
  root.add(underLight);

  // 36 rising energy motes drifting steadily upward around the hero
  const moteCount = 36;
  const moteGeo = new THREE.OctahedronGeometry(0.036, 0);
  const moteMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  motes.frustumCulled = false;
  const moteSeeds = Array.from({ length: moteCount }, (_, i) => ({
    angle: (i * Math.PI * 2) / moteCount + Math.random() * 0.4,
    radius: 0.55 + Math.random() * 1.15,
    speed: 0.35 + Math.random() * 0.45,
    phase: Math.random(),
    scale: 0.55 + Math.random() * 0.75,
  }));
  root.add(motes);

  return {
    root,
    underLight,
    floorGlow,
    runeDiscInner,
    beamCone,
    motes,
    moteSeeds,
    flareTimer: 0,
    accentColor,
  };
}

export function setAstralGlowTheme(
  glow: AstralGroundGlow,
  heroId: HeroId,
  isHw: boolean,
  triggerFlare = true
): void {
  const hex = getHeroAccentHex(heroId, isHw);
  glow.accentColor.setHex(hex);
  glow.underLight.color.setHex(hex);
  (glow.floorGlow.material as THREE.MeshBasicMaterial).color.setHex(hex);
  (glow.runeDiscInner.material as THREE.MeshBasicMaterial).color.setHex(hex);
  (glow.beamCone.material as THREE.MeshBasicMaterial).color.setHex(hex);
  (glow.motes.material as THREE.MeshBasicMaterial).color.setHex(hex);
  if (triggerFlare) {
    glow.flareTimer = 0.75;
  }
}

const _moteDummy = new THREE.Object3D();

export function animateAstralGroundGlow(
  glow: AstralGroundGlow,
  time: number,
  dt: number
): void {
  if (glow.flareTimer > 0) {
    glow.flareTimer = Math.max(0, glow.flareTimer - dt);
  }
  const flare = glow.flareTimer > 0 ? Math.sin((glow.flareTimer / 0.75) * Math.PI) : 0;

  glow.runeDiscInner.rotation.z = time * 0.28;
  const pulse = 0.92 + Math.sin(time * 2.6) * 0.08 + flare * 0.45;
  glow.underLight.intensity = 4.6 * pulse + flare * 4.0;
  (glow.floorGlow.material as THREE.MeshBasicMaterial).opacity = Math.min(0.95, 0.62 * pulse);
  (glow.beamCone.material as THREE.MeshBasicMaterial).opacity = Math.min(0.55, 0.22 * pulse + flare * 0.2);
  glow.beamCone.scale.set(1 + flare * 0.12, 1 + flare * 0.15, 1 + flare * 0.12);

  for (let i = 0; i < glow.moteSeeds.length; i++) {
    const s = glow.moteSeeds[i];
    const progress = (s.phase + time * s.speed * 0.32) % 1;
    const ang = s.angle + time * (0.28 + s.speed * 0.18);
    const rad = s.radius * (1 - progress * 0.18);
    const y = 0.08 + progress * 2.7;
    const fadeScale = Math.sin(progress * Math.PI) * s.scale * (1 + flare * 0.45);
    _moteDummy.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
    _moteDummy.rotation.set(time * 1.6 + i, time * 2.2, 0);
    _moteDummy.scale.setScalar(Math.max(0.01, fadeScale));
    _moteDummy.updateMatrix();
    glow.motes.setMatrixAt(i, _moteDummy.matrix);
  }
  glow.motes.instanceMatrix.needsUpdate = true;
}

export function buildHeroRig(
  heroId: HeroId,
  skin: SkinMode,
  textures: ProceduralTexturePack
): HeroRig {
  const root = new THREE.Group();
  const proceduralGroup = new THREE.Group();
  root.add(proceduralGroup);

  const isHw = skin === 'halloween';
  const accentColor = getHeroAccentHex(heroId, isHw);

  // Soft radial contact shadow on ground
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(0.76, 24), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  const body = new THREE.Group();
  body.position.y = 0.74; // hip height above ground
  proceduralGroup.add(body);

  const primaryColor =
    heroId === 'paladin'
      ? isHw
        ? 0x4e2720
        : 0x252a36
      : heroId === 'saint'
      ? isHw
        ? 0x3b1b42
        : 0xeee9df
      : isHw
      ? 0x2f1847
      : 0x1b2952;

  const clothMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.72,
    metalness: 0.1,
  });
  const darkClothMat = new THREE.MeshStandardMaterial({
    color: 0x1d1f28,
    roughness: 0.76,
    metalness: 0.12,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: heroId === 'paladin' ? 0x3d4454 : accentColor,
    map: textures.metalBrushed,
    roughness: 0.24,
    metalness: 0.88,
  });
  const silverSteelMat = new THREE.MeshStandardMaterial({
    color: 0xd5deec,
    map: textures.metalBrushed,
    roughness: 0.16,
    metalness: 0.94,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: heroId === 'paladin' ? 0xd9ad52 : accentColor,
    map: textures.metalBrushed,
    roughness: 0.22,
    metalness: 0.9,
    emissive: new THREE.Color(accentColor),
    emissiveIntensity: 0.38,
  });
  const glowRuneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(accentColor),
    emissiveIntensity: 2.1,
    roughness: 0.15,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: isHw && heroId === 'paladin' ? 0xe07020 : 0xedd2c2,
    roughness: 0.58,
    metalness: 0.04,
  });

  // Articulated Sculpted Legs (thighs + knee armor + greaves + armored boots)
  const makeLeg = (xOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0, 0);

    const thighMat = heroId === 'paladin' ? armorMat : darkClothMat;
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.088, 0.38, 12), thighMat);
    thigh.position.y = -0.19;
    thigh.castShadow = true;

    const knee = new THREE.Mesh(
      new THREE.SphereGeometry(0.092, 10, 8),
      heroId === 'paladin' ? trimMat : heroId === 'saint' ? darkClothMat : trimMat
    );
    knee.position.set(0, -0.37, 0.025);
    knee.scale.set(0.95, 1.05, 1.15);

    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.072, 0.32, 12),
      heroId === 'paladin' ? armorMat : darkClothMat
    );
    shin.position.y = -0.53;
    shin.castShadow = true;

    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.145, 0.12, 0.26),
      heroId === 'paladin' ? armorMat : darkClothMat
    );
    boot.position.set(0, -0.68, 0.045);
    boot.castShadow = true;

    if (heroId === 'saint') {
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.035, 0.05), trimMat);
      buckle.position.set(0, -0.59, 0.07);
      legPivot.add(buckle);
    }

    legPivot.add(thigh, knee, shin, boot);
    return legPivot;
  };
  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  body.add(leftLeg, rightLeg);

  // Sculpted LatheGeometry Torso Silhouette per Hero!
  const torsoPts =
    heroId === 'paladin'
      ? [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.24, 0.02),
          new THREE.Vector2(0.22, 0.22),
          new THREE.Vector2(0.32, 0.48),
          new THREE.Vector2(0.29, 0.66),
          new THREE.Vector2(0.16, 0.72),
          new THREE.Vector2(0.0, 0.72),
        ]
      : [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.2, 0.02),
          new THREE.Vector2(0.17, 0.22),
          new THREE.Vector2(0.24, 0.48),
          new THREE.Vector2(0.22, 0.64),
          new THREE.Vector2(0.13, 0.7),
          new THREE.Vector2(0.0, 0.7),
        ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 16);
  const torso = new THREE.Mesh(torsoGeo, heroId === 'paladin' ? armorMat : clothMat);
  torso.castShadow = true;
  body.add(torso);

  // Ornate belt & front waist plate
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.24, 0.085, 16), trimMat);
  belt.position.y = 0.07;
  body.add(belt);

  if (heroId === 'paladin') {
    // Beveled Gothic Cross Crest on chest + plated hip tassets + crimson tabard
    const crestShape = new THREE.Shape();
    crestShape.moveTo(0, 0.14);
    crestShape.lineTo(0.09, 0.02);
    crestShape.lineTo(0, -0.14);
    crestShape.lineTo(-0.09, 0.02);
    crestShape.closePath();
    const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    const chestCrest = new THREE.Mesh(crestGeo, glowRuneMat);
    chestCrest.position.set(0, 0.44, 0.27);
    body.add(chestCrest);

    const tabard = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.56, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x4b151e, roughness: 0.85 })
    );
    tabard.position.set(0, -0.22, 0.21);
    const tabardTrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.58, 0.018), trimMat);
    tabardTrim.position.set(0, -0.22, 0.195);
    body.add(tabard, tabardTrim);

    // Side hip tassets
    [-0.24, 0.24].forEach((tx, idx) => {
      const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.28), armorMat);
      tasset.position.set(tx, -0.12, 0);
      tasset.rotation.z = idx === 0 ? 0.18 : -0.18;
      body.add(tasset);
    });
  } else if (heroId === 'saint') {
    // Layered gothic shoulder capelet + gold-trimmed slit robe panels
    const capelet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.36, 0.22, 16, 1, true),
      clothMat
    );
    capelet.position.y = 0.56;
    const capeletRim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.018, 8, 24), trimMat);
    capeletRim.rotation.x = Math.PI / 2;
    capeletRim.position.y = 0.46;

    const frontStola = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.66, 0.035), clothMat);
    frontStola.position.set(0, -0.24, 0.21);
    const stolaBorder = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.67, 0.02), trimMat);
    stolaBorder.position.set(0, -0.24, 0.195);
    const chestCross = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), glowRuneMat);
    chestCross.position.set(0, 0.46, 0.22);

    // Flared side slit skirt panels
    [-0.2, 0.2].forEach((sx, idx) => {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.26), clothMat);
      panel.position.set(sx, -0.24, -0.02);
      panel.rotation.z = idx === 0 ? 0.14 : -0.14;
      body.add(panel);
    });

    body.add(capelet, capeletRim, frontStola, stolaBorder, chestCross);
  } else {
    // Astrologer layered astral mantle + star pendant + side sashes
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.18, 16), clothMat);
    collar.position.y = 0.57;
    const frontSash = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.66, 0.03), clothMat);
    frontSash.position.set(0, -0.24, 0.21);
    const sashTrim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.67, 0.018), trimMat);
    sashTrim.position.set(0, -0.24, 0.195);
    const starGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), glowRuneMat);
    starGem.position.set(0, 0.44, 0.23);
    body.add(collar, frontSash, sashTrim, starGem);
  }

  // Sculpted Pauldrons
  [-0.31, 0.31].forEach((sx, idx) => {
    const pGroup = new THREE.Group();
    pGroup.position.set(sx, 0.62, 0);
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(heroId === 'paladin' ? 0.185 : 0.125, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
      heroId === 'paladin' ? armorMat : clothMat
    );
    shell.rotation.z = idx === 0 ? 0.25 : -0.25;
    shell.castShadow = true;
    pGroup.add(shell);
    if (heroId === 'paladin') {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.18, 6), trimMat);
      spike.position.set(idx === 0 ? -0.08 : 0.08, 0.16, 0);
      spike.rotation.z = idx === 0 ? 0.45 : -0.45;
      pGroup.add(spike);
    }
    body.add(pGroup);
  });

  // Two-segment articulated flowing cape / long skirt tail
  const capeMat = new THREE.MeshStandardMaterial({
    color: isHw ? 0x6e1f14 : heroId === 'paladin' ? 0x611722 : heroId === 'saint' ? 0xeee9df : primaryColor,
    roughness: 0.82,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const capeGeo = new THREE.BoxGeometry(heroId === 'saint' ? 0.38 : 0.58, 0.48, 0.036);
  capeGeo.translate(0, -0.24, 0);
  const cape = new THREE.Mesh(capeGeo, capeMat);
  cape.position.set(0, 0.64, -0.22);
  cape.rotation.x = 0.14;
  cape.castShadow = true;

  const capeLowerGeo = new THREE.BoxGeometry(heroId === 'saint' ? 0.42 : 0.64, 0.46, 0.03);
  capeLowerGeo.translate(0, -0.23, 0);
  const capeLower = new THREE.Mesh(capeLowerGeo, capeMat);
  capeLower.position.set(0, -0.45, 0);
  capeLower.castShadow = true;
  cape.add(capeLower);
  body.add(cape);

  // Head + Hero-specific Headgear
  const head = new THREE.Group();
  head.position.set(0, 0.78, 0);
  body.add(head);

  let braidPivot: THREE.Group | undefined;

  if (heroId === 'paladin') {
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.225, 0.36, 12), armorMat);
    helm.position.y = 0.18;
    helm.castShadow = true;
    const helmCrest = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.16, 0.36), trimMat);
    helmCrest.position.set(0, 0.36, -0.02);

    const makeHorn = (side: number) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.15, 0.3, 0),
        new THREE.Vector3(side * 0.24, 0.42, 0.02),
        new THREE.Vector3(side * 0.19, 0.56, 0.08),
      ]);
      return new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.035, 7, false), trimMat);
    };
    const visorH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.042, 0.14), glowRuneMat);
    visorH.position.set(0, 0.2, 0.16);
    const visorV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.14), glowRuneMat);
    visorV.position.set(0, 0.15, 0.165);
    head.add(helm, helmCrest, makeHorn(-1), makeHorn(1), visorH, visorV);
  } else if (heroId === 'saint') {
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 14), skinMat);
    skull.position.y = 0.17;
    skull.castShadow = true;
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x3b7dff, emissive: 0x2a66e0, emissiveIntensity: 0.4 });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
    eyeL.position.set(-0.058, 0.18, 0.152);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.058;

    const hairMat = new THREE.MeshStandardMaterial({ color: 0xead496, roughness: 0.48, metalness: 0.12 });
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.188, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.64),
      hairMat
    );
    hairCrown.position.set(0, 0.19, -0.02);
    hairCrown.rotation.x = -0.25;

    // Articulated golden braid tail
    braidPivot = new THREE.Group();
    braidPivot.position.set(0, 0.08, -0.17);
    const braidUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.04, 0.34, 8), hairMat);
    braidUpper.position.y = -0.16;
    const braidLower = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.28, 8), hairMat);
    braidLower.position.y = -0.44;
    braidLower.rotation.x = Math.PI;
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.015, 6, 12), trimMat);
    ribbon.rotation.x = Math.PI / 2;
    ribbon.position.y = -0.32;
    braidPivot.add(braidUpper, braidLower, ribbon);
    braidPivot.rotation.x = 0.16;

    // Ornate glowing Halo + gothic crown spires
    const haloGroup = new THREE.Group();
    haloGroup.position.set(0, 0.44, -0.08);
    haloGroup.rotation.x = Math.PI / 3;
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 10, 28), glowRuneMat);
    haloGroup.add(haloRing);
    for (let s = 0; s < 6; s++) {
      const sa = (s * Math.PI * 2) / 6;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.11, 4), trimMat);
      spire.position.set(Math.cos(sa) * 0.31, Math.sin(sa) * 0.31, 0);
      spire.rotation.z = sa - Math.PI / 2;
      haloGroup.add(spire);
    }

    head.add(skull, eyeL, eyeR, hairCrown, braidPivot, haloGroup);
  } else {
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), skinMat);
    skull.position.y = 0.16;
    skull.castShadow = true;
    const eyeMat = new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 0.9 });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
    eyeL.position.set(-0.056, 0.17, 0.152);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.056;

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.036, 20), clothMat);
    brim.position.y = 0.28;
    const brimTrim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.015, 6, 24), trimMat);
    brimTrim.rotation.x = Math.PI / 2;
    brimTrim.position.y = 0.28;
    const hatCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.28, 0),
      new THREE.Vector3(0, 0.5, -0.05),
      new THREE.Vector3(0.06, 0.72, -0.18),
    ]);
    const cone = new THREE.Mesh(new THREE.TubeGeometry(hatCurve, 10, 0.14, 12, false), clothMat);
    const coneTip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 12), clothMat);
    coneTip.position.set(0.08, 0.76, -0.22);
    coneTip.rotation.x = -0.65;
    coneTip.rotation.z = -0.22;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.024, 8, 22), trimMat);
    band.position.y = 0.32;
    band.rotation.x = Math.PI / 2;
    const starBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), glowRuneMat);
    starBuckle.position.set(0, 0.34, 0.2);

    head.add(skull, eyeL, eyeR, brim, brimTrim, cone, coneTip, band, starBuckle);
  }

  // Articulated Arms + Gauntlets / Cuffs
  const makeArm = (xOffset: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOffset, 0.62, 0);
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.076, 0.064, 0.32, 10),
      heroId === 'paladin' ? armorMat : clothMat
    );
    sleeve.position.y = -0.15;
    sleeve.castShadow = true;
    const bracer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.058, 0.16, 10),
      heroId === 'paladin' ? silverSteelMat : trimMat
    );
    bracer.position.y = -0.35;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), heroId === 'paladin' ? armorMat : skinMat);
    hand.position.y = -0.45;
    arm.add(sleeve, bracer, hand);
    return arm;
  };
  const leftArm = makeArm(-0.33);
  const rightArm = makeArm(0.33);
  body.add(leftArm, rightArm);

  // Weapon & Shield pivots
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.43, 0.08);
  rightArm.add(weaponPivot);

  const shieldPivot = new THREE.Group();
  shieldPivot.position.set(-0.08, -0.32, 0.18);
  leftArm.add(shieldPivot);

  let astrolabeRings: THREE.Mesh[] | undefined;
  let grimoireLeftPivot: THREE.Group | undefined;
  let grimoireRightPivot: THREE.Group | undefined;
  let grimoireGlowPlane: THREE.Mesh | undefined;
  let grimoireRunes: THREE.Mesh[] | undefined;

  if (heroId === 'paladin') {
    // Beveled Sculpted Greatsword + Tower Shield
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), trimMat);
    pommel.position.z = -0.16;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.03, 0.28, 8), darkClothMat);
    hilt.rotation.x = Math.PI / 2;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.065, 0.075), trimMat);
    guard.position.z = 0.14;

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.07, 0);
    bladeShape.lineTo(0.07, 0);
    bladeShape.lineTo(0.055, 1.08);
    bladeShape.lineTo(0, 1.28);
    bladeShape.lineTo(-0.055, 1.08);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    bladeGeo.rotateX(Math.PI / 2);
    const blade = new THREE.Mesh(bladeGeo, silverSteelMat);
    blade.position.set(0, 0.012, 0.16);
    blade.castShadow = true;

    const bladeRune = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.044, 0.88), glowRuneMat);
    bladeRune.position.z = 0.68;
    weaponPivot.add(pommel, hilt, guard, blade, bladeRune);

    // Sculpted Kite Shield with beveled outline + glowing cross emblem
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(-0.28, 0.44);
    shieldShape.lineTo(0.28, 0.44);
    shieldShape.lineTo(0.3, -0.04);
    shieldShape.lineTo(0, -0.54);
    shieldShape.lineTo(-0.3, -0.04);
    shieldShape.closePath();
    const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    shieldGeo.rotateY(-Math.PI / 2);
    const shield = new THREE.Mesh(shieldGeo, armorMat);
    shield.position.set(-0.04, 0.02, 0.1);
    shield.castShadow = true;

    const shieldRim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.82, 0.08), trimMat);
    shieldRim.position.set(-0.125, 0.04, 0.1);
    const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), glowRuneMat);
    shieldBoss.position.set(-0.14, 0.1, 0.1);
    shieldPivot.add(shield, shieldRim, shieldBoss);
  } else if (heroId === 'saint') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.32, 10), trimMat);
    shaft.position.set(0, 0.25, 0.12);
    shaft.rotation.x = Math.PI / 6;
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.065, 0.065), trimMat);
    crossBar.position.set(0, 0.68, 0.34);
    crossBar.rotation.x = Math.PI / 6;
    const crossRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 8, 20), trimMat);
    crossRing.position.set(0, 0.68, 0.34);
    crossRing.rotation.x = Math.PI / 6;
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), glowRuneMat);
    jewel.position.set(0, 0.68, 0.37);
    weaponPivot.add(shaft, crossBar, crossRing, jewel);
  } else {
    // Articulated Hinged Grimoire (closes cleanly in Idle, opens wide on Select with rising runes!)
    const bookRoot = new THREE.Group();
    bookRoot.position.set(0, 0.04, 0.22);
    bookRoot.rotation.x = -0.35;

    const coverMat = new THREE.MeshStandardMaterial({ color: 0x3b235a, roughness: 0.4, metalness: 0.45 });
    const pageMat = new THREE.MeshStandardMaterial({ color: 0xf4ead5, roughness: 0.76 });

    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.055, 0.42), trimMat);
    bookRoot.add(spine);

    grimoireLeftPivot = new THREE.Group();
    grimoireLeftPivot.position.set(-0.018, 0, 0);
    const leftCover = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.025, 0.42), coverMat);
    leftCover.position.set(-0.105, 0, 0);
    const leftPages = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.032, 0.37), pageMat);
    leftPages.position.set(-0.098, 0.022, 0);
    grimoireLeftPivot.add(leftCover, leftPages);

    grimoireRightPivot = new THREE.Group();
    grimoireRightPivot.position.set(0.018, 0, 0);
    const rightCover = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.025, 0.42), coverMat);
    rightCover.position.set(0.105, 0, 0);
    const rightPages = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.032, 0.37), pageMat);
    rightPages.position.set(0.098, 0.022, 0);
    const coverSeal = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), trimMat);
    coverSeal.position.set(0.11, -0.018, 0);
    grimoireRightPivot.add(rightCover, rightPages, coverSeal);

    // Closed by default
    grimoireLeftPivot.rotation.z = -1.45;
    grimoireRightPivot.rotation.z = 1.45;

    grimoireGlowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.34),
      new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    grimoireGlowPlane.rotation.x = -Math.PI / 2;
    grimoireGlowPlane.position.set(0, 0.06, 0);

    grimoireRunes = [];
    for (let r = 0; r < 6; r++) {
      const runeMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.036, 0),
        new THREE.MeshBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      runeMesh.position.set(0, 0.12, 0);
      bookRoot.add(runeMesh);
      grimoireRunes.push(runeMesh);
    }

    bookRoot.add(grimoireLeftPivot, grimoireRightPivot, grimoireGlowPlane);

    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.088, 0), glowRuneMat);
    orb.position.set(0, 0.34, 0.25);

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.011, 6, 22), trimMat);
    ringA.position.copy(orb.position);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.009, 6, 22), trimMat);
    ringB.position.copy(orb.position);
    ringB.rotation.x = Math.PI / 2;
    astrolabeRings = [ringA, ringB];

    weaponPivot.add(bookRoot, orb, ringA, ringB);
  }

  // Ground Aura Ring
  const auraRing = new THREE.Group();
  auraRing.position.y = 0.04;
  const ringMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: heroId === 'saint' ? 0.38 : 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(heroId === 'saint' ? 2.6 : 0.85, heroId === 'saint' ? 2.8 : 0.96, 36),
    ringMat
  );
  ringMesh.rotation.x = -Math.PI / 2;
  auraRing.add(ringMesh);
  root.add(auraRing);

  // Orbiting glowing Pause / Spell Rune Sigils around Hero
  const pauseRuneGroup = new THREE.Group();
  const pauseRuneCrystals: THREE.Mesh[] = [];
  const runeCrystalMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: new THREE.Color(accentColor),
    emissiveIntensity: 2.2,
    transparent: true,
    opacity: 0.9,
  });
  for (let i = 0; i < 6; i++) {
    const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), runeCrystalMat);
    const a = (i * Math.PI * 2) / 6;
    crys.position.set(Math.cos(a) * 1.15, 0.9 + (i % 2) * 0.35, Math.sin(a) * 1.15);
    pauseRuneGroup.add(crys);
    pauseRuneCrystals.push(crys);
  }
  const runeFloorRing = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.18, 36),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  runeFloorRing.rotation.x = -Math.PI / 2;
  runeFloorRing.position.y = 0.06;
  pauseRuneGroup.add(runeFloorRing);
  pauseRuneGroup.visible = false;
  root.add(pauseRuneGroup);

  return {
    root,
    proceduralGroup,
    glbHero: null,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    cape,
    capeLower,
    braidPivot,
    astrolabeRings,
    grimoireLeftPivot,
    grimoireRightPivot,
    grimoireGlowPlane,
    grimoireRunes,
    grimoireOpenness: 0,
    weaponPivot,
    shieldPivot,
    auraRing,
    pauseRuneGroup,
    pauseRuneCrystals,
    contactShadow,
  };
}

export function attachGlbToHeroRig(rig: HeroRig, glb: LoadedGlbHero): void {
  if (rig.glbHero) {
    rig.root.remove(rig.glbHero.root);
  }
  rig.glbHero = glb;
  rig.proceduralGroup.visible = false;
  rig.root.add(glb.root);
}

export function attachPaladinKatana(rig: HeroRig): void {
  if (rig.katanaOrbit) return;
  const orbit = new THREE.Group();
  orbit.position.y = 1.05;
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.025, 1.35),
    new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: new THREE.Color(0xff9c2a),
      emissiveIntensity: 1.4,
      metalness: 0.95,
      roughness: 0.1,
    })
  );
  blade.position.set(1.65, 0, 0);
  blade.rotation.y = Math.PI / 2;
  orbit.add(blade);
  rig.root.add(orbit);
  rig.katanaOrbit = orbit;
}

export interface HeroAnimParams {
  time: number;
  dt?: number;
  speedRatio: number;
  attackPulse: number;
  ultTimer: number;
  dashTimer?: number;
  flourishTimer?: number;
  switchTimer?: number;
  partyState?: PartyAnimState;
  partyVariant?: number;
  pauseEmote?: PauseEmoteKind;
  heroId: HeroId;
}

function updateGrimoireVisuals(
  rig: HeroRig,
  targetOpen: number,
  snapFast: boolean,
  time: number,
  dt: number
): void {
  const speed = snapFast ? 28 : 9;
  rig.grimoireOpenness = THREE.MathUtils.damp(rig.grimoireOpenness, targetOpen, speed, dt);
  const open = rig.grimoireOpenness;

  if (rig.grimoireLeftPivot && rig.grimoireRightPivot) {
    // 0 = cleanly shut (-1.45 / +1.45 rad); 1 = open flat (-0.22 / +0.22 rad)
    rig.grimoireLeftPivot.rotation.z = THREE.MathUtils.lerp(-1.45, -0.22, open);
    rig.grimoireRightPivot.rotation.z = THREE.MathUtils.lerp(1.45, 0.22, open);
  }
  if (rig.grimoireGlowPlane) {
    (rig.grimoireGlowPlane.material as THREE.MeshBasicMaterial).opacity = open * 0.72;
  }
  if (rig.grimoireRunes) {
    for (let i = 0; i < rig.grimoireRunes.length; i++) {
      const rm = rig.grimoireRunes[i];
      const mat = rm.material as THREE.MeshBasicMaterial;
      mat.opacity = open > 0.15 ? open * 0.85 : 0;
      const prog = ((time * 0.75 + i / rig.grimoireRunes.length) % 1);
      const ang = time * 2.2 + (i * Math.PI * 2) / rig.grimoireRunes.length;
      const rad = 0.08 + prog * 0.2;
      rm.position.set(Math.cos(ang) * rad, 0.1 + prog * 0.55 * open, Math.sin(ang) * rad);
      rm.rotation.y = time * 3 + i;
      rm.scale.setScalar(Math.max(0.01, Math.sin(prog * Math.PI) * open));
    }
  }
}

export function animateHeroRig(rig: HeroRig, p: HeroAnimParams): void {
  const dt = p.dt ?? 0.016;
  const emote = p.pauseEmote ?? 'idle';
  const party = p.partyState;
  const showRunes =
    emote === 'pray' ||
    emote === 'cast_runes' ||
    party === 'in' ||
    (party === 'pose' && p.heroId !== 'paladin');
  rig.pauseRuneGroup.visible = showRunes || (p.flourishTimer ?? 0) > 0;
  if (rig.pauseRuneGroup.visible) {
    rig.pauseRuneGroup.rotation.y = p.time * (emote === 'cast_runes' ? 1.8 : 0.9);
    for (let i = 0; i < rig.pauseRuneCrystals.length; i++) {
      const c = rig.pauseRuneCrystals[i];
      c.position.y = 0.85 + Math.sin(p.time * 3.2 + i) * 0.25 + (emote === 'cast_runes' ? 0.35 : 0);
      c.rotation.y += dt * 2.5;
    }
  }

  if (rig.astrolabeRings) {
    rig.astrolabeRings[0].rotation.x = p.time * 1.9;
    rig.astrolabeRings[0].rotation.y = p.time * 1.3;
    rig.astrolabeRings[1].rotation.y = -p.time * 2.1;
    rig.astrolabeRings[1].rotation.z = p.time * 1.1;
  }

  // Hinged Grimoire state: closed in 'idle' & 'out', open in 'in', 'pose', combat, or cast_runes!
  const grimoireShouldBeOpen =
    party !== undefined
      ? party === 'in' || party === 'pose'
      : p.speedRatio > 0.05 || emote === 'cast_runes' || emote === 'inspect_weapon' || (p.flourishTimer ?? 0) > 0;
  updateGrimoireVisuals(rig, grimoireShouldBeOpen ? 1 : 0, party === 'out', p.time, dt);

  if (rig.glbHero) {
    if (rig.glbHero.mixer && p.dt) {
      rig.glbHero.mixer.update(p.dt);
    }
    for (const cm of rig.glbHero.clothMeshes) {
      cm.rotation.x = Math.sin(p.time * 5.0) * (0.03 + p.speedRatio * 0.07);
    }
    rig.auraRing.rotation.y = p.time * (p.heroId === 'saint' ? 0.8 : 1.4);
    if (rig.katanaOrbit) rig.katanaOrbit.rotation.y = p.time * 5.8;
    return;
  }

  // Party Setup smooth In / Pose / Out / Idle state machine (damped smoothly without sudden pops!)
  if (party !== undefined) {
    const dampRate = party === 'out' && p.heroId === 'astrologer' ? 13 : 7.5;
    const breath = Math.sin(p.time * 2.1) * 0.015;
    let tBodyY = 0.74 + breath;
    let tBodyX = 0;
    let tHeadX = Math.sin(p.time * 1.5) * 0.025;
    let tHeadY = Math.sin(p.time * 0.9) * 0.05;
    let tLArmX = -0.06;
    let tLArmZ = -0.06;
    let tRArmX = -0.1;
    let tRArmZ = 0.06;
    let tWpnY = 0;
    let tCapeX = 0.14 + Math.sin(p.time * 2.4) * 0.035;

    if (party === 'in' || party === 'pose') {
      const variant = (p.partyVariant ?? 0) % 2;
      if (p.heroId === 'paladin') {
        tBodyX = -0.04;
        tRArmX = variant === 0 ? -1.42 : -1.08;
        tRArmZ = variant === 0 ? 0.28 : 0.48;
        tLArmX = -0.62;
        tLArmZ = -0.24;
        tHeadY = variant === 0 ? -0.14 : 0.12;
        tHeadX = -0.08;
        tCapeX = 0.28 + Math.sin(p.time * 3.0) * 0.05;
      } else if (p.heroId === 'saint') {
        tBodyX = 0.02;
        tRArmX = variant === 0 ? -1.35 : -1.05;
        tRArmZ = variant === 0 ? 0.22 : 0.42;
        tLArmX = -0.88;
        tLArmZ = -0.35;
        tHeadX = -0.12;
        tHeadY = Math.sin(p.time * 1.2) * 0.06;
        tCapeX = 0.24 + Math.sin(p.time * 3.2) * 0.05;
      } else {
        // Astrologer holds open grimoire forward with arcane stance
        tBodyX = -0.05;
        tRArmX = -1.12;
        tRArmZ = 0.34;
        tLArmX = -0.58;
        tLArmZ = -0.32;
        tHeadX = -0.08;
        tHeadY = variant === 0 ? -0.12 : 0.12;
        tWpnY = 0.18 + Math.sin(p.time * 2.0) * 0.08;
        tCapeX = 0.26 + Math.sin(p.time * 3.5) * 0.06;
      }
      if (party === 'in' && (p.switchTimer ?? 0) > 0) {
        const pulseIn = Math.sin(((p.switchTimer ?? 0) / 0.75) * Math.PI);
        tRArmX -= 0.25 * pulseIn;
        tCapeX += 0.22 * pulseIn;
      }
    }

    rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, tBodyY, dampRate, dt);
    rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, tBodyX, dampRate, dt);
    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, tHeadX, dampRate, dt);
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, tHeadY, dampRate, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, tLArmX, dampRate, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, tLArmZ, dampRate, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, tRArmX, dampRate, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, tRArmZ, dampRate, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.04, dampRate, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.05, dampRate, dt);
    rig.rightLeg.rotation.z = THREE.MathUtils.damp(rig.rightLeg.rotation.z, 0, dampRate, dt);
    rig.weaponPivot.rotation.y = THREE.MathUtils.damp(rig.weaponPivot.rotation.y, tWpnY, dampRate, dt);
    rig.cape.rotation.x = THREE.MathUtils.damp(rig.cape.rotation.x, tCapeX, dampRate, dt);
    rig.capeLower.rotation.x = THREE.MathUtils.damp(
      rig.capeLower.rotation.x,
      0.08 + Math.sin(p.time * 2.4 - 0.8) * 0.04,
      dampRate,
      dt
    );
    if (rig.braidPivot) {
      rig.braidPivot.rotation.x = THREE.MathUtils.damp(rig.braidPivot.rotation.x, 0.16, dampRate, dt);
    }
    rig.auraRing.rotation.y = p.time * (party === 'idle' ? 0.6 : 1.5);
    if (rig.katanaOrbit) rig.katanaOrbit.rotation.y = p.time * 5.8;
    return;
  }

  // Smooth occasional idle animations in Pause / Character Screen
  if (p.speedRatio < 0.03 && emote !== 'idle') {
    const wave = Math.sin(p.time * 2.2) * 0.06;
    const dampRate = 7.5;
    let tBodyY = 0.74;
    let tBodyX = 0;
    let tHeadX = 0;
    let tHeadY = 0;
    let tRLegX = 0;
    let tRLegZ = 0;
    let tLLegX = 0;
    let tLArmX = -0.15;
    let tLArmZ = -0.06;
    let tRArmX = -0.15;
    let tRArmZ = 0.06;
    let tWpnY = 0;
    let tCapeX = 0.14;

    if (emote === 'check_boot') {
      tBodyY = 0.73;
      tBodyX = 0.22;
      tHeadX = 0.48 + wave * 0.4;
      tHeadY = 0.2;
      tRLegX = -0.78;
      tRLegZ = -0.16;
      tLLegX = 0.08;
      tLArmX = -0.35;
      tRArmX = -0.45;
    } else if (emote === 'inspect_weapon') {
      tBodyX = -0.04;
      tRArmX = -1.18 + wave * 0.5;
      tRArmZ = 0.32;
      tLArmX = -0.25;
      tHeadY = -0.3;
      tHeadX = -0.1;
      tWpnY = Math.sin(p.time * 1.6) * 0.45;
    } else if (emote === 'pray') {
      tBodyX = 0.08;
      tLArmX = -1.0;
      tLArmZ = -0.45;
      tRArmX = -1.0;
      tRArmZ = 0.45;
      tHeadX = 0.26;
      tCapeX = 0.16 + Math.sin(p.time * 2.5) * 0.05;
    } else if (emote === 'cast_runes') {
      tBodyY = 0.75;
      tBodyX = -0.05;
      tLArmX = -1.05 + wave;
      tLArmZ = 0.42;
      tRArmX = -1.05 - wave;
      tRArmZ = -0.42;
      tHeadX = -0.14;
      tHeadY = Math.sin(p.time * 1.5) * 0.2;
      tCapeX = 0.3 + Math.sin(p.time * 4.0) * 0.08;
    }

    rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, tBodyY, dampRate, dt);
    rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, tBodyX, dampRate, dt);
    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, tHeadX, dampRate, dt);
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, tHeadY, dampRate, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, tRLegX, dampRate, dt);
    rig.rightLeg.rotation.z = THREE.MathUtils.damp(rig.rightLeg.rotation.z, tRLegZ, dampRate, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, tLLegX, dampRate, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, tLArmX, dampRate, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, tLArmZ, dampRate, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, tRArmX, dampRate, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, tRArmZ, dampRate, dt);
    rig.weaponPivot.rotation.y = THREE.MathUtils.damp(rig.weaponPivot.rotation.y, tWpnY, dampRate, dt);
    rig.cape.rotation.x = THREE.MathUtils.damp(rig.cape.rotation.x, tCapeX, dampRate, dt);
    rig.auraRing.rotation.y = p.time * 1.1;
    if (rig.katanaOrbit) rig.katanaOrbit.rotation.y = p.time * 5.8;
    return;
  }

  // Standard Gameplay & Calm Breathing Idle kinematics
  const walkCycle = p.time * 11.5;
  const stride = Math.sin(walkCycle) * 0.65 * p.speedRatio;
  const flourish = p.flourishTimer && p.flourishTimer > 0 ? Math.sin(p.flourishTimer * Math.PI * 2) : 0;
  const dashing = (p.dashTimer ?? 0) > 0;

  const tgtLLegX = dashing ? -0.55 : p.speedRatio > 0.04 ? stride : -0.04;
  const tgtRLegX = dashing ? 0.65 : p.speedRatio > 0.04 ? -stride : 0.05;
  const tgtLArmX = dashing ? 0.5 : p.speedRatio > 0.04 ? -stride * 0.6 : -0.08 + Math.sin(p.time * 2.0) * 0.03;
  const tgtLArmZ = p.speedRatio > 0.04 ? 0 : -0.06;
  const baseRightArm = p.speedRatio > 0.04 ? stride * 0.55 : -0.12 + Math.sin(p.time * 2.0 + 1) * 0.03;
  const slashAngle = p.attackPulse > 0 ? -Math.sin(p.attackPulse * Math.PI) * 1.45 : 0;
  const flourishArm = flourish !== 0 ? -Math.abs(flourish) * 1.55 : 0;
  const tgtRArmX = baseRightArm + slashAngle + flourishArm - (p.heroId === 'astrologer' ? 0.18 : 0.12);
  const tgtRArmZ = (p.attackPulse > 0 ? Math.sin(p.attackPulse * Math.PI) * 0.5 : 0) + flourish * 0.35 + (p.speedRatio > 0.04 ? 0 : 0.07);

  const bob =
    p.speedRatio > 0.05
      ? Math.abs(Math.sin(walkCycle)) * 0.08
      : Math.sin(p.time * 2.0) * 0.014 + Math.abs(flourish) * 0.08;

  const rate = p.speedRatio > 0.05 ? 24 : 8.5;
  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, tgtLLegX, rate, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, tgtRLegX, rate, dt);
  rig.rightLeg.rotation.z = THREE.MathUtils.damp(rig.rightLeg.rotation.z, 0, rate, dt);
  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, tgtLArmX, rate, dt);
  rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, tgtLArmZ, rate, dt);
  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, tgtRArmX, rate, dt);
  rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, tgtRArmZ, rate, dt);

  rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, 0.74 + bob, rate, dt);
  rig.body.rotation.x = THREE.MathUtils.damp(
    rig.body.rotation.x,
    p.speedRatio * 0.16 + (p.ultTimer > 0 ? 0.25 : 0) + (dashing ? 0.42 : 0),
    rate,
    dt
  );

  const capeWave = Math.sin(p.time * 5.2) * (0.03 + p.speedRatio * 0.12);
  rig.cape.rotation.x = THREE.MathUtils.damp(
    rig.cape.rotation.x,
    0.15 + p.speedRatio * 0.45 + (dashing ? 0.55 : 0) + capeWave,
    rate,
    dt
  );
  rig.capeLower.rotation.x = THREE.MathUtils.damp(
    rig.capeLower.rotation.x,
    p.speedRatio * 0.28 + Math.sin(p.time * 5.2 - 0.85) * (0.04 + p.speedRatio * 0.16),
    rate,
    dt
  );

  if (rig.braidPivot) {
    rig.braidPivot.rotation.x = 0.16 + p.speedRatio * 0.35 + capeWave * 0.9;
  }

  rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, Math.sin(p.time * 1.4) * 0.05, rate, dt);
  rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, Math.sin(p.time * 2.0) * 0.025, rate, dt);

  if (p.heroId === 'astrologer') {
    rig.weaponPivot.position.y = -0.4 + Math.sin(p.time * 2.8) * 0.025;
    rig.weaponPivot.rotation.y = THREE.MathUtils.damp(rig.weaponPivot.rotation.y, Math.sin(p.time * 1.6) * 0.12, rate, dt);
  } else if (p.heroId === 'saint') {
    rig.weaponPivot.rotation.z = Math.sin(p.time * 2.2) * 0.05;
    rig.weaponPivot.rotation.y = THREE.MathUtils.damp(rig.weaponPivot.rotation.y, 0, rate, dt);
  } else {
    rig.weaponPivot.rotation.y = THREE.MathUtils.damp(rig.weaponPivot.rotation.y, 0, rate, dt);
  }

  rig.auraRing.rotation.y = p.time * (p.heroId === 'saint' ? 0.8 : 1.4);
  if (rig.katanaOrbit) {
    rig.katanaOrbit.rotation.y = p.time * 5.8;
  }
}
