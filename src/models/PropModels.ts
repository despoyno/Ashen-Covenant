import * as THREE from 'three/webgpu';
import type { ArenaObstacle, ObstacleKind } from '../core/types';
import { getZoneBoundsConfig, getZoneWallRects } from '../physics/CollisionSystem';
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
  group.rotation.y = obs.rotationY ?? 0;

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
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x362a23,
    map: textures.woodGrain,
    roughness: 0.92,
    metalness: 0.03,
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

  if (obs.kind === 'archway') {
    // Gothic stone ruin archway monument (twin stepped piers + pointed lintel + keystone)
    const span = obs.radius * 0.88;
    const pierH = obs.height * 0.72;
    [-1, 1].forEach((side) => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.68), stoneMat);
      base.position.set(side * span, 0.21, 0);
      base.castShadow = true;
      base.receiveShadow = true;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.46, pierH, 0.52), stoneMat);
      pier.position.set(side * span, 0.42 + pierH * 0.5, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.2, 0.62), stoneMat);
      cap.position.set(side * span, 0.42 + pierH + 0.1, 0);
      cap.castShadow = true;
      group.add(base, pier, cap);
    });
    const topY = 0.42 + pierH + 0.2;
    [-1, 1].forEach((side) => {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(span * 1.18, 0.36, 0.52), stoneMat);
      slope.position.set(side * span * 0.52, topY + 0.34, 0);
      slope.rotation.z = side * -0.44;
      slope.castShadow = true;
      group.add(slope);
    });
    const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), ironMat);
    keystone.scale.set(0.85, 1.35, 0.75);
    keystone.position.set(0, topY + 0.62, 0);
    keystone.castShadow = true;
    group.add(keystone);
    return { group };
  }

  if (obs.kind === 'dead_tree') {
    // Twisted dead borderland oak with root buttresses and crooked skeletal branches
    const rootSpread = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.62, 0.55, 7), barkMat);
    rootSpread.position.y = 0.275;
    rootSpread.castShadow = true;
    rootSpread.receiveShadow = true;

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.36, obs.height * 0.65, 8), barkMat);
    trunk.position.set(0.05, 0.45 + obs.height * 0.32, 0);
    trunk.rotation.z = -0.09;
    trunk.castShadow = true;
    group.add(rootSpread, trunk);

    const branchDefs = [
      { x: -0.35, y: obs.height * 0.68, z: 0.15, rz: 0.72, rx: 0.22, len: 1.35, r: 0.12 },
      { x: 0.38, y: obs.height * 0.74, z: -0.18, rz: -0.68, rx: -0.2, len: 1.25, r: 0.11 },
      { x: 0.08, y: obs.height * 0.84, z: 0.28, rz: -0.28, rx: 0.52, len: 1.05, r: 0.09 },
    ];
    for (const b of branchDefs) {
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 0.42, b.r, b.len, 6), barkMat);
      limb.position.set(b.x, b.y, b.z);
      limb.rotation.set(b.rx, 0, b.rz);
      limb.castShadow = true;
      const twig = new THREE.Mesh(new THREE.ConeGeometry(b.r * 0.45, 0.62, 5), barkMat);
      twig.position.set(b.x * 1.48, b.y + 0.46, b.z * 1.35);
      twig.rotation.set(b.rx * 1.2, 0, b.rz * 1.35);
      group.add(limb, twig);
    }
    return { group };
  }

  if (obs.kind === 'gravestone') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 0.74), stoneMat);
    plinth.position.y = 0.14;
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.32, 0.26), stoneMat);
    slab.position.set(0, 0.92, -0.06);
    slab.rotation.z = 0.06;
    slab.castShadow = true;
    slab.receiveShadow = true;

    const gable = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.44, 4), stoneMat);
    gable.rotation.y = Math.PI / 4;
    gable.scale.set(1.25, 1, 0.42);
    gable.position.set(-0.04, 1.72, -0.06);
    gable.rotation.z = 0.06;

    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.62, 0.08), ironMat);
    crossV.position.set(-0.02, 1.05, 0.09);
    crossV.rotation.z = 0.06;
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.08), ironMat);
    crossH.position.set(-0.02, 1.18, 0.09);
    crossH.rotation.z = 0.06;

    group.add(plinth, slab, gable, crossV, crossH);
    return { group };
  }

  if (obs.kind === 'iron_fence') {
    const halfSpan = obs.radius * 0.95;
    [-1, 1].forEach((s) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.68, 0.36), stoneMat);
      post.position.set(s * halfSpan, 0.84, 0);
      post.castShadow = true;
      post.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.34, 4), stoneMat);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(s * halfSpan, 1.85, 0);
      group.add(post, cap);
    });
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2, 0.08, 0.08), ironMat);
    topRail.position.y = 1.38;
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2, 0.08, 0.08), ironMat);
    botRail.position.y = 0.36;
    group.add(topRail, botRail);
    for (let k = -2; k <= 2; k++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.48, 6), ironMat);
      bar.position.set((k * halfSpan) / 3.2, 0.88, 0);
      bar.castShadow = true;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 4), ironMat);
      spike.position.set((k * halfSpan) / 3.2, 1.69, 0);
      group.add(bar, spike);
    }
    return { group };
  }

  if (obs.kind === 'cart') {
    // Broken merchant supply cart with iron-rimmed spoked wheels & wooden bed
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.18, 1.18), woodMat);
    bed.position.set(0, 0.64, 0);
    bed.rotation.z = -0.06;
    bed.castShadow = true;
    bed.receiveShadow = true;
    group.add(bed);

    [-1, 1].forEach((sz) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.38, 0.1), woodMat);
      rail.position.set(0, 0.9, sz * 0.54);
      rail.rotation.z = -0.06;
      rail.castShadow = true;
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.065, 6, 14), ironMat);
      wheel.position.set(0.1, 0.48, sz * 0.64);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 8), woodMat);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(0.1, 0.48, sz * 0.64);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 0.09), woodMat);
      shaft.position.set(-1.12, 0.42, sz * 0.36);
      shaft.rotation.z = 0.22;
      group.add(rail, wheel, hub, shaft);
      for (let sp = 0; sp < 4; sp++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.045, 0.045), woodMat);
        spoke.position.set(0.1, 0.48, sz * 0.64);
        spoke.rotation.z = (sp * Math.PI) / 4;
        group.add(spoke);
      }
    });
    const backBoard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 1.16), woodMat);
    backBoard.position.set(0.84, 0.88, 0);
    backBoard.rotation.z = -0.06;
    group.add(backBoard);
    return { group };
  }

  if (obs.kind === 'barrel') {
    const barrelProfile = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(obs.radius * 0.58, 0),
      new THREE.Vector2(obs.radius * 0.72, obs.height * 0.28),
      new THREE.Vector2(obs.radius * 0.76, obs.height * 0.52),
      new THREE.Vector2(obs.radius * 0.70, obs.height * 0.78),
      new THREE.Vector2(obs.radius * 0.56, obs.height),
      new THREE.Vector2(0, obs.height),
    ];
    const barrelMesh = new THREE.Mesh(new THREE.LatheGeometry(barrelProfile, 14), woodMat);
    barrelMesh.castShadow = true;
    barrelMesh.receiveShadow = true;
    group.add(barrelMesh);
    for (const frac of [0.18, 0.52, 0.84]) {
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(obs.radius * (frac === 0.52 ? 0.77 : 0.68), 0.036, 6, 16),
        ironMat
      );
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = obs.height * frac;
      group.add(hoop);
    }
    return {
      group,
      animProp: { obsId: obs.id, mesh: group, kind: 'crate', hoverRing, shakeTimer: 0 },
    };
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

  if (obs.kind === 'swamp_pool') {
    const toxicMat = new THREE.MeshStandardMaterial({
      color: 0x397834,
      emissive: 0x2f8a36,
      emissiveIntensity: 0.72,
      roughness: 0.22,
      metalness: 0.15,
    });
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(obs.radius * 0.96, obs.radius, 0.06, 18), toxicMat);
    pool.position.y = 0.03;
    pool.receiveShadow = true;
    const mudRim = new THREE.Mesh(
      new THREE.TorusGeometry(obs.radius * 0.96, 0.12, 6, 18),
      new THREE.MeshStandardMaterial({ color: 0x263421, roughness: 0.94, metalness: 0.03 })
    );
    mudRim.rotation.x = Math.PI / 2;
    mudRim.position.y = 0.04;
    group.add(pool, mudRim);

    for (let b = 0; b < 4; b++) {
      const ang = (b * Math.PI * 2) / 4 + 0.4;
      const r = obs.radius * (0.28 + (b % 2) * 0.28);
      const bubble = new THREE.Mesh(
        new THREE.SphereGeometry(0.11 + (b % 2) * 0.05, 8, 6),
        new THREE.MeshStandardMaterial({
          color: 0x7be05a,
          emissive: 0x4fbf3a,
          emissiveIntensity: 1.05,
          roughness: 0.2,
        })
      );
      bubble.scale.set(1, 0.55, 1);
      bubble.position.set(Math.cos(ang) * r, 0.07, Math.sin(ang) * r);
      group.add(bubble);
    }
    return { group };
  }

  if (obs.kind === 'crypt') {
    const w = obs.radius * 1.48;
    const d = obs.radius * 1.75;
    const h = obs.height * 0.62;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.28, d + 0.28), stoneMat);
    plinth.position.y = 0.14;
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    body.position.y = 0.28 + h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;

    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.08, w * 0.82, d + 0.16, 4), stoneMat);
    roof.rotation.x = Math.PI / 2;
    roof.rotation.z = Math.PI / 4;
    roof.scale.set(1.0, 1.0, 0.65);
    roof.position.y = 0.28 + h + 0.36;
    roof.castShadow = true;

    const gate = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, h * 0.72, 0.1), ironMat);
    gate.position.set(0, 0.28 + h * 0.36, d * 0.5 + 0.02);

    const skullGlow = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 1.4,
        roughness: 0.3,
      })
    );
    skullGlow.position.set(0, 0.28 + h * 0.86, d * 0.5 + 0.06);
    group.add(plinth, body, roof, gate, skullGlow);
    return { group };
  }

  if (obs.kind === 'temple_column') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd4a44a,
      roughness: 0.32,
      metalness: 0.85,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 1.95, 0.5, obs.radius * 1.95), stoneMat);
    base.position.y = 0.25;
    base.castShadow = true;
    base.receiveShadow = true;

    const shaftH = obs.height - 0.95;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(obs.radius * 0.62, obs.radius * 0.76, shaftH, 12),
      stoneMat
    );
    shaft.position.y = 0.5 + shaftH * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;

    for (let f = 0; f < 6; f++) {
      const ang = (f * Math.PI * 2) / 6;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, shaftH * 0.92, 0.12), stoneMat);
      rib.position.set(Math.cos(ang) * obs.radius * 0.68, 0.5 + shaftH * 0.5, Math.sin(ang) * obs.radius * 0.68);
      rib.rotation.y = -ang;
      group.add(rib);
    }

    const goldCollar = new THREE.Mesh(new THREE.TorusGeometry(obs.radius * 0.72, 0.07, 6, 16), goldMat);
    goldCollar.rotation.x = Math.PI / 2;
    goldCollar.position.y = obs.height - 0.52;

    const capital = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 2.0, 0.45, obs.radius * 2.0), stoneMat);
    capital.position.y = obs.height - 0.225;
    capital.castShadow = true;
    group.add(base, shaft, goldCollar, capital);
    return { group };
  }

  if (obs.kind === 'throne_dais') {
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: 0x6b1525,
      roughness: 0.75,
      metalness: 0.12,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xc99640,
      roughness: 0.28,
      metalness: 0.88,
    });
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 2.0, 0.28, obs.radius * 2.0), stoneMat);
    step1.position.y = 0.14;
    step1.castShadow = true;
    step1.receiveShadow = true;

    const step2 = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 1.48, 0.34, obs.radius * 1.48), stoneMat);
    step2.position.y = 0.45;
    step2.castShadow = true;

    const carpet = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 1.05, 0.06, obs.radius * 1.65), crimsonMat);
    carpet.position.y = 0.64;

    const crest = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 0.95, 1.55, 0.24), stoneMat);
    crest.position.set(0, 1.38, -obs.radius * 0.42);
    crest.castShadow = true;

    const runeRing = new THREE.Mesh(
      new THREE.TorusGeometry(obs.radius * 0.48, 0.055, 6, 16),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 1.65,
        roughness: 0.22,
      })
    );
    runeRing.position.set(0, 1.48, -obs.radius * 0.26);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(obs.radius * 1.54, 0.08, obs.radius * 1.54), goldMat);
    trim.position.y = 0.61;
    group.add(step1, step2, carpet, crest, runeRing, trim);
    return { group };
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

