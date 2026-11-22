import * as THREE from 'three';
import type { ArenaObstacle, ObstacleKind } from '../core/types';
import type { ProceduralTexturePack } from './Materials';

export interface AnimatedProp {
  mesh: THREE.Object3D;
  kind: 'brazier' | 'pumpkin' | 'chest';
  flame?: THREE.Mesh;
  light?: THREE.PointLight;
  lidPivot?: THREE.Group;
  opened?: boolean;
  openProgress?: number;
}

export function buildObstacleMesh(
  obs: ArenaObstacle,
  textures: ProceduralTexturePack,
  accentColor: number
): { group: THREE.Group; animProp?: AnimatedProp } {
  const group = new THREE.Group();
  group.position.set(obs.x, 0, obs.z);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x525663,
    map: textures.carvedStone,
    roughness: 0.85,
    metalness: 0.08,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x383d47,
    map: textures.metalBrushed,
    roughness: 0.35,
    metalness: 0.82,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b4428,
    map: textures.woodGrain,
    roughness: 0.78,
    metalness: 0.06,
  });

  if (obs.kind === 'pillar') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 2, 0.55, obs.radius * 2), stoneMat);
    plinth.position.y = 0.275;
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(obs.radius * 0.75, obs.radius * 0.85, obs.height - 0.8, 10),
      stoneMat
    );
    shaft.position.y = 0.55 + (obs.height - 0.8) / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;

    const capital = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 1.9, 0.38, obs.radius * 1.9), stoneMat);
    capital.position.y = obs.height - 0.19;
    capital.rotation.y = 0.22;
    capital.castShadow = true;

    group.add(plinth, shaft, capital);
    return { group };
  }

  if (obs.kind === 'obelisk') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 1.9, 0.45, obs.radius * 1.9), stoneMat);
    base.position.y = 0.225;
    base.castShadow = true;

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(obs.radius * 0.25, obs.radius * 0.78, obs.height - 0.45, 4),
      stoneMat
    );
    spire.position.y = 0.45 + (obs.height - 0.45) / 2;
    spire.rotation.y = Math.PI / 4;
    spire.castShadow = true;

    const runeBand = new THREE.Mesh(
      new THREE.CylinderGeometry(obs.radius * 0.62, obs.radius * 0.66, 0.16, 4),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: new THREE.Color(accentColor),
        emissiveIntensity: 1.1,
        roughness: 0.3,
      })
    );
    runeBand.position.y = obs.height * 0.55;
    runeBand.rotation.y = Math.PI / 4;

    group.add(base, spire, runeBand);
    return { group };
  }

  if (obs.kind === 'brazier') {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(obs.radius * 0.9, obs.radius * 0.45, 0.75, 10), ironMat);
    bowl.position.y = 0.65;
    bowl.castShadow = true;
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(obs.radius * 0.5, obs.radius * 0.85, 0.4, 6), ironMat);
    stand.position.y = 0.2;
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(obs.radius * 0.58, 0.95, 8),
      new THREE.MeshStandardMaterial({
        color: 0xffa838,
        emissive: 0xff5a1f,
        emissiveIntensity: 2.0,
        roughness: 0.3,
      })
    );
    flame.position.y = 1.35;
    group.add(stand, bowl, flame);
    return {
      group,
      animProp: { mesh: group, kind: 'brazier', flame },
    };
  }

  if (obs.kind === 'pumpkin') {
    const pMat = new THREE.MeshStandardMaterial({ color: 0xe6681c, roughness: 0.55, metalness: 0.05 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xffd24d,
      emissive: 0xff8c1a,
      emissiveIntensity: 1.9,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(obs.radius * 0.95, 12, 10), pMat);
    body.scale.set(1.1, 0.82, 1.1);
    body.position.y = obs.radius * 0.72;
    body.castShadow = true;

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.14, 0.32, 6),
      new THREE.MeshStandardMaterial({ color: 0x3b5926, roughness: 0.8 })
    );
    stem.position.y = obs.radius * 1.45;
    stem.rotation.z = 0.18;

    const eyeL = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.14, 3), glowMat);
    eyeL.position.set(-0.22, obs.radius * 0.85, obs.radius * 0.92);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.22;
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.08), glowMat);
    mouth.position.set(0, obs.radius * 0.55, obs.radius * 0.94);

    group.add(body, stem, eyeL, eyeR, mouth);
    return {
      group,
      animProp: { mesh: group, kind: 'pumpkin', flame: mouth },
    };
  }

  // Crate / Barrel cluster
  const crate = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 1.5, obs.height, obs.radius * 1.5), woodMat);
  crate.position.y = obs.height / 2;
  crate.castShadow = true;
  crate.receiveShadow = true;
  const strap = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 1.56, 0.14, obs.radius * 1.56), ironMat);
  strap.position.y = obs.height * 0.72;
  group.add(crate, strap);
  return { group };
}

