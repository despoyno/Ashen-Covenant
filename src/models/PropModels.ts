import * as THREE from 'three/webgpu';
import type { ArenaObstacle, ObstacleKind } from '../core/types';
import type { ProceduralTexturePack } from './Materials';

export interface AnimatedProp {
  obsId?: number;
  mesh: THREE.Group;
  kind: 'brazier' | 'pumpkin' | 'crate' | 'obelisk' | 'chest' | 'altar';
  flame?: THREE.Mesh;
  runeBand?: THREE.Mesh;
  light?: THREE.PointLight;
  lidPivot?: THREE.Group;
  hoverRing?: THREE.Mesh;
  shakeTimer?: number;
  opened?: boolean;
  openProgress?: number;
}

export function buildObstacleMesh(
  obs: ArenaObstacle,
  textures: ProceduralTexturePack,
  accentColor: number,
  zoneId = 1
): { group: THREE.Group; animProp?: AnimatedProp } {
  const group = new THREE.Group();
  group.position.set(obs.x, 0, obs.z);

  const zoneStonePalette: Record<number, number> = {
    1: 0x5c5b63, // weathered borderland stone
    2: 0x3b4d3e, // mossy abbey limestone
    3: 0x342826, // scorched ash basalt
    4: 0x38324c, // dark amethyst bastion slate
    5: 0x1e1629, // void obsidian glass
  };
  const zoneFlameColor: Record<number, number> = {
    1: 0xff6b24,
    2: 0x52d669,
    3: 0xff451a,
    4: 0xa25eff,
    5: 0xe6355e,
  };

  const stoneMat = new THREE.MeshStandardMaterial({
    color: zoneStonePalette[zoneId] ?? 0x565b69,
    map: textures.carvedStone,
    roughness: zoneId === 5 ? 0.35 : 0.85,
    metalness: zoneId === 5 ? 0.45 : 0.08,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: zoneId === 3 ? 0x2a1f1e : zoneId === 5 ? 0x241d30 : 0x3b404c,
    map: textures.metalBrushed,
    roughness: 0.34,
    metalness: 0.84,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: zoneId === 2 ? 0x4c5838 : zoneId === 3 ? 0x4a2f22 : 0x744a2c,
    map: textures.woodGrain,
    roughness: 0.78,
    metalness: 0.06,
  });

  // Subtle interactive highlight ring on floor (hidden unless hovered or ready!)
  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(obs.radius + 0.14, obs.radius + 0.32, 24),
    new THREE.MeshBasicMaterial({
      color: obs.kind === 'brazier' ? zoneFlameColor[zoneId] ?? 0xff8c2b : obs.kind === 'obelisk' ? accentColor : 0xd9b266,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.position.y = 0.04;
  group.add(hoverRing);

  if (obs.kind === 'pillar') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 2, 0.55, obs.radius * 2), stoneMat);
    plinth.position.y = 0.275;
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const sides = zoneId === 5 ? 6 : zoneId === 4 ? 4 : 10;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(obs.radius * (zoneId === 5 ? 0.55 : 0.75), obs.radius * 0.88, obs.height - 0.8, sides),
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

    if (zoneId === 3 || zoneId === 5) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(obs.radius * 0.82, 0.06, 6, 16),
        new THREE.MeshStandardMaterial({
          color: accentColor,
          emissive: new THREE.Color(accentColor),
          emissiveIntensity: 1.5,
        })
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = obs.height * 0.52;
      group.add(band);
    }
    return { group };
  }

  if (obs.kind === 'obelisk') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 1.9, 0.45, obs.radius * 1.9), stoneMat);
    base.position.y = 0.225;
    base.castShadow = true;

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(obs.radius * 0.25, obs.radius * 0.78, obs.height - 0.45, zoneId === 5 ? 6 : 4),
      stoneMat
    );
    spire.position.y = 0.45 + (obs.height - 0.45) / 2;
    spire.rotation.y = Math.PI / 4;
    spire.castShadow = true;

    const runeBand = new THREE.Mesh(
      new THREE.CylinderGeometry(obs.radius * 0.63, obs.radius * 0.67, 0.2, 4),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: new THREE.Color(accentColor),
        emissiveIntensity: 1.45,
        roughness: 0.25,
      })
    );
    runeBand.position.y = obs.height * 0.56;
    runeBand.rotation.y = Math.PI / 4;

    group.add(base, spire, runeBand);
    return {
      group,
      animProp: { obsId: obs.id, mesh: group, kind: 'obelisk', runeBand, hoverRing },
    };
  }

  if (obs.kind === 'brazier') {
    const fCol = zoneFlameColor[zoneId] ?? 0xff6b24;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(obs.radius * 0.9, obs.radius * 0.45, 0.75, 10), ironMat);
    bowl.position.y = 0.65;
    bowl.castShadow = true;
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(obs.radius * 0.5, obs.radius * 0.85, 0.4, 6), ironMat);
    stand.position.y = 0.2;
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(obs.radius * 0.58, 0.98, 8),
      new THREE.MeshStandardMaterial({
        color: fCol,
        emissive: fCol,
        emissiveIntensity: 2.1,
        roughness: 0.3,
      })
    );
    flame.position.y = 1.35;
    group.add(stand, bowl, flame);
    return {
      group,
      animProp: { obsId: obs.id, mesh: group, kind: 'brazier', flame, hoverRing },
    };
  }

  if (obs.kind === 'pumpkin') {
    const pMat = new THREE.MeshStandardMaterial({ color: 0xeb6c1e, roughness: 0.52, metalness: 0.05 });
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
      animProp: { obsId: obs.id, mesh: group, kind: 'pumpkin', flame: mouth, hoverRing, shakeTimer: 0 },
    };
  }

  // Destructible Crate / Ossuary Coffer / Void Cluster
  const crate = new THREE.Mesh(
    zoneId === 5
      ? new THREE.OctahedronGeometry(obs.radius * 0.95, 0)
      : new THREE.BoxGeometry(obs.radius * 1.5, obs.height, obs.radius * 1.5),
    zoneId === 5
      ? new THREE.MeshStandardMaterial({
          color: 0x5c2642,
          emissive: 0xb8285c,
          emissiveIntensity: 0.55,
          roughness: 0.25,
          metalness: 0.6,
        })
      : woodMat
  );
  crate.position.y = obs.height / 2;
  crate.castShadow = true;
  crate.receiveShadow = true;
  if (zoneId !== 5) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 1.56, 0.14, obs.radius * 1.56), ironMat);
    strap.position.y = obs.height * 0.72;
    group.add(strap);
  }
  group.add(crate);
  return {
    group,
    animProp: { obsId: obs.id, mesh: group, kind: 'crate', hoverRing, shakeTimer: 0 },
  };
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

