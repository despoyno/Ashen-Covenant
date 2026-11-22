import * as THREE from 'three/webgpu';
import type { HeroId, PauseEmoteKind, SkinMode } from '../core/types';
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
  weaponPivot: THREE.Group;
  shieldPivot: THREE.Group;
  auraRing: THREE.Group;
  pauseRuneGroup: THREE.Group;
  pauseRuneCrystals: THREE.Mesh[];
  katanaOrbit?: THREE.Group;
  contactShadow: THREE.Mesh;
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

  // Soft radial contact shadow on ground (prevents floating look)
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
  body.position.y = 0.72; // hip height above ground
  proceduralGroup.add(body);

  // Palette closely matching concept sheets (Paladin dark plate + cyan visor, Saint white/gold robe + black leggings)
  const primaryColor =
    heroId === 'paladin'
      ? isHw
        ? 0x4e2720
        : 0x262b36
      : heroId === 'saint'
      ? isHw
        ? 0x3b1b42
        : 0xebe6dc
      : isHw
      ? 0x2f1847
      : 0x1e2c54;

  const accentColor =
    heroId === 'paladin'
      ? isHw
        ? 0xff7b29
        : 0x4ee8ff
      : heroId === 'saint'
      ? isHw
        ? 0xff5a36
        : 0xe6be63
      : isHw
      ? 0xc44dff
      : 0x62b6ff;

  const clothMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.74,
    metalness: 0.1,
  });
  const leggingsMat = new THREE.MeshStandardMaterial({
    color: 0x202229,
    roughness: 0.7,
    metalness: 0.12,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: heroId === 'paladin' ? 0x3a414e : accentColor,
    map: textures.metalBrushed,
    roughness: 0.28,
    metalness: 0.86,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.24,
    metalness: 0.88,
    emissive: new THREE.Color(accentColor),
    emissiveIntensity: 0.35,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: isHw && heroId === 'paladin' ? 0xe07020 : 0xebcfc0,
    roughness: 0.62,
    metalness: 0.04,
  });

  // Legs (pivoted at hip y = 0.72 -> extend down to y = 0)
  const makeLeg = (xOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0, 0);
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.088, 0.42, 10),
      heroId === 'paladin' ? armorMat : heroId === 'saint' ? leggingsMat : clothMat
    );
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.3, 0.24),
      heroId === 'paladin' ? armorMat : leggingsMat
    );
    boot.position.set(0, -0.57, 0.04);
    boot.castShadow = true;
    legPivot.add(thigh, boot);
    return legPivot;
  };
  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  body.add(leftLeg, rightLeg);

  // Torso + belt + tabard/robe front & pauldrons
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(heroId === 'saint' ? 0.23 : 0.29, heroId === 'saint' ? 0.19 : 0.23, 0.68, 12),
    heroId === 'paladin' ? armorMat : clothMat
  );
  torso.position.y = 0.34;
  torso.castShadow = true;
  body.add(torso);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.09, 12), trimMat);
  belt.position.y = 0.07;
  body.add(belt);

  // Saint shoulder capelet / Paladin gothic chest cross
  if (heroId === 'saint') {
    const capelet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.34, 0.22, 12, 1, true),
      clothMat
    );
    capelet.position.y = 0.54;
    const frontRobe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 0.04), clothMat);
    frontRobe.position.set(0, -0.25, 0.21);
    const goldEdge = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.64, 0.02), trimMat);
    goldEdge.position.set(0, -0.25, 0.195);
    body.add(capelet, frontRobe, goldEdge);
  } else {
    const tabard = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.56, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x3b1f24, roughness: 0.85 })
    );
    tabard.position.set(0, -0.22, 0.22);
    const chestCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), trimMat);
    chestCrest.position.set(0, 0.42, 0.26);
    body.add(tabard, chestCrest);
  }

  // Pauldrons (shoulders)
  [-0.31, 0.31].forEach((sx) => {
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(heroId === 'paladin' ? 0.17 : 0.12, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
      heroId === 'paladin' ? armorMat : clothMat
    );
    pauldron.position.set(sx, 0.63, 0);
    pauldron.castShadow = true;
    body.add(pauldron);
  });

  // Two-segment articulated cloth cape / long skirt tail (sways cleanly with movement!)
  const capeMat = new THREE.MeshStandardMaterial({
    color: isHw ? 0x6e1f14 : heroId === 'paladin' ? 0x5c1720 : heroId === 'saint' ? 0xebe6dc : primaryColor,
    roughness: 0.84,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const capeGeo = new THREE.BoxGeometry(heroId === 'saint' ? 0.34 : 0.56, 0.46, 0.04);
  capeGeo.translate(0, -0.23, 0);
  const cape = new THREE.Mesh(capeGeo, capeMat);
  cape.position.set(0, 0.64, -0.22);
  cape.rotation.x = 0.14;
  cape.castShadow = true;

  const capeLowerGeo = new THREE.BoxGeometry(heroId === 'saint' ? 0.3 : 0.58, 0.44, 0.035);
  capeLowerGeo.translate(0, -0.22, 0);
  const capeLower = new THREE.Mesh(capeLowerGeo, capeMat);
  capeLower.position.set(0, -0.44, 0);
  capeLower.castShadow = true;
  cape.add(capeLower);
  body.add(cape);

  // Head + Hero-specific headgear
  const head = new THREE.Group();
  head.position.set(0, 0.78, 0);
  body.add(head);

  if (heroId === 'paladin') {
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.35, 10), armorMat);
    helm.position.y = 0.17;
    helm.castShadow = true;
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 6), armorMat);
    hornL.position.set(-0.15, 0.38, -0.02);
    hornL.rotation.z = 0.2;
    const hornR = hornL.clone();
    hornR.position.x = 0.15;
    hornR.rotation.z = -0.2;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.045, 0.14),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: new THREE.Color(accentColor),
        emissiveIntensity: 2.0,
      })
    );
    visor.position.set(0, 0.19, 0.16);
    head.add(helm, hornL, hornR, visor);
  } else if (heroId === 'saint') {
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 12), skinMat);
    skull.position.y = 0.17;
    skull.castShadow = true;
    const hairMat = new THREE.MeshStandardMaterial({ color: 0xe6cf93, roughness: 0.55 });
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    hairCrown.position.set(0, 0.19, -0.02);
    hairCrown.rotation.x = -0.25;
    // Signature blonde braid down the back!
    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.025, 0.58, 8), hairMat);
    braid.position.set(0, -0.1, -0.18);
    braid.rotation.x = 0.18;
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.25, 0.022, 8, 24),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: new THREE.Color(accentColor),
        emissiveIntensity: 1.5,
        metalness: 0.9,
        roughness: 0.2,
      })
    );
    halo.position.set(0, 0.45, -0.06);
    halo.rotation.x = Math.PI / 3;
    head.add(skull, hairCrown, braid, halo);
  } else {
    // Astrologer
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), skinMat);
    skull.position.y = 0.16;
    skull.castShadow = true;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.04, 16), clothMat);
    brim.position.y = 0.28;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.52, 12), clothMat);
    cone.position.y = 0.54;
    cone.rotation.x = -0.15;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 20), trimMat);
    band.position.y = 0.32;
    band.rotation.x = Math.PI / 2;
    head.add(skull, brim, cone, band);
  }

  // Arms
  const makeArm = (xOffset: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOffset, 0.62, 0);
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.065, 0.44, 8),
      heroId === 'paladin' ? armorMat : clothMat
    );
    sleeve.position.y = -0.2;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), skinMat);
    hand.position.y = -0.44;
    arm.add(sleeve, hand);
    return arm;
  };
  const leftArm = makeArm(-0.33);
  const rightArm = makeArm(0.33);
  body.add(leftArm, rightArm);

  // Weapon & Shield pivots
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.42, 0.08);
  rightArm.add(weaponPivot);

  const shieldPivot = new THREE.Group();
  shieldPivot.position.set(-0.08, -0.32, 0.18);
  leftArm.add(shieldPivot);

  if (heroId === 'paladin') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 6), trimMat);
    hilt.rotation.x = Math.PI / 2;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.06), trimMat);
    guard.position.z = 0.14;
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.03, 1.2),
      new THREE.MeshStandardMaterial({
        color: 0xd0d8e6,
        metalness: 0.92,
        roughness: 0.18,
      })
    );
    blade.position.z = 0.74;
    blade.castShadow = true;
    const bladeRune = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.038, 0.82), trimMat);
    bladeRune.position.z = 0.68;
    weaponPivot.add(hilt, guard, blade, bladeRune);

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.58), armorMat);
    shield.position.set(-0.06, 0, 0.1);
    shield.castShadow = true;
    const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), trimMat);
    shieldBoss.position.set(-0.12, 0, 0.1);
    shieldPivot.add(shield, shieldBoss);
  } else if (heroId === 'saint') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.15, 8), trimMat);
    shaft.position.set(0, 0.22, 0.12);
    shaft.rotation.x = Math.PI / 6;
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.06), trimMat);
    crossBar.position.set(0, 0.62, 0.28);
    crossBar.rotation.x = Math.PI / 6;
    const jewel = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: new THREE.Color(accentColor),
        emissiveIntensity: 1.8,
      })
    );
    jewel.position.set(0, 0.62, 0.31);
    weaponPivot.add(shaft, crossBar, jewel);
  } else {
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.07, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x3b235a, roughness: 0.45, metalness: 0.35 })
    );
    cover.position.set(0, 0.05, 0.25);
    cover.rotation.x = -0.35;
    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.08, 0.35),
      new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.8 })
    );
    pages.position.copy(cover.position);
    pages.rotation.copy(cover.rotation);
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.1, 0),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: new THREE.Color(accentColor),
        emissiveIntensity: 1.8,
      })
    );
    orb.position.set(0, 0.28, 0.28);
    weaponPivot.add(cover, pages, orb);
  }

  // Ground Aura / Astrolabe Ring
  const auraRing = new THREE.Group();
  auraRing.position.y = 0.05;
  const ringMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: heroId === 'saint' ? 0.42 : 0.28,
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
  speedRatio: number; // 0..1
  attackPulse: number; // 0..1 decaying swing
  ultTimer: number; // >0 during ult
  dashTimer?: number; // >0 during dash burst
  flourishTimer?: number; // >0 when clicked in Hub or leveling up
  pauseEmote?: PauseEmoteKind;
  heroId: HeroId;
}

