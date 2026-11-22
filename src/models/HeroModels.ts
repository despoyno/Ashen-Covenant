import * as THREE from 'three';
import type { HeroId, SkinMode } from '../core/types';
import type { ProceduralTexturePack } from './Materials';

export interface HeroRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  cape: THREE.Mesh;
  weaponPivot: THREE.Group;
  shieldPivot: THREE.Group;
  auraRing: THREE.Group;
  katanaOrbit?: THREE.Group;
  contactShadow: THREE.Mesh;
}

export function buildHeroRig(
  heroId: HeroId,
  skin: SkinMode,
  textures: ProceduralTexturePack
): HeroRig {
  const root = new THREE.Group();
  const isHw = skin === 'halloween';

  // Soft radial contact shadow on ground (prevents floating look)
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(0.72, 24), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  const body = new THREE.Group();
  body.position.y = 0.72; // hip height above ground
  root.add(body);

  // Palette per hero + Halloween override
  const primaryColor =
    heroId === 'paladin'
      ? isHw
        ? 0x4e2720
        : 0x454c5e
      : heroId === 'saint'
      ? isHw
        ? 0x3b1b42
        : 0xd9d3c7
      : isHw
      ? 0x2f1847
      : 0x1e2c54;

  const accentColor =
    heroId === 'paladin'
      ? isHw
        ? 0xff7b29
        : 0xd4a448
      : heroId === 'saint'
      ? isHw
        ? 0xff5a36
        : 0xf0c96b
      : isHw
      ? 0xc44dff
      : 0x62b6ff;

  const clothMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.78,
    metalness: 0.12,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: heroId === 'paladin' ? 0x6f798c : accentColor,
    map: textures.metalBrushed,
    roughness: 0.28,
    metalness: 0.85,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.25,
    metalness: 0.9,
    emissive: new THREE.Color(accentColor),
    emissiveIntensity: 0.18,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: isHw && heroId === 'paladin' ? 0xe07020 : 0xdec4af,
    roughness: 0.65,
    metalness: 0.05,
  });

  // Legs (pivoted at hip y = 0.72 -> extend down to y = 0)
  const makeLeg = (xOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0, 0);
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.09, 0.42, 8),
      heroId === 'paladin' ? armorMat : clothMat
    );
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.3, 0.24),
      heroId === 'paladin' ? armorMat : trimMat
    );
    boot.position.set(0, -0.57, 0.04);
    boot.castShadow = true;
    legPivot.add(thigh, boot);
    return legPivot;
  };
  const leftLeg = makeLeg(-0.16);
  const rightLeg = makeLeg(0.16);
  body.add(leftLeg, rightLeg);

  // Torso + belt + pauldrons
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.22, 0.68, 10),
    heroId === 'paladin' ? armorMat : clothMat
  );
  torso.position.y = 0.34;
  torso.castShadow = true;
  body.add(torso);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.1, 10), trimMat);
  belt.position.y = 0.07;
  body.add(belt);

  const chestCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), trimMat);
  chestCrest.position.set(0, 0.42, 0.25);
  body.add(chestCrest);

  // Pauldrons (shoulders)
  [-0.32, 0.32].forEach((sx) => {
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
      heroId === 'paladin' ? armorMat : trimMat
    );
    pauldron.position.set(sx, 0.64, 0);
    pauldron.castShadow = true;
    body.add(pauldron);
  });

  // Cape / Cloak
  const capeGeo = new THREE.BoxGeometry(0.54, 0.78, 0.05);
  capeGeo.translate(0, -0.39, 0);
  const cape = new THREE.Mesh(
    capeGeo,
    new THREE.MeshStandardMaterial({
      color: isHw ? 0x6e1f14 : heroId === 'paladin' ? 0x731d26 : primaryColor,
      roughness: 0.85,
      metalness: 0.05,
    })
  );
  cape.position.set(0, 0.66, -0.22);
  cape.rotation.x = 0.16;
  cape.castShadow = true;
  body.add(cape);

  // Head + Hero-specific headgear
  const head = new THREE.Group();
  head.position.set(0, 0.78, 0);
  body.add(head);

  if (heroId === 'paladin') {
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.34, 10), armorMat);
    helm.position.y = 0.17;
    helm.castShadow = true;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.06, 0.14),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: new THREE.Color(accentColor),
        emissiveIntensity: 1.4,
      })
    );
    visor.position.set(0, 0.18, 0.16);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), trimMat);
    plume.position.set(0, 0.42, -0.05);
    plume.rotation.x = -0.35;
    head.add(helm, visor, plume);
    if (isHw) {
      // Pumpkin visor crest for Halloween
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.14, 6), clothMat);
      stem.position.set(0, 0.4, 0.06);
      head.add(stem);
    }
  } else if (heroId === 'saint') {
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), skinMat);
    skull.position.y = 0.17;
    skull.castShadow = true;
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.68),
      clothMat
    );
    hood.position.set(0, 0.19, -0.03);
    hood.rotation.x = -0.2;
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.025, 8, 24),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: new THREE.Color(accentColor),
        emissiveIntensity: 1.2,
        metalness: 0.9,
        roughness: 0.2,
      })
    );
    halo.position.set(0, 0.46, -0.05);
    halo.rotation.x = Math.PI / 3;
    head.add(skull, hood, halo);
  } else {
    // Astrologer
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), skinMat);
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
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.44, 8), clothMat);
    sleeve.position.y = -0.2;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), skinMat);
    hand.position.y = -0.44;
    arm.add(sleeve, hand);
    return arm;
  };
  const leftArm = makeArm(-0.34);
  const rightArm = makeArm(0.34);
  body.add(leftArm, rightArm);

  // Weapon & Shield pivots
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.42, 0.08);
  rightArm.add(weaponPivot);

  const shieldPivot = new THREE.Group();
  shieldPivot.position.set(-0.08, -0.32, 0.18);
  leftArm.add(shieldPivot);

  if (heroId === 'paladin') {
    // Greatsword held in right hand
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 6), trimMat);
    hilt.rotation.x = Math.PI / 2;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.06), trimMat);
    guard.position.z = 0.14;
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.03, 1.15),
      new THREE.MeshStandardMaterial({
        color: 0xd0d8e6,
        metalness: 0.92,
        roughness: 0.18,
      })
    );
    blade.position.z = 0.72;
    blade.castShadow = true;
    weaponPivot.add(hilt, guard, blade);

    // Towering shield on left arm
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.96, 0.56), armorMat);
    shield.position.set(-0.06, 0, 0.1);
    shield.castShadow = true;
    const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), trimMat);
    shieldBoss.position.set(-0.12, 0, 0.1);
    shieldPivot.add(shield, shieldBoss);
  } else if (heroId === 'saint') {
    // Sanctified Cross staff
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
        emissiveIntensity: 1.6,
      })
    );
    jewel.position.set(0, 0.62, 0.31);
    weaponPivot.add(shaft, crossBar, jewel);
  } else {
    // Astrologer floating Grimoire + astral crystal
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
    opacity: heroId === 'saint' ? 0.42 : 0.26,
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

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    cape,
    weaponPivot,
    shieldPivot,
    auraRing,
    contactShadow,
  };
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
      emissiveIntensity: 1.1,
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
  speedRatio: number; // 0..1
  attackPulse: number; // 0..1 decaying swing
  ultTimer: number; // >0 during ult
  dashTimer?: number; // >0 during dash burst
  flourishTimer?: number; // >0 when clicked in Hub or leveling up
  heroId: HeroId;
}