export function buildChestModel(textures: ProceduralTexturePack): {
  group: THREE.Group;
  lidPivot: THREE.Group;
  glowRing: THREE.Mesh;
} {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x61381c,
    map: textures.woodGrain,
    roughness: 0.7,
    metalness: 0.1,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe5b74c,
    roughness: 0.25,
    metalness: 0.9,
    emissive: 0x805610,
    emissiveIntensity: 0.45,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.75), woodMat);
  base.position.y = 0.275;
  base.castShadow = true;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 0.8), goldMat);
  trim.position.y = 0.52;

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.55, -0.375);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.28, 0.76), woodMat);
  lid.position.set(0, 0.14, 0.375);
  lid.castShadow = true;
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.08), goldMat);
  clasp.position.set(0, 0.04, 0.76);
  lidPivot.add(lid, clasp);

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.05, 24),
    new THREE.MeshBasicMaterial({ color: 0xffcf56, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.03;

  group.add(base, trim, lidPivot, glowRing);
  return { group, lidPivot, glowRing };
}

export function generateArenaObstacles(
  arenaRadius: number,
  isHalloween: boolean
): ArenaObstacle[] {
  const obstacles: ArenaObstacle[] = [];
  let nextId = 1;

  // Inner gothic colonnade ring (6 pillars)
  const innerR = 13.5;
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI * 2) / 6 + 0.3;
    obstacles.push({
      id: nextId++,
      kind: i % 2 === 0 ? 'pillar' : 'obelisk',
      x: Math.cos(ang) * innerR,
      z: Math.sin(ang) * innerR,
      radius: 1.15,
      height: i % 2 === 0 ? 4.4 : 3.8,
      blocksProjectiles: true,
    });
  }

  // Mid ring braziers + crates/pumpkins
  const midR = 25;
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI * 2) / 8 + 0.15;
    let kind: ObstacleKind = i % 2 === 0 ? 'brazier' : 'crate';
    if (isHalloween && i % 2 === 1) kind = 'pumpkin';
    obstacles.push({
      id: nextId++,
      kind,
      x: Math.cos(ang) * midR,
      z: Math.sin(ang) * midR,
      radius: kind === 'brazier' ? 0.95 : 1.05,
      height: kind === 'brazier' ? 1.8 : 1.3,
      blocksProjectiles: false,
    });
  }

  // Outer ruined pillars before perimeter
  const outerR = arenaRadius - 7.5;
  for (let i = 0; i < 10; i++) {
    const ang = (i * Math.PI * 2) / 10;
    const kind: ObstacleKind = isHalloween && i % 3 === 0 ? 'pumpkin' : 'pillar';
    obstacles.push({
      id: nextId++,
      kind,
      x: Math.cos(ang) * outerR,
      z: Math.sin(ang) * outerR,
      radius: 1.25,
      height: kind === 'pumpkin' ? 1.6 : 4.8,
      blocksProjectiles: kind === 'pillar',
    });
  }

  return obstacles;
}
