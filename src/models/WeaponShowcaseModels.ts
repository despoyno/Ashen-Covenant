import * as THREE from 'three';
import type { PassiveId, UniversalWeaponId } from '../core/types';
import type { ProceduralTexturePack } from './Materials';

export type ShowcaseWeaponKey =
  | 'hero_paladin'
  | 'hero_saint'
  | 'hero_astrologer'
  | 'shurikens'
  | 'aegis'
  | 'holy_flask'
  | 'death_scythe'
  | 'storm_orb'
  | 'toxic_needles'
  | 'caltrops'
  | 'orbital_tome'
  | UniversalWeaponId;

export type ShowcaseItemKey = ShowcaseWeaponKey | PassiveId;

export interface WeaponShowcaseRig {
  root: THREE.Group;
  innerSpin: THREE.Group;
}

export function buildWeaponShowcaseModel(
  itemKey: ShowcaseItemKey,
  textures: ProceduralTexturePack
): WeaponShowcaseRig {
  const root = new THREE.Group();
  const innerSpin = new THREE.Group();
  root.add(innerSpin);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xc8d2de,
    map: textures.metalBrushed,
    roughness: 0.34,
    metalness: 0.78,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f3a,
    map: textures.metalBrushed,
    roughness: 0.46,
    metalness: 0.72,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xc9a050,
    map: textures.metalBrushed,
    roughness: 0.36,
    metalness: 0.76,
  });
  const crimsonClothMat = new THREE.MeshStandardMaterial({
    color: 0x621c22,
    map: textures.leatherGrain,
    roughness: 0.84,
    metalness: 0.08,
  });

  const makeGlow = (hex: number, intensity = 0.95) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      emissive: new THREE.Color(hex),
      emissiveIntensity: intensity,
      roughness: 0.32,
      metalness: 0.12,
    });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3b2419,
    map: textures.leatherGrain,
    roughness: 0.82,
    metalness: 0.08,
  });

  if (itemKey === 'hero_paladin') {
    // Sculpted Gothic Greatsword: tapered beveled blade, pierced ricasso arch, crimson fuller & crossguard
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.085, 0);
    bladeShape.lineTo(0.085, 0);
    bladeShape.lineTo(0.12, 0.24);
    bladeShape.lineTo(0.098, 1.38);
    bladeShape.lineTo(0, 1.8);
    bladeShape.lineTo(-0.098, 1.38);
    bladeShape.lineTo(-0.12, 0.24);
    bladeShape.closePath();

    // Pierced cathedral window cutout at the ricasso
    const ricassoHole = new THREE.Path();
    ricassoHole.moveTo(-0.042, 0.14);
    ricassoHole.lineTo(0.042, 0.14);
    ricassoHole.lineTo(0.036, 0.34);
    ricassoHole.lineTo(0, 0.43);
    ricassoHole.lineTo(-0.036, 0.34);
    ricassoHole.closePath();
    bladeShape.holes.push(ricassoHole);

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    blade.position.set(0, -0.52, -0.016);

    const fullerSpine = new THREE.Mesh(new THREE.BoxGeometry(0.044, 1.05, 0.072), darkMetalMat);
    fullerSpine.position.y = 0.42;
    const crimsonGlowMat = makeGlow(0xb82430, 0.92);
    const runeVein = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.92, 0.078), crimsonGlowMat);
    runeVein.position.y = 0.43;

    // Flared gothic crossguard + upturned quillons + crimson heart gem
    const guardCore = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.085, 0.12), darkMetalMat);
    guardCore.position.y = -0.52;
    const guardGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), crimsonGlowMat);
    guardGem.position.set(0, -0.52, 0.04);
    innerSpin.add(guardCore, guardGem);
    [-1, 1].forEach((s) => {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 6), goldMat);
      wing.position.set(s * 0.37, -0.45, 0);
      wing.rotation.z = s * -0.55;
      const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), goldMat);
      rivet.position.set(s * 0.2, -0.52, 0.058);
      innerSpin.add(wing, rivet);
    });

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.44, 12), leatherMat);
    grip.position.y = -0.78;
    for (let r = 0; r < 5; r++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 6, 12), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.62 - r * 0.08;
      innerSpin.add(ring);
    }
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), darkMetalMat);
    pommel.position.y = -1.04;
    const pommelCap = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), crimsonGlowMat);
    pommelCap.position.y = -1.09;

    innerSpin.add(blade, fullerSpine, runeVein, grip, pommel, pommelCap);
    innerSpin.rotation.z = -0.22;
  } else if (itemKey === 'hero_saint') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 2.08, 12), goldMat);
    const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.46, 12), leatherMat);
    gripWrap.position.y = -0.25;
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.09, 0.09), goldMat);
    crossBar.position.y = 0.56;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 10, 28), goldMat);
    halo.position.y = 0.56;
    const haloInner = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.016, 8, 22), makeGlow(0xe6be65, 0.9));
    haloInner.position.y = 0.56;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), makeGlow(0xf0d88b, 0.95));
    gem.position.y = 0.56;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 6), goldMat);
    finial.position.y = 1.12;
    const ferrule = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 8), darkMetalMat);
    ferrule.rotation.x = Math.PI;
    ferrule.position.y = -1.14;
    innerSpin.add(shaft, gripWrap, crossBar, halo, haloInner, gem, finial, ferrule);
    innerSpin.rotation.z = 0.16;
  } else if (itemKey === 'hero_astrologer') {
    const coverMat = new THREE.MeshStandardMaterial({
      color: 0x3b235a,
      map: textures.leatherGrain,
      roughness: 0.56,
      metalness: 0.28,
    });
    const pageMat = new THREE.MeshStandardMaterial({ color: 0xeadec6, roughness: 0.84 });
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.92), goldMat);
    const lCov = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.92), coverMat);
    lCov.position.set(-0.28, 0.04, 0);
    lCov.rotation.z = -0.22;
    const rCov = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.92), coverMat);
    rCov.position.set(0.28, 0.04, 0);
    rCov.rotation.z = 0.22;
    const lPag = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.045, 0.84), pageMat);
    lPag.position.set(-0.26, 0.075, 0);
    lPag.rotation.z = -0.22;
    const rPag = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.045, 0.84), pageMat);
    rPag.position.set(0.26, 0.075, 0);
    rPag.rotation.z = 0.22;
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 0), makeGlow(0x529cd9, 0.92));
    orb.position.set(0, 0.52, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 8, 28), goldMat);
    ring.position.copy(orb.position);
    ring.rotation.x = 0.9;
    innerSpin.add(spine, lCov, rCov, lPag, rPag, orb, ring);
    innerSpin.rotation.x = 0.35;
  } else if (itemKey === 'shurikens') {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 16), darkMetalMat);
    hub.rotation.x = Math.PI / 2;
    innerSpin.add(hub);
    for (let i = 0; i < 4; i++) {
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 4), steelMat);
      const a = (i * Math.PI) / 2;
      prong.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0);
      prong.rotation.z = a - Math.PI / 2;
      innerSpin.add(prong);
    }
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), makeGlow(0x5fa2cf, 0.9));
    innerSpin.add(core);
  } else if (itemKey === 'aegis') {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.78, 0.07), darkMetalMat);
      plate.position.set(Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48);
      plate.rotation.y = -a + Math.PI / 2;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), makeGlow(0x4ea0c8, 0.9));
      gem.position.set(Math.cos(a) * 0.54, 0.04, Math.sin(a) * 0.54);
      innerSpin.add(plate, gem);
    }
  } else if (itemKey === 'holy_flask') {
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xe6c882,
      emissive: 0xb87022,
      emissiveIntensity: 0.6,
      roughness: 0.25,
      metalness: 0.22,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 16), glassMat);
    body.position.y = -0.1;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.36, 12), goldMat);
    neck.position.y = 0.34;
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.15, 12), darkMetalMat);
    cork.position.y = 0.56;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.02, 8, 28), goldMat);
    halo.rotation.x = Math.PI / 2.6;
    innerSpin.add(body, neck, cork, halo);
  } else if (itemKey === 'death_scythe') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 2.15, 10), darkMetalMat);
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), makeGlow(0xa35cd4, 0.88));
    head.position.y = 0.92;
    const blade = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.06, 8, 20, Math.PI * 0.85), steelMat);
    blade.position.set(0.35, 0.65, 0);
    blade.rotation.z = 0.4;
    innerSpin.add(pole, head, blade);
    innerSpin.rotation.z = 0.2;
  } else if (itemKey === 'storm_orb') {
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), makeGlow(0x5da9cc, 0.92));
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 8, 32), goldMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.02, 8, 32), steelMat);
    r2.rotation.x = Math.PI / 2.2;
    r1.rotation.y = Math.PI / 4;
    innerSpin.add(core, r1, r2);
  } else if (itemKey === 'toxic_needles') {
    for (let i = -2; i <= 2; i++) {
      const needle = new THREE.Mesh(new THREE.ConeGeometry(0.06, 1.15, 6), makeGlow(0x4f9f48, 0.85));
      needle.position.set(i * 0.16, Math.abs(i) * -0.05, 0);
      needle.rotation.z = -i * 0.12;
      innerSpin.add(needle);
    }
  } else if (itemKey === 'caltrops') {
    for (let i = 0; i < 6; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.62, 5), steelMat);
      if (i < 4) {
        const a = (i * Math.PI) / 2;
        spike.position.set(Math.cos(a) * 0.25, -0.05, Math.sin(a) * 0.25);
        spike.rotation.z = Math.cos(a) * -1.1;
        spike.rotation.x = Math.sin(a) * 1.1;
      } else {
        spike.position.y = i === 4 ? 0.28 : -0.28;
        if (i === 5) spike.rotation.x = Math.PI;
      }
      innerSpin.add(spike);
    }
  } else if (itemKey === 'orbital_tome') {
    const coreBook = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.12), darkMetalMat);
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), makeGlow(0xb85880, 0.88));
    emblem.position.z = 0.08;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.022, 8, 32), goldMat);
    ring.rotation.x = Math.PI / 2.4;
    innerSpin.add(coreBook, emblem, ring);
  } else if (itemKey === 'cooldown') {
    // Haste Seal — iron hourglass & chronometer bezel
    const topPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.07, 16), goldMat);
    topPlate.position.y = 0.56;
    const botPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.46, 0.07, 16), goldMat);
    botPlate.position.y = -0.56;
    const coneTop = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.54, 16), makeGlow(0x4b87ad, 0.72));
    coneTop.rotation.x = Math.PI;
    coneTop.position.y = 0.27;
    const coneBot = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.54, 16), makeGlow(0x4b87ad, 0.72));
    coneBot.position.y = -0.27;
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.028, 8, 28), darkMetalMat);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.12, 8), darkMetalMat);
      rod.position.set(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4);
      innerSpin.add(rod);
    }
    innerSpin.add(topPlate, botPlate, coneTop, coneBot, bezel);
  } else if (itemKey === 'projectile_speed') {
    // Gale Sigil — triple winged feather crest
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.032, 8, 28), goldMat);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), makeGlow(0x63a39a, 0.82));
    innerSpin.add(ring, core);
    for (let i = -1; i <= 1; i++) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.85, 5), steelMat);
      wing.position.set(i * 0.24, Math.abs(i) * -0.1, 0);
      wing.rotation.z = -i * 0.35 - 0.15;
      innerSpin.add(wing);
    }
    innerSpin.rotation.z = -0.25;
  } else if (itemKey === 'damage') {
    // Titan Blood — spiked crimson gauntlet crest & bloodstone heart
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.76, 0.12), darkMetalMat);
    const bloodGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), makeGlow(0xa8202c, 0.92));
    bloodGem.position.z = 0.09;
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.03, 6, 6), goldMat);
    frame.position.z = 0.05;
    innerSpin.add(plate, bloodGem, frame);
    for (let i = 0; i < 4; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.32, 4), steelMat);
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      spike.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.02);
      spike.rotation.z = a - Math.PI / 2;
      innerSpin.add(spike);
    }
  } else if (itemKey === 'duration') {
    // Lingering Echo — twin interlocking bronze astrolabe pendulums
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.034, 8, 28), goldMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.026, 8, 24), darkMetalMat);
    r2.rotation.y = Math.PI / 2.6;
    const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), makeGlow(0x9b71c4, 0.85));
    const bob = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 6), goldMat);
    bob.rotation.x = Math.PI;
    bob.position.y = -0.68;
    innerSpin.add(r1, r2, drop, bob);
  } else if (itemKey === 'max_hp') {
    // Vitality — gothic iron-rimmed reliquary heart chalice
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.24, 0.56, 14), darkMetalMat);
    cup.position.y = 0.14;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.035, 8, 22), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.42;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.28, 0.56, 12), goldMat);
    stem.position.y = -0.38;
    const bloodOrb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), makeGlow(0x9f2c34, 0.86));
    bloodOrb.position.y = 0.36;
    innerSpin.add(cup, rim, stem, bloodOrb);
  } else if (itemKey === 'regen') {
    // Living Flesh — intertwined thorny crimson & emerald relic cross
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 0.12), darkMetalMat);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.12), darkMetalMat);
    hBar.position.y = 0.14;
    const vineRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.032, 8, 24), makeGlow(0x4b8e58, 0.8));
    vineRing.position.y = 0.14;
    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), makeGlow(0xc95252, 0.85));
    heart.position.set(0, 0.14, 0.09);
    innerSpin.add(vBar, hBar, vineRing, heart);
  } else if (itemKey === 'false_life') {
    // False Life — cracked porcelain-iron skull mask with violet ember eye sockets
    const cranium = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), steelMat);
    cranium.scale.set(0.9, 1.12, 0.88);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.36), darkMetalMat);
    jaw.position.set(0, -0.34, 0.08);
    const lEye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), makeGlow(0x9a59c9, 0.95));
    lEye.position.set(-0.15, 0.02, 0.34);
    const rEye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), makeGlow(0x9a59c9, 0.95));
    rEye.position.set(0.15, 0.02, 0.34);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 6, 12), goldMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.34;
    innerSpin.add(cranium, jaw, lEye, rEye, crown);
  } else if (itemKey === 'extra_count') {
    // Duplicator — twin mirrored prism rings & brass astrolabe crown
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.036, 8, 28), goldMat);
    innerSpin.add(ring);
    for (let i = -1; i <= 1; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), makeGlow(0xcda14c, 0.88));
      shard.position.set(i * 0.3, Math.abs(i) === 1 ? -0.1 : 0.18, 0);
      shard.scale.set(0.75, 1.45, 0.75);
      innerSpin.add(shard);
    }
  } else if (itemKey === 'move_speed') {
    // Fleetfoot — forged winged iron greave-spur
    const spur = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 6), steelMat);
    spur.rotation.z = -0.7;
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 8, 20), leatherMat);
    strap.rotation.y = Math.PI / 2;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.06), goldMat);
    crest.rotation.z = 0.45;
    crest.position.set(0.18, 0.18, 0);
    const ember = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), makeGlow(0x529ab0, 0.82));
    innerSpin.add(spur, strap, crest, ember);
  } else if (itemKey === 'crit_chance') {
    // Hunter Eye — brass monocle spyglass ring with crimson crosshairs
    const outer = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.045, 8, 28), darkMetalMat);
    const brass = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.025, 8, 24), goldMat);
    const iris = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), makeGlow(0xc43741, 0.94));
    const hPin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.03), crimsonClothMat);
    const vPin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.92, 0.03), crimsonClothMat);
    innerSpin.add(outer, brass, iris, hPin, vPin);
  } else if (itemKey === 'oath_halberd') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 2.35, 10), darkMetalMat);
    const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.56, 4), steelMat);
    spearTip.position.y = 1.28;
    const axeArc = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 8, 18, Math.PI * 0.9), steelMat);
    axeArc.position.set(0.22, 0.72, 0);
    axeArc.rotation.z = -Math.PI * 0.45;
    const rearFluke = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 4), goldMat);
    rearFluke.position.set(-0.18, 0.78, 0);
    rearFluke.rotation.z = Math.PI * 0.52;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 10), goldMat);
    collar.position.y = 0.72;
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 8), crimsonClothMat);
    tassel.position.y = 0.44;
    innerSpin.add(shaft, spearTip, axeArc, rearFluke, collar, tassel);
    innerSpin.rotation.z = -0.22;
  } else if (itemKey === 'mire_trident') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 2.15, 10), darkMetalMat);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.075, 0.075), goldMat);
    cross.position.y = 0.68;
    const midProng = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.68, 6), makeGlow(0x52c46a, 0.85));
    midProng.position.y = 1.05;
    [-1, 1].forEach((s) => {
      const sideProng = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.52, 6), steelMat);
      sideProng.position.set(s * 0.24, 0.94, 0);
      sideProng.rotation.z = s * -0.14;
      innerSpin.add(sideProng);
    });
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), makeGlow(0x76e872, 0.95));
    orb.position.y = 0.66;
    innerSpin.add(shaft, cross, midProng, orb);
    innerSpin.rotation.z = -0.18;
  } else if (itemKey === 'grave_scythe') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 2.28, 10), darkMetalMat);
    const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.065, 8, 22, Math.PI * 0.92), steelMat);
    crescent.position.set(0.38, 0.62, 0);
    crescent.rotation.z = 0.35;
    const runeEdge = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.025, 6, 22, Math.PI * 0.88), makeGlow(0x88e6d4, 0.9));
    runeEdge.position.set(0.38, 0.62, 0.03);
    runeEdge.rotation.z = 0.35;
    const skull = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), goldMat);
    skull.position.y = 0.94;
    innerSpin.add(pole, crescent, runeEdge, skull);
    innerSpin.rotation.z = 0.22;
  } else if (itemKey === 'ancestral_sunlance') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 2.3, 12), goldMat);
    const lance = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.85, 6), makeGlow(0xffe180, 0.9));
    lance.position.y = 1.05;
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.024, 8, 24), goldMat);
    ring1.position.y = 0.56;
    ring1.rotation.x = 0.5;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 8, 20), makeGlow(0xfff2ba, 0.95));
    ring2.position.y = 0.56;
    ring2.rotation.y = 0.8;
    innerSpin.add(shaft, lance, ring1, ring2);
    innerSpin.rotation.z = -0.2;
  } else if (itemKey === 'void_scepter') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 2.05, 10), darkMetalMat);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.028, 8, 18), goldMat);
    crown.position.y = 0.72;
    const voidCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), makeGlow(0xe6355e, 1.05));
    voidCore.position.y = 0.72;
    for (let i = 0; i < 4; i++) {
      const barb = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 4), darkMetalMat);
      const a = (i * Math.PI) / 2;
      barb.position.set(Math.cos(a) * 0.24, 0.82, Math.sin(a) * 0.24);
      barb.rotation.z = Math.cos(a) * -0.4;
      barb.rotation.x = Math.sin(a) * 0.4;
      innerSpin.add(barb);
    }
    innerSpin.add(shaft, crown, voidCore);
    innerSpin.rotation.z = 0.16;
  } else {
    // magnet — Soul Magnet: forged gothic iron horseshoe lodestone with cold steel-blue poles
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.085, 10, 24, Math.PI), darkMetalMat);
    arc.position.y = 0.08;
    const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.16), darkMetalMat);
    lArm.position.set(-0.42, -0.14, 0);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.16), darkMetalMat);
    rArm.position.set(0.42, -0.14, 0);
    const lTip = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.16, 0.17), makeGlow(0x598eb8, 0.9));
    lTip.position.set(-0.42, -0.38, 0);
    const rTip = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.16, 0.17), makeGlow(0xa8323e, 0.9));
    rTip.position.set(0.42, -0.38, 0);
    innerSpin.add(arc, lArm, rArm, lTip, rTip);
  }

  return { root, innerSpin };
}