export function buildStoryAltarModel(textures: ProceduralTexturePack): {
  group: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
} {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x3b3352,
    map: textures.carvedStone,
    roughness: 0.7,
    metalness: 0.2,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 1.1, 8), stoneMat);
  base.position.y = 0.55;
  base.castShadow = true;

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({
      color: 0xc278ff,
      emissive: 0x9b30ff,
      emissiveIntensity: 1.8,
      roughness: 0.15,
      metalness: 0.4,
    })
  );
  crystal.position.y = 1.65;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.35, 1.55, 28),
    new THREE.MeshBasicMaterial({
      color: 0xc278ff,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;

  group.add(base, crystal, ring);
  return { group, crystal, ring };
}

export function generateArenaObstacles(
  arenaRadius: number,
  isHalloween: boolean
): ArenaObstacle[] {
  const obstacles: ArenaObstacle[] = [];
  let nextId = 1;

  // Inner gothic colonnade ring (6 pillars / interactive obelisks)
  const innerR = 13.5;
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI * 2) / 6 + 0.3;
    const kind: ObstacleKind = i % 2 === 0 ? 'pillar' : 'obelisk';
    obstacles.push({
      id: nextId++,
      kind,
      x: Math.cos(ang) * innerR,
      z: Math.sin(ang) * innerR,
      radius: 1.15,
      height: i % 2 === 0 ? 4.4 : 3.8,
      blocksProjectiles: true,
      cooldown: 0,
    });
  }

  // Mid ring interactive braziers + destructible crates/pumpkins
  const midR = 23.5;
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI * 2) / 8 + 0.15;
    let kind: ObstacleKind = i % 2 === 0 ? 'brazier' : 'crate';
    if (isHalloween && i % 2 === 1) kind = 'pumpkin';
    const isDestructible = kind === 'crate' || kind === 'pumpkin';
    obstacles.push({
      id: nextId++,
      kind,
      x: Math.cos(ang) * midR,
      z: Math.sin(ang) * midR,
      radius: kind === 'brazier' ? 0.95 : 1.05,
      height: kind === 'brazier' ? 1.8 : 1.3,
      blocksProjectiles: false,
      hp: isDestructible ? 3 : undefined,
      maxHp: isDestructible ? 3 : undefined,
      cooldown: 0,
      destroyed: false,
    });
  }

  // Outer ruined pillars before perimeter
  const outerR = arenaRadius - 7.5;
  for (let i = 0; i < 10; i++) {
    const ang = (i * Math.PI * 2) / 10;
    const kind: ObstacleKind = isHalloween && i % 3 === 0 ? 'pumpkin' : 'pillar';
    const isDestructible = kind === 'pumpkin';
    obstacles.push({
      id: nextId++,
      kind,
      x: Math.cos(ang) * outerR,
      z: Math.sin(ang) * outerR,
      radius: 1.25,
      height: kind === 'pumpkin' ? 1.6 : 4.8,
      blocksProjectiles: kind === 'pillar',
      hp: isDestructible ? 3 : undefined,
      maxHp: isDestructible ? 3 : undefined,
      destroyed: false,
    });
  }

  return obstacles;
}

