import * as THREE from 'three';
import type { HeroId, PartyAnimState, PauseEmoteKind, SkinMode, UniversalWeaponId, ZoneDefinition } from '../core/types';
import type { ProceduralTexturePack } from './Materials';
import type { LoadedGlbHero } from './AssetModelLoader';
import {
  computeAstroTomeCycle,
  computePaladinBladeInspectCycle,
  computePaladinShieldKnockCycle,
  computePaladinUltPhase,
  computePoseEnvelope,
  computeSaintBenedictionCycle,
  computeSaintCrosierCycle,
  computeSaintPrayerCycle,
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
  saintPrayerCircle?: THREE.Mesh;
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
  grimoireRunes?: THREE.Sprite[];
  grimoireOpenness: number;
  weaponPivot: THREE.Group;
  signatureWeaponGroup: THREE.Group;
  universalWeaponMeshes: Partial<Record<UniversalWeaponId, THREE.Group>>;
  equippedUniversalWeapon: UniversalWeaponId | null;
  shieldPivot: THREE.Group;
  weaponDissolve: number;
  weaponDissolveRing: THREE.Mesh;
  weaponDissolveMotes: THREE.Mesh[];
  weaponContourSprites: WeaponContourSprite[];
  auraRing: THREE.Group;
  ultOrbitalSpheres: THREE.Group;
  debuffRing: THREE.Mesh;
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
  floorGlowMesh: THREE.Mesh;
  auraSprites: THREE.Sprite[];
  starPoints: THREE.Points;
  starMat: THREE.ShaderMaterial;
  moteSeeds: Array<{
    angle: number;
    radius: number;
    depthZ: number;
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
  if (heroId === 'paladin') return isHw ? 0xe04856 : 0xe83b4c;
  if (heroId === 'saint') return isHw ? 0xebba4c : 0xf4c44e;
  return isHw ? 0x5da9ff : 0x4ba3ff;
}

function weldSeamNormals(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  if (!pos || !norm) return geo;

  const accum = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
    const prev = accum.get(k);
    if (prev) {
      prev[0] += norm.getX(i);
      prev[1] += norm.getY(i);
      prev[2] += norm.getZ(i);
    } else {
      accum.set(k, [norm.getX(i), norm.getY(i), norm.getZ(i)]);
    }
  }
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
    const sum = accum.get(k);
    if (sum) {
      const len = Math.hypot(sum[0], sum[1], sum[2]) || 1;
      norm.setXYZ(i, sum[0] / len, sum[1] / len, sum[2] / len);
    }
  }
  norm.needsUpdate = true;
  return geo;
}