export function buildChunkGroundDecals(
  cx: number,
  cz: number,
  chunkSize: number,
  textures: ProceduralTexturePack,
  zoneId = 1
): THREE.Group {
  const decals = new THREE.Group();
  const baseX = cx * chunkSize;
  const baseZ = cz * chunkSize;

  const scaleUVs = (geo: THREE.BufferGeometry, rx: number, ry: number): THREE.BufferGeometry => {
    const uv = geo.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry);
      }
      uv.needsUpdate = true;
    }
    return geo;
  };

  const roadTint =
    zoneId === 2 ? 0x4f4733 : zoneId === 3 ? 0x56555c : zoneId === 4 ? 0x59516d : zoneId === 5 ? 0x3b2c44 : 0x6c6860;

  const roadMat = new THREE.MeshStandardMaterial({
    color: roadTint,
    map: zoneId === 2 ? textures.woodGrain : textures.cobbleRoad,
    roughness: 0.86,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // === ZONE 4 (Храм предков) & ZONE 5 (Тронный зал Чумы) BOUNDED ARCHITECTURAL FLOORS & 3D WALLS ===
  if (zoneId === 4 || zoneId === 5) {
    const bounds = getZoneBoundsConfig(zoneId);
    const chunkMinZ = baseZ - chunkSize * 0.5;
    const chunkMaxZ = baseZ + chunkSize * 0.5;

    // Central ceremonial runner along X=0
    if (cx === 0) {
      const runnerMat = new THREE.MeshStandardMaterial({
        color: zoneId === 5 ? 0x64182a : 0x4b325c,
        roughness: 0.78,
        metalness: 0.12,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const runnerWidth = zoneId === 4 ? 4.2 : 3.2;
      const runner = new THREE.Mesh(new THREE.PlaneGeometry(runnerWidth, chunkSize), runnerMat);
      runner.rotation.x = -Math.PI / 2;
      runner.position.set(0, 0.03, baseZ);
      runner.receiveShadow = true;
      decals.add(runner);

      const trimMat = new THREE.MeshStandardMaterial({
        color: zoneId === 5 ? 0xb83850 : 0xc89a45,
        emissive: zoneId === 5 ? 0x3e0b16 : 0x2e210a,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.75,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      [-1, 1].forEach((side) => {
        const trim = new THREE.Mesh(new THREE.PlaneGeometry(0.18, chunkSize), trimMat);
        trim.rotation.x = -Math.PI / 2;
        trim.position.set(side * (runnerWidth * 0.5 + 0.09), 0.035, baseZ);
        decals.add(trim);
      });

      // Build solid 3D walls clipped strictly to [chunkMinZ, chunkMaxZ] so no chunk seams overlap
      const walls = getZoneWallRects(zoneId, chunkMinZ, chunkMaxZ);
      const wallStoneMat = new THREE.MeshStandardMaterial({
        color: zoneId === 5 ? 0x1e1529 : 0x3d384f,
        map: textures.carvedStone,
        roughness: zoneId === 5 ? 0.38 : 0.82,
        metalness: zoneId === 5 ? 0.38 : 0.1,
      });
      const trimWallMat = new THREE.MeshStandardMaterial({
        color: zoneId === 5 ? 0x8f2238 : 0xb38a42,
        roughness: 0.38,
        metalness: 0.72,
      });
      const sconceMat = new THREE.MeshStandardMaterial({
        color: zoneId === 5 ? 0xff4568 : 0xffbe55,
        emissive: zoneId === 5 ? 0xe0284e : 0xd9922b,
        emissiveIntensity: 1.75,
        roughness: 0.25,
      });

      const wallHeight = zoneId === 5 ? 5.6 : 5.0;
      for (const w of walls) {
        const minZ = Math.max(w.minZ, chunkMinZ);
        const maxZ = Math.min(w.maxZ, chunkMaxZ);
        const lenZ = maxZ - minZ;
        if (lenZ <= 0.05) continue;

        const lenX = w.maxX - w.minX;
        const midX = (w.minX + w.maxX) * 0.5;
        const midZ = (minZ + maxZ) * 0.5;

        const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(lenX, wallHeight, lenZ), wallStoneMat);
        wallMesh.position.set(midX, wallHeight * 0.5, midZ);
        wallMesh.castShadow = true;
        wallMesh.receiveShadow = true;
        decals.add(wallMesh);

        // Top cornice ledge & floor plinth trim facing inward toward walkable nave
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(lenX + 0.32, 0.36, lenZ + 0.04), trimWallMat);
        cornice.position.set(midX, wallHeight + 0.15, midZ);
        decals.add(cornice);

        const inwardX = midX < 0 ? w.maxX + 0.08 : w.minX - 0.08;
        const sconceCount = Math.max(1, Math.floor(lenZ / 9));
        for (let s = 0; s < sconceCount; s++) {
          const sz = minZ + ((s + 0.5) / sconceCount) * lenZ;
          const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.45, wallHeight * 0.96, 0.65), wallStoneMat);
          pilaster.position.set(inwardX, wallHeight * 0.48, sz);
          pilaster.castShadow = true;
          const sconce = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), sconceMat);
          sconce.position.set(inwardX + (midX < 0 ? 0.26 : -0.26), 2.75, sz);
          decals.add(pilaster, sconce);
        }
      }

      // Central sanctuary seal on origin chunk
      if (cz === 0) {
        const seal = new THREE.Mesh(
          new THREE.RingGeometry(4.4, 4.85, 32),
          new THREE.MeshBasicMaterial({
            color: zoneId === 5 ? 0xe03258 : 0xd6a64c,
            transparent: true,
            opacity: 0.42,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        seal.rotation.x = -Math.PI / 2;
        seal.position.set(0, 0.04, 0);
        decals.add(seal);
      }
    }

    // Outer cloister / palace wing ground slabs beyond the side walls so no void gap ever shows
    if (Math.abs(cx) === 1) {
      const sign = Math.sign(cx);
      const wingMat = new THREE.MeshStandardMaterial({
        color: zoneId === 5 ? 0x160f1f : 0x262234,
        map: textures.carvedStone,
        roughness: 0.88,
        metalness: 0.12,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const wingCenterX = sign * (bounds.outerWallExtent + 9.0);
      const wingFloor = new THREE.Mesh(new THREE.PlaneGeometry(18, chunkSize), wingMat);
      wingFloor.rotation.x = -Math.PI / 2;
      wingFloor.position.set(wingCenterX, 0.02, baseZ);
      wingFloor.receiveShadow = true;
      decals.add(wingFloor);

      // Decorative outer buttress columns in the closed cloister wing
      const buttressMat = new THREE.MeshStandardMaterial({
        color: zoneId === 5 ? 0x241933 : 0x3b354d,
        map: textures.carvedStone,
        roughness: 0.78,
        metalness: 0.16,
      });
      for (const offsetZ of [-10, 0, 10]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.8, 5.4, 8), buttressMat);
        col.position.set(sign * (bounds.outerWallExtent + 5.5), 2.7, baseZ + offsetZ);
        col.receiveShadow = true;
        decals.add(col);
      }
    }

    return decals;
  }

  // === ZONES 1, 2, 3 OPEN ARENA LANES & GROUND DETAIL ===
  if (cx === 0) {
    const geo = scaleUVs(new THREE.PlaneGeometry(4.4, chunkSize), 1.4, chunkSize / 3.2);
    const roadNS = new THREE.Mesh(geo, roadMat);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.set(baseX, 0.025, baseZ);
    roadNS.receiveShadow = true;
    decals.add(roadNS);
  }
  if (cz === 0) {
    const geo = scaleUVs(new THREE.PlaneGeometry(chunkSize, 4.4), chunkSize / 3.2, 1.4);
    const roadEW = new THREE.Mesh(geo, roadMat);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.position.set(baseX, 0.026, baseZ);
    roadEW.receiveShadow = true;
    decals.add(roadEW);
  }
  if (cx === 0 && cz === 0) {
    const plazaGeo = scaleUVs(new THREE.CircleGeometry(6.4, 32), 4.0, 4.0);
    const plaza = new THREE.Mesh(plazaGeo, roadMat);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(0, 0.028, 0);
    plaza.receiveShadow = true;
    decals.add(plaza);

    const curbMat = new THREE.MeshStandardMaterial({
      color: zoneId === 2 ? 0x39452a : zoneId === 3 ? 0x3a3940 : 0x3b3732,
      map: textures.carvedStone,
      roughness: 0.9,
      metalness: 0.08,
    });
    const curb = new THREE.Mesh(new THREE.RingGeometry(6.28, 6.58, 32), curbMat);
    curb.rotation.x = -Math.PI / 2;
    curb.position.set(0, 0.032, 0);
    curb.receiveShadow = true;
    decals.add(curb);
  } else if (zoneId === 1) {
    // Weathered ruin stone courtyard patches on off-road Zone 1 chunks
    const patchSize = 6.2 + hashChunk(cx, cz, 91) * 3.4;
    const patchGeo = scaleUVs(
      new THREE.PlaneGeometry(patchSize, patchSize * 0.72),
      patchSize / 3.2,
      (patchSize * 0.72) / 3.2
    );
    const patch = new THREE.Mesh(patchGeo, roadMat);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = hashChunk(cx, cz, 92) * Math.PI;
    patch.position.set(
      baseX + (hashChunk(cx, cz, 93) - 0.5) * 10,
      0.024,
      baseZ + (hashChunk(cx, cz, 94) - 0.5) * 10
    );
    patch.receiveShadow = true;
    decals.add(patch);
  } else if (zoneId === 2) {
    // Glowing toxic marsh puddles across swamp chunks
    const mireMat = new THREE.MeshStandardMaterial({
      color: 0x2f6b2e,
      emissive: 0x276e2a,
      emissiveIntensity: 0.5,
      roughness: 0.25,
      metalness: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const pRad = 2.6 + hashChunk(cx, cz, 81) * 2.2;
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(pRad, 20), mireMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(
      baseX + (hashChunk(cx, cz, 82) - 0.5) * 14,
      0.024,
      baseZ + (hashChunk(cx, cz, 83) - 0.5) * 14
    );
    decals.add(puddle);
  } else if (zoneId === 3) {
    // Graveyard ash stone plot slabs on cemetery chunks
    const plotMat = new THREE.MeshStandardMaterial({
      color: 0x45444d,
      map: textures.carvedStone,
      roughness: 0.92,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const plot = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 4.2), plotMat);
    plot.rotation.x = -Math.PI / 2;
    plot.position.set(
      baseX + (hashChunk(cx, cz, 71) - 0.5) * 12,
      0.023,
      baseZ + (hashChunk(cx, cz, 72) - 0.5) * 12
    );
    plot.receiveShadow = true;
    decals.add(plot);
  }

  return decals;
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
  isHalloween: boolean,
  zoneId = 1
): ArenaObstacle[] {
  const obstacles: ArenaObstacle[] = [];
  const baseX = cx * chunkSize;
  const baseZ = cz * chunkSize;
  const idBase = ((cx + 500) * 1000 + (cz + 500)) * 20;

  // Bounded Zones 4 & 5 only spawn obstacles inside their central walkable nave (cx === 0)
  if ((zoneId === 4 || zoneId === 5) && cx !== 0) {
    return [];
  }

  // Keep player spawn origin safe within 6.5m & crossroad corridors clear
  const count = cx === 0 && cz === 0 ? 7 : 6 + Math.floor(hashChunk(cx, cz, 1) * 4);

  for (let i = 0; i < count; i++) {
    const rx = (hashChunk(cx, cz, i * 7 + 2) - 0.5) * (chunkSize - 5.5);
    const rz = (hashChunk(cx, cz, i * 7 + 3) - 0.5) * (chunkSize - 5.5);
    let x = baseX + rx;
    const z = baseZ + rz;

    if (zoneId === 4) {
      // Храм предков: keep inside |x| <= 10.6 and clear of central runner |x| >= 3.2
      const sign = x >= 0 ? 1 : -1;
      const absX = 3.4 + (Math.abs(x) % 7.0);
      x = sign * Math.min(10.6, absX);
    } else if (zoneId === 5) {
      // Тронный зал Чумы: only place props inside wide halls (|localZ| < 9.5), never in narrow corridors
      const bay = 44;
      const halfBay = bay * 0.5;
      const localZ = ((((z + halfBay) % bay) + bay) % bay) - halfBay;
      if (Math.abs(localZ) >= 9.5) continue;
      const sign = x >= 0 ? 1 : -1;
      const absX = 3.5 + (Math.abs(x) % 7.5);
      x = sign * Math.min(11.0, absX);
    }

    if (Math.hypot(x, z) < 6.5) continue;
    // Keep main cobblestone crossroads completely clear of blocking clutter
    if (cx === 0 && Math.abs(x) < 2.9) continue;
    if (cz === 0 && Math.abs(z) < 2.9) continue;

    const roll = hashChunk(cx, cz, i * 7 + 5);
    let kind: ObstacleKind;
    if (zoneId === 1) {
      if (roll < 0.14) kind = 'archway';
      else if (roll < 0.30) kind = 'dead_tree';
      else if (roll < 0.43) kind = 'gravestone';
      else if (roll < 0.54) kind = 'iron_fence';
      else if (roll < 0.63) kind = 'cart';
      else if (roll < 0.74) kind = 'brazier';
      else if (roll < 0.83) kind = 'obelisk';
      else if (roll < 0.91) kind = 'barrel';
      else kind = isHalloween && roll > 0.95 ? 'pumpkin' : 'crate';
    } else if (zoneId === 2) {
      // Гнилые болота
      if (roll < 0.28) kind = 'swamp_pool';
      else if (roll < 0.49) kind = 'dead_tree';
      else if (roll < 0.65) kind = 'brazier';
      else if (roll < 0.79) kind = 'barrel';
      else if (roll < 0.90) kind = 'obelisk';
      else kind = isHalloween && roll > 0.94 ? 'pumpkin' : 'crate';
    } else if (zoneId === 3) {
      // Забытое кладбище
      if (roll < 0.30) kind = 'gravestone';
      else if (roll < 0.48) kind = 'crypt';
      else if (roll < 0.66) kind = 'iron_fence';
      else if (roll < 0.80) kind = 'dead_tree';
      else if (roll < 0.91) kind = 'brazier';
      else kind = isHalloween && roll > 0.95 ? 'pumpkin' : 'crate';
    } else if (zoneId === 4) {
      // Храм предков
      if (roll < 0.38) kind = 'temple_column';
      else if (roll < 0.60) kind = 'brazier';
      else if (roll < 0.78) kind = 'obelisk';
      else if (roll < 0.89) kind = 'barrel';
      else kind = isHalloween && roll > 0.94 ? 'pumpkin' : 'crate';
    } else {
      // Тронный зал Чумы (широкие залы)
      if (roll < 0.26) kind = 'throne_dais';
      else if (roll < 0.54) kind = 'temple_column';
      else if (roll < 0.74) kind = 'brazier';
      else if (roll < 0.88) kind = 'obelisk';
      else kind = isHalloween && roll > 0.94 ? 'pumpkin' : 'crate';
    }

    const rad =
      kind === 'swamp_pool'
        ? 1.9
        : kind === 'throne_dais'
        ? 1.65
        : kind === 'archway' || kind === 'crypt'
        ? 1.55
        : kind === 'cart'
        ? 1.35
        : kind === 'iron_fence'
        ? 1.3
        : kind === 'obelisk' || kind === 'dead_tree' || kind === 'temple_column'
        ? 1.1
        : kind === 'brazier' || kind === 'gravestone'
        ? 0.9
        : 0.95;

    // Guarantee >= 2.8m edge-to-edge walkable clearance between adjacent props
    let overlaps = false;
    for (const prev of obstacles) {
      if (Math.hypot(prev.x - x, prev.z - z) < prev.radius + rad + 2.8) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    const isDestructible = kind === 'crate' || kind === 'pumpkin' || kind === 'barrel';
    const blocksProj =
      kind === 'obelisk' ||
      kind === 'archway' ||
      kind === 'dead_tree' ||
      kind === 'gravestone' ||
      kind === 'crypt' ||
      kind === 'temple_column' ||
      kind === 'throne_dais';

    const height =
      kind === 'temple_column'
        ? 5.0
        : kind === 'archway'
        ? 4.6
        : kind === 'dead_tree'
        ? 4.2
        : kind === 'obelisk'
        ? 3.8
        : kind === 'crypt'
        ? 2.8
        : kind === 'throne_dais'
        ? 2.4
        : kind === 'iron_fence' || kind === 'gravestone'
        ? 1.9
        : kind === 'brazier'
        ? 1.8
        : kind === 'swamp_pool'
        ? 0.15
        : 1.35;

    obstacles.push({
      id: idBase + i,
      kind,
      x,
      z,
      radius: rad,
      height,
      blocksProjectiles: blocksProj,
      rotationY:
        kind === 'crypt' || kind === 'throne_dais'
          ? (x < 0 ? Math.PI * 0.5 : -Math.PI * 0.5)
          : hashChunk(cx, cz, i * 7 + 11) * Math.PI * 2,
      hp: isDestructible ? 3 : undefined,
      maxHp: isDestructible ? 3 : undefined,
      cooldown: 0,
      destroyed: false,
    });
  }

  return obstacles;
}
