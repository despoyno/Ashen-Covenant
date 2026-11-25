import * as THREE from 'three/webgpu';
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
  | 'orbital_tome';

export interface WeaponShowcaseRig {
  root: THREE.Group;
  innerSpin: THREE.Group;
}

export function buildWeaponShowcaseModel(
  weaponKey: ShowcaseWeaponKey,
  textures: ProceduralTexturePack
): WeaponShowcaseRig {
  const root = new THREE.Group();
  const innerSpin = new THREE.Group();
  root.add(innerSpin);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xd9e3f0,
    map: textures.metalBrushed,
    roughness: 0.18,
    metalness: 0.94,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x2c3240,
    map: textures.metalBrushed,
    roughness: 0.32,
    metalness: 0.85,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9ae54,
    map: textures.metalBrushed,
    roughness: 0.24,
    metalness: 0.9,
  });

  const makeGlow = (hex: number) =>
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(hex),
      emissiveIntensity: 2.0,
      roughness: 0.15,
    });

  if (weaponKey === 'hero_paladin') {
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.1, 0);
    bladeShape.lineTo(0.1, 0);
    bladeShape.lineTo(0.08, 1.45);
    bladeShape.lineTo(0, 1.75);
    bladeShape.lineTo(-0.08, 1.45);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    blade.position.set(0, -0.55, -0.018);

    const runeCore = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.15, 0.055), makeGlow(0x4ee8ff));
    runeCore.position.y = 0.2;

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.11), goldMat);
    guard.position.y = -0.55;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.038, 0.42, 10), darkMetalMat);
    grip.position.y = -0.78;
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), goldMat);
    pommel.position.y = -1.02;

    innerSpin.add(blade, runeCore, guard, grip, pommel);
    innerSpin.rotation.z = -0.22;
  } else if (weaponKey === 'hero_saint') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 2.05, 12), goldMat);
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.095, 0.095), goldMat);
    crossBar.position.y = 0.56;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.028, 10, 28), goldMat);
    halo.position.y = 0.56;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), makeGlow(0xf4cf6b));
    gem.position.y = 0.56;
    innerSpin.add(shaft, crossBar, halo, gem);
    innerSpin.rotation.z = 0.16;
  } else if (weaponKey === 'hero_astrologer') {
    const coverMat = new THREE.MeshStandardMaterial({ color: 0x3b235a, roughness: 0.38, metalness: 0.48 });
    const pageMat = new THREE.MeshStandardMaterial({ color: 0xf4ead5, roughness: 0.78 });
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
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 0), makeGlow(0x62b6ff));
    orb.position.set(0, 0.52, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 8, 28), goldMat);
    ring.position.copy(orb.position);
    ring.rotation.x = 0.9;
    innerSpin.add(spine, lCov, rCov, lPag, rPag, orb, ring);
    innerSpin.rotation.x = 0.35;
  } else if (weaponKey === 'shurikens') {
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
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), makeGlow(0x70c4ff));
    innerSpin.add(core);
  } else if (weaponKey === 'aegis') {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.78, 0.07), darkMetalMat);
      plate.position.set(Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48);
      plate.rotation.y = -a + Math.PI / 2;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), makeGlow(0x4fc3f7));
      gem.position.set(Math.cos(a) * 0.54, 0.04, Math.sin(a) * 0.54);
      innerSpin.add(plate, gem);
    }
  } else if (weaponKey === 'holy_flask') {
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xffe49c,
      emissive: 0xff9d2e,
      emissiveIntensity: 0.75,
      roughness: 0.15,
      metalness: 0.25,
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
  } else if (weaponKey === 'death_scythe') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 2.15, 10), darkMetalMat);
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), makeGlow(0xc874ff));
    head.position.y = 0.92;
    const blade = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.06, 8, 20, Math.PI * 0.85), steelMat);
    blade.position.set(0.35, 0.65, 0);
    blade.rotation.z = 0.4;
    innerSpin.add(pole, head, blade);
    innerSpin.rotation.z = 0.2;
  } else if (weaponKey === 'storm_orb') {
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), makeGlow(0x70e4ff));
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 8, 32), goldMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.02, 8, 32), steelMat);
    r2.rotation.x = Math.PI / 2.2;
    r1.rotation.y = Math.PI / 4;
    innerSpin.add(core, r1, r2);
  } else if (weaponKey === 'toxic_needles') {
    for (let i = -2; i <= 2; i++) {
      const needle = new THREE.Mesh(new THREE.ConeGeometry(0.06, 1.15, 6), makeGlow(0x63d455));
      needle.position.set(i * 0.16, Math.abs(i) * -0.05, 0);
      needle.rotation.z = -i * 0.12;
      innerSpin.add(needle);
    }
  } else if (weaponKey === 'caltrops') {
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
  } else {
    // orbital_tome
    const coreBook = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.12), darkMetalMat);
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), makeGlow(0xd96b9a));
    emblem.position.z = 0.08;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.022, 8, 32), goldMat);
    ring.rotation.x = Math.PI / 2.4;
    innerSpin.add(coreBook, emblem, ring);
  }

  return { root, innerSpin };
}
