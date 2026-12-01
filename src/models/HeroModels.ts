import * as THREE from 'three/webgpu';
import type { HeroId, PartyAnimState, PauseEmoteKind, SkinMode } from '../core/types';
import type { ProceduralTexturePack } from './Materials';
import type { LoadedGlbHero } from './AssetModelLoader';
import {
  computePaladinBladeInspectCycle,
  computePaladinShieldKnockCycle,
  computePaladinUltPhase,
  computePoseEnvelope,
  heroUsesWeaponInPose,
  stepNierDissolve,
} from './HeroAnimConfig';

export interface WeaponContourSprite {
  sprite: THREE.Sprite;
  baseX: number;
  baseY: number;
  baseZ: number;
  targetPivot: 'weapon' | 'shield';
  driftDirX: number;
  driftDirY: number;
  phase: number;
}

export interface HeroRig {
  root: THREE.Group;
  proceduralGroup: THREE.Group;
  glbHero: LoadedGlbHero | null;
  body: THREE.Group; // pelvis / hip root
  torsoPivot: THREE.Group; // waist -> chest / shoulders / head / cape
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightAnkle: THREE.Group;
  tabardFront: THREE.Group;
  tabardBack: THREE.Group;
  cape: THREE.Mesh;
  capeLower: THREE.Mesh;
  braidPivot?: THREE.Group;
  braidMid?: THREE.Group;
  braidTip?: THREE.Group;
  saintHaloPivot?: THREE.Group;
  saintAuraLight?: THREE.PointLight;
  paladinSwordLight?: THREE.PointLight;
  paladinSwordRuneMat?: THREE.MeshStandardMaterial;
  backMountGroup?: THREE.Group;
  backMountRing?: THREE.Mesh;
  stowedSwordGroup?: THREE.Group;
  astrolabeRings?: THREE.Mesh[];
  grimoireGroup?: THREE.Group;
  grimoireLeftPivot?: THREE.Group;
  grimoireRightPivot?: THREE.Group;
  grimoireGlowPlane?: THREE.Mesh;
  grimoireRunes?: THREE.Mesh[];
  grimoireOpenness: number;
  weaponPivot: THREE.Group;
  shieldPivot: THREE.Group;
  weaponDissolve: number;
  weaponDissolveRing: THREE.Mesh;
  weaponDissolveMotes: THREE.Mesh[];
  weaponContourSprites: WeaponContourSprite[];
  auraRing: THREE.Group;
  pauseRuneGroup: THREE.Group;
  pauseRuneCrystals: THREE.Mesh[];
  katanaOrbit?: THREE.Group;
  contactShadow: THREE.Mesh;
  baseHipY: number;
  attackBlend: number;
  poseElapsed: number;
  lastAnimKey: string;
  lastShieldKnockIdx: number;
  jointStage: Record<string, number>;
}

export interface AstralGroundGlow {
  root: THREE.Group;
  underLight: THREE.PointLight;
  auraSprites: THREE.Sprite[];
  bokehSprites: THREE.Sprite[];
  moteSeeds: Array<{
    angle: number;
    radius: number;
    speed: number;
    phase: number;
    scale: number;
    core: boolean;
    swayFreq: number;
  }>;
  flareTimer: number;
  accentColor: THREE.Color;
}

function getHeroAccentHex(heroId: HeroId, isHw: boolean): number {
  if (heroId === 'paladin') return isHw ? 0xc86428 : 0x5d8296;
  if (heroId === 'saint') return isHw ? 0xd94d2e : 0xcfa958;
  return isHw ? 0x9b45c7 : 0x5689bd;
}

function normalizePlanarUVs(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (bb && pos && uv) {
    const dx = Math.max(0.0001, bb.max.x - bb.min.x);
    const dy = Math.max(0.0001, bb.max.y - bb.min.y);
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) - bb.min.x) / dx, (pos.getY(i) - bb.min.y) / dy);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