function hashChunk(cx: number, cz: number, salt: number): number {
  let h = (cx * 374761393 + cz * 668265263 + salt * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function generateChunkObstacles(
  cx: number,
  cz: number,
  chunkSize: number,
  isHalloween: boolean
): ArenaObstacle[] {
  const obstacles: ArenaObstacle[] = [];
  const baseX = cx * chunkSize;
  const baseZ = cz * chunkSize;
  const idBase = ((cx + 500) * 1000 + (cz + 500)) * 20;

  // Keep player spawn origin (chunk 0,0 center) safe & clear within 5.5m
  const count = cx === 0 && cz === 0 ? 5 : 4 + Math.floor(hashChunk(cx, cz, 1) * 3);

  for (let i = 0; i < count; i++) {
    const rx = (hashChunk(cx, cz, i * 7 + 2) - 0.5) * (chunkSize - 5);
    const rz = (hashChunk(cx, cz, i * 7 + 3) - 0.5) * (chunkSize - 5);
    const x = baseX + rx;
    const z = baseZ + rz;
    if (Math.hypot(x, z) < 6.0) continue;

    // Avoid clustering too closely inside the chunk
    let overlaps = false;
    for (const prev of obstacles) {
      if (Math.hypot(prev.x - x, prev.z - z) < 4.5) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    const roll = hashChunk(cx, cz, i * 7 + 5);
    let kind: ObstacleKind;
    if (roll < 0.34) kind = 'pillar';
    else if (roll < 0.52) kind = 'obelisk';
    else if (roll < 0.72) kind = 'brazier';
    else kind = isHalloween && roll > 0.84 ? 'pumpkin' : 'crate';

    const isDestructible = kind === 'crate' || kind === 'pumpkin';
    obstacles.push({
      id: idBase + i,
      kind,
      x,
      z,
      radius: kind === 'pillar' || kind === 'obelisk' ? 1.15 : kind === 'brazier' ? 0.95 : 1.05,
      height: kind === 'pillar' ? 4.4 : kind === 'obelisk' ? 3.8 : kind === 'brazier' ? 1.8 : 1.35,
      blocksProjectiles: kind === 'pillar' || kind === 'obelisk',
      hp: isDestructible ? 3 : undefined,
      maxHp: isDestructible ? 3 : undefined,
      cooldown: 0,
      destroyed: false,
    });
  }

  return obstacles;
}