function applySmoothWrapMaterial<T extends THREE.MeshStandardMaterial>(mat: T, wrap = 0.58): T {
  const wrapStr = wrap.toFixed(2);
  const invDenom = (1 + wrap).toFixed(2);
  mat.customProgramCacheKey = () => `hero-wrap-v2-${wrapStr}`;
  mat.onBeforeCompile = (shader) => {
    const patchedLights = THREE.ShaderChunk.lights_physical_pars_fragment
      .replace(
        'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\tvec3 irradiance = dotNL * directLight.color;',
        `float _rawNL = dot( geometryNormal, directLight.direction );
\tfloat dotNL = saturate( _rawNL );
\tvec3 irradiance = dotNL * directLight.color;
\tfloat _wrapNL = clamp( ( _rawNL + ${wrapStr} ) / ${invDenom}, 0.0, 1.0 );
\t_wrapNL = _wrapNL * _wrapNL * ( 3.0 - 2.0 * _wrapNL );
\tvec3 _wrapIrradiance = _wrapNL * directLight.color;`
      )
      .replace(
        'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
        'reflectedLight.directDiffuse += _wrapIrradiance * BRDF_Lambert( material.diffuseColor );'
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_physical_pars_fragment>',
      patchedLights
    );
  };
  return mat;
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
  // Subtle hero underglow + crisp tiny rising pinpoint star motes (no large blurry bokeh quads!)
  const root = new THREE.Group();
  const accentColor = new THREE.Color(0xe03848);

  const underLight = new THREE.PointLight(accentColor.getHex(), 0.72, 9.5, 1.0);
  underLight.position.set(0, 0.35, 0.88);
  root.add(underLight);

  const auraSprites: THREE.Sprite[] = [];
  const baseAuraMat = new THREE.MeshBasicMaterial({
    map: textures.radialGlow,
    color: accentColor,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const baseAura = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), baseAuraMat);
  baseAura.rotation.x = -Math.PI / 2;
  baseAura.position.set(0, 0.018, 0.05);

  const bodyAuraMat = new THREE.SpriteMaterial({
    map: textures.radialGlow,
    color: accentColor,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bodyAura = new THREE.Sprite(bodyAuraMat);
  bodyAura.position.set(0, 1.1, -1.8);
  bodyAura.scale.set(10.5, 8.5, 1);

  const coreWhiteAuraMat = new THREE.SpriteMaterial({
    map: textures.radialGlow,
    color: 0xffffff,
    transparent: true,
    opacity: 0.10,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreWhiteAura = new THREE.Sprite(coreWhiteAuraMat);
  coreWhiteAura.position.set(0, 1.0, -0.65);
  coreWhiteAura.scale.set(4.5, 4.0, 1);

  root.add(baseAura, bodyAura, coreWhiteAura);
  auraSprites.push(bodyAura, coreWhiteAura);

  // Crisp tiny star pinpoint particles rising through near, mid & far depths
  const moteCount = 140;
  const moteSeeds = Array.from({ length: moteCount }, (_, i) => {
    const core = i < 50;
    const mid = i >= 50 && i < 100;
    return {
      angle: i * 2.39996 + Math.random() * 0.45,
      radius: core ? 0.45 + Math.random() * 1.45 : mid ? 1.55 + Math.random() * 3.1 : 4.2 + Math.random() * 6.5,
      depthZ: core ? (Math.random() - 0.5) * 1.6 : mid ? -2.8 + Math.random() * 4.5 : -9.0 + Math.random() * 10.5,
      speed: core ? 0.18 + Math.random() * 0.20 : 0.11 + Math.random() * 0.16,
      phase: Math.random(),
      scale: core ? 3.2 + Math.random() * 2.4 : mid ? 2.4 + Math.random() * 2.0 : 1.8 + Math.random() * 1.8,
      core,
      swayFreq: 0.55 + Math.random() * 0.85,
    };
  });

  const positions = new Float32Array(moteCount * 3);
  const sizes = new Float32Array(moteCount);
  const alphas = new Float32Array(moteCount);
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  starGeo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: accentColor.clone() },
      uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      varying float vAlpha;
      uniform float uPixelRatio;
      void main() {
        vAlpha = aAlpha;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (5.0 / max(1.0, -mvPos.z)), 1.5, 6.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        float core = exp(-d2 * 22.0);
        vec3 col = mix(uColor, vec3(1.0), 0.45 * core);
        gl_FragColor = vec4(col, core * vAlpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  root.add(starPoints);

  return {
    root,
    underLight,
    floorGlowMesh: baseAura,
    auraSprites,
    starPoints,
    starMat,
    moteSeeds,
    flareTimer: 0,
    accentColor,
  };
}

export function setAstralGlowTheme(
  glow: AstralGroundGlow,
  heroId: HeroId,
  _isHw: boolean,
  triggerFlare = true
): void {
  const hex =
    heroId === 'paladin'
      ? 0xe83b4c
      : heroId === 'saint'
      ? 0xf4c44e
      : 0x4ba3ff;
  glow.accentColor.setHex(hex);
  glow.underLight.color.setHex(hex);
  (glow.floorGlowMesh.material as THREE.MeshBasicMaterial).color.setHex(hex);
  if (glow.auraSprites[0]) {
    (glow.auraSprites[0].material as THREE.SpriteMaterial).color.setHex(hex);
  }
  glow.starMat.uniforms.uColor.value.setHex(hex);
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
  glow.underLight.intensity = 0.72 * pulse + flare * 0.35;

  if (glow.floorGlowMesh) {
    const fg = glow.floorGlowMesh;
    const s = 1 + Math.sin(time * 1.2) * 0.04 + flare * 0.1;
    fg.scale.set(s, s, 1);
    (fg.material as THREE.MeshBasicMaterial).opacity = 0.40 * pulse;
  }
  if (glow.auraSprites[0]) {
    const s1 = glow.auraSprites[0];
    s1.scale.set(10.5 + Math.cos(time * 0.9) * 0.35, 8.5 + Math.sin(time * 1.0) * 0.3, 1);
    (s1.material as THREE.SpriteMaterial).opacity = 0.24 * pulse;
  }
  if (glow.auraSprites[1]) {
    const s2 = glow.auraSprites[1];
    (s2.material as THREE.SpriteMaterial).opacity = 0.10 * pulse;
  }

  const posAttr = glow.starPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
  const sizeAttr = glow.starPoints.geometry.getAttribute('aSize') as THREE.BufferAttribute;
  const alphaAttr = glow.starPoints.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;

  for (let i = 0; i < glow.moteSeeds.length; i++) {
    const s = glow.moteSeeds[i];
    const progress = (s.phase + time * s.speed * 0.18) % 1;
    const sway = Math.sin(time * s.swayFreq + i * 1.7) * (s.core ? 0.14 : 0.28);
    const ang = s.angle + time * 0.045;
    const rad = s.radius * (s.core ? 0.94 + progress * 0.16 : 1 - progress * 0.05);
    const y = 0.28 + progress * (s.core ? 3.2 : 4.8);
    const alphaEnv = Math.sin(progress * Math.PI);
    posAttr.setXYZ(i, Math.cos(ang) * rad + sway, y, Math.sin(ang) * rad * 0.72 + s.depthZ);
    sizeAttr.setX(i, s.scale * (0.8 + alphaEnv * 0.45) * (1 + flare * 0.2));
    alphaAttr.setX(i, alphaEnv * (s.core ? 0.9 : 0.65));
  }
  posAttr.needsUpdate = true;
  sizeAttr.needsUpdate = true;
  alphaAttr.needsUpdate = true;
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

  // Palette & calibrated low-gloss forged dark-fantasy PBR materials (with smooth wrap lighting)
  const paladinSteelMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: isHw ? 0x7c463b : 0xffffff,
    map: textures.paladinArmor,
    roughness: 0.44,
    metalness: 0.68,
  }), 0.56);
  const paladinDarkPlateMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: isHw ? 0x3b1b18 : 0x2a2d35,
    roughness: 0.52,
    metalness: 0.62,
  }), 0.56);
  // Contrasting steel-chainmail sleeve material so upper arms NEVER merge visually into chest darkness
  const paladinChainMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: 0x525968,
    map: textures.paladinArmor,
    roughness: 0.56,
    metalness: 0.60,
  }), 0.56);
  const paladinCloakMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: isHw ? 0x261214 : 0x1e191c,
    roughness: 0.88,
    metalness: 0.04,
    side: THREE.DoubleSide,
  }), 0.62);
  const paladinStoleMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: 0x561b23,
    roughness: 0.84,
    metalness: 0.05,
    side: THREE.DoubleSide,
  }), 0.62);
  const paladinLeatherMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: 0x452b1f,
    map: textures.leatherGrain,
    roughness: 0.8,
    metalness: 0.06,
  }), 0.58);
  const paladinBronzeMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: 0x826f55,
    roughness: 0.44,
    metalness: 0.68,
  }), 0.56);
  const paladinCrimsonGlowMat = new THREE.MeshStandardMaterial({
    color: 0x8a1622,
    emissive: new THREE.Color(0xc92232),
    emissiveIntensity: 1.05,
    roughness: 0.28,
  });
  const paladinTabardMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: isHw ? 0x995544 : 0xffffff,
    map: textures.paladinTabard,
    roughness: 0.86,
    metalness: 0.04,
    side: THREE.DoubleSide,
  }), 0.62);

  const saintIvoryMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: isHw ? 0x45224c : 0xe3dac9,
    map: textures.saintCloth,
    roughness: 0.78,
    metalness: 0.03,
    side: THREE.DoubleSide,
  }), 0.66);
  const saintGoldMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: isHw ? 0xff8f44 : 0xd4aa5a,
    roughness: 0.28,
    metalness: 0.80,
    side: THREE.DoubleSide,
  }), 0.58);
  const saintGoldGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffebb8,
    emissive: new THREE.Color(isHw ? 0xff8c3a : 0xffbe3b),
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.35,
  });
  const saintTightsMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: 0x242329,
    roughness: 0.68,
    metalness: 0.04,
  }), 0.6);
  const saintBootMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: isHw ? 0x241426 : 0x16161b,
    roughness: 0.68,
    metalness: 0.04,
  }), 0.56);
  const saintHairMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: 0xe6d29f,
    roughness: 0.54,
    metalness: 0.04,
    side: THREE.DoubleSide,
  }), 0.64);
  const saintSkinMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: 0xe2bfa8,
    roughness: 0.7,
    metalness: 0.0,
  }), 0.68);
  const saintFaceMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: 0xe4cfc2,
    map: textures.saintFace,
    roughness: 0.76,
    metalness: 0.0,
  }), 0.72);

  const astroClothMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: isHw ? 0x2e1744 : 0x1c2a54,
    roughness: 0.74,
    metalness: 0.08,
    side: THREE.DoubleSide,
  }), 0.6);
  const astroFaceMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: 0xe6d3c8,
    map: textures.astroFace,
    roughness: 0.76,
    metalness: 0.0,
  }), 0.72);
  const astroTrimMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
    color: isHw ? 0xe06aff : 0x7cb6ff,
    roughness: 0.28,
    metalness: 0.78,
    emissive: new THREE.Color(accentColor),
    emissiveIntensity: 0.28,
  }), 0.58);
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
      const thighGeo = weldSeamNormals(new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.40),
          new THREE.Vector2(0.095, -0.38),
          new THREE.Vector2(0.118, -0.18),
          new THREE.Vector2(0.125, 0.0),
          new THREE.Vector2(0.0, 0.02),
        ],
        14
      ));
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
      const shinGeo = weldSeamNormals(new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.39),
          new THREE.Vector2(0.072, -0.36),
          new THREE.Vector2(0.096, -0.14),
          new THREE.Vector2(0.092, -0.02),
          new THREE.Vector2(0.0, 0.0),
        ],
        12
      ));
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

      // Sleek sculpted dark thigh tights (high radial res + welded seam normals for silky rotation)
      const thighGeo = weldSeamNormals(new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.39),
          new THREE.Vector2(0.064, -0.37),
          new THREE.Vector2(0.082, -0.22),
          new THREE.Vector2(0.095, -0.07),
          new THREE.Vector2(0.096, 0.0),
          new THREE.Vector2(0.0, 0.03),
        ],
        32
      ));
      const thigh = new THREE.Mesh(thighGeo, saintTightsMat);
      thigh.scale.set(0.96, 1, 1.04);
      thigh.castShadow = true;

      // Smooth rounded knee joint
      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.063, 18, 14), saintTightsMat);
      kneeCap.scale.set(0.95, 1.02, 1.0);
      kneePivot.add(kneeCap);

      // Upper shin (tight) + sleek matte black knee-high heeled boot shaft (32 radial segments)
      const upperShin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.062, 0.063, 0.10, 24),
        saintTightsMat
      );
      upperShin.position.y = -0.042;
      const bootShaftGeo = weldSeamNormals(new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.385),
          new THREE.Vector2(0.046, -0.378),
          new THREE.Vector2(0.045, -0.33),
          new THREE.Vector2(0.060, -0.20),
          new THREE.Vector2(0.065, -0.105),
          new THREE.Vector2(0.064, -0.072),
          new THREE.Vector2(0.0, -0.072),
        ],
        32
      ));
      const bootShaft = new THREE.Mesh(bootShaftGeo, saintBootMat);
      bootShaft.castShadow = true;
      kneePivot.add(upperShin, bootShaft);

      // Sleek matte charcoal-black heeled boot foot
      const footVamp = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.044, 0.145, 20), saintBootMat);
      footVamp.rotation.x = Math.PI / 2;
      footVamp.scale.set(0.98, 1.0, 0.66);
      footVamp.position.set(0, -0.054, 0.052);
      const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.040, 16, 12), saintBootMat);
      bootToe.scale.set(0.92, 0.62, 1.48);
      bootToe.position.set(0, -0.060, 0.128);
      const blockHeel = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.056, 0.046), saintBootMat);
      blockHeel.position.set(0, -0.052, -0.030);
      anklePivot.add(footVamp, bootToe, blockHeel);

      legPivot.add(thigh, kneePivot);
      kneePivot.add(anklePivot);
    } else {
      // Astrologer articulated legs — smooth 32-segment lathe geometry to eliminate rotation bands
      kneePivot.position.set(0, -0.37, 0);
      anklePivot.position.set(0, -0.37, 0);
      const sheerTightMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
        color: isHw ? 0x261638 : 0x16172a,
        roughness: 0.62,
        metalness: 0.06,
      }), 0.65);
      const astroBootMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
        color: isHw ? 0x1e102b : 0x121221,
        roughness: 0.64,
        metalness: 0.06,
      }), 0.62);
      const thighGeo = weldSeamNormals(new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.37),
          new THREE.Vector2(0.061, -0.35),
          new THREE.Vector2(0.079, -0.20),
          new THREE.Vector2(0.091, -0.05),
          new THREE.Vector2(0.092, 0.0),
          new THREE.Vector2(0.0, 0.025),
        ],
        32
      ));
      const thigh = new THREE.Mesh(thighGeo, sheerTightMat);
      thigh.scale.set(0.96, 1, 1.03);
      thigh.castShadow = true;

      // Thigh-high boot cuff & gold diamond clasp near top of thigh
      const bootCuff = new THREE.Mesh(new THREE.TorusGeometry(0.080, 0.0085, 10, 28), astroTrimMat);
      bootCuff.rotation.x = Math.PI / 2;
      bootCuff.position.y = -0.26;
      const bootCuffGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.015, 0), glowRuneMat);
      bootCuffGem.position.set(0, -0.26, 0.084);

      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.061, 18, 14), astroBootMat);
      const shinGeo = weldSeamNormals(new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.375),
          new THREE.Vector2(0.044, -0.36),
          new THREE.Vector2(0.058, -0.18),
          new THREE.Vector2(0.062, -0.02),
          new THREE.Vector2(0.0, 0.0),
        ],
        32
      ));
      const shin = new THREE.Mesh(shinGeo, astroBootMat);
      shin.castShadow = true;

      const footVamp = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.041, 0.14, 20), astroBootMat);
      footVamp.rotation.x = Math.PI / 2;
      footVamp.scale.set(0.96, 1.0, 0.65);
      footVamp.position.set(0, -0.052, 0.05);
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.037, 14, 12), astroBootMat);
      toe.scale.set(0.9, 0.6, 1.42);
      toe.position.set(0, -0.058, 0.122);
      const heel = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.058, 0.042), astroBootMat);
      heel.position.set(0, -0.05, -0.032);
      kneePivot.add(kneeCap, shin, anklePivot);
      anklePivot.add(footVamp, toe, heel);
      legPivot.add(thigh, bootCuff, bootCuffGem, kneePivot);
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
  let saintPrayerCircle: THREE.Mesh | undefined;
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
  let grimoireRunes: THREE.Sprite[] | undefined;

  const head = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftElbow = new THREE.Group();
  const rightElbow = new THREE.Group();
  const weaponPivot = new THREE.Group();
  const signatureWeaponGroup = new THREE.Group();
  weaponPivot.add(signatureWeaponGroup);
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
    const cuirassGeo = weldSeamNormals(new THREE.LatheGeometry(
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
    ));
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

    const helmGeo = weldSeamNormals(new THREE.LatheGeometry(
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
    ));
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
    signatureWeaponGroup.add(pommel, pommelShard, grip);
    for (let gr = 0; gr < 4; gr++) {
      const gripRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 10), paladinBronzeMat);
      gripRing.position.z = -0.09 + gr * 0.06;
      signatureWeaponGroup.add(gripRing);
    }

    const guardCore = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.048, 0.058), paladinDarkPlateMat);
    guardCore.position.z = 0.135;
    const runeCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), paladinCrimsonGlowMat);
    runeCore.position.set(0, 0.01, 0.135);
    signatureWeaponGroup.add(guardCore, runeCore);
    [-1, 1].forEach((s) => {
      const quillon = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 6), paladinBronzeMat);
      quillon.position.set(s * 0.23, 0, 0.175);
      quillon.rotation.z = s * -1.22;
      quillon.rotation.x = 0.3;
      signatureWeaponGroup.add(quillon);
    });

    // Pierced Gothic Ricasso Arch above guard
    [-1, 1].forEach((s) => {
      const ricassoRib = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.026, 0.18), paladinBronzeMat);
      ricassoRib.position.set(s * 0.052, 0, 0.24);
      signatureWeaponGroup.add(ricassoRib);
    });
    const ricassoArch = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.009, 6, 12, Math.PI), paladinBronzeMat);
    ricassoArch.rotation.x = Math.PI / 2;
    ricassoArch.position.set(0, 0.014, 0.24);
    signatureWeaponGroup.add(ricassoArch);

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
    signatureWeaponGroup.add(blade, fullerSpine, crimsonRuneVein, paladinSwordLight);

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
    // SAINT — Stylized Smooth-Mesh Faithful Silhouette (Zero Clipping / Smooth Shading)
    // --------------------------------------------------------------------------
    const pelvisGeo = weldSeamNormals(new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -0.05),
        new THREE.Vector2(0.158, -0.018),
        new THREE.Vector2(0.168, 0.035),
        new THREE.Vector2(0.128, 0.105),
        new THREE.Vector2(0.0, 0.12),
      ],
      32
    ));
    const pelvis = new THREE.Mesh(pelvisGeo, saintTightsMat);
    pelvis.scale.set(1.12, 1, 0.88);
    body.add(pelvis);

    // Tailored Gold Waist Piping
    const beltGoldTrim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.007, 10, 32), saintGoldMat);
    beltGoldTrim.rotation.x = Math.PI / 2;
    beltGoldTrim.scale.set(1.12, 0.86, 1);
    beltGoldTrim.position.y = 0.095;
    const saintBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), saintGoldMat);
    saintBuckle.scale.set(1, 1.15, 0.45);
    saintBuckle.position.set(0, 0.095, 0.118);
    body.add(beltGoldTrim, saintBuckle);

    // Front & Back Pointed Ivory Split-Coat Panels (clear of pelvis/thighs with clean depth separation)
    const buildSaintPanel = (zOffset: number, isBack: boolean) => {
      const g = new THREE.Group();
      const panel = new THREE.Mesh(createPointedBannerGeo(0.18, 0.215, 0.57, 0.14), saintIvoryMat);
      panel.castShadow = true;
      const borderRim = new THREE.Mesh(
        createPointedBannerGeo(0.194, 0.23, 0.582, 0.146),
        saintGoldMat
      );
      borderRim.position.z = -0.005;
      borderRim.scale.z = 0.65;
      g.add(borderRim, panel);
      if (isBack) g.rotation.y = Math.PI;
      g.position.set(0, 0.088, zOffset);
      return g;
    };
    tabardFront.add(buildSaintPanel(0.142, false));
    tabardBack.add(buildSaintPanel(-0.145, true));
    tabardFront.rotation.x = -0.06;
    tabardBack.rotation.x = 0.06;

    // Hourglass Tailored Ivory Bodice (32 segments + welded normals for smooth rotation lighting)
    const bodiceGeo = weldSeamNormals(new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.126, 0.0),
        new THREE.Vector2(0.115, 0.13),
        new THREE.Vector2(0.162, 0.34),
        new THREE.Vector2(0.148, 0.47),
        new THREE.Vector2(0.098, 0.54),
        new THREE.Vector2(0.0, 0.55),
      ],
      32
    ));
    const bodice = new THREE.Mesh(bodiceGeo, saintIvoryMat);
    bodice.scale.set(1.12, 1.0, 0.84);
    bodice.castShadow = true;
    torsoPivot.add(bodice);

    // Subtle bust contour sculpted organically into bodice
    [-1, 1].forEach((s) => {
      const bustDome = new THREE.Mesh(new THREE.SphereGeometry(0.078, 18, 14), saintIvoryMat);
      bustDome.scale.set(1.02, 0.92, 0.84);
      bustDome.position.set(s * 0.068, 0.365, 0.090);
      torsoPivot.add(bustDome);
    });

    saintAuraLight = new THREE.PointLight(isHw ? 0xff7b29 : 0xffba40, 0.42, 3.8, 1.2);
    saintAuraLight.position.set(0, 0.55, -0.45);
    torsoPivot.add(saintAuraLight);

    // Flush curved gold corset princess seams nestled against bodice surface (zero mid-air floating strips!)
    [-1, 1].forEach((s) => {
      const dartCurveF = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.044, 0.02, 0.104),
        new THREE.Vector3(s * 0.046, 0.15, 0.098),
        new THREE.Vector3(s * 0.056, 0.34, 0.136),
        new THREE.Vector3(s * 0.048, 0.47, 0.122),
      ]);
      const seamF = new THREE.Mesh(new THREE.TubeGeometry(dartCurveF, 12, 0.006, 6, false), saintGoldMat);
      const dartCurveB = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.044, 0.02, -0.102),
        new THREE.Vector3(s * 0.046, 0.15, -0.096),
        new THREE.Vector3(s * 0.056, 0.34, -0.132),
        new THREE.Vector3(s * 0.048, 0.47, -0.118),
      ]);
      const seamB = new THREE.Mesh(new THREE.TubeGeometry(dartCurveB, 12, 0.006, 6, false), saintGoldMat);
      torsoPivot.add(seamF, seamB);
    });
    const chestBrooch = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), saintGoldGlowMat);
    chestBrooch.scale.set(1, 1.25, 0.55);
    chestBrooch.position.set(0, 0.425, 0.136);
    torsoPivot.add(chestBrooch);

    // High Mandarin Collar + Gold Rim & Clasp
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.074, 0.082, 24), saintIvoryMat);
    collar.position.y = 0.555;
    const collarRim = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.009, 10, 26), saintGoldMat);
    collarRim.rotation.x = Math.PI / 2;
    collarRim.position.y = 0.592;
    const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.020, 12, 10), saintGoldGlowMat);
    clasp.position.set(0, 0.525, 0.106);
    torsoPivot.add(collar, collarRim, clasp);

    // Soft Draped Shoulder Capelet (32 segments + welded normals!) + Crisp Gold Rim & Shoulder Pins
    const capeletGeo = weldSeamNormals(new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.226, 0.335),
        new THREE.Vector2(0.206, 0.405),
        new THREE.Vector2(0.158, 0.478),
        new THREE.Vector2(0.088, 0.535),
      ],
      32
    ));
    const capelet = new THREE.Mesh(capeletGeo, saintIvoryMat);
    capelet.scale.set(1.12, 1.0, 0.84);
    capelet.castShadow = true;
    const capeletRim = new THREE.Mesh(new THREE.TorusGeometry(0.226, 0.010, 10, 32), saintGoldMat);
    capeletRim.rotation.x = Math.PI / 2;
    capeletRim.scale.set(1.12, 0.84, 1);
    capeletRim.position.y = 0.335;
    torsoPivot.add(capelet, capeletRim);
    [-1, 1].forEach((s) => {
      const shoulderPin = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), saintGoldGlowMat);
      shoulderPin.position.set(s * 0.145, 0.465, 0.145);
      torsoPivot.add(shoulderPin);
    });

    const emptyCapeGeo = new THREE.BufferGeometry();
    cape = new THREE.Mesh(emptyCapeGeo, saintIvoryMat);
    cape.visible = false;
    capeLower = new THREE.Mesh(emptyCapeGeo, saintIvoryMat);
    capeLower.visible = false;
    torsoPivot.add(cape);
    cape.add(capeLower);

    // Stylized Head + Sleek Dual-Ring Sacred Halo
    head.position.set(0, 0.59, 0);
    torsoPivot.add(head);

    saintHaloPivot = new THREE.Group();
    saintHaloPivot.position.set(0, 0.245, -0.14);
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.010, 10, 36), saintGoldGlowMat);
    const haloInner = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.006, 8, 32), saintGoldMat);
    saintHaloPivot.add(haloRing, haloInner);
    saintHaloPivot.visible = false;
    head.add(saintHaloPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.095, 18), saintSkinMat);
    neck.position.y = 0.025;
    head.add(neck);

    const skullGeo = weldSeamNormals(new THREE.SphereGeometry(0.134, 32, 26, -Math.PI / 2));
    const skull = new THREE.Mesh(skullGeo, saintFaceMat);
    skull.scale.set(0.90, 1.04, 0.92);
    skull.position.y = 0.155;
    skull.castShadow = true;
    head.add(skull);

    // Delicate 3D sculpted nose bridge & tip
    const saintNose = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.026, 8), saintSkinMat);
    saintNose.rotation.x = Math.PI * 0.42;
    saintNose.position.set(0, 0.136, 0.120);
    head.add(saintNose);

    // Smooth blonde hair crown (shifted cleanly upward/back so it never intersects cheeks!)
    const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.138, 28, 22), saintHairMat);
    hairCrown.scale.set(0.94, 0.94, 0.94);
    hairCrown.position.set(0, 0.184, -0.024);
    hairCrown.castShadow = true;
    head.add(hairCrown);

    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.134, 24, 18), saintHairMat);
    hairBack.scale.set(0.93, 1.04, 0.86);
    hairBack.position.set(0, 0.136, -0.050);
    head.add(hairBack);

    [-1, 1].forEach((s) => {
      const bangCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.012, 0.285, 0.088),
        new THREE.Vector3(s * 0.072, 0.235, 0.124),
        new THREE.Vector3(s * 0.114, 0.155, 0.095),
      ]);
      const bang = new THREE.Mesh(new THREE.TubeGeometry(bangCurve, 12, 0.025, 10, false), saintHairMat);
      head.add(bang);

      const lockCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.108, 0.185, 0.058),
        new THREE.Vector3(s * 0.124, 0.075, 0.074),
        new THREE.Vector3(s * 0.096, -0.035, 0.066),
      ]);
      const sideLock = new THREE.Mesh(new THREE.TubeGeometry(lockCurve, 12, 0.021, 10, false), saintHairMat);
      const lockTip = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.065, 10), saintHairMat);
      lockTip.rotation.x = Math.PI;
      lockTip.position.set(s * 0.096, -0.062, 0.066);
      head.add(sideLock, lockTip);
    });

    // Articulated Cohesive V-Chevron Plaited Blonde Braid down her back (clears capelet cleanly)
    braidPivot = new THREE.Group();
    braidPivot.position.set(0, 0.095, -0.134);
    head.add(braidPivot);

    const addChevronPlait = (parent: THREE.Group, yOffset: number, radius: number, spreadX: number) => {
      [-1, 1].forEach((side) => {
        const strand = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), saintHairMat);
        strand.scale.set(0.86, 1.52, 0.78);
        strand.position.set(side * spreadX, yOffset, 0);
        strand.rotation.z = side * -0.44;
        parent.add(strand);
      });
    };
    for (let i = 0; i < 6; i++) {
      const r = 0.036 - i * 0.0018;
      addChevronPlait(braidPivot, -0.022 - i * 0.032, r, 0.016 - i * 0.0008);
    }

    braidMid = new THREE.Group();
    braidMid.position.set(0, -0.205, 0);
    braidPivot.add(braidMid);
    for (let i = 0; i < 5; i++) {
      const r = 0.026 - i * 0.0018;
      addChevronPlait(braidMid, -0.020 - i * 0.028, r, 0.012 - i * 0.0008);
    }

    braidTip = new THREE.Group();
    braidTip.position.set(0, -0.15, 0);
    braidMid.add(braidTip);
    const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.006, 6, 14), saintGoldMat);
    hairTie.rotation.x = Math.PI / 2;
    const tipGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -0.13),
        new THREE.Vector2(0.014, -0.095),
        new THREE.Vector2(0.027, -0.045),
        new THREE.Vector2(0.018, -0.005),
        new THREE.Vector2(0.0, 0.0),
      ],
      12
    );
    const tailTip = new THREE.Mesh(tipGeo, saintHairMat);
    tailTip.scale.set(1.05, 1.0, 0.75);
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

    // Ornate Sanctified Crosier Magic Staff — gripped around middle / slightly above center (NOT sword-bottom grip!)
    // Total length ~1.88m: bottom ferrule at z = -0.90, hand grip at z = 0.0 (~52% up), finial at z = +0.98
    const staffShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.015, 1.72, 10), saintGoldMat);
    staffShaft.rotation.x = Math.PI / 2;
    staffShaft.position.z = -0.04;
    staffShaft.castShadow = true;
    const staffGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.28, 10), saintBootMat);
    staffGrip.rotation.x = Math.PI / 2;
    staffGrip.position.z = 0.0;
    const gripCollarTop = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 6, 12), saintGoldMat);
    gripCollarTop.position.z = 0.15;
    const gripCollarBot = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 6, 12), saintGoldMat);
    gripCollarBot.position.z = -0.15;
    const bottomFerrule = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.12, 8), saintGoldMat);
    bottomFerrule.rotation.x = -Math.PI / 2;
    bottomFerrule.position.z = -0.94;
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.032, 0.032), saintGoldMat);
    crossBar.position.z = 0.84;
    const headRing = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.017, 8, 24), saintGoldMat);
    headRing.position.z = 0.84;
    const headGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), saintGoldGlowMat);
    headGem.position.z = 0.84;
    const staffTip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 6), saintGoldMat);
    staffTip.rotation.x = Math.PI / 2;
    staffTip.position.z = 1.00;
    signatureWeaponGroup.add(
      staffShaft,
      staffGrip,
      gripCollarTop,
      gripCollarBot,
      bottomFerrule,
      crossBar,
      headRing,
      headGem,
      staffTip
    );

    // Golden Sacred Floor Circle revealed beneath Saint ONLY during Prayer Clasp (NO grimoire, NO floating runes!)
    saintPrayerCircle = new THREE.Mesh(
      new THREE.PlaneGeometry(3.5, 3.5),
      new THREE.MeshBasicMaterial({
        map: textures.saintUltCircle,
        color: 0xfff4c2,
        transparent: true,
        opacity: 0,
        blending: THREE.NormalBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const outerContrastRing = new THREE.Mesh(
      new THREE.RingGeometry(1.48, 1.60, 48),
      new THREE.MeshBasicMaterial({
        color: 0x704a0e,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    saintPrayerCircle.add(outerContrastRing);
    saintPrayerCircle.rotation.x = -Math.PI / 2;
    saintPrayerCircle.position.set(0, 0.04, 0.08);
    saintPrayerCircle.visible = false;
    root.add(saintPrayerCircle);
  } else {
    // --------------------------------------------------------------------------
    // ASTROLOGER — Smooth Mona-Inspired Star-Witch (Zero Hip/Thigh Clipping)
    // --------------------------------------------------------------------------
    const astroGoldMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
      color: 0xd9ad56,
      roughness: 0.28,
      metalness: 0.78,
    }), 0.58);
    const astroPlumMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
      color: isHw ? 0x5c1842 : 0x3b1b47,
      roughness: 0.76,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }), 0.64);
    const astroHairMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({
      color: 0x20193a,
      roughness: 0.56,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }), 0.66);

    const pelvis = new THREE.Mesh(
      weldSeamNormals(new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.055),
          new THREE.Vector2(0.168, -0.02),
          new THREE.Vector2(0.172, 0.028),
          new THREE.Vector2(0.122, 0.085),
          new THREE.Vector2(0.0, 0.10),
        ],
        32
      )),
      astroClothMat
    );
    pelvis.scale.set(1.16, 1, 0.88);
    body.add(pelvis);

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.136, 0.011, 10, 32), astroGoldMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.12, 0.86, 1);
    belt.position.y = 0.060;
    const beltStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), glowRuneMat);
    beltStar.position.set(0, 0.060, 0.132);
    body.add(belt, beltStar);

    // Scalloped starry hip sashes / coattails cleanly clearing thigh bounds
    tabardFront.position.set(0, 0.05, 0.152);
    const fSash = new THREE.Mesh(createPointedBannerGeo(0.13, 0.16, 0.34, 0.11), astroPlumMat);
    fSash.castShadow = true;
    tabardFront.add(fSash);
    tabardFront.rotation.x = -0.06;

    tabardBack.position.set(0, 0.052, -0.156);
    [-1, 1].forEach((s) => {
      const tail = new THREE.Mesh(createPointedBannerGeo(0.11, 0.15, 0.56, 0.14), astroClothMat);
      tail.position.set(s * 0.095, 0, 0);
      tail.rotation.y = Math.PI;
      tail.rotation.z = s * 0.14;
      tail.castShadow = true;
      const tailTrim = new THREE.Mesh(createPointedBannerGeo(0.122, 0.162, 0.57, 0.145), astroGoldMat);
      tailTrim.position.set(s * 0.095, 0, -0.006);
      tailTrim.rotation.y = Math.PI;
      tailTrim.rotation.z = s * 0.14;
      tailTrim.scale.z = 0.55;
      tabardBack.add(tailTrim, tail);
    });
    tabardBack.rotation.x = 0.08;

    // Hourglass starry corset bodice + bust contour + flush curved gold seam trim
    const bodice = new THREE.Mesh(
      weldSeamNormals(new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.118, 0.0),
          new THREE.Vector2(0.106, 0.12),
          new THREE.Vector2(0.156, 0.34),
          new THREE.Vector2(0.144, 0.47),
          new THREE.Vector2(0.095, 0.54),
          new THREE.Vector2(0.0, 0.55),
        ],
        32
      )),
      astroClothMat
    );
    bodice.scale.set(1.08, 1, 0.84);
    bodice.castShadow = true;
    torsoPivot.add(bodice);

    [-1, 1].forEach((s) => {
      const bustDome = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 14), astroPlumMat);
      bustDome.scale.set(1.0, 0.9, 0.82);
      bustDome.position.set(s * 0.062, 0.36, 0.086);
      const seamCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.044, 0.02, 0.096),
        new THREE.Vector3(s * 0.046, 0.14, 0.092),
        new THREE.Vector3(s * 0.054, 0.34, 0.130),
        new THREE.Vector3(s * 0.046, 0.47, 0.118),
      ]);
      const seam = new THREE.Mesh(new THREE.TubeGeometry(seamCurve, 12, 0.0055, 6, false), astroGoldMat);
      torsoPivot.add(bustDome, seam);
    });

    const starGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.034, 0), glowRuneMat);
    starGem.position.set(0, 0.43, 0.136);
    const starSetting = new THREE.Mesh(new THREE.TorusGeometry(0.040, 0.007, 8, 22), astroGoldMat);
    starSetting.position.set(0, 0.43, 0.131);
    torsoPivot.add(starGem, starSetting);

    // Short scalloped astral shoulder capelets + curved pointed swallowtail cape
    const capGeo = weldSeamNormals(new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.208, 0.365),
        new THREE.Vector2(0.192, 0.425),
        new THREE.Vector2(0.148, 0.485),
        new THREE.Vector2(0.085, 0.535),
      ],
      32
    ));
    const astroCapelet = new THREE.Mesh(capGeo, astroPlumMat);
    astroCapelet.scale.set(1.1, 1, 0.84);
    const astroCapeRim = new THREE.Mesh(new THREE.TorusGeometry(0.208, 0.009, 8, 32), astroGoldMat);
    astroCapeRim.rotation.x = Math.PI / 2;
    astroCapeRim.scale.set(1.1, 0.84, 1);
    astroCapeRim.position.y = 0.365;
    torsoPivot.add(astroCapelet, astroCapeRim);

    const capeGeo = createPointedBannerGeo(0.26, 0.36, 0.44, 0.10);
    cape = new THREE.Mesh(capeGeo, astroClothMat);
    cape.position.set(0, 0.50, -0.165);
    cape.rotation.x = 0.18;
    const capeLowerGeo = createPointedBannerGeo(0.32, 0.42, 0.38, 0.14);
    capeLower = new THREE.Mesh(capeLowerGeo, astroPlumMat);
    capeLower.position.set(0, -0.42, -0.004);
    cape.add(capeLower);
    torsoPivot.add(cape);

    head.position.set(0, 0.58, 0);
    torsoPivot.add(head);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.09, 18), saintSkinMat);
    neck.position.y = 0.025;
    head.add(neck);

    const skull = new THREE.Mesh(weldSeamNormals(new THREE.SphereGeometry(0.132, 32, 26, -Math.PI / 2)), astroFaceMat);
    skull.scale.set(0.90, 1.04, 0.92);
    skull.position.y = 0.155;
    skull.castShadow = true;
    head.add(skull);

    // Delicate 3D sculpted nose bridge & tip
    const astroNose = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.026, 8), saintSkinMat);
    astroNose.rotation.x = Math.PI * 0.42;
    astroNose.position.set(0, 0.136, 0.118);
    head.add(astroNose);

    // Rich dark indigo hair crown + twin Mona-style braided side pigtails + bangs
    const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.136, 26, 20), astroHairMat);
    hairCrown.scale.set(0.94, 0.94, 0.94);
    hairCrown.position.set(0, 0.180, -0.024);
    head.add(hairCrown);

    [-1, 1].forEach((s) => {
      const bangCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.01, 0.278, 0.088),
        new THREE.Vector3(s * 0.068, 0.228, 0.122),
        new THREE.Vector3(s * 0.112, 0.148, 0.09),
      ]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(bangCurve, 10, 0.024, 8, false), astroHairMat));

      const lockCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.105, 0.19, 0.05),
        new THREE.Vector3(s * 0.122, 0.075, 0.065),
        new THREE.Vector3(s * 0.095, -0.04, 0.058),
      ]);
      head.add(new THREE.Mesh(new THREE.TubeGeometry(lockCurve, 10, 0.022, 8, false), astroHairMat));

      // Mona's iconic twin long low indigo pigtails with gold rings!
      const pigtailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.12, 0.13, -0.09),
        new THREE.Vector3(s * 0.19, -0.08, -0.14),
        new THREE.Vector3(s * 0.21, -0.36, -0.17),
        new THREE.Vector3(s * 0.17, -0.56, -0.14),
      ]);
      const pigtail = new THREE.Mesh(new THREE.TubeGeometry(pigtailCurve, 14, 0.032, 8, false), astroHairMat);
      pigtail.castShadow = true;
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.008, 6, 12), astroGoldMat);
      tie.position.set(s * 0.125, 0.12, -0.095);
      tie.rotation.y = s * 0.4;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 8), astroHairMat);
      tip.rotation.x = Math.PI;
      tip.position.set(s * 0.17, -0.61, -0.14);
      head.add(pigtail, tie, tip);
    });

    // Ornate Wide-Brimmed Star-Witch Hat with Gold Astrolabe Crest & Hanging Star Tassel
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.40, 0.028, 26), astroClothMat);
    brim.position.y = 0.255;
    brim.rotation.x = -0.08;
    const brimTrim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.012, 8, 28), astroGoldMat);
    brimTrim.rotation.x = Math.PI / 2 - 0.08;
    brimTrim.position.y = 0.255;
    const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.014, 8, 22), astroGoldMat);
    hatBand.rotation.x = Math.PI / 2 - 0.08;
    hatBand.position.y = 0.278;

    const hatCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.26, 0),
      new THREE.Vector3(-0.02, 0.46, -0.06),
      new THREE.Vector3(0.06, 0.64, -0.19),
    ]);
    const hatCone = new THREE.Mesh(new THREE.TubeGeometry(hatCurve, 12, 0.125, 14, false), astroClothMat);
    const hatTip = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.28, 14), astroClothMat);
    hatTip.position.set(0.08, 0.67, -0.22);
    hatTip.rotation.x = -0.72;
    hatTip.rotation.z = -0.22;
    const tipPendant = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), astroGoldMat);
    tipPendant.position.set(0.12, 0.72, -0.32);

    const hatStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), glowRuneMat);
    hatStar.position.set(0, 0.315, 0.165);
    const hatCrestRing = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.008, 6, 18), astroGoldMat);
    hatCrestRing.position.set(0, 0.315, 0.16);
    head.add(brim, brimTrim, hatBand, hatCone, hatTip, tipPendant, hatStar, hatCrestRing);

    // Graceful Articulated Sleeves + Astrolabe Star-Staff + Selective Blue-Rune Grimoire
    const buildAstroArm = (side: -1 | 1, armPivot: THREE.Group, elbowPivot: THREE.Group) => {
      armPivot.position.set(side * 0.18, 0.45, 0);
      torsoPivot.add(armPivot);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.04, 0.22, 12), astroClothMat);
      upper.position.y = -0.11;
      elbowPivot.position.set(0, -0.22, 0);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.20, 12), astroPlumMat);
      fore.position.y = -0.10;
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.008, 6, 14), astroGoldMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.20;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), saintSkinMat);
      hand.position.y = -0.225;
      elbowPivot.add(fore, cuff, hand);
      armPivot.add(upper, elbowPivot);
    };
    buildAstroArm(-1, leftArm, leftElbow);
    buildAstroArm(1, rightArm, rightElbow);

    weaponPivot.position.set(0, -0.23, 0.05);
    rightElbow.add(weaponPivot);
    shieldPivot.position.set(-0.02, -0.22, 0.08);
    leftElbow.add(shieldPivot);

    // Mona-style Astral Star-Staff (held at mid-upper shaft, crowned by spinning gold astrolabe rings & star orb!)
    const aShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.014, 1.56, 10), astroGoldMat);
    aShaft.rotation.x = Math.PI / 2;
    aShaft.position.z = -0.02;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.088, 0), glowRuneMat);
    orb.position.z = 0.86;
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.014, 8, 22), astroGoldMat);
    ring1.position.z = 0.86;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.011, 8, 22), astroTrimMat);
    ring2.position.z = 0.86;
    astrolabeRings = [ring1, ring2];
    signatureWeaponGroup.add(aShaft, orb, ring1, ring2);

    // Hinged Grimoire with crisp CELESTIAL BLUE runes (emits ONLY in astro_tome_float & party selection!)
    grimoireGroup = new THREE.Group();
    const coverMat = new THREE.MeshStandardMaterial({ color: 0x1a265c, roughness: 0.46, metalness: 0.38 });
    const pageMat = new THREE.MeshStandardMaterial({ color: 0xf4ebd6, roughness: 0.88 });
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.28), astroGoldMat);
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
        color: 0x52a8ff,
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
    for (let r = 0; r < 7; r++) {
      const rune = new THREE.Sprite(
        new THREE.SpriteMaterial({
          color: 0xbfeaff,
          map: textures.runeGlyphs[r % textures.runeGlyphs.length],
          transparent: true,
          opacity: 0,
          blending: THREE.NormalBlending,
          depthWrite: false,
        })
      );
      rune.scale.setScalar(0.19);
      grimoireRunes.push(rune);
      grimoireGroup.add(rune);
    }
    grimoireGroup.add(grimoireLeftPivot, grimoireRightPivot, grimoireGlowPlane);
    grimoireGroup.rotation.set(0.42, 0.34, -0.08);
    torsoPivot.add(grimoireGroup);
  }

  // 5 Craftable Universal Weapons attached to weaponPivot (swap hero signature weapon when equipped!)
  const universalWeaponMeshes: Partial<Record<UniversalWeaponId, THREE.Group>> = {};
  const uDarkMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({ color: 0x262934, roughness: 0.42, metalness: 0.74 }), 0.56);
  const uSteelMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({ color: 0xc8d2de, roughness: 0.30, metalness: 0.80 }), 0.56);
  const uGoldMat = applySmoothWrapMaterial(new THREE.MeshStandardMaterial({ color: 0xd9ad56, roughness: 0.28, metalness: 0.82 }), 0.56);
  const makeUniGlow = (c: number) =>
    new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 1.5, roughness: 0.22 });

  const buildUniversalWeapon = (id: UniversalWeaponId): THREE.Group => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 1.72, 10), uDarkMat);
    pole.rotation.x = Math.PI / 2;
    pole.position.z = 0.16;
    pole.castShadow = true;
    g.add(pole);

    if (id === 'oath_halberd') {
      const spear = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.36, 4), uSteelMat);
      spear.rotation.x = Math.PI / 2;
      spear.position.z = 1.15;
      const axeArc = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 6, 14, Math.PI * 0.9), uSteelMat);
      axeArc.position.set(0.12, 0, 0.84);
      axeArc.rotation.y = Math.PI / 2;
      axeArc.rotation.x = -Math.PI * 0.45;
      const fluke = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.22, 4), uGoldMat);
      fluke.rotation.z = Math.PI / 2;
      fluke.position.set(-0.11, 0, 0.86);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.12, 8), uGoldMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.z = 0.84;
      g.add(spear, axeArc, fluke, collar);
    } else if (id === 'mire_trident') {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.04), uGoldMat);
      cross.position.z = 0.88;
      const mid = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.42, 6), makeUniGlow(0x52c46a));
      mid.rotation.x = Math.PI / 2;
      mid.position.z = 1.10;
      [-1, 1].forEach((s) => {
        const side = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.32, 6), uSteelMat);
        side.rotation.x = Math.PI / 2;
        side.rotation.z = s * -0.14;
        side.position.set(s * 0.14, 0, 1.03);
        g.add(side);
      });
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), makeUniGlow(0x76e872));
      orb.position.z = 0.88;
      g.add(cross, mid, orb);
    } else if (id === 'grave_scythe') {
      const scytheBlade = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 18, Math.PI * 0.9), uSteelMat);
      scytheBlade.position.set(0.24, 0, 0.82);
      scytheBlade.rotation.y = Math.PI / 2;
      const runeArc = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.016, 6, 18, Math.PI * 0.88), makeUniGlow(0x72e6d0));
      runeArc.position.set(0.24, 0.02, 0.82);
      runeArc.rotation.y = Math.PI / 2;
      const skull = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), uGoldMat);
      skull.position.z = 0.98;
      g.add(scytheBlade, runeArc, skull);
    } else if (id === 'ancestral_sunlance') {
      const lance = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.56, 6), makeUniGlow(0xffe180));
      lance.rotation.x = Math.PI / 2;
      lance.position.z = 1.15;
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.015, 8, 20), uGoldMat);
      ring1.position.z = 0.82;
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 8, 18), makeUniGlow(0xfff2ba));
      ring2.position.z = 0.82;
      ring2.rotation.y = 0.7;
      g.add(lance, ring1, ring2);
    } else {
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 8, 18), uGoldMat);
      crown.position.z = 0.90;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), makeUniGlow(0xe6355e));
      core.position.z = 0.90;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const barb = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.2, 4), uDarkMat);
        barb.rotation.x = Math.PI / 2;
        barb.position.set(Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.96);
        g.add(barb);
      }
      g.add(crown, core);
    }
    g.visible = false;
    weaponPivot.add(g);
    return g;
  };

  for (const uid of ['oath_halberd', 'mire_trident', 'grave_scythe', 'ancestral_sunlance', 'void_scepter'] as const) {
    universalWeaponMeshes[uid] = buildUniversalWeapon(uid);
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

  // Combat-only Aura Ring + Ult Ready Orbiting Spheres + Debuff Indicator Ring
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

  const ultOrbitalSpheres = new THREE.Group();
  ultOrbitalSpheres.position.y = 1.05;
  const ultMat = new THREE.MeshBasicMaterial({
    color: heroId === 'paladin' ? 0xff4d5c : heroId === 'saint' ? 0xffe26e : 0x6ac0ff,
  });
  for (let i = 0; i < 3; i++) {
    const sph = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), ultMat);
    const a = (i * Math.PI * 2) / 3;
    sph.position.set(Math.cos(a) * 0.68, 0, Math.sin(a) * 0.68);
    ultOrbitalSpheres.add(sph);
  }
  ultOrbitalSpheres.visible = false;
  root.add(ultOrbitalSpheres);

  const debuffRing = new THREE.Mesh(
    new THREE.RingGeometry(0.76, 0.92, 28),
    new THREE.MeshBasicMaterial({
      color: 0x52d669,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  debuffRing.rotation.x = -Math.PI / 2;
  debuffRing.position.y = 0.035;
  debuffRing.visible = false;
  root.add(debuffRing);

  // Empty hidden group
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
    saintPrayerCircle,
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
    signatureWeaponGroup,
    universalWeaponMeshes,
    equippedUniversalWeapon: null,
    shieldPivot,
    weaponDissolve: 1,
    weaponDissolveRing,
    weaponDissolveMotes,
    weaponContourSprites,
    auraRing,
    ultOrbitalSpheres,
    debuffRing,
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

export function setHeroUniversalWeapon(rig: HeroRig, weaponId: UniversalWeaponId | null): void {
  rig.equippedUniversalWeapon = weaponId;
  rig.signatureWeaponGroup.visible = weaponId === null;
  for (const [k, grp] of Object.entries(rig.universalWeaponMeshes)) {
    if (grp) grp.visible = k === weaponId;
  }
}

export function setHeroUltReadyVisual(rig: HeroRig, ready: boolean, time: number): void {
  rig.ultOrbitalSpheres.visible = ready;
  if (ready) {
    rig.ultOrbitalSpheres.rotation.y = time * 3.1;
    rig.ultOrbitalSpheres.position.y = 1.05 + Math.sin(time * 2.8) * 0.08;
  }
}

export function setHeroDebuffVisual(rig: HeroRig, debuffType: ZoneDefinition['debuffType'], time: number): void {
  if (debuffType === 'none') {
    rig.debuffRing.visible = false;
    return;
  }
  rig.debuffRing.visible = true;
  const mat = rig.debuffRing.material as THREE.MeshBasicMaterial;
  const col =
    debuffType === 'miasma'
      ? 0x56d869
      : debuffType === 'curse'
      ? 0x6ad6d1
      : debuffType === 'corrosion'
      ? 0xe89642
      : 0xe83b58;
  mat.color.setHex(col);
  mat.opacity = 0.24 + Math.sin(time * 4.5) * 0.1;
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
  emitBlueRunes: boolean,
  snapFast: boolean,
  time: number,
  dt: number
): void {
  if (!rig.grimoireGroup) return;
  const speed = snapFast ? 26 : 6.8;
  rig.grimoireOpenness = THREE.MathUtils.damp(rig.grimoireOpenness, targetOpen, speed, dt);
  const open = rig.grimoireOpenness;

  if (rig.grimoireLeftPivot && rig.grimoireRightPivot) {
    rig.grimoireLeftPivot.rotation.z = THREE.MathUtils.lerp(-1.52, -0.22, open);
    rig.grimoireRightPivot.rotation.z = THREE.MathUtils.lerp(1.52, 0.22, open);
  }
  rig.grimoireGroup.visible = open > 0.03 || targetOpen > 0.01;
  const scale = THREE.MathUtils.clamp(0.32 + open * 0.68, 0.01, 1.0);
  rig.grimoireGroup.scale.setScalar(scale);
  rig.grimoireGroup.position.x = THREE.MathUtils.lerp(-0.28, -0.44, open);
  rig.grimoireGroup.position.y = THREE.MathUtils.lerp(0.24, 0.36, open) + Math.sin(time * 2.1) * 0.025 * open;
  rig.grimoireGroup.position.z = THREE.MathUtils.lerp(0.24, 0.40, open);
  rig.grimoireGroup.rotation.x = THREE.MathUtils.lerp(0.18, 0.42, open);
  rig.grimoireGroup.rotation.y = THREE.MathUtils.lerp(0.12, 0.34, open);
  rig.grimoireGroup.rotation.z = -0.08 * open;

  if (rig.grimoireGlowPlane) {
    (rig.grimoireGlowPlane.material as THREE.MeshBasicMaterial).opacity = emitBlueRunes ? open * 0.78 : 0;
  }
  if (rig.grimoireRunes) {
    for (let i = 0; i < rig.grimoireRunes.length; i++) {
      const rm = rig.grimoireRunes[i];
      const mat = rm.material as THREE.SpriteMaterial;
      mat.opacity = emitBlueRunes && open > 0.08 ? open * 0.96 : 0;
      rm.visible = emitBlueRunes && open > 0.08;
      if (!rm.visible) continue;
      const prog = (time * 0.55 + i / rig.grimoireRunes.length) % 1;
      const ang = time * 1.7 + (i * Math.PI * 2) / rig.grimoireRunes.length;
      const rad = 0.07 + prog * 0.22;
      rm.position.set(Math.cos(ang) * rad, 0.10 + prog * 0.60 * open, Math.sin(ang) * rad);
      rm.scale.setScalar(Math.max(0.02, (0.14 + Math.sin(prog * Math.PI) * 0.11) * open));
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
  rig.signatureWeaponGroup.visible = showHeld && rig.equippedUniversalWeapon === null;
  for (const [uid, uGrp] of Object.entries(rig.universalWeaponMeshes)) {
    if (uGrp) uGrp.visible = showHeld && rig.equippedUniversalWeapon === uid;
  }
  for (const ch of rig.shieldPivot.children) {
    const isContour = rig.weaponContourSprites.some((cs) => cs.sprite === ch);
    if (!isContour && ch !== rig.grimoireGroup) ch.visible = showHeld;
  }
  rig.weaponPivot.visible = showHeld || res.ringActive;
  rig.shieldPivot.visible = showHeld || res.ringActive || Boolean(rig.grimoireGroup?.visible);

  // 2B-style floating back mount ring hovers subtly behind Paladin's cloak in showcase/pause and docks stowed sword when hidden
  if (rig.backMountGroup) {
    rig.backMountGroup.visible = inShowcase;
    if (inShowcase) {
      rig.backMountGroup.position.y = 0.40 + Math.sin(time * 1.7) * 0.018;
      if (rig.backMountRing) {
        rig.backMountRing.rotation.z = time * 0.32;
      }
      if (rig.stowedSwordGroup) {
        const dockAmount = rig.equippedUniversalWeapon ? 0 : 1 - res.value;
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
  const poseEnv = computePoseEnvelope(rig.poseElapsed, 0.14);

  // Astrologer ONLY: Grimoire & BLUE runes activate ONLY in astro_tome_float pose AND character selection (party)!
  const astroRuneActive =
    p.heroId === 'astrologer' &&
    (party !== undefined ? party === 'in' || party === 'pose' : Boolean(p.inPause) && emote === 'astro_tome_float');
  updateGrimoireVisuals(rig, astroRuneActive ? 1 : 0, astroRuneActive, party === 'out', p.time, dt);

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

  // Saint sacred floor circle during Prayer Clasp + subtle halo
  const saintPrayerSample =
    p.heroId === 'saint' && p.inPause && emote === 'saint_prayer_clasp'
      ? computeSaintPrayerCycle(rig.poseElapsed)
      : null;
  if (rig.saintPrayerCircle) {
    const showCircle = saintPrayerSample !== null && saintPrayerSample.claspBlend > 0.02;
    rig.saintPrayerCircle.visible = showCircle;
    if (showCircle && saintPrayerSample) {
      const cScale = 0.72 + saintPrayerSample.claspBlend * 0.30 + Math.sin(p.time * 2.4) * 0.025;
      rig.saintPrayerCircle.scale.set(cScale, cScale, 1);
      rig.saintPrayerCircle.rotation.z = p.time * 0.35;
      (rig.saintPrayerCircle.material as THREE.MeshBasicMaterial).opacity =
        0.92 * saintPrayerSample.claspBlend * poseEnv;
    }
  }
  if (rig.saintHaloPivot) {
    const showHalo =
      Boolean(p.inCombat) ||
      p.ultTimer > 0 ||
      emote === 'saint_crosier_blessing' ||
      emote === 'saint_staff_ward' ||
      (saintPrayerSample !== null && saintPrayerSample.haloBlend > 0.08);
    rig.saintHaloPivot.visible = showHalo;
    if (showHalo) {
      const hScale = saintPrayerSample ? Math.max(0.45, saintPrayerSample.haloBlend) : 1;
      rig.saintHaloPivot.scale.setScalar(hScale);
      rig.saintHaloPivot.rotation.z = p.time * 0.45;
      rig.saintHaloPivot.position.y = 0.24 + Math.sin(p.time * 2.1) * 0.014;
    }
  }
  if (rig.saintAuraLight) {
    rig.saintAuraLight.intensity = 0.40 + Math.sin(p.time * 2.6) * 0.08 + (p.ultTimer > 0 ? 0.9 : 0);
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
  let tLArmY = 0;
  let tLArmZ = p.heroId === 'paladin' ? -0.15 : -0.1;
  let tLElbowX = -0.22;

  let tRArmX = -0.08 - slowWave * 0.022;
  let tRArmY = 0;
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

  let tWpnX = p.heroId === 'saint' ? 0.05 : 0.32;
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
  } else if (p.heroId === 'astrologer' && p.ultTimer > 0) {
    // Mona Stellaris Phantasm cosmic domain casting pose: ethereal levitation + sweeping constellation gesture
    dampRate = 11.5;
    const hover = Math.sin(p.time * 5.2) * 0.06;
    const sweep = Math.sin(p.time * 4.0) * 0.24;
    tHipY = rig.baseHipY + 0.22 + hover;
    tTorsoX = -0.14;
    tTorsoY = Math.sin(p.time * 2.8) * 0.18;
    tHeadX = -0.18;
    tHeadY = -tTorsoY * 0.45;
    tLArmX = -1.25 + sweep;
    tLArmZ = -0.58;
    tLElbowX = -0.32;
    tRArmX = -1.35 - sweep;
    tRArmZ = 0.56;
    tRElbowX = -0.28;
    tWpnX = -0.12;
    tLLegX = 0.18;
    tLKneeX = 0.34;
    tRLegX = -0.14;
    tRKneeX = 0.18;
    extraCapeBillow = 0.58;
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
        // Hold crosier staff majestically upright (gripped slightly above center)
        tRArmX = -0.36;
        tRArmZ = 0.20;
        tRElbowX = -1.04;
        tWpnX = 0.06;
        tLArmX = -0.12;
        tLArmZ = -0.12;
        tLElbowX = -0.32;
        tLLegX = -0.05;
        tLKneeX = 0.08;
        tRLegX = 0.06;
        tRKneeX = 0.04;
      } else {
        tTorsoY = -0.1 * poseEnv;
        tHeadY = 0.12 * poseEnv;
        tLArmX = -0.52;
        tLArmZ = -0.16;
        tLElbowX = -0.78;
        tRArmX = -0.44;
        tRArmZ = 0.22;
        tRElbowX = -0.96;
        tWpnX = 0.08;
      }
      if (party === 'in' && (p.switchTimer ?? 0) > 0) {
        const pulseIn = Math.sin(((p.switchTimer ?? 0) / 0.75) * Math.PI);
        tRArmX -= 0.22 * pulseIn;
        tRElbowX -= 0.14 * pulseIn;
      }
    }
  } else if (p.speedRatio < 0.04 && (p.inPause || emote !== 'idle')) {
    // 6 Distinct Slow, Human-Fluid Story Idle Animations per Character (Zero jerks, zero magnet bob!)
    dampRate = 6.2;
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
      const sp = saintPrayerSample ?? computeSaintPrayerCycle(localT);
      const b = sp.claspBlend * poseEnv;
      dampRate = 9.0;
      tHipZ = 0.012 * b;
      tTorsoX = 0.05 * b + breath * 0.014;
      tHeadX = sp.bowPitch * poseEnv + breath * 0.012;
      // Cleanly clasp palms together in front of chest while golden circle illuminates floor
      tLArmX = THREE.MathUtils.lerp(-0.10, -0.96 + sp.pulseWave, b);
      tLArmY = THREE.MathUtils.lerp(0, 0.98, b);
      tLArmZ = THREE.MathUtils.lerp(-0.14, -0.04, b);
      tLElbowX = THREE.MathUtils.lerp(-0.28, -1.22 - sp.pulseWave, b);
      tRArmX = THREE.MathUtils.lerp(-0.10, -0.96 + sp.pulseWave, b);
      tRArmY = THREE.MathUtils.lerp(0, -0.98, b);
      tRArmZ = THREE.MathUtils.lerp(0.14, 0.04, b);
      tRElbowX = THREE.MathUtils.lerp(-0.28, -1.22 - sp.pulseWave, b);
    } else if (emote === 'saint_benediction_gaze') {
      const sb = computeSaintBenedictionCycle(localT);
      const b = sb.blessingBlend * poseEnv;
      dampRate = 4.0;
      tHipZ = -0.016 * b;
      tTorsoY = -0.14 * b;
      tTorsoX = 0.02 * b + breath * 0.012;
      tHeadY = sb.headTiltY * poseEnv;
      tHeadX = -0.03 + breath * 0.01;
      tLArmX = THREE.MathUtils.lerp(-0.12, -0.26, b);
      tLArmZ = -0.14;
      tLElbowX = THREE.MathUtils.lerp(-0.28, -0.52, b);
      tRArmX = THREE.MathUtils.lerp(-0.12, -0.76 + sb.breathWave, b);
      tRArmY = THREE.MathUtils.lerp(0, -0.36, b);
      tRArmZ = THREE.MathUtils.lerp(0.12, 0.16, b);
      tRElbowX = THREE.MathUtils.lerp(-0.28, -0.86 - sb.breathWave, b);
    } else if (emote === 'saint_capelet_smooth') {
      const poise = Math.sin(localT * 0.82) * poseEnv;
      tHipZ = -0.022 * poseEnv;
      tTorsoY = -0.16 * poseEnv + poise * 0.04;
      tHeadY = 0.22 * poseEnv;
      tHeadX = -0.04 + breath * 0.012;
      tRArmX = -0.58 * poseEnv + poise * 0.12;
      tRArmY = -0.35 * poseEnv;
      tRArmZ = 0.18;
      tRElbowX = -0.88 * poseEnv + poise * 0.10;
      tLArmX = -0.12;
      tLArmZ = -0.14;
      tLElbowX = -0.30;
    } else if (emote === 'saint_crosier_blessing') {
      // Hold magical crosier staff upright around middle/upper grip, sweeping gently forward in benediction (NOT sword thrust!)
      const sc = computeSaintCrosierCycle(localT);
      const lift = sc.raiseBlend * poseEnv;
      dampRate = 4.0;
      tTorsoY = THREE.MathUtils.lerp(0.04, -0.12, lift);
      tTorsoX = -0.02 * lift;
      tHeadX = THREE.MathUtils.lerp(0, -0.07, lift) + breath * 0.015;
      tHeadY = THREE.MathUtils.lerp(0, 0.10, lift);
      tRArmX = THREE.MathUtils.lerp(-0.26, -0.52, lift) + sc.sweepWave * poseEnv;
      tRArmZ = THREE.MathUtils.lerp(0.18, 0.22, lift);
      tRElbowX = THREE.MathUtils.lerp(-1.02, -0.96, lift);
      tWpnX = THREE.MathUtils.lerp(0.02, 0.14, lift);
      tWpnY = 0.18 * lift + sc.sweepWave * 0.45 * poseEnv;
      tLArmX = -0.34 * poseEnv;
      tLArmZ = -0.16;
      tLElbowX = -0.58 * poseEnv;
    } else if (emote === 'saint_staff_ward') {
      // Plant magic staff vertically beside her with hand at upper-middle grip
      tHipZ = 0.020 * poseEnv;
      tTorsoY = -0.12 * poseEnv;
      tHeadY = 0.12 * poseEnv;
      tHeadX = -0.03 + breath * 0.012;
      tRArmX = -0.36 * poseEnv;
      tRArmZ = 0.20;
      tRElbowX = -1.08 * poseEnv;
      tWpnX = -0.06;
      tWpnY = 0.0;
      tLArmX = -0.16;
      tLArmZ = -0.14;
      tLElbowX = -0.34;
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
      const at = computeAstroTomeCycle(localT);
      const b = at.openBlend * poseEnv;
      dampRate = 8.6;
      tTorsoY = 0.22 * b;
      tHeadY = (0.24 + at.headScan) * poseEnv;
      tHeadX = 0.08 * b;
      tLArmX = -0.56 * b;
      tLArmY = 0.12 * b;
      tLArmZ = -0.32 * b - 0.08;
      tLElbowX = -0.78 * b;
      tRArmX = -0.92 * b + at.traceWave * 0.7 * poseEnv;
      tRArmY = -0.28 * b;
      tRArmZ = 0.16 * b + 0.08;
      tRElbowX = -0.72 * b;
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
      tRArmX = -0.48 * poseEnv;
      tRElbowX = -0.96 * poseEnv;
      tWpnX = 0.06;
      tWpnY = Math.sin(localT * 1.2) * 0.28 * poseEnv;
      tLArmX = -0.28;
      tLElbowX = -0.52;
    } else if (emote === 'astro_staff_channel') {
      tTorsoX = -0.06;
      tHeadX = -0.12 * poseEnv;
      tRArmX = -0.78 * poseEnv + wave * 0.2;
      tRElbowX = -0.72 * poseEnv;
      tWpnX = 0.04;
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
  rig.leftArm.rotation.y = dampTwoStage(js, 'lArmY', rig.leftArm.rotation.y, tLArmY, dampRate, dt);
  rig.leftArm.rotation.z = dampTwoStage(js, 'lArmZ', rig.leftArm.rotation.z, tLArmZ, dampRate, dt);
  rig.leftElbow.rotation.x = dampTwoStage(js, 'lElbX', rig.leftElbow.rotation.x, tLElbowX, dampRate, dt);

  rig.rightArm.rotation.x = dampTwoStage(js, 'rArmX', rig.rightArm.rotation.x, tRArmX, dampRate, dt);
  rig.rightArm.rotation.y = dampTwoStage(js, 'rArmY', rig.rightArm.rotation.y, tRArmY, dampRate, dt);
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
    rig.braidPivot.rotation.x = THREE.MathUtils.damp(rig.braidPivot.rotation.x, 0.28 + speedLift + wave0, 9, dt);
    rig.braidPivot.rotation.z = THREE.MathUtils.damp(rig.braidPivot.rotation.z, -tTorsoY * 0.5 + idleSway * 0.04, 8, dt);
    if (rig.braidMid) {
      rig.braidMid.rotation.x = THREE.MathUtils.damp(rig.braidMid.rotation.x, -0.18 + speedLift * 0.4 + wave1, 9, dt);
    }
    if (rig.braidTip) {
      rig.braidTip.rotation.x = THREE.MathUtils.damp(rig.braidTip.rotation.x, -0.05 + wave2, 9, dt);
    }
  }

  if (rig.auraRing.visible) {
    rig.auraRing.rotation.y = p.time * (p.heroId === 'saint' ? 0.8 : 1.4);
  }
  if (rig.katanaOrbit) {
    rig.katanaOrbit.rotation.y = p.time * 5.8;
  }
}