export function animateHeroRig(rig: HeroRig, p: HeroAnimParams): void {
  const emote = p.pauseEmote ?? 'idle';
  const showRunes = emote === 'pray' || emote === 'cast_runes';
  rig.pauseRuneGroup.visible = showRunes || (p.flourishTimer ?? 0) > 0;
  if (rig.pauseRuneGroup.visible) {
    rig.pauseRuneGroup.rotation.y = p.time * (emote === 'cast_runes' ? 1.8 : 0.75);
    for (let i = 0; i < rig.pauseRuneCrystals.length; i++) {
      const c = rig.pauseRuneCrystals[i];
      c.position.y = 0.85 + Math.sin(p.time * 3.2 + i) * 0.25 + (emote === 'cast_runes' ? 0.35 : 0);
      c.rotation.y += (p.dt ?? 0.016) * 2.5;
    }
  }

  // If external GLB model is attached, drive its AnimationMixer + cloth waves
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

  // Reset rotations smoothly for Pause Showcase emotes when stationary
  if (p.speedRatio < 0.03 && emote !== 'idle') {
    const wave = Math.sin(p.time * 2.2) * 0.08;
    if (emote === 'check_boot') {
      rig.body.position.y = 0.71 + Math.sin(p.time * 2.0) * 0.015;
      rig.body.rotation.x = 0.24;
      rig.head.rotation.x = 0.52 + wave * 0.5;
      rig.head.rotation.y = 0.22;
      rig.rightLeg.rotation.x = -0.82;
      rig.rightLeg.rotation.z = -0.18;
      rig.leftLeg.rotation.x = 0.08;
      rig.leftArm.rotation.x = -0.35;
      rig.leftArm.rotation.z = 0;
      rig.rightArm.rotation.x = -0.45;
      rig.rightArm.rotation.z = 0;
      rig.cape.rotation.x = 0.1 + wave;
      rig.capeLower.rotation.x = 0.06;
    } else if (emote === 'inspect_weapon') {
      rig.body.position.y = 0.72 + Math.sin(p.time * 2.0) * 0.02;
      rig.body.rotation.x = -0.04;
      rig.rightArm.rotation.x = -1.25 + wave * 0.6;
      rig.rightArm.rotation.z = 0.36;
      rig.leftArm.rotation.x = -0.25;
      rig.leftArm.rotation.z = 0;
      rig.head.rotation.y = -0.34;
      rig.head.rotation.x = -0.12 + wave * 0.4;
      rig.weaponPivot.rotation.y = Math.sin(p.time * 1.6) * 0.55;
      rig.leftLeg.rotation.x = 0;
      rig.rightLeg.rotation.x = 0;
      rig.rightLeg.rotation.z = 0;
      rig.cape.rotation.x = 0.14 + wave * 0.5;
      rig.capeLower.rotation.x = 0.08;
    } else if (emote === 'pray') {
      rig.body.position.y = 0.72 + Math.sin(p.time * 1.8) * 0.025;
      rig.body.rotation.x = 0.1;
      rig.leftArm.rotation.x = -1.05;
      rig.leftArm.rotation.z = -0.48;
      rig.rightArm.rotation.x = -1.05;
      rig.rightArm.rotation.z = 0.48;
      rig.head.rotation.x = 0.28 + wave * 0.3;
      rig.head.rotation.y = 0;
      rig.leftLeg.rotation.x = 0;
      rig.rightLeg.rotation.x = 0;
      rig.rightLeg.rotation.z = 0;
      rig.cape.rotation.x = 0.16 + Math.sin(p.time * 3.0) * 0.08;
      rig.capeLower.rotation.x = Math.sin(p.time * 3.0 + 0.7) * 0.12;
    } else if (emote === 'cast_runes') {
      rig.body.position.y = 0.76 + Math.sin(p.time * 3.0) * 0.04;
      rig.body.rotation.x = -0.06;
      rig.leftArm.rotation.x = -1.1 + wave;
      rig.leftArm.rotation.z = 0.45;
      rig.rightArm.rotation.x = -1.1 - wave;
      rig.rightArm.rotation.z = -0.45;
      rig.head.rotation.x = -0.16;
      rig.head.rotation.y = Math.sin(p.time * 1.5) * 0.25;
      rig.leftLeg.rotation.x = 0.1;
      rig.rightLeg.rotation.x = -0.1;
      rig.rightLeg.rotation.z = 0;
      rig.cape.rotation.x = 0.35 + Math.sin(p.time * 5.0) * 0.12;
      rig.capeLower.rotation.x = 0.2 + Math.sin(p.time * 5.0 + 0.8) * 0.15;
    }
    rig.auraRing.rotation.y = p.time * 1.2;
    if (rig.katanaOrbit) rig.katanaOrbit.rotation.y = p.time * 5.8;
    return;
  }

  // Standard Gameplay / Idle kinematics
  const walkCycle = p.time * 11.5;
  const stride = Math.sin(walkCycle) * 0.65 * p.speedRatio;
  const flourish = p.flourishTimer && p.flourishTimer > 0 ? Math.sin(p.flourishTimer * Math.PI * 2) : 0;
  const dashing = (p.dashTimer ?? 0) > 0;

  rig.leftLeg.rotation.x = dashing ? -0.55 : stride;
  rig.rightLeg.rotation.x = dashing ? 0.65 : -stride;
  rig.rightLeg.rotation.z = 0;

  rig.leftArm.rotation.x = dashing ? 0.5 : -stride * 0.6;
  rig.leftArm.rotation.z = 0;
  const baseRightArm = stride * 0.55;
  const slashAngle = p.attackPulse > 0 ? -Math.sin(p.attackPulse * Math.PI) * 1.45 : 0;
  const flourishArm = flourish !== 0 ? -Math.abs(flourish) * 1.55 : 0;
  rig.rightArm.rotation.x =
    baseRightArm + slashAngle + flourishArm - (p.heroId === 'astrologer' ? 0.35 : 0.15);
  rig.rightArm.rotation.z =
    (p.attackPulse > 0 ? Math.sin(p.attackPulse * Math.PI) * 0.5 : 0) + flourish * 0.35;

  const bob =
    p.speedRatio > 0.05
      ? Math.abs(Math.sin(walkCycle)) * 0.08
      : Math.sin(p.time * 2.6) * 0.03 + Math.abs(flourish) * 0.12;
  rig.body.position.y = 0.72 + bob;
  rig.body.rotation.x = p.speedRatio * 0.16 + (p.ultTimer > 0 ? 0.25 : 0) + (dashing ? 0.42 : 0);

  // Two-stage flowing cloth wave on cape
  const capeWave = Math.sin(p.time * 7.5) * (0.06 + p.speedRatio * 0.12);
  rig.cape.rotation.x = 0.16 + p.speedRatio * 0.45 + (dashing ? 0.55 : 0) + capeWave;
  rig.capeLower.rotation.x =
    p.speedRatio * 0.28 + Math.sin(p.time * 7.5 - 0.85) * (0.08 + p.speedRatio * 0.16);

  rig.head.rotation.y = Math.sin(p.time * 1.6) * 0.08;
  rig.head.rotation.x = Math.sin(p.time * 2.1) * 0.04;

  if (p.heroId === 'astrologer') {
    rig.weaponPivot.position.y = -0.38 + Math.sin(p.time * 3.8) * 0.06;
    rig.weaponPivot.rotation.y = Math.sin(p.time * 2.0) * 0.18;
  } else if (p.heroId === 'saint') {
    rig.weaponPivot.rotation.z = Math.sin(p.time * 2.4) * 0.08;
  } else {
    rig.weaponPivot.rotation.y = 0;
  }

  rig.auraRing.rotation.y = p.time * (p.heroId === 'saint' ? 0.8 : 1.4);
  if (rig.katanaOrbit) {
    rig.katanaOrbit.rotation.y = p.time * 5.8;
  }
}