export function animateHeroRig(rig: HeroRig, p: HeroAnimParams): void {
  const walkCycle = p.time * 11.5;
  const stride = Math.sin(walkCycle) * 0.65 * p.speedRatio;
  const flourish = p.flourishTimer && p.flourishTimer > 0 ? Math.sin(p.flourishTimer * Math.PI * 2) : 0;
  const dashing = (p.dashTimer ?? 0) > 0;

  // Articulated legs
  rig.leftLeg.rotation.x = dashing ? -0.55 : stride;
  rig.rightLeg.rotation.x = dashing ? 0.65 : -stride;

  // Opposite arms + weapon swing / flourish
  rig.leftArm.rotation.x = dashing ? 0.5 : -stride * 0.6;
  const baseRightArm = stride * 0.55;
  const slashAngle = p.attackPulse > 0 ? -Math.sin(p.attackPulse * Math.PI) * 1.45 : 0;
  const flourishArm = flourish !== 0 ? -Math.abs(flourish) * 1.55 : 0;
  rig.rightArm.rotation.x =
    baseRightArm + slashAngle + flourishArm - (p.heroId === 'astrologer' ? 0.35 : 0.15);
  rig.rightArm.rotation.z =
    (p.attackPulse > 0 ? Math.sin(p.attackPulse * Math.PI) * 0.5 : 0) + flourish * 0.35;

  // Idle breathing + walk bob + forward lean
  const bob =
    p.speedRatio > 0.05
      ? Math.abs(Math.sin(walkCycle)) * 0.08
      : Math.sin(p.time * 2.6) * 0.03 + Math.abs(flourish) * 0.12;
  rig.body.position.y = 0.72 + bob;
  rig.body.rotation.x = p.speedRatio * 0.16 + (p.ultTimer > 0 ? 0.25 : 0) + (dashing ? 0.42 : 0);

  // Cape flutter
  rig.cape.rotation.x =
    0.16 + p.speedRatio * 0.45 + (dashing ? 0.55 : 0) + Math.sin(p.time * 7.5) * (0.06 + p.speedRatio * 0.12);

  // Subtle head stabilization + idle look
  rig.head.rotation.y = Math.sin(p.time * 1.6) * 0.08;
  rig.head.rotation.x = Math.sin(p.time * 2.1) * 0.04;

  // Weapon pivot hover for Saint & Astrologer
  if (p.heroId === 'astrologer') {
    rig.weaponPivot.position.y = -0.38 + Math.sin(p.time * 3.8) * 0.06;
    rig.weaponPivot.rotation.y = Math.sin(p.time * 2.0) * 0.18;
  } else if (p.heroId === 'saint') {
    rig.weaponPivot.rotation.z = Math.sin(p.time * 2.4) * 0.08;
  }

  // Aura ring & evolved katana spin
  rig.auraRing.rotation.y = p.time * (p.heroId === 'saint' ? 0.8 : 1.4);
  if (rig.katanaOrbit) {
    rig.katanaOrbit.rotation.y = p.time * 5.8;
  }
}