export function buildAstralGroundGlow(textures: ProceduralTexturePack): AstralGroundGlow {
  // Borderless Unobtanium-style soft radiant glow beneath/around hero + upward feathered snow-bokeh motes (zero sharp rings!)
  const root = new THREE.Group();
  const accentColor = new THREE.Color(0x63a6ff);

  const underLight = new THREE.PointLight(accentColor.getHex(), 1.35, 5.2, 1.7);
  underLight.position.set(0, 0.28, 0.35);
  root.add(underLight);

  // Layered borderless radial glow sprites (smooth feathered falloff, zero ring/line border)
  const auraSprites: THREE.Sprite[] = [];
  const baseAuraMat = new THREE.SpriteMaterial({
    map: textures.radialGlow,
    color: accentColor,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const baseAura = new THREE.Sprite(baseAuraMat);
  baseAura.position.set(0, 0.14, 0.05);
  baseAura.scale.set(3.15, 1.35, 1);

  const bodyAuraMat = new THREE.SpriteMaterial({
    map: textures.radialGlow,
    color: accentColor,
    transparent: true,
    opacity: 0.19,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bodyAura = new THREE.Sprite(bodyAuraMat);
  bodyAura.position.set(0, 0.85, -0.1);
  bodyAura.scale.set(2.55, 2.35, 1);

  root.add(baseAura, bodyAura);
  auraSprites.push(baseAura, bodyAura);

  // Soft round feathered snow-like bokeh particles drifting gently UPWARD (densest out of hero selection glow)
  const moteCount = 34;
  const bokehSprites: THREE.Sprite[] = [];
  const moteSeeds = Array.from({ length: moteCount }, (_, i) => {
    const core = i < 22;
    return {
      angle: (i * Math.PI * 2) / moteCount + Math.random() * 0.6,
      radius: core ? 0.14 + Math.random() * 0.78 : 0.88 + Math.random() * 1.18,
      speed: core ? 0.24 + Math.random() * 0.26 : 0.16 + Math.random() * 0.22,
      phase: Math.random(),
      scale: core ? 0.075 + Math.random() * 0.095 : 0.055 + Math.random() * 0.08,
      core,
      swayFreq: 0.7 + Math.random() * 0.9,
    };
  });

  for (let i = 0; i < moteCount; i++) {
    const mat = new THREE.SpriteMaterial({
      map: textures.featheredBokeh,
      color: accentColor,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.setScalar(moteSeeds[i].scale);
    root.add(sp);
    bokehSprites.push(sp);
  }

  return {
    root,
    underLight,
    auraSprites,
    bokehSprites,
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
  const hex =
    heroId === 'paladin'
      ? isHw
        ? 0xe87338
        : 0x5da9ff
      : heroId === 'saint'
      ? isHw
        ? 0xf06543
        : 0xf0c96e
      : isHw
      ? 0xb566e8
      : 0x6eaef7;
  glow.accentColor.setHex(hex);
  glow.underLight.color.setHex(hex);
  for (const sp of glow.auraSprites) {
    (sp.material as THREE.SpriteMaterial).color.setHex(hex);
  }
  for (const sp of glow.bokehSprites) {
    (sp.material as THREE.SpriteMaterial).color.setHex(hex);
  }
  if (triggerFlare) {
    glow.flareTimer = 0.65;
  }
}

export function animateAstralGroundGlow(
  glow: AstralGroundGlow,
  time: number,
  dt: number
): void {
  if (glow.flareTimer > 0) {
    glow.flareTimer = Math.max(0, glow.flareTimer - dt);
  }
  const flare = glow.flareTimer > 0 ? Math.sin((glow.flareTimer / 0.65) * Math.PI) : 0;

  const pulse = 0.92 + Math.sin(time * 1.4) * 0.08 + flare * 0.25;
  glow.underLight.intensity = 1.32 * pulse + flare * 0.65;

  if (glow.auraSprites[0]) {
    const s0 = glow.auraSprites[0];
    s0.scale.set(3.15 + Math.sin(time * 1.2) * 0.14 + flare * 0.35, 1.35 + flare * 0.16, 1);
    (s0.material as THREE.SpriteMaterial).opacity = 0.32 * pulse;
  }
  if (glow.auraSprites[1]) {
    const s1 = glow.auraSprites[1];
    s1.scale.set(2.55 + Math.cos(time * 1.0) * 0.12, 2.35 + Math.sin(time * 1.1) * 0.1, 1);
    (s1.material as THREE.SpriteMaterial).opacity = 0.18 * pulse;
  }

  for (let i = 0; i < glow.moteSeeds.length; i++) {
    const s = glow.moteSeeds[i];
    const sp = glow.bokehSprites[i];
    if (!sp) continue;
    const progress = (s.phase + time * s.speed * 0.22) % 1;
    const sway = Math.sin(time * s.swayFreq + i * 1.7) * (s.core ? 0.11 : 0.18);
    const ang = s.angle + time * 0.08;
    const rad = s.radius * (s.core ? 0.92 + progress * 0.18 : 1 - progress * 0.06);
    const y = (s.core ? 0.06 : 0.18) + progress * (s.core ? 2.55 : 2.95);
    const alphaEnv = Math.sin(progress * Math.PI);
    const sz = s.scale * (0.72 + alphaEnv * 0.55) * (1 + flare * 0.22);
    sp.position.set(Math.cos(ang) * rad + sway, y, Math.sin(ang) * rad + sway * 0.5);
    sp.scale.setScalar(Math.max(0.01, sz));
    (sp.material as THREE.SpriteMaterial).opacity = alphaEnv * (s.core ? 0.72 : 0.44);
  }
}

function createPointedBannerGeo(topW: number, botW: number, height: number, tipDrop: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-topW / 2, 0);
  s.lineTo(topW / 2, 0);
  s.lineTo(botW / 2, -height);
  s.lineTo(0, -height - tipDrop);
  s.lineTo(-botW / 2, -height);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  return normalizePlanarUVs(geo);
}

function createGothicCrossGeo(scale = 1): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.022 * scale, 0.13 * scale);
  s.lineTo(0.022 * scale, 0.13 * scale);
  s.lineTo(0.016 * scale, 0.036 * scale);
  s.lineTo(0.095 * scale, 0.044 * scale);
  s.lineTo(0.095 * scale, 0.004 * scale);
  s.lineTo(0.016 * scale, 0.012 * scale);
  s.lineTo(0.024 * scale, -0.15 * scale);
  s.lineTo(-0.024 * scale, -0.15 * scale);
  s.lineTo(-0.016 * scale, 0.012 * scale);
  s.lineTo(-0.095 * scale, 0.004 * scale);
  s.lineTo(-0.095 * scale, 0.044 * scale);
  s.lineTo(-0.016 * scale, 0.036 * scale);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.018 * scale,
    bevelEnabled: true,
    bevelThickness: 0.006 * scale,
    bevelSize: 0.006 * scale,
    bevelSegments: 2,
  });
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

  // Soft feathered radial contact shadow on ground (hidden in Astral Space so selection glow stays borderless)
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    map: textures.featheredBokeh,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(heroId === 'paladin' ? 0.85 : 0.68, 24), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.018;
  root.add(contactShadow);

  const baseHipY = heroId === 'paladin' ? 0.88 : heroId === 'saint' ? 0.85 : 0.80;
  const body = new THREE.Group();
  body.position.y = baseHipY;
  proceduralGroup.add(body);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.07;
  body.add(torsoPivot);

  // Palette & calibrated low-gloss forged dark-fantasy PBR materials
  const paladinSteelMat = new THREE.MeshStandardMaterial({
    color: isHw ? 0x7c463b : 0xffffff,
    map: textures.paladinArmor,
    roughness: 0.44,
    metalness: 0.72,
  });
  const paladinDarkPlateMat = new THREE.MeshStandardMaterial({
    color: isHw ? 0x3b1b18 : 0x2a2d35,
    roughness: 0.52,
    metalness: 0.66,
  });
  // Contrasting steel-chainmail sleeve material so upper arms NEVER merge visually into chest darkness
  const paladinChainMat = new THREE.MeshStandardMaterial({
    color: 0x525968,
    map: textures.paladinArmor,
    roughness: 0.56,
    metalness: 0.64,
  });
  const paladinCloakMat = new THREE.MeshStandardMaterial({
    color: isHw ? 0x261214 : 0x1e191c,
    roughness: 0.88,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const paladinStoleMat = new THREE.MeshStandardMaterial({
    color: 0x561b23,
    roughness: 0.84,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const paladinLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x452b1f,
    map: textures.leatherGrain,
    roughness: 0.8,
    metalness: 0.06,
  });
  const paladinBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x826f55,
    roughness: 0.46,
    metalness: 0.72,
  });
  const paladinCrimsonGlowMat = new THREE.MeshStandardMaterial({
    color: 0x8a1622,
    emissive: new THREE.Color(0xc92232),
    emissiveIntensity: 1.05,
    roughness: 0.28,
  });
  const paladinTabardMat = new THREE.MeshStandardMaterial({
    color: isHw ? 0x995544 : 0xffffff,
    map: textures.paladinTabard,
    roughness: 0.86,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const saintIvoryMat = new THREE.MeshStandardMaterial({
    color: isHw ? 0x45224c : 0xe3dac9,
    map: textures.saintCloth,
    roughness: 0.76,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const saintGoldMat = new THREE.MeshStandardMaterial({
    color: isHw ? 0xff8f44 : 0xd4aa5a,
    roughness: 0.28,
    metalness: 0.84,
    side: THREE.DoubleSide,
  });
  const saintGoldGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffebb8,
    emissive: new THREE.Color(isHw ? 0xff8c3a : 0xffbe3b),
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.35,
  });
  const saintTightsMat = new THREE.MeshStandardMaterial({
    color: 0x242329,
    roughness: 0.62,
    metalness: 0.06,
  });
  const saintBootMat = new THREE.MeshStandardMaterial({
    color: 0x201a18,
    map: textures.leatherGrain,
    roughness: 0.62,
    metalness: 0.08,
  });
  const saintHairMat = new THREE.MeshStandardMaterial({
    color: 0xe3cc93,
    roughness: 0.48,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const saintSkinMat = new THREE.MeshStandardMaterial({
    color: 0xe2bfa8,
    roughness: 0.64,
    metalness: 0.0,
  });
  const saintFaceMat = new THREE.MeshStandardMaterial({
    color: 0xe4cfc2,
    map: textures.saintFace,
    roughness: 0.72,
    metalness: 0.0,
  });

  const astroClothMat = new THREE.MeshStandardMaterial({
    color: isHw ? 0x2e1744 : 0x1c2a54,
    roughness: 0.72,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const astroFaceMat = new THREE.MeshStandardMaterial({
    color: 0xe6d3c8,
    map: textures.astroFace,
    roughness: 0.7,
    metalness: 0.0,
  });
  const astroTrimMat = new THREE.MeshStandardMaterial({
    color: isHw ? 0xe06aff : 0x7cb6ff,
    roughness: 0.26,
    metalness: 0.82,
    emissive: new THREE.Color(accentColor),
    emissiveIntensity: 0.28,
  });
  const glowRuneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(accentColor),
    emissiveIntensity: 2.2,
    roughness: 0.14,
  });

  // --------------------------------------------------------------------------
  // ARTICULATED MULTI-JOINT LEGS (Hip -> Thigh -> Knee -> Shin -> Ankle -> Foot)
  // --------------------------------------------------------------------------
  const buildLeg = (side: -1 | 1) => {
    const hipX = heroId === 'paladin' ? side * 0.165 : heroId === 'saint' ? side * 0.105 : side * 0.12;
    const legPivot = new THREE.Group();
    legPivot.position.set(hipX, 0, 0);

    const kneePivot = new THREE.Group();
    const anklePivot = new THREE.Group();

    if (heroId === 'paladin') {
      kneePivot.position.set(0, -0.40, 0);
      anklePivot.position.set(0, -0.39, 0);

      // Sculpted armored thigh cuisse (strictly bottom-to-top Y for outward FrontSide normals)
      const thighGeo = new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.40),
          new THREE.Vector2(0.095, -0.38),
          new THREE.Vector2(0.118, -0.18),
          new THREE.Vector2(0.125, 0.0),
          new THREE.Vector2(0.0, 0.02),
        ],
        14
      );
      const thigh = new THREE.Mesh(thighGeo, paladinSteelMat);
      thigh.scale.set(0.95, 1, 1.05);
      thigh.castShadow = true;

      // Knee poleyn with outer wing flange
      const poleyn = new THREE.Mesh(new THREE.SphereGeometry(0.096, 12, 10), paladinDarkPlateMat);
      poleyn.position.set(0, 0, 0.02);
      poleyn.scale.set(0.96, 1.08, 1.18);
      const wing = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.068, 0.11, 6), paladinSteelMat);
      wing.position.set(side * 0.092, 0.01, 0);
      wing.rotation.z = side * -1.15;
      kneePivot.add(poleyn, wing);

      // Sculpted gothic shin greave (strictly bottom-to-top Y for outward FrontSide normals)
      const shinGeo = new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.39),
          new THREE.Vector2(0.072, -0.36),
          new THREE.Vector2(0.096, -0.14),
          new THREE.Vector2(0.092, -0.02),
          new THREE.Vector2(0.0, 0.0),
        ],
        12
      );
      const shin = new THREE.Mesh(shinGeo, paladinSteelMat);
      shin.castShadow = true;
      // Tactile leather greave straps & brass rivets
      const greaveStrap = new THREE.Mesh(
        new THREE.TorusGeometry(0.086, 0.011, 6, 14),
        paladinLeatherMat
      );
      greaveStrap.rotation.x = Math.PI / 2;
      greaveStrap.position.y = -0.17;
      const greaveBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.016), paladinBronzeMat);
      greaveBuckle.position.set(side * 0.082, -0.17, 0.03);
      kneePivot.add(shin, greaveStrap, greaveBuckle);

      // Sculpted Gothic sabaton foot (bottom at y = -0.09)
      const sabShape = new THREE.Shape();
      sabShape.moveTo(-0.064, -0.09);
      sabShape.lineTo(0.064, -0.09);
      sabShape.lineTo(0.052, -0.02);
      sabShape.lineTo(0.036, 0.015);
      sabShape.lineTo(-0.036, 0.015);
      sabShape.lineTo(-0.052, -0.02);
      sabShape.closePath();
      const sabaton = new THREE.Mesh(
        new THREE.ExtrudeGeometry(sabShape, {
          depth: 0.23,
          bevelEnabled: true,
          bevelThickness: 0.014,
          bevelSize: 0.008,
          bevelSegments: 2,
        }),
        paladinDarkPlateMat
      );
      sabaton.position.set(0, 0, -0.05);
      sabaton.castShadow = true;
      const toeCap = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.075, 6), paladinBronzeMat);
      toeCap.rotation.x = Math.PI / 2;
      toeCap.position.set(0, -0.062, 0.21);
      anklePivot.add(sabaton, toeCap);

      legPivot.add(thigh, kneePivot);
      kneePivot.add(anklePivot);
    } else if (heroId === 'saint') {
      kneePivot.position.set(0, -0.39, 0);
      anklePivot.position.set(0, -0.38, 0);

      // Sleek sculpted dark thigh tights (strictly ascending Y so normals face outward!)
      const thighGeo = new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.39),
          new THREE.Vector2(0.064, -0.37),
          new THREE.Vector2(0.082, -0.22),
          new THREE.Vector2(0.095, -0.07),
          new THREE.Vector2(0.098, 0.0),
          new THREE.Vector2(0.0, 0.03),
        ],
        18
      );
      const thigh = new THREE.Mesh(thighGeo, saintTightsMat);
      thigh.scale.set(0.96, 1, 1.04);
      thigh.castShadow = true;

      // Smooth rounded knee joint
      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.063, 12, 10), saintTightsMat);
      kneeCap.scale.set(0.95, 1.02, 1.0);
      kneePivot.add(kneeCap);

      // Upper shin (tight) + sculpted knee-high dark leather boot shaft (ascending Y!)
      const upperShin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.062, 0.063, 0.11, 14),
        saintTightsMat
      );
      upperShin.position.y = -0.045;
      const bootShaftGeo = new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.385),
          new THREE.Vector2(0.052, -0.38),
          new THREE.Vector2(0.048, -0.33),
          new THREE.Vector2(0.064, -0.20),
          new THREE.Vector2(0.068, -0.10),
          new THREE.Vector2(0.067, -0.075),
          new THREE.Vector2(0.0, -0.075),
        ],
        18
      );
      const bootShaft = new THREE.Mesh(bootShaftGeo, saintBootMat);
      bootShaft.castShadow = true;
      // Folded ivory & gold boot cuff + ankle strap buckle
      const bootCuff = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 8, 18), saintIvoryMat);
      bootCuff.rotation.x = Math.PI / 2;
      bootCuff.position.y = -0.082;
      const bootCuffRim = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.005, 6, 18), saintGoldMat);
      bootCuffRim.rotation.x = Math.PI / 2;
      bootCuffRim.position.y = -0.092;
      const bootStrap = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.007, 6, 14), saintGoldMat);
      bootStrap.rotation.x = Math.PI / 2;
      bootStrap.position.y = -0.315;
      kneePivot.add(upperShin, bootShaft, bootCuff, bootCuffRim, bootStrap);

      // Sculpted heeled dark leather boot foot matching reference (sole bottom at y = -0.08)
      const footVamp = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.045, 0.145, 12), saintBootMat);
      footVamp.rotation.x = Math.PI / 2;
      footVamp.scale.set(1.0, 1.0, 0.68);
      footVamp.position.set(0, -0.054, 0.052);
      const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.041, 10, 8), saintBootMat);
      bootToe.scale.set(0.96, 0.65, 1.45);
      bootToe.position.set(0, -0.060, 0.128);
      const blockHeel = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.052, 0.048), saintBootMat);
      blockHeel.position.set(0, -0.054, -0.032);
      const heelTrim = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.011, 0.052), saintGoldMat);
      heelTrim.position.set(0, -0.075, -0.032);
      anklePivot.add(footVamp, bootToe, blockHeel, heelTrim);

      legPivot.add(thigh, kneePivot);
      kneePivot.add(anklePivot);
    } else {
      // Astrologer articulated legs
      kneePivot.position.set(0, -0.36, 0);
      anklePivot.position.set(0, -0.36, 0);
      const thigh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.068, 0.37, 14),
        new THREE.MeshStandardMaterial({ color: 0x191d2e, roughness: 0.68 })
      );
      thigh.position.y = -0.18;
      thigh.castShadow = true;
      const kneeTrim = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), astroTrimMat);
      const shin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.066, 0.05, 0.35, 14),
        new THREE.MeshStandardMaterial({ color: 0x191d2e, roughness: 0.68 })
      );
      shin.position.y = -0.18;
      shin.castShadow = true;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.21), saintBootMat);
      boot.position.set(0, -0.042, 0.045);
      kneePivot.add(kneeTrim, shin, anklePivot);
      anklePivot.add(boot);
      legPivot.add(thigh, kneePivot);
    }

    return { legPivot, kneePivot, anklePivot };
  };

  const leftLegs = buildLeg(-1);
  const rightLegs = buildLeg(1);
  body.add(leftLegs.legPivot, rightLegs.legPivot);

  // --------------------------------------------------------------------------
  // TORSO, WAIST, TABARDS & HERO SILHOUETTE
  // --------------------------------------------------------------------------
  const tabardFront = new THREE.Group();
  const tabardBack = new THREE.Group();
  body.add(tabardFront, tabardBack);

  let braidPivot: THREE.Group | undefined;
  let braidMid: THREE.Group | undefined;
  let braidTip: THREE.Group | undefined;
  let cape: THREE.Mesh;
  let capeLower: THREE.Mesh;
  let astrolabeRings: THREE.Mesh[] | undefined;
  let saintHaloPivot: THREE.Group | undefined;
  let saintAuraLight: THREE.PointLight | undefined;
  let paladinSwordLight: THREE.PointLight | undefined;
  let paladinSwordRuneMat: THREE.MeshStandardMaterial | undefined;
  let backMountGroup: THREE.Group | undefined;
  let backMountRing: THREE.Mesh | undefined;
  let stowedSwordGroup: THREE.Group | undefined;
  let grimoireGroup: THREE.Group | undefined;
  let grimoireLeftPivot: THREE.Group | undefined;
  let grimoireRightPivot: THREE.Group | undefined;
  let grimoireGlowPlane: THREE.Mesh | undefined;
  let grimoireRunes: THREE.Mesh[] | undefined;

  const head = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftElbow = new THREE.Group();
  const rightElbow = new THREE.Group();
  const weaponPivot = new THREE.Group();
  const shieldPivot = new THREE.Group();

  if (heroId === 'paladin') {
    // Sculpted Pelvis, Chainmail Skirt Underlay & Riveted Leather Belt + Chain
    const pelvis = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.205, 0.14, 16),
      paladinDarkPlateMat
    );
    pelvis.scale.set(1.15, 1, 0.86);
    pelvis.position.y = 0.02;
    const chainSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.245, 0.16, 16, 1, true),
      paladinChainMat
    );
    chainSkirt.scale.set(1.14, 1, 0.86);
    chainSkirt.position.y = -0.06;
    body.add(pelvis, chainSkirt);

    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.232, 0.232, 0.068, 16),
      paladinLeatherMat
    );
    belt.scale.set(1.16, 1, 0.88);
    belt.position.y = 0.068;
    const buckleRing = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 8, 16), paladinBronzeMat);
    buckleRing.position.set(0, 0.068, 0.204);
    const buckleCross = new THREE.Mesh(createGothicCrossGeo(0.22), paladinBronzeMat);
    buckleCross.position.set(0, 0.068, 0.206);
    const sidePouch = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.11, 0.095), paladinLeatherMat);
    sidePouch.position.set(0.238, 0.005, 0.05);
    const pouchLatch = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.026, 0.025), paladinBronzeMat);
    pouchLatch.position.set(0.27, 0.015, 0.05);
    body.add(belt, buckleRing, buckleCross, sidePouch, pouchLatch);

    // Multi-Lame Fluted Gothic Tassets (3 overlapping plates on each hip)
    [-1, 1].forEach((s) => {
      for (let tIdx = 0; tIdx < 3; tIdx++) {
        const w = 0.034;
        const h = 0.105;
        const d = 0.215 - tIdx * 0.016;
        const plate = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tIdx % 2 === 0 ? paladinSteelMat : paladinDarkPlateMat);
        plate.position.set(s * (0.215 + tIdx * 0.012), -0.02 - tIdx * 0.088, 0);
        plate.rotation.z = s * (-0.12 - tIdx * 0.03);
        plate.castShadow = true;
        const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), paladinBronzeMat);
        rivet.position.set(s * (0.232 + tIdx * 0.012), -0.02 - tIdx * 0.088, d * 0.36);
        body.add(plate, rivet);
      }
    });

    // Hinged Front & Back Tattered Gothic Burgundy-Charcoal Tabards with Bronze Cross Texture
    tabardFront.position.set(0, 0.035, 0.195);
    const frontBanner = new THREE.Mesh(
      createPointedBannerGeo(0.21, 0.23, 0.50, 0.14),
      paladinTabardMat
    );
    frontBanner.castShadow = true;
    tabardFront.add(frontBanner);

    tabardBack.position.set(0, 0.035, -0.205);
    const backBanner = new THREE.Mesh(
      createPointedBannerGeo(0.22, 0.25, 0.50, 0.14),
      paladinTabardMat
    );
    backBanner.rotation.y = Math.PI;
    backBanner.castShadow = true;
    tabardBack.add(backBanner);

    // Sculpted Gothic Laminated Cuirass (Broad faceted chest, tapered waist, fauld lames)
    const cuirassGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.19, 0.01),
        new THREE.Vector2(0.208, 0.15),
        new THREE.Vector2(0.285, 0.42),
        new THREE.Vector2(0.268, 0.56),
        new THREE.Vector2(0.15, 0.63),
        new THREE.Vector2(0.0, 0.64),
      ],
      16
    );
    const cuirass = new THREE.Mesh(cuirassGeo, paladinSteelMat);
    cuirass.scale.set(1.18, 1.0, 0.85);
    cuirass.castShadow = true;
    torsoPivot.add(cuirass);

    // Overlapping Fauld Waist Lames + Fluted Medial Breastplate Ridge
    for (let fl = 0; fl < 3; fl++) {
      const fauld = new THREE.Mesh(
        new THREE.CylinderGeometry(0.20 + fl * 0.008, 0.208 + fl * 0.008, 0.052, 16),
        fl % 2 === 0 ? paladinDarkPlateMat : paladinSteelMat
      );
      fauld.scale.set(1.16, 1, 0.86);
      fauld.position.y = 0.035 + fl * 0.048;
      torsoPivot.add(fauld);
    }
    const chestRidge = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.32, 4), paladinDarkPlateMat);
    chestRidge.rotation.y = Math.PI / 4;
    chestRidge.rotation.x = Math.PI;
    chestRidge.scale.set(1.04, 0.92, 0.42);
    chestRidge.position.set(0, 0.41, 0.142);
    const chestCenterKeel = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.24, 0.042), paladinBronzeMat);
    chestCenterKeel.position.set(0, 0.28, 0.228);

    // Draped Heavy Shoulder Cowl / Shawl + 2 Circular Gothic Cross Brooches + Twin Crimson Stoles (zero collar-to-stole clipping!)
    const cowlRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.214, 0.048, 8, 20),
      paladinCloakMat
    );
    cowlRing.rotation.x = Math.PI / 2 + 0.10;
    cowlRing.scale.set(1.22, 0.90, 0.88);
    cowlRing.position.set(0, 0.608, -0.015);

    const cowlWrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.225, 0.092, 14, 1, true),
      paladinCloakMat
    );
    cowlWrap.scale.set(1.18, 1, 0.85);
    cowlWrap.position.set(0, 0.568, -0.008);

    [-1, 1].forEach((s) => {
      // Burgundy liturgical chest stole draped cleanly in front of cuirass & clear of cowl collar
      const stole = new THREE.Mesh(
        createPointedBannerGeo(0.076, 0.07, 0.34, 0.06),
        paladinStoleMat
      );
      stole.position.set(s * 0.125, 0.522, 0.264);
      stole.rotation.z = s * -0.09;
      stole.rotation.x = -0.05;
      const stoleCross = new THREE.Mesh(createGothicCrossGeo(0.22), paladinBronzeMat);
      stoleCross.position.set(s * 0.138, 0.30, 0.282);
      stoleCross.rotation.z = s * -0.09;

      // Circular Cloak Brooch on each collarbone
      const broochRing = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 8, 16), paladinBronzeMat);
      broochRing.position.set(s * 0.155, 0.545, 0.272);
      broochRing.rotation.y = s * 0.24;
      const broochInner = new THREE.Mesh(createGothicCrossGeo(0.22), paladinBronzeMat);
      broochInner.position.set(s * 0.155, 0.545, 0.276);
      broochInner.rotation.y = s * 0.24;
      torsoPivot.add(stole, stoleCross, broochRing, broochInner);
    });

    const gorget = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.205, 0.11, 14),
      paladinDarkPlateMat
    );
    gorget.position.y = 0.63;
    const gorgetTrim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.011, 6, 18), paladinBronzeMat);
    gorgetTrim.rotation.x = Math.PI / 2;
    gorgetTrim.position.y = 0.65;

    // Embossed Gothic Cross Relief on Backplate
    const backCross = new THREE.Mesh(createGothicCrossGeo(1.15), paladinDarkPlateMat);
    backCross.position.set(0, 0.38, -0.228);
    backCross.rotation.y = Math.PI;
    torsoPivot.add(chestRidge, chestCenterKeel, cowlRing, cowlWrap, gorget, gorgetTrim, backCross);

    // Multi-Layer Tattered Jagged Gothic Cloak (Charcoal outer + Burgundy crimson inner lining!)
    const capeUpperShape = new THREE.Shape();
    capeUpperShape.moveTo(-0.34, 0);
    capeUpperShape.lineTo(0.34, 0);
    capeUpperShape.lineTo(0.46, -0.58);
    capeUpperShape.lineTo(0.30, -0.50);
    capeUpperShape.lineTo(0.16, -0.64);
    capeUpperShape.lineTo(0.0, -0.53);
    capeUpperShape.lineTo(-0.16, -0.64);
    capeUpperShape.lineTo(-0.30, -0.50);
    capeUpperShape.lineTo(-0.46, -0.58);
    capeUpperShape.closePath();
    const capeUpperGeo = new THREE.ExtrudeGeometry(capeUpperShape, {
      depth: 0.02,
      bevelEnabled: false,
    });
    cape = new THREE.Mesh(capeUpperGeo, paladinCloakMat);
    cape.position.set(0, 0.58, -0.22);
    cape.rotation.x = 0.14;
    cape.castShadow = true;

    const capeLowerShape = new THREE.Shape();
    capeLowerShape.moveTo(-0.44, 0);
    capeLowerShape.lineTo(0.44, 0);
    capeLowerShape.lineTo(0.54, -0.62);
    capeLowerShape.lineTo(0.36, -0.44);
    capeLowerShape.lineTo(0.22, -0.68);
    capeLowerShape.lineTo(0.06, -0.48);
    capeLowerShape.lineTo(-0.08, -0.70);
    capeLowerShape.lineTo(-0.24, -0.46);
    capeLowerShape.lineTo(-0.38, -0.65);
    capeLowerShape.lineTo(-0.54, -0.58);
    capeLowerShape.closePath();
    const capeLowerGeo = new THREE.ExtrudeGeometry(capeLowerShape, {
      depth: 0.016,
      bevelEnabled: false,
    });
    capeLower = new THREE.Mesh(capeLowerGeo, paladinStoleMat);
    capeLower.position.set(0, -0.50, 0.008);
    capeLower.castShadow = true;
    cape.add(capeLower);
    torsoPivot.add(cape);

    // Sculpted Horned Cathedral Knight Helm + Muted Steel-Cyan Slit Visor
    head.position.set(0, 0.67, 0);
    torsoPivot.add(head);

    const helmGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.125, 0.02),
        new THREE.Vector2(0.148, 0.12),
        new THREE.Vector2(0.15, 0.22),
        new THREE.Vector2(0.118, 0.30),
        new THREE.Vector2(0.032, 0.345),
        new THREE.Vector2(0.0, 0.35),
      ],
      16
    );
    const helmDome = new THREE.Mesh(helmGeo, paladinSteelMat);
    helmDome.scale.set(0.95, 1.0, 1.08);
    helmDome.castShadow = true;

    const helmRidge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.11, 0.295), paladinDarkPlateMat);
    helmRidge.position.set(0, 0.308, 0.0);

    // Twin Sweeping Tall Gothic Horns + Riveted Temple Bands (directly from concept art)
    const hornShape = new THREE.Shape();
    hornShape.moveTo(-0.036, 0);
    hornShape.lineTo(0.036, 0);
    hornShape.lineTo(0.026, 0.12);
    hornShape.lineTo(0.005, 0.26);
    hornShape.lineTo(-0.018, 0.23);
    hornShape.lineTo(-0.024, 0.10);
    hornShape.closePath();
    const hornGeo = new THREE.ExtrudeGeometry(hornShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    [-1, 1].forEach((s) => {
      const horn = new THREE.Mesh(hornGeo, paladinSteelMat);
      horn.position.set(s * 0.112, 0.24, 0.02);
      horn.rotation.z = s * -0.22;
      horn.rotation.y = s * 0.28;
      horn.rotation.x = -0.1;
      horn.castShadow = true;

      const cheekFlange = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.09), paladinDarkPlateMat);
      cheekFlange.position.set(s * 0.11, 0.11, 0.095);
      cheekFlange.rotation.y = s * 0.38;
      head.add(horn, cheekFlange);
    });

    // Pointed visor beak in front + medial nasal bridge + riveted brow
    const visorBeak = new THREE.Mesh(new THREE.ConeGeometry(0.126, 0.195, 4), paladinDarkPlateMat);
    visorBeak.rotation.y = Math.PI / 4;
    visorBeak.rotation.x = Math.PI / 2;
    visorBeak.scale.set(0.95, 0.85, 0.94);
    visorBeak.position.set(0, 0.142, 0.108);

    const visorBrow = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.028, 0.065), paladinDarkPlateMat);
    visorBrow.position.set(0, 0.218, 0.148);
    const nasalBridge = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.13, 0.03), paladinSteelMat);
    nasalBridge.position.set(0, 0.155, 0.172);
    head.add(visorBrow, nasalBridge);

    // Muted steel-cyan glowing visor slits (clean, restrained dark-fantasy glow — NO cheap neon bloom)
    const paladinBlueHelmMat = new THREE.MeshStandardMaterial({
      color: 0x9cd8e8,
      emissive: new THREE.Color(isHw ? 0xd96828 : 0x3b9ab8),
      emissiveIntensity: 1.18,
      roughness: 0.24,
    });
    [-1, 1].forEach((s) => {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.011, 0.02), paladinBlueHelmMat);
      slit.position.set(s * 0.042, 0.196, 0.158);
      slit.rotation.z = s * 0.11;
      slit.rotation.y = s * -0.22;
      const browRivet = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), paladinBronzeMat);
      browRivet.position.set(s * 0.068, 0.218, 0.172);
      head.add(slit, browRivet);
    });
    const helmCrestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), paladinBronzeMat);
    helmCrestGem.position.set(0, 0.265, 0.145);
    head.add(helmCrestGem);

    // Vertical dark breather vents on lower visor
    for (let v = -2; v <= 2; v++) {
      const slot = new THREE.Mesh(
        new THREE.BoxGeometry(0.008, 0.056, 0.018),
        new THREE.MeshBasicMaterial({ color: 0x0a0b0d })
      );
      slot.position.set(v * 0.022, 0.106, 0.165 - Math.abs(v) * 0.006);
      head.add(slot);
    }

    head.add(helmDome, helmRidge, visorBeak);

    // Laminated 3-Plate Gothic Pauldrons + Solid Sculpted Chainmail/Plate Upper Arms (zero missing shoulder-elbow gap!)
    const buildPaladinArm = (side: -1 | 1, armPivot: THREE.Group, elbowPivot: THREE.Group) => {
      armPivot.position.set(side * 0.345, 0.545, 0);
      torsoPivot.add(armPivot);

      // Vertical Besagew / Haute-piece neck guard flange
      const hautePiece = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.095, 0.145), paladinSteelMat);
      hautePiece.position.set(side * -0.055, 0.105, 0);
      hautePiece.rotation.z = side * 0.28;

      // 3 Laminated Overlapping Shoulder Lames (curved gothic arches instead of a giant sphere!)
      for (let p = 0; p < 3; p++) {
        const radiusTop = 0.132 + p * 0.012;
        const radiusBot = 0.148 + p * 0.014;
        const lame = new THREE.Mesh(
          new THREE.CylinderGeometry(radiusTop, radiusBot, 0.068, 12, 1, false, 0, Math.PI * 1.4),
          p % 2 === 0 ? paladinSteelMat : paladinDarkPlateMat
        );
        lame.position.set(side * (0.015 + p * 0.012), 0.055 - p * 0.055, 0);
        lame.rotation.y = side === 1 ? -Math.PI * 0.2 : Math.PI * 0.8;
        lame.rotation.z = side * (-0.36 + p * 0.08);
        lame.castShadow = true;

        const lameTrim = new THREE.Mesh(
          new THREE.TorusGeometry(radiusBot * 0.96, 0.008, 6, 14, Math.PI * 1.25),
          paladinBronzeMat
        );
        lameTrim.position.set(side * (0.015 + p * 0.012), 0.032 - p * 0.055, 0);
        lameTrim.rotation.x = Math.PI / 2;
        lameTrim.rotation.z = side === 1 ? -Math.PI * 0.12 : Math.PI * 0.88;
        lameTrim.rotation.y = side * (-0.36 + p * 0.08);
        armPivot.add(lame, lameTrim);
      }
      armPivot.add(hautePiece);

      // Meaty, unmistakable Upper Arm (Shoulder -> Elbow) with Chainmail Under-Sleeve + Sculpted Rerebrace Plate
      const upperSleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.092, 0.08, 0.30, 14),
        paladinChainMat
      );
      upperSleeve.position.y = -0.145;
      upperSleeve.castShadow = true;

      const rerebracePlate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.098, 0.086, 0.19, 12, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
        paladinSteelMat
      );
      rerebracePlate.position.set(side * 0.008, -0.15, 0);
      rerebracePlate.rotation.y = side === 1 ? 0 : Math.PI;
      rerebracePlate.castShadow = true;

      const bicepStrap = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.01, 6, 14), paladinLeatherMat);
      bicepStrap.rotation.x = Math.PI / 2;
      bicepStrap.position.y = -0.16;
      const bicepRivet = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), paladinBronzeMat);
      bicepRivet.position.set(side * 0.088, -0.16, 0.025);

      elbowPivot.position.set(0, -0.285, 0);
      const couter = new THREE.Mesh(new THREE.SphereGeometry(0.086, 12, 10), paladinSteelMat);
      couter.scale.set(0.96, 1.0, 1.15);
      const couterWing = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.09, 0.105), paladinDarkPlateMat);
      couterWing.position.set(side * 0.068, 0, -0.01);
      couterWing.rotation.z = side * -0.35;

      const vambrace = new THREE.Mesh(
        new THREE.CylinderGeometry(0.082, 0.065, 0.25, 12),
        paladinSteelMat
      );
      vambrace.position.y = -0.13;
      vambrace.castShadow = true;
      const wristStrap = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.01, 6, 12), paladinLeatherMat);
      wristStrap.rotation.x = Math.PI / 2;
      wristStrap.position.y = -0.22;
      const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.118, 0.12), paladinDarkPlateMat);
      gauntlet.position.y = -0.27;
      const knuckleBar = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.028, 0.032), paladinBronzeMat);
      knuckleBar.position.set(0, -0.285, 0.05);

      elbowPivot.add(couter, couterWing, vambrace, wristStrap, gauntlet, knuckleBar);
      armPivot.add(upperSleeve, rerebracePlate, bicepStrap, bicepRivet, elbowPivot);
    };

    buildPaladinArm(-1, leftArm, leftElbow);
    buildPaladinArm(1, rightArm, rightElbow);

    weaponPivot.position.set(0, -0.27, 0.05);
    rightElbow.add(weaponPivot);
    shieldPivot.position.set(-0.10, -0.22, 0.12);
    leftElbow.add(shieldPivot);

    // Pierced Cathedral Greatsword (pierced gothic ricasso gallery + swept crossguard + crimson rune fuller)
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.054, 0), paladinDarkPlateMat);
    pommel.position.z = -0.155;
    const pommelShard = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), paladinCrimsonGlowMat);
    pommelShard.position.z = -0.19;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.26, 10), paladinLeatherMat);
    grip.rotation.x = Math.PI / 2;
    weaponPivot.add(pommel, pommelShard, grip);
    for (let gr = 0; gr < 4; gr++) {
      const gripRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 10), paladinBronzeMat);
      gripRing.position.z = -0.09 + gr * 0.06;
      weaponPivot.add(gripRing);
    }

    const guardCore = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.048, 0.058), paladinDarkPlateMat);
    guardCore.position.z = 0.135;
    const runeCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), paladinCrimsonGlowMat);
    runeCore.position.set(0, 0.01, 0.135);
    weaponPivot.add(guardCore, runeCore);
    [-1, 1].forEach((s) => {
      const quillon = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 6), paladinBronzeMat);
      quillon.position.set(s * 0.23, 0, 0.175);
      quillon.rotation.z = s * -1.22;
      quillon.rotation.x = 0.3;
      weaponPivot.add(quillon);
    });

    // Pierced Gothic Ricasso Arch above guard
    [-1, 1].forEach((s) => {
      const ricassoRib = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.026, 0.18), paladinBronzeMat);
      ricassoRib.position.set(s * 0.052, 0, 0.24);
      weaponPivot.add(ricassoRib);
    });
    const ricassoArch = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.009, 6, 12, Math.PI), paladinBronzeMat);
    ricassoArch.rotation.x = Math.PI / 2;
    ricassoArch.position.set(0, 0.014, 0.24);
    weaponPivot.add(ricassoArch);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.048, 0);
    bladeShape.lineTo(0.048, 0);
    bladeShape.lineTo(0.068, 0.18);
    bladeShape.lineTo(0.054, 0.98);
    bladeShape.lineTo(0, 1.26);
    bladeShape.lineTo(-0.054, 0.98);
    bladeShape.lineTo(-0.068, 0.18);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    bladeGeo.rotateX(Math.PI / 2);
    const blade = new THREE.Mesh(bladeGeo, paladinSteelMat);
    blade.position.set(0, 0.008, 0.155);
    blade.castShadow = true;

    const fullerSpine = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.036, 0.98), paladinDarkPlateMat);
    fullerSpine.position.set(0, 0, 0.68);
    paladinSwordRuneMat = paladinCrimsonGlowMat.clone();
    const crimsonRuneVein = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.042, 0.80), paladinSwordRuneMat);
    crimsonRuneVein.position.set(0, 0, 0.68);
    paladinSwordLight = new THREE.PointLight(0xd92638, 0.72, 2.1, 2.0);
    paladinSwordLight.position.set(0, 0.06, 0.65);
    weaponPivot.add(blade, fullerSpine, crimsonRuneVein, paladinSwordLight);

    // 2B-Style Floating Back Mount Ring behind Paladin's cloak + docked Greatsword when weapon is hidden/dissolved
    backMountGroup = new THREE.Group();
    backMountGroup.position.set(0, 0.40, -0.35);
    torsoPivot.add(backMountGroup);

    backMountRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.175, 0.011, 6, 8),
      paladinDarkPlateMat
    );
    const backInnerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.007, 6, 6),
      paladinBronzeMat
    );
    const backCoreRune = new THREE.Mesh(
      new THREE.TorusGeometry(0.085, 0.005, 6, 12),
      paladinSwordRuneMat
    );
    backMountGroup.add(backMountRing, backInnerRing, backCoreRune);

    stowedSwordGroup = new THREE.Group();
    stowedSwordGroup.rotation.set(0.08, 0.0, -0.38);
    stowedSwordGroup.position.set(0.02, -0.04, -0.02);
    const stPommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), paladinDarkPlateMat);
    stPommel.position.y = 0.56;
    const stGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.019, 0.24, 8), paladinLeatherMat);
    stGrip.position.y = 0.42;
    const stGuard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.042, 0.048), paladinDarkPlateMat);
    stGuard.position.y = 0.30;
    const stBlade = new THREE.Mesh(bladeGeo, paladinSteelMat);
    stBlade.rotation.x = Math.PI / 2;
    stBlade.scale.set(0.88, 0.88, 0.88);
    stBlade.position.set(0, 0.28, -0.006);
    const stVein = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.72, 0.036), paladinSwordRuneMat);
    stVein.position.set(0, -0.22, 0);
    stowedSwordGroup.add(stPommel, stGrip, stGuard, stBlade, stVein);
    stowedSwordGroup.visible = false;
    backMountGroup.add(stowedSwordGroup);

    // Towering Cathedral Bastion Shield (lowered cleanly alongside hip/leg to clear pauldron!)
    const shieldAssembly = new THREE.Group();
    shieldAssembly.position.set(0, -0.14, 0);
    shieldPivot.add(shieldAssembly);

    const towerShieldShape = new THREE.Shape();
    towerShieldShape.moveTo(0, 0.60);
    towerShieldShape.lineTo(0.23, 0.48);
    towerShieldShape.lineTo(0.27, 0.32);
    towerShieldShape.lineTo(0.25, -0.34);
    towerShieldShape.lineTo(0, -0.58);
    towerShieldShape.lineTo(-0.25, -0.34);
    towerShieldShape.lineTo(-0.27, 0.32);
    towerShieldShape.lineTo(-0.23, 0.48);
    towerShieldShape.closePath();
    const towerShieldGeo = new THREE.ExtrudeGeometry(towerShieldShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    const shieldBody = new THREE.Mesh(towerShieldGeo, paladinDarkPlateMat);
    shieldBody.castShadow = true;
    shieldAssembly.add(shieldBody);

    // Inner recessed lancet-shaped steel plate (follows towerShieldShape contour with zero box corner poke!)
    const innerPanelGeo = new THREE.ExtrudeGeometry(towerShieldShape, {
      depth: 0.014,
      bevelEnabled: false,
    });
    const shieldFace = new THREE.Mesh(innerPanelGeo, paladinSteelMat);
    shieldFace.scale.set(0.83, 0.85, 1);
    shieldFace.position.set(0, 0.01, 0.034);
    shieldAssembly.add(shieldFace);

    // Forged gothic frame pillars & pointed arch tracery ribs + twin upper rose medallions
    [-1, 1].forEach((s) => {
      const sideRib = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.72, 0.022), paladinBronzeMat);
      sideRib.position.set(s * 0.205, 0.01, 0.044);
      const lancetRib = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.34, 0.022), paladinBronzeMat);
      lancetRib.position.set(s * 0.105, 0.27, 0.046);
      lancetRib.rotation.z = s * 0.24;
      const roseRing = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.011, 6, 14), paladinBronzeMat);
      roseRing.position.set(s * 0.115, 0.34, 0.05);
      const roseCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), paladinSteelMat);
      roseCore.position.set(s * 0.115, 0.34, 0.052);
      shieldAssembly.add(sideRib, lancetRib, roseRing, roseCore);
    });
    for (let rIdx = 0; rIdx < 6; rIdx++) {
      const yPos = -0.30 + rIdx * 0.14;
      [-1, 1].forEach((s) => {
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), paladinBronzeMat);
        stud.position.set(s * 0.23, yPos, 0.05);
        shieldAssembly.add(stud);
      });
    }

    // Prominent Sculpted Central Gothic Cross in weathered pewter-bronze relief
    const centralCross = new THREE.Mesh(createGothicCrossGeo(1.95), paladinBronzeMat);
    centralCross.position.set(0, 0.0, 0.052);
    const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.046, 0), paladinSteelMat);
    shieldBoss.scale.set(1, 1, 0.55);
    shieldBoss.position.set(0, 0.04, 0.072);
    const backStrap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.024), paladinLeatherMat);
    backStrap.position.set(0, 0.12, -0.02);
    const backGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.18, 8), paladinDarkPlateMat);
    backGrip.position.set(0, -0.02, -0.032);
    shieldAssembly.add(centralCross, shieldBoss, backStrap, backGrip);
  } else if (heroId === 'saint') {
    // --------------------------------------------------------------------------
    // SAINT — Stylized Mid-Poly Faithful to Reference Sheet (Clean Silhouette)
    // --------------------------------------------------------------------------
    const pelvisGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -0.05),
        new THREE.Vector2(0.154, -0.02),
        new THREE.Vector2(0.166, 0.035),
        new THREE.Vector2(0.122, 0.115),
        new THREE.Vector2(0.0, 0.125),
      ],
      20
    );
    const pelvis = new THREE.Mesh(pelvisGeo, saintTightsMat);
    pelvis.scale.set(1.08, 1, 0.88);
    body.add(pelvis);

    // Waist Sash & Golden Sun Buckle
    const saintBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.145, 0.052, 18), saintBootMat);
    saintBelt.scale.set(1.12, 1, 0.86);
    saintBelt.position.y = 0.09;
    const beltGoldTrim = new THREE.Mesh(new THREE.TorusGeometry(0.136, 0.008, 6, 20), saintGoldMat);
    beltGoldTrim.rotation.x = Math.PI / 2;
    beltGoldTrim.scale.set(1.12, 0.86, 1);
    beltGoldTrim.position.y = 0.09;
    const saintBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), saintGoldGlowMat);
    saintBuckle.scale.set(1, 1.1, 0.48);
    saintBuckle.position.set(0, 0.09, 0.132);
    body.add(saintBelt, beltGoldTrim, saintBuckle);

    // Front & Back Pointed Ivory Split-Skirt Panels + Side Hip-Pleat Wings
    const buildSaintPanel = (zOffset: number, isBack: boolean) => {
      const g = new THREE.Group();
      const panel = new THREE.Mesh(createPointedBannerGeo(0.205, 0.24, 0.56, 0.14), saintIvoryMat);
      panel.castShadow = true;
      const borderRim = new THREE.Mesh(
        createPointedBannerGeo(0.222, 0.258, 0.572, 0.146),
        saintGoldMat
      );
      borderRim.position.z = -0.005;
      borderRim.scale.z = 0.65;
      const lowerSigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.025, 0), saintGoldGlowMat);
      lowerSigil.scale.set(1, 1.4, 0.4);
      lowerSigil.position.set(0, -0.40, 0.022);
      g.add(borderRim, panel, lowerSigil);
      if (isBack) g.rotation.y = Math.PI;
      g.position.set(0, 0.06, zOffset);
      return g;
    };
    tabardFront.add(buildSaintPanel(0.156, false));
    tabardBack.add(buildSaintPanel(-0.166, true));
    tabardFront.rotation.x = -0.05;
    tabardBack.rotation.x = 0.06;

    // Reference-accurate side hip-pleat coat tails flanking dark tights
    [-1, 1].forEach((side) => {
      const wingPanel = new THREE.Mesh(createPointedBannerGeo(0.13, 0.16, 0.44, 0.10), saintIvoryMat);
      wingPanel.castShadow = true;
      const wingTrim = new THREE.Mesh(createPointedBannerGeo(0.142, 0.174, 0.448, 0.105), saintGoldMat);
      wingTrim.position.z = -0.004;
      wingTrim.scale.z = 0.65;
      const wingGroup = new THREE.Group();
      wingGroup.add(wingTrim, wingPanel);
      wingGroup.position.set(side * 0.178, 0.065, -0.015);
      wingGroup.rotation.y = side * (Math.PI / 2 - 0.18);
      wingGroup.rotation.x = -0.07;
      body.add(wingGroup);
    });

    // Hourglass Tailored Ivory Bodice (strictly ascending Y!) + Warm Golden Aura Light
    const bodiceGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.126, 0.0),
        new THREE.Vector2(0.115, 0.13),
        new THREE.Vector2(0.162, 0.34),
        new THREE.Vector2(0.148, 0.47),
        new THREE.Vector2(0.098, 0.54),
        new THREE.Vector2(0.0, 0.55),
      ],
      20
    );
    const bodice = new THREE.Mesh(bodiceGeo, saintIvoryMat);
    bodice.scale.set(1.12, 1.0, 0.84);
    bodice.castShadow = true;
    torsoPivot.add(bodice);

    // Subtle bust contour sculpted organically into bodice
    [-1, 1].forEach((s) => {
      const bustDome = new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 12), saintIvoryMat);
      bustDome.scale.set(1.02, 0.92, 0.86);
      bustDome.position.set(s * 0.068, 0.365, 0.094);
      torsoPivot.add(bustDome);
    });

    saintAuraLight = new THREE.PointLight(isHw ? 0xff7b29 : 0xffba40, 0.95, 3.4, 1.8);
    saintAuraLight.position.set(0, 0.36, -0.22);
    torsoPivot.add(saintAuraLight);

    // Gold corset seam piping (front & back) + radiant chest brooch
    [-0.048, 0.048].forEach((px) => {
      const seamF = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.44, 0.014), saintGoldMat);
      seamF.position.set(px, 0.25, 0.132);
      seamF.rotation.z = px > 0 ? -0.06 : 0.06;
      const seamB = seamF.clone();
      seamB.position.z = -0.126;
      torsoPivot.add(seamF, seamB);
    });
    const chestBrooch = new THREE.Mesh(new THREE.OctahedronGeometry(0.030, 0), saintGoldGlowMat);
    chestBrooch.scale.set(1, 1.25, 0.55);
    chestBrooch.position.set(0, 0.425, 0.144);
    torsoPivot.add(chestBrooch);

    // High Mandarin Collar + Gold Rim & Clasp
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.074, 0.082, 16), saintIvoryMat);
    collar.position.y = 0.555;
    const collarRim = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.009, 8, 18), saintGoldMat);
    collarRim.rotation.x = Math.PI / 2;
    collarRim.position.y = 0.592;
    const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 10), saintGoldGlowMat);
    clasp.position.set(0, 0.525, 0.108);
    torsoPivot.add(collar, collarRim, clasp);

    // Flared Bell Shoulder Capelet (strictly ascending Y!) + Crisp Gold Rim & Shoulder Pins
    const capeletGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.285, 0.32),
        new THREE.Vector2(0.252, 0.395),
        new THREE.Vector2(0.184, 0.482),
        new THREE.Vector2(0.092, 0.538),
      ],
      22
    );
    const capelet = new THREE.Mesh(capeletGeo, saintIvoryMat);
    capelet.scale.set(1.16, 1.0, 0.88);
    capelet.castShadow = true;
    const capeletRim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.012, 8, 26), saintGoldMat);
    capeletRim.rotation.x = Math.PI / 2;
    capeletRim.scale.set(1.16, 0.88, 1);
    capeletRim.position.y = 0.32;
    torsoPivot.add(capelet, capeletRim);
    [-1, 1].forEach((s) => {
      const shoulderPin = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), saintGoldGlowMat);
      shoulderPin.position.set(s * 0.16, 0.465, 0.135);
      torsoPivot.add(shoulderPin);
    });

    const dummyGeo = new THREE.BoxGeometry(0.01, 0.01, 0.01);
    cape = new THREE.Mesh(dummyGeo, saintIvoryMat);
    cape.visible = false;
    capeLower = new THREE.Mesh(dummyGeo, saintIvoryMat);
    capeLower.visible = false;
    torsoPivot.add(cape);
    cape.add(capeLower);

    // Stylized Head + Dual-Ring Sacred Halo + Sculpted Blonde Hair Crown, Bangs, Side Locks & Articulated Braid
    head.position.set(0, 0.59, 0);
    torsoPivot.add(head);

    saintHaloPivot = new THREE.Group();
    saintHaloPivot.position.set(0, 0.245, -0.14);
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.012, 8, 28), saintGoldGlowMat);
    const haloInner = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.007, 6, 22), saintGoldMat);
    saintHaloPivot.add(haloRing, haloInner);
    for (let h = 0; h < 4; h++) {
      const ha = (h * Math.PI) / 2;
      const spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.023, 0), saintGoldGlowMat);
      spike.position.set(Math.cos(ha) * 0.215, Math.sin(ha) * 0.215, 0);
      saintHaloPivot.add(spike);
    }
    head.add(saintHaloPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.095, 12), saintSkinMat);
    neck.position.y = 0.025;
    head.add(neck);

    const skullGeo = new THREE.SphereGeometry(0.134, 24, 20, -Math.PI / 2);
    const skull = new THREE.Mesh(skullGeo, saintFaceMat);
    skull.scale.set(0.90, 1.04, 0.92);
    skull.position.y = 0.155;
    skull.castShadow = true;
    head.add(skull);

    // Full sculpted blonde hair mass (closed crown sphere + parted curtain bangs + long cheek locks)
    const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.143, 20, 16), saintHairMat);
    hairCrown.scale.set(0.94, 0.96, 0.96);
    hairCrown.position.set(0, 0.178, -0.022);
    hairCrown.castShadow = true;
    head.add(hairCrown);

    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.138, 18, 14), saintHairMat);
    hairBack.scale.set(0.94, 1.08, 0.88);
    hairBack.position.set(0, 0.13, -0.048);
    head.add(hairBack);

    [-1, 1].forEach((s) => {
      // Sculpted parted bangs curving gracefully beside the eyes
      const bangCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.012, 0.285, 0.085),
        new THREE.Vector3(s * 0.072, 0.235, 0.122),
        new THREE.Vector3(s * 0.114, 0.155, 0.092),
      ]);
      const bang = new THREE.Mesh(new THREE.TubeGeometry(bangCurve, 10, 0.026, 8, false), saintHairMat);
      head.add(bang);

      // Cheek-framing hair locks tapering cleanly below the chin
      const lockCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.106, 0.185, 0.055),
        new THREE.Vector3(s * 0.122, 0.075, 0.072),
        new THREE.Vector3(s * 0.094, -0.035, 0.065),
      ]);
      const sideLock = new THREE.Mesh(new THREE.TubeGeometry(lockCurve, 10, 0.022, 8, false), saintHairMat);
      const lockTip = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.065, 7), saintHairMat);
      lockTip.rotation.x = Math.PI;
      lockTip.position.set(s * 0.094, -0.062, 0.065);
      head.add(sideLock, lockTip);
    });

    // Articulated Multi-Link Blonde Braid down the back
    braidPivot = new THREE.Group();
    braidPivot.position.set(0, 0.085, -0.118);
    head.add(braidPivot);

    const makeBraidLink = (yOffset: number, radius: number, xOffset: number) => {
      const link = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), saintHairMat);
      link.scale.set(1.18, 1.38, 0.88);
      link.position.set(xOffset, yOffset, 0);
      return link;
    };
    for (let i = 0; i < 5; i++) {
      braidPivot.add(makeBraidLink(-0.032 - i * 0.040, 0.040 - i * 0.002, (i % 2 === 0 ? -1 : 1) * 0.012));
    }

    braidMid = new THREE.Group();
    braidMid.position.set(0, -0.215, 0);
    braidPivot.add(braidMid);
    for (let i = 0; i < 4; i++) {
      braidMid.add(makeBraidLink(-0.028 - i * 0.038, 0.031 - i * 0.002, (i % 2 === 0 ? 1 : -1) * 0.01));
    }

    braidTip = new THREE.Group();
    braidTip.position.set(0, -0.165, 0);
    braidMid.add(braidTip);
    const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.008, 6, 12), saintGoldMat);
    hairTie.rotation.x = Math.PI / 2;
    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.12, 8), saintHairMat);
    tailTip.rotation.x = Math.PI;
    tailTip.position.y = -0.06;
    braidTip.add(hairTie, tailTip);

    // Slender Articulated Arms in Fitted White Long Sleeves with Gold Filigree Cuffs + Sculpted Hands
    const buildSaintArm = (side: -1 | 1, armPivot: THREE.Group, elbowPivot: THREE.Group) => {
      armPivot.position.set(side * 0.185, 0.435, 0);
      torsoPivot.add(armPivot);

      const shoulderSphere = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), saintIvoryMat);
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.039, 0.21, 14), saintIvoryMat);
      upperArm.position.y = -0.105;
      upperArm.castShadow = true;

      elbowPivot.position.set(0, -0.21, 0);
      const elbowSphere = new THREE.Mesh(new THREE.SphereGeometry(0.039, 12, 10), saintIvoryMat);
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.033, 0.21, 14), saintIvoryMat);
      forearm.position.y = -0.105;
      forearm.castShadow = true;
      const cuffFlare = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.044, 0.032, 14), saintIvoryMat);
      cuffFlare.position.y = -0.198;
      const cuffTrim = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.007, 6, 14), saintGoldGlowMat);
      cuffTrim.rotation.x = Math.PI / 2;
      cuffTrim.position.y = -0.212;

      // Sculpted stylized hand (palm + thumb + fingers)
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.235, 0.005);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.030, 10, 8), saintSkinMat);
      palm.scale.set(0.88, 1.15, 0.66);
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.022, 4, 6), saintSkinMat);
      thumb.position.set(-side * 0.022, -0.01, 0.015);
      thumb.rotation.z = side * 0.48;
      const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.032, 4, 8), saintSkinMat);
      fingers.scale.set(1.2, 1.0, 0.68);
      fingers.position.set(0, -0.034, 0.004);
      handGroup.add(palm, thumb, fingers);

      elbowPivot.add(elbowSphere, forearm, cuffFlare, cuffTrim, handGroup);
      armPivot.add(shoulderSphere, upperArm, elbowPivot);
    };
    buildSaintArm(-1, leftArm, leftElbow);
    buildSaintArm(1, rightArm, rightElbow);

    weaponPivot.position.set(0, -0.25, 0.04);
    rightElbow.add(weaponPivot);
    shieldPivot.position.set(0, -0.22, 0.05);
    leftElbow.add(shieldPivot);

    // Ornate Sculpted Sanctified Crosier Staff
    const staffShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.015, 1.58, 10), saintGoldMat);
    staffShaft.rotation.x = Math.PI / 2;
    staffShaft.position.z = 0.36;
    staffShaft.castShadow = true;
    const staffGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.3, 10), saintBootMat);
    staffGrip.rotation.x = Math.PI / 2;
    staffGrip.position.z = 0.02;
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.032, 0.032), saintGoldMat);
    crossBar.position.z = 1.16;
    const headRing = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.017, 8, 24), saintGoldMat);
    headRing.position.z = 1.16;
    const headGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), saintGoldGlowMat);
    headGem.position.z = 1.16;
    const staffTip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 6), saintGoldMat);
    staffTip.rotation.x = Math.PI / 2;
    staffTip.position.z = 1.32;
    weaponPivot.add(staffShaft, staffGrip, crossBar, headRing, headGem, staffTip);

    // Interactive Floating Hinged Sacred Grimoire beside Saint + Flying Carved Golden Runes!
    grimoireGroup = new THREE.Group();
    const sCoverMat = new THREE.MeshStandardMaterial({
      color: 0x4c1d27,
      map: textures.leatherGrain,
      roughness: 0.56,
      metalness: 0.25,
    });
    const sPageMat = new THREE.MeshStandardMaterial({
      color: 0xf9f1dc,
      emissive: new THREE.Color(0x705018),
      emissiveIntensity: 0.32,
      roughness: 0.8,
    });
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.04, 0.32), saintGoldMat);
    grimoireGroup.add(spine);

    grimoireLeftPivot = new THREE.Group();
    grimoireLeftPivot.position.set(-0.02, 0, 0);
    const lCov = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.018, 0.32), sCoverMat);
    lCov.position.set(-0.10, -0.008, 0);
    const lTrim = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.022, 0.325), saintGoldMat);
    lTrim.position.set(-0.19, -0.008, 0);
    const lPag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.295), sPageMat);
    lPag.position.set(-0.092, 0.006, 0);
    grimoireLeftPivot.add(lCov, lTrim, lPag);

    grimoireRightPivot = new THREE.Group();
    grimoireRightPivot.position.set(0.02, 0, 0);
    const rCov = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.018, 0.32), sCoverMat);
    rCov.position.set(0.10, -0.008, 0);
    const rTrim = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.022, 0.325), saintGoldMat);
    rTrim.position.set(0.19, -0.008, 0);
    const rPag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.295), sPageMat);
    rPag.position.set(0.092, 0.006, 0);
    grimoireRightPivot.add(rCov, rTrim, rPag);

    grimoireGlowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.28),
      new THREE.MeshBasicMaterial({
        color: 0xffd76a,
        map: textures.radialGlow,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    grimoireGlowPlane.rotation.x = -Math.PI / 2;
    grimoireGlowPlane.position.y = 0.035;

    grimoireRunes = [];
    for (let r = 0; r < 8; r++) {
      const runeCard = new THREE.Mesh(
        new THREE.PlaneGeometry(0.095, 0.095),
        new THREE.MeshBasicMaterial({
          color: 0xffe48c,
          map: textures.runeGlyphs[r % textures.runeGlyphs.length],
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      grimoireRunes.push(runeCard);
      grimoireGroup.add(runeCard);
    }
    grimoireGroup.add(grimoireLeftPivot, grimoireRightPivot, grimoireGlowPlane);
    grimoireGroup.position.set(-0.34, 0.26, 0.28);
    grimoireGroup.rotation.set(0.42, 0.35, 0);
    torsoPivot.add(grimoireGroup);
  } else {
    // --------------------------------------------------------------------------
    // ASTROLOGER — Stylized Mid-Poly Astral Witch Matching Cast Cohesion
    // --------------------------------------------------------------------------
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.12, 14), astroClothMat);
    pelvis.scale.set(1.1, 1, 0.86);
    body.add(pelvis);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.178, 0.055, 16), astroTrimMat);
    belt.scale.set(1.1, 1, 0.86);
    belt.position.y = 0.05;
    body.add(belt);

    tabardFront.position.set(0, 0.04, 0.155);
    tabardFront.add(new THREE.Mesh(createPointedBannerGeo(0.17, 0.21, 0.44, 0.11), astroClothMat));
    tabardBack.position.set(0, 0.04, -0.16);
    tabardBack.add(new THREE.Mesh(createPointedBannerGeo(0.20, 0.26, 0.46, 0.11), astroClothMat));

    const bodice = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.125, 0.0),
          new THREE.Vector2(0.122, 0.12),
          new THREE.Vector2(0.165, 0.34),
          new THREE.Vector2(0.155, 0.48),
          new THREE.Vector2(0.105, 0.54),
          new THREE.Vector2(0.0, 0.55),
        ],
        16
      ),
      astroClothMat
    );
    bodice.scale.set(1.1, 1, 0.84);
    bodice.castShadow = true;
    const starGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), glowRuneMat);
    starGem.position.set(0, 0.39, 0.15);
    torsoPivot.add(bodice, starGem);

    const capeGeo = new THREE.BoxGeometry(0.46, 0.44, 0.028);
    capeGeo.translate(0, -0.22, 0);
    cape = new THREE.Mesh(capeGeo, astroClothMat);
    cape.position.set(0, 0.52, -0.155);
    cape.rotation.x = 0.14;
    const capeLowerGeo = new THREE.BoxGeometry(0.52, 0.42, 0.024);
    capeLowerGeo.translate(0, -0.21, 0);
    capeLower = new THREE.Mesh(capeLowerGeo, astroClothMat);
    capeLower.position.set(0, -0.42, 0);
    cape.add(capeLower);
    torsoPivot.add(cape);

    head.position.set(0, 0.58, 0);
    torsoPivot.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.132, 22, 18, -Math.PI / 2), astroFaceMat);
    skull.scale.set(0.91, 1.03, 0.92);
    skull.position.y = 0.15;
    skull.castShadow = true;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.03, 22), astroClothMat);
    brim.position.y = 0.255;
    const brimTrim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.012, 6, 24), astroTrimMat);
    brimTrim.rotation.x = Math.PI / 2;
    brimTrim.position.y = 0.255;
    const hatCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.255, 0),
      new THREE.Vector3(0, 0.46, -0.05),
      new THREE.Vector3(0.05, 0.66, -0.16),
    ]);
    const hatCone = new THREE.Mesh(new THREE.TubeGeometry(hatCurve, 10, 0.125, 12, false), astroClothMat);
    const hatTip = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.28, 12), astroClothMat);
    hatTip.position.set(0.07, 0.69, -0.19);
    hatTip.rotation.x = -0.65;
    hatTip.rotation.z = -0.22;
    const hatStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), glowRuneMat);
    hatStar.position.set(0, 0.30, 0.17);
    const astroHairMat = new THREE.MeshStandardMaterial({ color: 0x26223d, roughness: 0.52 });
    [-1, 1].forEach((s) => {
      const lockCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.095, 0.21, 0.06),
        new THREE.Vector3(s * 0.112, 0.11, 0.075),
        new THREE.Vector3(s * 0.09, 0.01, 0.07),
      ]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(lockCurve, 8, 0.02, 6, false), astroHairMat));
    });
    head.add(skull, brim, brimTrim, hatCone, hatTip, hatStar);

    // Arms + Astrolabe + Grimoire
    const buildAstroArm = (side: -1 | 1, armPivot: THREE.Group, elbowPivot: THREE.Group) => {
      armPivot.position.set(side * 0.19, 0.48, 0);
      torsoPivot.add(armPivot);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.23, 12), astroClothMat);
      upper.position.y = -0.115;
      elbowPivot.position.set(0, -0.23, 0);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.21, 12), astroClothMat);
      fore.position.y = -0.105;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), saintSkinMat);
      hand.position.y = -0.23;
      elbowPivot.add(fore, hand);
      armPivot.add(upper, elbowPivot);
    };
    buildAstroArm(-1, leftArm, leftElbow);
    buildAstroArm(1, rightArm, rightElbow);

    weaponPivot.position.set(0, -0.23, 0.05);
    rightElbow.add(weaponPivot);
    shieldPivot.position.set(-0.02, -0.22, 0.08);
    leftElbow.add(shieldPivot);

    // Astrolabe staff
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), glowRuneMat);
    orb.position.z = 0.22;
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.015, 8, 22), astroTrimMat);
    ring1.position.z = 0.22;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.012, 8, 22), astroTrimMat);
    ring2.position.z = 0.22;
    astrolabeRings = [ring1, ring2];
    weaponPivot.add(orb, ring1, ring2);

    // Hinged Grimoire
    const grimoireGroup = new THREE.Group();
    const coverMat = new THREE.MeshStandardMaterial({ color: 0x222c5e, roughness: 0.48, metalness: 0.35 });
    const pageMat = new THREE.MeshStandardMaterial({ color: 0xf4ebd6, roughness: 0.88 });
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.28), astroTrimMat);
    grimoireGroup.add(spine);

    grimoireLeftPivot = new THREE.Group();
    grimoireLeftPivot.position.set(-0.018, 0, 0);
    const leftCover = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.28), coverMat);
    leftCover.position.set(-0.09, -0.008, 0);
    const leftPages = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.022, 0.26), pageMat);
    leftPages.position.set(-0.085, 0.006, 0);
    grimoireLeftPivot.add(leftCover, leftPages);

    grimoireRightPivot = new THREE.Group();
    grimoireRightPivot.position.set(0.018, 0, 0);
    const rightCover = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.28), coverMat);
    rightCover.position.set(0.09, -0.008, 0);
    const rightPages = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.022, 0.26), pageMat);
    rightPages.position.set(0.085, 0.006, 0);
    grimoireRightPivot.add(rightCover, rightPages);

    grimoireGlowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.24),
      new THREE.MeshBasicMaterial({
        color: accentColor,
        map: textures.radialGlow,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    grimoireGlowPlane.rotation.x = -Math.PI / 2;
    grimoireGlowPlane.position.y = 0.03;

    grimoireRunes = [];
    for (let r = 0; r < 6; r++) {
      const rune = new THREE.Mesh(
        new THREE.PlaneGeometry(0.085, 0.085),
        new THREE.MeshBasicMaterial({
          color: accentColor,
          map: textures.runeGlyphs[r % textures.runeGlyphs.length],
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      grimoireRunes.push(rune);
      grimoireGroup.add(rune);
    }
    grimoireGroup.add(grimoireLeftPivot, grimoireRightPivot, grimoireGlowPlane);
    grimoireGroup.rotation.x = 0.42;
    shieldPivot.add(grimoireGroup);
  }

  // NieR:Automata-style Geometric Dissolve Ring + Feathered Contour Particle Outline (NO toothpick scaling!)
  const nierColor = heroId === 'paladin' ? 0xff4c58 : heroId === 'saint' ? 0xf6cf66 : 0x72beff;
  const weaponDissolveRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.011, 6, 8),
    new THREE.MeshBasicMaterial({
      color: nierColor,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  weaponDissolveRing.position.set(0, -0.25, 0.16);
  weaponDissolveRing.visible = false;
  rightElbow.add(weaponDissolveRing);

  const weaponDissolveMotes: THREE.Mesh[] = [];
  const weaponContourSprites: WeaponContourSprite[] = [];

  const addContourPoint = (
    targetPivot: 'weapon' | 'shield',
    bx: number,
    by: number,
    bz: number,
    idx: number
  ) => {
    const mat = new THREE.SpriteMaterial({
      map: textures.featheredBokeh,
      color: nierColor,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(bx, by, bz);
    sprite.scale.setScalar(0.11);
    sprite.visible = false;
    (targetPivot === 'weapon' ? weaponPivot : shieldPivot).add(sprite);
    weaponContourSprites.push({
      sprite,
      baseX: bx,
      baseY: by,
      baseZ: bz,
      targetPivot,
      driftDirX: bx === 0 ? ((idx % 2 === 0 ? 1 : -1) * 0.08) : Math.sign(bx) * 0.11,
      driftDirY: 0.08 + (idx % 4) * 0.03,
      phase: idx * 0.65,
    });
  };

  if (heroId === 'paladin') {
    // 20 contour particles tracing Greatsword guard, edges, fuller & tip
    const swordPoints: Array<[number, number, number]> = [
      [-0.21, 0, 0.16],
      [0.21, 0, 0.16],
      [-0.07, 0, 0.24],
      [0.07, 0, 0.24],
      [-0.065, 0, 0.42],
      [0.065, 0, 0.42],
      [-0.06, 0, 0.62],
      [0.06, 0, 0.62],
      [-0.056, 0, 0.82],
      [0.056, 0, 0.82],
      [-0.052, 0, 1.02],
      [0.052, 0, 1.02],
      [-0.04, 0, 1.22],
      [0.04, 0, 1.22],
      [0, 0, 1.41],
      [0, 0.025, 0.55],
      [0, 0.025, 0.90],
      [0, 0.025, 1.15],
      [0, 0, -0.14],
      [0, 0, 0.08],
    ];
    swordPoints.forEach((pt, idx) => addContourPoint('weapon', pt[0], pt[1], pt[2], idx));

    // 14 contour particles tracing Tower Shield arch & pointed rim
    const shieldPoints: Array<[number, number, number]> = [
      [0, 0.46, 0.05],
      [-0.22, 0.34, 0.05],
      [0.22, 0.34, 0.05],
      [-0.27, 0.16, 0.05],
      [0.27, 0.16, 0.05],
      [-0.26, -0.08, 0.05],
      [0.26, -0.08, 0.05],
      [-0.24, -0.34, 0.05],
      [0.24, -0.34, 0.05],
      [-0.14, -0.56, 0.05],
      [0.14, -0.56, 0.05],
      [0, -0.71, 0.05],
      [0, -0.12, 0.07],
      [0, 0.18, 0.07],
    ];
    shieldPoints.forEach((pt, idx) => addContourPoint('shield', pt[0], pt[1], pt[2], idx + 20));
  } else {
    // Contour points along Saint Crosier / Astrologer Orb staff
    for (let i = 0; i < 16; i++) {
      const z = -0.15 + (i / 15) * 1.4;
      const spread = i > 11 ? 0.16 : 0.04;
      addContourPoint('weapon', (i % 2 === 0 ? -1 : 1) * spread, 0.02, z, i);
    }
  }

  // Combat-only Aura Ring
  const auraRing = new THREE.Group();
  const auraRadius = heroId === 'saint' ? 2.8 : 1.05;
  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(auraRadius - 0.07, auraRadius, 36),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: heroId === 'saint' ? 0.28 : 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ringMesh.rotation.x = -Math.PI / 2;
  auraRing.add(ringMesh);
  auraRing.visible = false;
  root.add(auraRing);

  // Empty hidden group (octahedral crystal motes removed cleanly per user request)
  const pauseRuneGroup = new THREE.Group();
  const pauseRuneCrystals: THREE.Mesh[] = [];
  pauseRuneGroup.visible = false;
  root.add(pauseRuneGroup);

  return {
    root,
    proceduralGroup,
    glbHero: null,
    body,
    torsoPivot,
    head,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    leftLeg: leftLegs.legPivot,
    rightLeg: rightLegs.legPivot,
    leftKnee: leftLegs.kneePivot,
    rightKnee: rightLegs.kneePivot,
    leftAnkle: leftLegs.anklePivot,
    rightAnkle: rightLegs.anklePivot,
    tabardFront,
    tabardBack,
    cape,
    capeLower,
    braidPivot,
    braidMid,
    braidTip,
    saintHaloPivot,
    saintAuraLight,
    paladinSwordLight,
    paladinSwordRuneMat,
    backMountGroup,
    backMountRing,
    stowedSwordGroup,
    astrolabeRings,
    grimoireGroup,
    grimoireLeftPivot,
    grimoireRightPivot,
    grimoireGlowPlane,
    grimoireRunes,
    grimoireOpenness: 0,
    weaponPivot,
    shieldPivot,
    weaponDissolve: 1,
    weaponDissolveRing,
    weaponDissolveMotes,
    weaponContourSprites,
    auraRing,
    pauseRuneGroup,
    pauseRuneCrystals,
    contactShadow,
    baseHipY,
    attackBlend: 0,
    poseElapsed: 0,
    lastAnimKey: '',
    lastShieldKnockIdx: 0,
    jointStage: {},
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
      color: 0xe6c78c,
      emissive: new THREE.Color(0xc97324),
      emissiveIntensity: 0.85,
      metalness: 0.78,
      roughness: 0.32,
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
  inCombat?: boolean;
  inPause?: boolean;
  onShieldKnock?: () => void;
  heroId: HeroId;
}

function updateGrimoireVisuals(
  rig: HeroRig,
  targetOpen: number,
  snapFast: boolean,
  time: number,
  dt: number
): void {
  const speed = snapFast ? 26 : 6.8;
  rig.grimoireOpenness = THREE.MathUtils.damp(rig.grimoireOpenness, targetOpen, speed, dt);
  const open = rig.grimoireOpenness;

  if (rig.grimoireLeftPivot && rig.grimoireRightPivot) {
    rig.grimoireLeftPivot.rotation.z = THREE.MathUtils.lerp(-1.52, -0.22, open);
    rig.grimoireRightPivot.rotation.z = THREE.MathUtils.lerp(1.52, 0.22, open);
  }
  if (rig.grimoireGroup) {
    rig.grimoireGroup.position.x = THREE.MathUtils.lerp(-0.28, -0.36, open);
    rig.grimoireGroup.position.y = THREE.MathUtils.lerp(0.18, 0.34, open) + Math.sin(time * 2.1) * 0.025 * open;
    rig.grimoireGroup.position.z = THREE.MathUtils.lerp(0.18, 0.34, open);
    rig.grimoireGroup.rotation.y = THREE.MathUtils.lerp(0.05, 0.38, open);
  }
  if (rig.grimoireGlowPlane) {
    (rig.grimoireGlowPlane.material as THREE.MeshBasicMaterial).opacity = open * 0.78;
  }
  if (rig.grimoireRunes) {
    for (let i = 0; i < rig.grimoireRunes.length; i++) {
      const rm = rig.grimoireRunes[i];
      const mat = rm.material as THREE.MeshBasicMaterial;
      mat.opacity = open > 0.14 ? open * 0.92 : 0;
      const prog = (time * 0.68 + i / rig.grimoireRunes.length) % 1;
      const ang = time * 1.95 + (i * Math.PI * 2) / rig.grimoireRunes.length;
      const rad = 0.08 + prog * 0.28;
      rm.position.set(Math.cos(ang) * rad, 0.08 + prog * 0.72 * open, Math.sin(ang) * rad);
      rm.rotation.y = time * 2.4 + i * 0.7;
      rm.rotation.z = Math.sin(time * 1.5 + i) * 0.25;
      rm.scale.setScalar(Math.max(0.01, Math.sin(prog * Math.PI) * open * 1.15));
    }
  }
}

function updateWeaponDissolveVisuals(
  rig: HeroRig,
  wantsWeapon: boolean,
  inShowcase: boolean,
  runeFlare: number,
  time: number,
  dt: number
): void {
  const res = stepNierDissolve(rig.weaponDissolve, wantsWeapon ? 1 : 0, dt);
  rig.weaponDissolve = res.value;

  // Keep true weapon scale intact (NO toothpick shrinking!) — cross-dissolve via NieR contour particle burst
  rig.weaponPivot.scale.setScalar(1);
  rig.shieldPivot.scale.setScalar(1);

  const showHeld = res.value > 0.34;
  for (const ch of rig.weaponPivot.children) {
    const isContour = rig.weaponContourSprites.some((cs) => cs.sprite === ch);
    if (!isContour) ch.visible = showHeld;
  }
  for (const ch of rig.shieldPivot.children) {
    const isContour = rig.weaponContourSprites.some((cs) => cs.sprite === ch);
    if (!isContour) ch.visible = showHeld;
  }
  rig.weaponPivot.visible = showHeld || res.ringActive;
  rig.shieldPivot.visible = showHeld || res.ringActive;

  // 2B-style floating back mount ring hovers subtly behind Paladin's cloak in showcase/pause and docks stowed sword when hidden
  if (rig.backMountGroup) {
    rig.backMountGroup.visible = inShowcase;
    if (inShowcase) {
      rig.backMountGroup.position.y = 0.40 + Math.sin(time * 1.7) * 0.018;
      if (rig.backMountRing) {
        rig.backMountRing.rotation.z = time * 0.32;
      }
      if (rig.stowedSwordGroup) {
        const dockAmount = 1 - res.value;
        rig.stowedSwordGroup.visible = dockAmount > 0.28;
        if (rig.stowedSwordGroup.visible) {
          const s = THREE.MathUtils.clamp((dockAmount - 0.25) / 0.5, 0.72, 1);
          rig.stowedSwordGroup.scale.setScalar(s);
        }
      }
    }
  }

  if (rig.paladinSwordRuneMat) {
    rig.paladinSwordRuneMat.emissiveIntensity = 1.05 + runeFlare * 1.85;
  }
  if (rig.paladinSwordLight) {
    rig.paladinSwordLight.intensity = (0.72 + runeFlare * 1.15) * (showHeld ? 1 : 0);
  }

  rig.weaponDissolveRing.visible = res.ringActive;
  if (res.ringActive) {
    (rig.weaponDissolveRing.material as THREE.MeshBasicMaterial).opacity = res.ringIntensity * 0.7;
    rig.weaponDissolveRing.position.z = THREE.MathUtils.lerp(0.02, 0.95, res.value);
    rig.weaponDissolveRing.rotation.z = time * 4.5;
    rig.weaponDissolveRing.scale.setScalar(0.85 + res.ringIntensity * 0.35);
  }

  // Feathered contour particle outline trailing along sword & shield silhouette as they materialize/dissolve
  const dissolveGlow = res.ringActive ? res.ringIntensity : 0;
  for (let i = 0; i < rig.weaponContourSprites.length; i++) {
    const cs = rig.weaponContourSprites[i];
    cs.sprite.visible = dissolveGlow > 0.02;
    if (cs.sprite.visible) {
      const scatter = (1 - res.value) * 0.95;
      const flutter = Math.sin(time * 4.2 + cs.phase) * 0.024 * scatter;
      cs.sprite.position.set(
        cs.baseX + cs.driftDirX * scatter + flutter,
        cs.baseY + cs.driftDirY * scatter,
        cs.baseZ + Math.cos(time * 3.6 + cs.phase) * 0.02 * scatter
      );
      const sz = 0.08 + dissolveGlow * 0.11;
      cs.sprite.scale.setScalar(sz);
      (cs.sprite.material as THREE.SpriteMaterial).opacity = dissolveGlow * 0.88;
    }
  }
}

function dampTwoStage(
  stageMap: Record<string, number>,
  key: string,
  current: number,
  target: number,
  rate: number,
  dt: number
): number {
  const prevStage = stageMap[key] ?? current;
  const nextStage = THREE.MathUtils.damp(prevStage, target, rate * 1.45, dt);
  stageMap[key] = nextStage;
  return THREE.MathUtils.damp(current, nextStage, rate, dt);
}

export function animateHeroRig(rig: HeroRig, p: HeroAnimParams): void {
  const dt = p.inPause || p.partyState !== undefined ? Math.min(0.16, p.dt ?? 0.016) : Math.min(0.05, p.dt ?? 0.016);
  const emote = p.pauseEmote ?? 'idle';
  const party = p.partyState;
  rig.auraRing.visible = Boolean(p.inCombat);

  // Track elapsed time per pose/state so EVERY animation fades in smoothly from zero jerk!
  const animKey =
    p.ultTimer > 0
      ? `ult_${p.heroId}`
      : party !== undefined
      ? `party_${party}_${p.partyVariant ?? 0}`
      : p.inPause
      ? `pause_${emote}`
      : p.speedRatio >= 0.04
      ? 'combat_run'
      : 'combat_idle';
  if (rig.lastAnimKey !== animKey) {
    rig.lastAnimKey = animKey;
    rig.poseElapsed = 0;
    rig.lastShieldKnockIdx = 0;
  } else {
    rig.poseElapsed += dt;
  }
  const poseEnv = computePoseEnvelope(rig.poseElapsed, 0.9);

  const inShowcase = Boolean(p.inPause) || party !== undefined;
  let wantsWeapon = p.inPause ? heroUsesWeaponInPose(p.heroId, emote) : true;
  let bladeInspectSample: ReturnType<typeof computePaladinBladeInspectCycle> | null = null;
  if (p.inPause && emote === 'paladin_blade_salute') {
    bladeInspectSample = computePaladinBladeInspectCycle(rig.poseElapsed);
    if (bladeInspectSample.sheatheBlend >= 0.45) {
      wantsWeapon = false;
    }
  }
  const runeFlare = bladeInspectSample ? bladeInspectSample.runeFlare * poseEnv : 0;
  updateWeaponDissolveVisuals(rig, wantsWeapon, inShowcase, runeFlare, p.time, dt);

  // Saint glowing halo & warm aura pulse
  if (rig.saintHaloPivot) {
    rig.saintHaloPivot.rotation.z = p.time * 0.45;
    rig.saintHaloPivot.position.y = 0.24 + Math.sin(p.time * 2.1) * 0.014;
  }
  if (rig.saintAuraLight) {
    rig.saintAuraLight.intensity = 0.82 + Math.sin(p.time * 2.6) * 0.16 + (p.ultTimer > 0 ? 1.4 : 0);
  }

  // Crystals & flat disc shadow removed from Astral Space
  rig.pauseRuneGroup.visible = false;
  rig.contactShadow.visible = !inShowcase;

  if (rig.astrolabeRings) {
    rig.astrolabeRings[0].rotation.x = p.time * 1.7;
    rig.astrolabeRings[0].rotation.y = p.time * 1.2;
    rig.astrolabeRings[1].rotation.y = -p.time * 1.9;
    rig.astrolabeRings[1].rotation.z = p.time * 1.0;
  }

  // Grimoire logic: opens smoothly on selection (Saint & Astrologer), snaps shut sharply when deselected!
  const grimoireShouldBeOpen =
    party !== undefined
      ? party === 'in' || party === 'pose'
      : p.heroId === 'saint'
      ? Boolean(p.inCombat) ||
        emote === 'saint_grimoire_study' ||
        emote === 'saint_crosier_blessing' ||
        (p.flourishTimer ?? 0) > 0
      : p.speedRatio > 0.05 || emote === 'astro_tome_float' || emote === 'astro_orb_conjur' || (p.flourishTimer ?? 0) > 0;
  updateGrimoireVisuals(rig, grimoireShouldBeOpen ? 1 : 0, party === 'out', p.time, dt);

  if (rig.glbHero) {
    if (rig.glbHero.mixer && p.dt) {
      rig.glbHero.mixer.update(p.dt);
    }
    for (const cm of rig.glbHero.clothMeshes) {
      cm.rotation.x = Math.sin(p.time * 5.0) * (0.03 + p.speedRatio * 0.07);
    }
    if (rig.auraRing.visible) {
      rig.auraRing.rotation.y = p.time * (p.heroId === 'saint' ? 0.8 : 1.4);
    }
    if (rig.katanaOrbit) rig.katanaOrbit.rotation.y = p.time * 5.8;
    return;
  }

  // Smooth local-phase oscillations (ramped smoothly from 0 via poseEnv so pose transitions NEVER snap!)
  const localT = rig.poseElapsed;
  const breath = Math.sin(localT * 1.55) * poseEnv;
  const idleSway = Math.sin(localT * 0.78) * poseEnv;
  const slowWave = Math.sin(localT * 1.18) * poseEnv;

  let dampRate = 5.4;
  // ZERO vertical magnet bobbing in idle/pause! Pelvis stays anchored unless knees bend cleanly.
  let tHipY = rig.baseHipY;
  let tBodyRotY = 0;
  let tHipZ = idleSway * 0.012;
  let tTorsoX = 0.02 + breath * 0.016;
  let tTorsoY = idleSway * 0.035;
  let tHeadX = -0.02 - breath * 0.012;
  let tHeadY = idleSway * 0.045;

  let tLArmX = -0.06 + slowWave * 0.022;
  let tLArmZ = p.heroId === 'paladin' ? -0.15 : -0.1;
  let tLElbowX = -0.22;

  let tRArmX = -0.08 - slowWave * 0.022;
  let tRArmZ = p.heroId === 'paladin' ? 0.15 : 0.1;
  let tRElbowX = p.heroId === 'paladin' ? -0.26 : -0.24;

  let tLLegX = -0.03;
  let tLLegZ = -0.028;
  let tLKneeX = 0.05;
  let tLAnkleX = -0.02;

  let tRLegX = 0.04;
  let tRLegZ = 0.028;
  let tRKneeX = 0.04;
  let tRAnkleX = -0.04;

  let tWpnX = 0.32;
  let tWpnY = 0;
  let tWpnZ = 0;
  let extraCapeBillow = 0;

  const palUltPhase = p.heroId === 'paladin' ? computePaladinUltPhase(p.ultTimer) : 'none';

  if (palUltPhase !== 'none') {
    dampRate = 13.5;
    if (palUltPhase === 'charge') {
      tHipY = rig.baseHipY - 0.08;
      tTorsoX = 0.42;
      tTorsoY = -0.22;
      tHeadX = -0.28;
      tRArmX = -1.32;
      tRArmZ = 0.12;
      tRElbowX = -0.15;
      tWpnX = 0.08;
      tLArmX = -0.38;
      tLArmZ = -0.22;
      tLElbowX = -0.68;
      const stride = Math.sin(p.time * 16);
      tLLegX = stride * 0.72;
      tRLegX = -stride * 0.72;
      tLKneeX = Math.max(0.12, -stride * 0.85);
      tRKneeX = Math.max(0.12, stride * 0.85);
      extraCapeBillow = 0.55;
    } else {
      tHipY = rig.baseHipY - 0.06;
      tTorsoX = 0.24;
      tTorsoY = 0.48;
      tHeadY = -0.35;
      tLArmX = -1.28;
      tLArmZ = 0.36;
      tLElbowX = -0.42;
      tRArmX = 0.35;
      tRArmZ = 0.28;
      tRElbowX = -0.32;
      tLLegX = -0.24;
      tLKneeX = 0.32;
      tRLegX = 0.22;
      tRKneeX = 0.14;
      extraCapeBillow = 0.42;
    }
  } else if (party !== undefined) {
    dampRate = party === 'out' ? 8.5 : 5.2;
    if (party === 'in' || party === 'pose') {
      const variant = (p.partyVariant ?? 0) % 2;
      if (p.heroId === 'paladin') {
        tHipZ = -0.018 * poseEnv;
        tTorsoY = (variant === 0 ? -0.12 : 0.10) * poseEnv;
        tTorsoX = 0.03 + breath * 0.014;
        tHeadY = -tTorsoY * 0.65;
        tHeadX = -0.02 - breath * 0.01;
        tRArmX = variant === 0 ? -0.14 : -0.10;
        tRArmZ = 0.18;
        tRElbowX = -0.22;
        tLArmX = -0.24;
        tLArmZ = -0.18;
        tLElbowX = -0.42;
        tLLegX = -0.07;
        tLKneeX = 0.10;
        tRLegX = 0.08;
        tRKneeX = 0.05;
        tWpnX = 0.85;
      } else if (p.heroId === 'saint') {
        tHipZ = 0.022 * poseEnv;
        tTorsoY = (variant === 0 ? 0.12 : -0.1) * poseEnv;
        tTorsoX = -0.015;
        tHeadY = -tTorsoY * 0.55 + idleSway * 0.04;
        tHeadX = -0.02;
        tRArmX = -0.22;
        tRArmZ = 0.18;
        tRElbowX = -0.44;
        tLArmX = -0.12;
        tLArmZ = -0.12;
        tLElbowX = -0.32;
        tLLegX = -0.05;
        tLKneeX = 0.08;
        tRLegX = 0.06;
        tRKneeX = 0.04;
        tWpnX = 0.18;
      } else {
        tTorsoY = -0.1 * poseEnv;
        tHeadY = 0.12 * poseEnv;
        tLArmX = -0.52;
        tLArmZ = -0.16;
        tLElbowX = -0.78;
        tRArmX = -0.38;
        tRArmZ = 0.22;
        tRElbowX = -0.54;
      }
      if (party === 'in' && (p.switchTimer ?? 0) > 0) {
        const pulseIn = Math.sin(((p.switchTimer ?? 0) / 0.75) * Math.PI);
        tRArmX -= 0.25 * pulseIn;
        tRElbowX -= 0.2 * pulseIn;
      }
    }
  } else if (p.speedRatio < 0.04 && (p.inPause || emote !== 'idle')) {
    // 6 Distinct Slow, Human-Fluid Story Idle Animations per Character (Zero jerks, zero magnet bob!)
    dampRate = 3.8;
    const wave = Math.sin(localT * 0.95) * 0.055 * poseEnv;

    if (emote === 'paladin_visor_watch') {
      // Slow, deliberate 8.5s horizon watch with subtle weight shift
      tTorsoY = Math.sin(localT * 0.52) * 0.16 * poseEnv;
      tHeadY = Math.sin(localT * 0.52 + 0.3) * 0.26 * poseEnv;
      tHeadX = 0.04 + wave * 0.2;
      tHipZ = Math.sin(localT * 0.52) * 0.015 * poseEnv;
      tLArmX = -0.14;
      tLArmZ = -0.16;
      tLElbowX = -0.38;
      tRArmX = -0.12;
      tRArmZ = 0.16;
      tRElbowX = -0.34;
    } else if (emote === 'paladin_gauntlet_flex') {
      // Slot 3: Shield Knock — Knight raises shield slightly, lifts gauntlet, knocks 3x on Tower Shield!
      const sk = computePaladinShieldKnockCycle(localT);
      if (sk.knockNumber === 0) {
        rig.lastShieldKnockIdx = 0;
      } else if (sk.knockNumber !== rig.lastShieldKnockIdx) {
        rig.lastShieldKnockIdx = sk.knockNumber;
        p.onShieldKnock?.();
      }
      dampRate = sk.knockPulse > 0.05 ? 9.5 : 4.2;
      tTorsoX = 0.03 * poseEnv;
      tTorsoY = -0.16 * sk.shieldBringBlend * poseEnv;
      tHeadX = 0.09 * sk.shieldBringBlend * poseEnv;
      tHeadY = -0.18 * sk.shieldBringBlend * poseEnv;
      tLArmX = THREE.MathUtils.lerp(-0.10, -0.58, sk.shieldBringBlend * poseEnv);
      tLArmZ = THREE.MathUtils.lerp(-0.15, 0.18, sk.shieldBringBlend * poseEnv);
      tLElbowX = THREE.MathUtils.lerp(-0.24, -0.78, sk.shieldBringBlend * poseEnv);
      tRArmX = THREE.MathUtils.lerp(-0.10, -0.72 + sk.knockPulse * 0.18, sk.armRaiseBlend * poseEnv);
      tRArmZ = THREE.MathUtils.lerp(0.15, -0.26 - sk.knockPulse * 0.12, sk.armRaiseBlend * poseEnv);
      tRElbowX = THREE.MathUtils.lerp(-0.26, -1.04 - sk.knockPulse * 0.22, sk.armRaiseBlend * poseEnv);
      tWpnX = 0.85;
    } else if (emote === 'paladin_cape_settle') {
      // Slot 4: Unhurried 6s shoulder pauldron & cloak adjustment
      const settleWave = Math.sin(localT * 0.85) * poseEnv;
      tHipZ = 0.022 * poseEnv;
      tTorsoY = 0.14 * poseEnv;
      tHeadY = -0.16 * poseEnv;
      tLArmX = -0.56 * poseEnv + settleWave * 0.08;
      tLArmZ = -0.22;
      tLElbowX = -0.78 * poseEnv + settleWave * 0.12;
      tRArmX = -0.09;
      tRElbowX = -0.28;
      tRLegX = 0.06;
      tRKneeX = 0.05;
      extraCapeBillow = 0.11 * poseEnv;
    } else if (emote === 'paladin_blade_salute') {
      // Slot 5: Blade Inspection (~9.6s calm story: raise sword before visor -> inspect rune -> lower -> 2B back ring)
      const bi = bladeInspectSample ?? computePaladinBladeInspectCycle(localT);
      dampRate = 4.2;
      tBodyRotY = 0;
      tTorsoY = bi.torsoTwistY * poseEnv;
      tTorsoX = 0.02 + bi.armRaise * 0.04 * poseEnv;
      tHeadX = bi.headInspectPitch * poseEnv;
      tHeadY = bi.headInspectYaw * poseEnv;
      tRArmX = THREE.MathUtils.lerp(-0.10, -0.92, bi.armRaise * poseEnv);
      tRArmZ = THREE.MathUtils.lerp(0.15, -0.16, bi.armRaise * poseEnv);
      tRElbowX = THREE.MathUtils.lerp(-0.26, -0.96, bi.armRaise * poseEnv);
      tWpnX = THREE.MathUtils.lerp(0.45, -0.34, bi.armRaise * poseEnv);
      tWpnY = bi.bladeTilt * poseEnv;
      tWpnZ = bi.bladeTilt * 0.85 * poseEnv;
      tLArmX = -0.14 * poseEnv;
      tLArmZ = -0.18;
      tLElbowX = -0.32;
    } else if (emote === 'paladin_shield_brace') {
      // Grounded knee-bent Tower Shield Brace (pelvis drop matches knee flexion so sabatons stay on floor!)
      const bend = 0.24 * poseEnv;
      tHipY = rig.baseHipY - (1 - Math.cos(bend)) * 0.72;
      tTorsoX = 0.08 * poseEnv + breath * 0.012;
      tTorsoY = 0.24 * poseEnv;
      tHeadY = -0.22 * poseEnv;
      tLArmX = -0.82 * poseEnv;
      tLArmZ = 0.24;
      tLElbowX = -0.66 * poseEnv - 0.12;
      tRArmX = -0.22;
      tRArmZ = 0.24;
      tRElbowX = -0.52;
      tWpnX = 0.55;
      tLLegX = -0.14 * poseEnv;
      tLKneeX = 0.24 * poseEnv;
      tRLegX = 0.16 * poseEnv;
      tRKneeX = 0.14 * poseEnv;
    } else if (emote === 'saint_prayer_clasp') {
      tTorsoX = 0.05 * poseEnv;
      tHeadX = 0.14 * poseEnv + breath * 0.015;
      tLArmX = -0.44 * poseEnv;
      tLArmZ = 0.20;
      tLElbowX = -0.92 * poseEnv;
      tRArmX = -0.44 * poseEnv;
      tRArmZ = -0.20;
      tRElbowX = -0.92 * poseEnv;
    } else if (emote === 'saint_grimoire_study') {
      tTorsoY = 0.18 * poseEnv;
      tHeadY = 0.24 * poseEnv;
      tHeadX = 0.16 * poseEnv + wave * 0.25;
      tLArmX = -0.44 * poseEnv;
      tLArmZ = -0.18;
      tLElbowX = -0.68 * poseEnv;
      tRArmX = -0.46 * poseEnv + wave * 0.3;
      tRArmZ = -0.12;
      tRElbowX = -0.78 * poseEnv;
    } else if (emote === 'saint_capelet_smooth') {
      tHipZ = -0.025 * poseEnv;
      tTorsoY = -0.14 * poseEnv;
      tHeadY = 0.22 * poseEnv;
      tHeadX = -0.04;
      tRArmX = -0.48 * poseEnv + wave * 0.35;
      tRArmZ = 0.16;
      tRElbowX = -0.84 * poseEnv;
      tLArmX = -0.14;
      tLElbowX = -0.34;
    } else if (emote === 'saint_crosier_blessing') {
      tTorsoY = -0.1 * poseEnv;
      tHeadX = -0.1 * poseEnv + breath * 0.015;
      tRArmX = -0.95 * poseEnv + wave * 0.28;
      tRArmZ = 0.2;
      tRElbowX = -0.45 * poseEnv;
      tWpnX = 0.24;
      tLArmX = -0.22;
      tLElbowX = -0.45;
    } else if (emote === 'saint_staff_ward') {
      tHipZ = 0.022 * poseEnv;
      tTorsoY = 0.12 * poseEnv;
      tHeadY = -0.12 * poseEnv;
      tRArmX = -0.34 * poseEnv;
      tRArmZ = 0.26;
      tRElbowX = -0.58 * poseEnv;
      tWpnX = 0.92;
      tLArmX = -0.14;
      tLElbowX = -0.32;
    } else if (emote === 'astro_brim_adjust') {
      tTorsoY = 0.12 * poseEnv;
      tHeadY = -0.16 * poseEnv;
      tHeadX = -0.08 * poseEnv;
      tRArmX = -1.12 * poseEnv;
      tRArmZ = 0.22;
      tRElbowX = -1.18 * poseEnv + wave * 0.25;
      tLArmX = -0.16;
      tLElbowX = -0.38;
    } else if (emote === 'astro_tome_float') {
      tTorsoY = 0.2 * poseEnv;
      tHeadY = 0.26 * poseEnv;
      tHeadX = 0.12 * poseEnv;
      tLArmX = -0.54 * poseEnv;
      tLElbowX = -0.82 * poseEnv;
      tRArmX = -0.42 * poseEnv + wave * 0.4;
      tRElbowX = -0.68 * poseEnv;
    } else if (emote === 'astro_ether_trace') {
      tTorsoX = -0.04;
      tHeadX = -0.06;
      tHeadY = Math.sin(localT * 1.1) * 0.18 * poseEnv;
      tLArmX = -0.68 * poseEnv + wave * 0.5;
      tLArmZ = -0.28;
      tLElbowX = -0.58 * poseEnv;
      tRArmX = -0.68 * poseEnv - wave * 0.5;
      tRArmZ = 0.28;
      tRElbowX = -0.58 * poseEnv;
    } else if (emote === 'astro_orb_conjur') {
      tTorsoY = -0.14 * poseEnv;
      tHeadY = -0.18 * poseEnv;
      tRArmX = -0.64 * poseEnv;
      tRElbowX = -0.78 * poseEnv;
      tWpnY = Math.sin(localT * 1.2) * 0.28 * poseEnv;
      tLArmX = -0.28;
      tLElbowX = -0.52;
    } else if (emote === 'astro_staff_channel') {
      tTorsoX = -0.06;
      tHeadX = -0.12 * poseEnv;
      tRArmX = -1.04 * poseEnv + wave * 0.25;
      tRElbowX = -0.38;
      tWpnX = 0.18;
      tLArmX = -0.48 * poseEnv;
      tLElbowX = -0.72 * poseEnv;
    } else {
      // Base calm unarmed idles (paladin_bastion_idle, saint_serene_vigil, astro_stargaze) — completely grounded!
      tHipZ = idleSway * 0.014;
      tTorsoY = idleSway * 0.042;
      tHeadY = -idleSway * 0.032;
      if (p.heroId === 'astrologer') {
        tHeadX = -0.14 + breath * 0.02;
      } else if (p.heroId === 'saint') {
        tRArmX = -0.12 + slowWave * 0.025;
        tRElbowX = -0.32;
        tLArmX = -0.12 - slowWave * 0.025;
        tLElbowX = -0.32;
      } else {
        tRArmX = -0.09 + slowWave * 0.018;
        tRArmZ = 0.16;
        tRElbowX = -0.28;
        tLArmX = -0.09 - slowWave * 0.018;
        tLArmZ = -0.16;
        tLElbowX = -0.28;
      }
    }
  } else if (p.speedRatio >= 0.04 || (p.dashTimer ?? 0) > 0 || p.attackPulse > 0 || (p.flourishTimer ?? 0) > 0) {
    // Fluid Gameplay Run, Dash & Smooth Damped Slash
    dampRate = 12.5;
    const dashing = (p.dashTimer ?? 0) > 0;
    const walkCycle = p.time * 10.6;
    const s = Math.sin(walkCycle);
    const c = Math.cos(walkCycle);
    const runAmp = p.speedRatio;

    if (dashing) {
      tHipY = rig.baseHipY - 0.06;
      tTorsoX = 0.38;
      tHeadX = -0.24;
      tLLegX = -0.45;
      tLKneeX = 0.65;
      tRLegX = 0.55;
      tRKneeX = 0.38;
      tLArmX = 0.45;
      tLElbowX = -0.55;
      tRArmX = 0.42;
      tRElbowX = -0.48;
      extraCapeBillow = 0.45;
    } else {
      tHipY = rig.baseHipY - Math.abs(c) * 0.03 * runAmp;
      tHipZ = s * 0.032 * runAmp;
      tTorsoX = 0.16 * runAmp + (p.ultTimer > 0 ? 0.16 : 0);
      tTorsoY = -s * 0.12 * runAmp;
      tHeadX = -0.1 * runAmp;
      tHeadY = s * 0.08 * runAmp;

      tLLegX = s * 0.62 * runAmp;
      tRLegX = -s * 0.62 * runAmp;
      tLKneeX = (Math.max(0, -c) * 0.92 + 0.08) * runAmp + 0.04;
      tRKneeX = (Math.max(0, c) * 0.92 + 0.08) * runAmp + 0.04;
      tLAnkleX = -tLKneeX * 0.32;
      tRAnkleX = -tRKneeX * 0.32;

      tLArmX = -s * 0.54 * runAmp - 0.08;
      tLElbowX = -0.35 - Math.max(0, s) * 0.55 * runAmp;
      tRArmX = s * 0.5 * runAmp - 0.12;
      tRElbowX = -0.38 - Math.max(0, -s) * 0.52 * runAmp;
    }

    const targetAttack = p.attackPulse > 0 ? Math.pow(Math.sin(p.attackPulse * Math.PI), 0.85) : 0;
    rig.attackBlend = THREE.MathUtils.damp(rig.attackBlend, targetAttack, 18, dt);
    const flourish = p.flourishTimer && p.flourishTimer > 0 ? Math.sin(p.flourishTimer * Math.PI) : 0;
    const swing = Math.max(rig.attackBlend, flourish);
    if (swing > 0.001) {
      tTorsoY -= swing * 0.36;
      tRArmX -= swing * 1.25;
      tRArmZ += swing * 0.38;
      tRElbowX = THREE.MathUtils.lerp(tRElbowX, -0.32, swing);
      tWpnX = THREE.MathUtils.lerp(tWpnX, -0.25, swing);
    }
  } else {
    rig.attackBlend = THREE.MathUtils.damp(rig.attackBlend, 0, 12, dt);
  }

  // Two-stage critically damped S-curve joint interpolation (zero frame-1 snap, graceful human motion!)
  const js = rig.jointStage;
  rig.body.position.y = dampTwoStage(js, 'hipY', rig.body.position.y, tHipY, dampRate, dt);
  rig.body.rotation.y = dampTwoStage(js, 'bodyY', rig.body.rotation.y, tBodyRotY, dampRate, dt);
  rig.body.rotation.z = dampTwoStage(js, 'hipZ', rig.body.rotation.z, tHipZ, dampRate, dt);
  rig.torsoPivot.rotation.x = dampTwoStage(js, 'torsoX', rig.torsoPivot.rotation.x, tTorsoX, dampRate, dt);
  rig.torsoPivot.rotation.y = dampTwoStage(js, 'torsoY', rig.torsoPivot.rotation.y, tTorsoY, dampRate, dt);
  rig.head.rotation.x = dampTwoStage(js, 'headX', rig.head.rotation.x, tHeadX, dampRate, dt);
  rig.head.rotation.y = dampTwoStage(js, 'headY', rig.head.rotation.y, tHeadY, dampRate, dt);

  rig.leftArm.rotation.x = dampTwoStage(js, 'lArmX', rig.leftArm.rotation.x, tLArmX, dampRate, dt);
  rig.leftArm.rotation.z = dampTwoStage(js, 'lArmZ', rig.leftArm.rotation.z, tLArmZ, dampRate, dt);
  rig.leftElbow.rotation.x = dampTwoStage(js, 'lElbX', rig.leftElbow.rotation.x, tLElbowX, dampRate, dt);

  rig.rightArm.rotation.x = dampTwoStage(js, 'rArmX', rig.rightArm.rotation.x, tRArmX, dampRate, dt);
  rig.rightArm.rotation.z = dampTwoStage(js, 'rArmZ', rig.rightArm.rotation.z, tRArmZ, dampRate, dt);
  rig.rightElbow.rotation.x = dampTwoStage(js, 'rElbX', rig.rightElbow.rotation.x, tRElbowX, dampRate, dt);

  rig.leftLeg.rotation.x = dampTwoStage(js, 'lLegX', rig.leftLeg.rotation.x, tLLegX, dampRate, dt);
  rig.leftLeg.rotation.z = dampTwoStage(js, 'lLegZ', rig.leftLeg.rotation.z, tLLegZ, dampRate, dt);
  rig.leftKnee.rotation.x = dampTwoStage(js, 'lKneeX', rig.leftKnee.rotation.x, tLKneeX, dampRate, dt);
  rig.leftAnkle.rotation.x = dampTwoStage(js, 'lAnkX', rig.leftAnkle.rotation.x, tLAnkleX, dampRate, dt);

  rig.rightLeg.rotation.x = dampTwoStage(js, 'rLegX', rig.rightLeg.rotation.x, tRLegX, dampRate, dt);
  rig.rightLeg.rotation.z = dampTwoStage(js, 'rLegZ', rig.rightLeg.rotation.z, tRLegZ, dampRate, dt);
  rig.rightKnee.rotation.x = dampTwoStage(js, 'rKneeX', rig.rightKnee.rotation.x, tRKneeX, dampRate, dt);
  rig.rightAnkle.rotation.x = dampTwoStage(js, 'rAnkX', rig.rightAnkle.rotation.x, tRAnkleX, dampRate, dt);

  rig.weaponPivot.rotation.x = dampTwoStage(js, 'wpnX', rig.weaponPivot.rotation.x, tWpnX, dampRate, dt);
  rig.weaponPivot.rotation.y = dampTwoStage(js, 'wpnY', rig.weaponPivot.rotation.y, tWpnY, dampRate, dt);
  rig.weaponPivot.rotation.z = dampTwoStage(js, 'wpnZ', rig.weaponPivot.rotation.z, tWpnZ, dampRate, dt);

  const maxForwardLeg = Math.max(0, -rig.leftLeg.rotation.x, -rig.rightLeg.rotation.x);
  const maxBackLeg = Math.max(0, rig.leftLeg.rotation.x, rig.rightLeg.rotation.x);
  const breeze = Math.sin(p.time * 2.2) * (0.02 + p.speedRatio * 0.055) * (p.inPause ? poseEnv : 1);
  const tTabardF = -0.05 - maxForwardLeg * 0.85 - p.speedRatio * 0.08 + breeze * 0.5 - extraCapeBillow * 0.18;
  const tTabardB = 0.06 + maxBackLeg * 0.85 + p.speedRatio * 0.16 - breeze * 0.6 + extraCapeBillow * 0.45;
  rig.tabardFront.rotation.x = THREE.MathUtils.damp(rig.tabardFront.rotation.x, tTabardF, 8.5, dt);
  rig.tabardBack.rotation.x = THREE.MathUtils.damp(rig.tabardBack.rotation.x, tTabardB, 8.5, dt);

  if (rig.cape.visible) {
    const tCapeX = 0.12 + p.speedRatio * 0.42 + extraCapeBillow + ((p.dashTimer ?? 0) > 0 ? 0.5 : 0) + breeze;
    rig.cape.rotation.x = THREE.MathUtils.damp(rig.cape.rotation.x, tCapeX, 7.2, dt);
    rig.capeLower.rotation.x = THREE.MathUtils.damp(
      rig.capeLower.rotation.x,
      p.speedRatio * 0.25 + extraCapeBillow * 0.45 + Math.sin(p.time * 4.2 - 0.8) * (0.035 + p.speedRatio * 0.12 + extraCapeBillow * 0.18),
      7.2,
      dt
    );
  }

  if (rig.braidPivot) {
    const speedLift = p.speedRatio * 0.34;
    const wave0 = Math.sin(p.time * 2.5) * (0.03 + p.speedRatio * 0.06);
    const wave1 = Math.sin(p.time * 2.5 - 0.85) * (0.04 + p.speedRatio * 0.09);
    const wave2 = Math.sin(p.time * 2.5 - 1.7) * (0.05 + p.speedRatio * 0.11);
    rig.braidPivot.rotation.x = THREE.MathUtils.damp(rig.braidPivot.rotation.x, 0.12 + speedLift + wave0, 9, dt);
    rig.braidPivot.rotation.z = THREE.MathUtils.damp(rig.braidPivot.rotation.z, -tTorsoY * 0.5 + idleSway * 0.04, 8, dt);
    if (rig.braidMid) {
      rig.braidMid.rotation.x = THREE.MathUtils.damp(rig.braidMid.rotation.x, 0.06 + speedLift * 0.5 + wave1, 9, dt);
    }
    if (rig.braidTip) {
      rig.braidTip.rotation.x = THREE.MathUtils.damp(rig.braidTip.rotation.x, 0.05 + wave2, 9, dt);
    }
  }

  if (rig.auraRing.visible) {
    rig.auraRing.rotation.y = p.time * (p.heroId === 'saint' ? 0.8 : 1.4);
  }
  if (rig.katanaOrbit) {
    rig.katanaOrbit.rotation.y = p.time * 5.8;
  }
}
