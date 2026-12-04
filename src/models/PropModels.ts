import * as THREE from 'three';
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

function propLathe(pts: Array<[number, number]>, segs = 18): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)),
    segs
  );
}

function propBevel(
  pts: Array<[number, number]>,
  depth: number,
  bevelThickness = 0.025,
  bevelSize = 0.02,
  bevelSegments = 2
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: bevelThickness > 0 && bevelSize > 0,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function propTube(
  pts: Array<[number, number, number]>,
  radius: number,
  tubularSegs = 12,
  radialSegs = 8
): THREE.TubeGeometry {
  return new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))),
    tubularSegs,
    radius,
    radialSegs,
    false
  );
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
    1: 0x5c5b63,
    2: 0x3b4d3e,
    3: 0x342826,
    4: 0x38324c,
    5: 0x1e1629,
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
    roughness: zoneId === 5 ? 0.34 : 0.85,
    metalness: zoneId === 5 ? 0.48 : 0.08,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: zoneId === 3 ? 0x2a1f1e : zoneId === 5 ? 0x241d30 : 0x3b404c,
    map: textures.metalBrushed,
    roughness: 0.32,
    metalness: 0.86,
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

  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(obs.radius + 0.14, obs.radius + 0.32, 28),
    new THREE.MeshBasicMaterial({
      color:
        obs.kind === 'brazier'
          ? zoneFlameColor[zoneId] ?? 0xff8c2b
          : obs.kind === 'obelisk'
          ? accentColor
          : 0xd9b266,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.position.y = 0.04;
  group.add(hoverRing);

  // 1. PILLAR — Stepped molded Lathe plinth, fluted 18-seg shaft, beveled capital
  if (obs.kind === 'pillar') {
    const r = obs.radius;
    const h = Math.max(1.8, obs.height ?? 3.6);
    const colGeo = propLathe(
      [
        [0, 0],
        [r * 1.12, 0.02],
        [r * 1.12, 0.28],
        [r * 0.92, 0.36],
        [r * 0.92, 0.56],
        [r * 0.76, 0.68],
        [r * 0.68, h * 0.55],
        [r * 0.62, h - 0.56],
        [r * 0.86, h - 0.36],
        [r * 1.04, h - 0.16],
        [r * 1.04, h],
        [0, h],
      ],
      zoneId === 5 ? 8 : zoneId === 4 ? 12 : 18
    );
    const pillar = new THREE.Mesh(colGeo, stoneMat);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);

    // Fluting ribs around shaft
    const fluteCount = zoneId === 5 ? 6 : 8;
    for (let f = 0; f < fluteCount; f++) {
      const ang = (f * Math.PI * 2) / fluteCount;
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, h - 1.25, 6), stoneMat);
      rib.position.set(Math.cos(ang) * r * 0.68, 0.64 + (h - 1.25) * 0.5, Math.sin(ang) * r * 0.68);
      group.add(rib);
    }

    const collar = new THREE.Mesh(new THREE.TorusGeometry(r * 0.74, 0.065, 8, 20), ironMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = h - 0.52;
    group.add(collar);

    if (zoneId === 3 || zoneId === 5) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.72, 0.055, 8, 22),
        new THREE.MeshStandardMaterial({
          color: accentColor,
          emissive: new THREE.Color(accentColor),
          emissiveIntensity: 1.55,
        })
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = h * 0.52;
      group.add(band);
    }
    return { group };
  }

  // 2. ARCHWAY — Stepped Gothic columns, curved pointed arch, keystone medallion
  if (obs.kind === 'archway') {
    const span = obs.radius * 0.88;
    const pierH = Math.max(2.0, obs.height ?? 3.6) * 0.66;
    const colLathe = propLathe(
      [
        [0, 0],
        [0.34, 0.02],
        [0.34, 0.24],
        [0.24, 0.34],
        [0.21, pierH],
        [0.30, pierH + 0.14],
        [0.34, pierH + 0.28],
        [0, pierH + 0.28],
      ],
      14
    );
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(colLathe, stoneMat);
      pier.position.set(side * span, 0, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      group.add(pier);
    }
    const topY = pierH + 0.24;
    const archCurveL = new THREE.Mesh(
      propTube(
        [
          [-span, topY, 0],
          [-span * 0.82, topY + 0.62, 0],
          [-span * 0.42, topY + 1.02, 0],
          [0, topY + 1.24, 0],
        ],
        0.21,
        14,
        10
      ),
      stoneMat
    );
    archCurveL.castShadow = true;
    const archCurveR = new THREE.Mesh(
      propTube(
        [
          [span, topY, 0],
          [span * 0.82, topY + 0.62, 0],
          [span * 0.42, topY + 1.02, 0],
          [0, topY + 1.24, 0],
        ],
        0.21,
        14,
        10
      ),
      stoneMat
    );
    archCurveR.castShadow = true;

    const keystone = new THREE.Mesh(
      propBevel(
        [
          [-0.20, 0.28],
          [0.20, 0.28],
          [0.14, -0.26],
          [0, -0.36],
          [-0.14, -0.26],
        ],
        0.48,
        0.03,
        0.025
      ),
      ironMat
    );
    keystone.position.set(0, topY + 1.24, 0);
    keystone.castShadow = true;
    group.add(archCurveL, archCurveR, keystone);

    // Zone 1 & 3 Ruined Archway hanging iron lantern & stepped plinth curbs
    for (const side of [-1, 1]) {
      const curbFoot = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.84), stoneMat);
      curbFoot.position.set(side * span, 0.09, 0);
      curbFoot.castShadow = true;
      curbFoot.receiveShadow = true;
      group.add(curbFoot);
    }
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), ironMat);
    chain.position.set(0, topY + 0.68, 0);
    const lanternCage = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.30, 6), ironMat);
    lanternCage.position.set(0, topY + 0.30, 0);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.16, 6), ironMat);
    lanternCap.position.set(0, topY + 0.50, 0);
    const lanternGlow = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshStandardMaterial({
        color: zoneFlameColor[zoneId] ?? 0xff9b38,
        emissive: zoneFlameColor[zoneId] ?? 0xff7b22,
        emissiveIntensity: 1.9,
        roughness: 0.2,
      })
    );
    lanternGlow.position.set(0, topY + 0.30, 0);
    group.add(chain, lanternCage, lanternCap, lanternGlow);
    return { group };
  }

  // 3. DEAD TREE — Flared Lathe trunk, curving root buttresses & TubeGeometry boughs
  if (obs.kind === 'dead_tree') {
    const h = Math.max(2.0, obs.height ?? 3.4);
    const trunkGeo = propLathe(
      [
        [0, 0],
        [0.58, 0.04],
        [0.36, 0.48],
        [0.27, h * 0.44],
        [0.22, h * 0.72],
        [0.12, h * 0.86],
        [0, h * 0.90],
      ],
      16
    );
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);

    // Flared surface roots
    for (let r = 0; r < 5; r++) {
      const ang = (r * Math.PI * 2) / 5 + 0.25;
      const rootTube = new THREE.Mesh(
        propTube(
          [
            [Math.cos(ang) * 0.28, 0.52, Math.sin(ang) * 0.28],
            [Math.cos(ang) * 0.56, 0.16, Math.sin(ang) * 0.56],
            [Math.cos(ang) * 0.92, 0.03, Math.sin(ang) * 0.92],
          ],
          0.08,
          10,
          7
        ),
        barkMat
      );
      rootTube.castShadow = true;
      group.add(rootTube);
    }

    const boughs: Array<Array<[number, number, number]>> = [
      [
        [-0.08, h * 0.58, 0],
        [-0.54, h * 0.76, 0.18],
        [-0.98, h * 0.94, 0.34],
      ],
      [
        [0.08, h * 0.62, 0],
        [0.52, h * 0.82, -0.22],
        [0.92, h * 1.02, -0.36],
      ],
      [
        [0, h * 0.72, 0.08],
        [0.16, h * 0.94, 0.42],
        [0.32, h * 1.12, 0.68],
      ],
    ];
    for (const pts of boughs) {
      const bough = new THREE.Mesh(propTube(pts, 0.078, 12, 7), barkMat);
      bough.castShadow = true;
      const end = pts[pts.length - 1];
      const fork = new THREE.Mesh(
        propTube(
          [
            pts[1],
            [end[0] * 0.85, end[1] + 0.32, end[2] + 0.24],
          ],
          0.042,
          8,
          6
        ),
        barkMat
      );
      group.add(bough, fork);

      if (zoneId === 2) {
        // Swamp Willow draping moss tendrils & glowing emerald fungal caps
        const mossMat = new THREE.MeshStandardMaterial({
          color: 0x3b6333,
          roughness: 0.92,
          metalness: 0.02,
        });
        const tendril = new THREE.Mesh(
          propTube(
            [
              [end[0], end[1], end[2]],
              [end[0] * 0.96, end[1] - 0.52, end[2] * 0.96 + 0.06],
              [end[0] * 0.94, Math.max(0.45, end[1] - 1.15), end[2] * 0.94 - 0.04],
            ],
            0.028,
            8,
            5
          ),
          mossMat
        );
        group.add(tendril);
      }
    }

    if (zoneId === 2) {
      // Bioluminescent swamp shelf fungi on trunk
      const fungusMat = new THREE.MeshStandardMaterial({
        color: 0x72e66b,
        emissive: 0x39b842,
        emissiveIntensity: 1.1,
        roughness: 0.32,
      });
      for (let f = 0; f < 3; f++) {
        const ang = f * 2.1 + 0.4;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.04, 0.07, 10), fungusMat);
        cap.position.set(Math.cos(ang) * 0.34, 0.72 + f * 0.38, Math.sin(ang) * 0.34);
        cap.rotation.z = Math.cos(ang) * 0.18;
        group.add(cap);
      }
    } else if (zoneId === 1) {
      // Outskirts weathered mossy stones & plague marker stake around base
      const rock1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat);
      rock1.scale.set(1.2, 0.65, 1.0);
      rock1.position.set(0.55, 0.14, 0.35);
      const rock2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), stoneMat);
      rock2.scale.set(1.1, 0.75, 0.9);
      rock2.position.set(-0.48, 0.11, -0.32);
      group.add(rock1, rock2);
    }
    return { group };
  }

  // 4. GRAVESTONE — Beveled Gothic arched stone, iron crest & flickering lantern
  if (obs.kind === 'gravestone') {
    const slabGeo = propBevel(
      [
        [-0.42, 0],
        [0.42, 0],
        [0.42, 1.08],
        [0.26, 1.34],
        [0, 1.46],
        [-0.26, 1.34],
        [-0.42, 1.08],
      ],
      0.22,
      0.03,
      0.025
    );
    if (zoneId === 3) {
      const kerb = new THREE.Mesh(
        propBevel(
          [
            [-0.78, -0.98],
            [0.78, -0.98],
            [0.78, 0.98],
            [-0.78, 0.98],
          ],
          0.22,
          0.03,
          0.025
        ),
        stoneMat
      );
      kerb.rotation.x = -Math.PI / 2;
      kerb.position.y = 0.11;
      kerb.castShadow = true;
      kerb.receiveShadow = true;

      const earth = new THREE.Mesh(
        new THREE.BoxGeometry(1.28, 0.24, 1.66),
        new THREE.MeshStandardMaterial({ color: 0x262429, roughness: 0.96, metalness: 0.02 })
      );
      earth.position.y = 0.16;
      earth.receiveShadow = true;

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.26, 0.56), stoneMat);
      plinth.position.set(0, 0.32, -0.62);
      plinth.castShadow = true;
      const slab = new THREE.Mesh(slabGeo, stoneMat);
      slab.position.set(0, 0.42, -0.64);
      slab.castShadow = true;
      const crossV = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.78, 8), ironMat);
      crossV.position.set(0, 2.02, -0.64);
      const crossH = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.48, 8), ironMat);
      crossH.rotation.z = Math.PI / 2;
      crossH.position.set(0, 2.14, -0.64);

      for (const sx of [-0.68, 0.68]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.58, 10), ironMat);
        post.position.set(sx, 0.42, 0.82);
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), ironMat);
        cap.position.set(sx, 0.74, 0.82);
        group.add(post, cap);
      }
      const lanternBody = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.26, 8), ironMat);
      lanternBody.position.set(0.42, 0.36, -0.26);
      const lanternCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.07, 0),
        new THREE.MeshStandardMaterial({
          color: 0xffb84d,
          emissive: 0xff7b22,
          emissiveIntensity: 1.85,
        })
      );
      lanternCore.position.set(0.42, 0.36, -0.26);
      const ledgerSlab = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 1.12), stoneMat);
      ledgerSlab.position.set(0, 0.29, 0.16);
      const ledgerCross = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.11), ironMat);
      ledgerCross.position.set(0, 0.34, 0.04);
      group.add(kerb, earth, plinth, slab, crossV, crossH, lanternBody, lanternCore, ledgerSlab, ledgerCross);
      return { group };
    }

    const plinth = new THREE.Mesh(
      propBevel(
        [
          [-0.6, -0.38],
          [0.6, -0.38],
          [0.6, 0.38],
          [-0.6, 0.38],
        ],
        0.26,
        0.03,
        0.025
      ),
      stoneMat
    );
    plinth.rotation.x = -Math.PI / 2;
    plinth.position.y = 0.13;
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const slab = new THREE.Mesh(slabGeo, stoneMat);
    slab.position.set(0, 0.26, -0.06);
    slab.rotation.z = 0.05;
    slab.castShadow = true;
    slab.receiveShadow = true;

    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.64, 0.07), ironMat);
    crossV.position.set(-0.02, 1.07, 0.08);
    crossV.rotation.z = 0.05;
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.07), ironMat);
    crossH.position.set(-0.02, 1.2, 0.08);
    crossH.rotation.z = 0.05;

    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.068, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.65 })
    );
    candle.position.set(0.32, 0.35, 0.18);
    const wick = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xffd266, emissive: 0xff8c24, emissiveIntensity: 1.9 })
    );
    wick.position.set(0.32, 0.47, 0.18);

    group.add(plinth, slab, crossV, crossH, candle, wick);
    return { group };
  }

  // 5. IRON FENCE — Molded piers, forged finials, lantern caps & wrought scroll rings
  if (obs.kind === 'iron_fence') {
    const halfSpan = obs.radius * 0.95;
    const pierGeo = propLathe(
      [
        [0, 0],
        [0.28, 0.02],
        [0.26, 0.32],
        [0.20, 0.42],
        [0.20, 1.62],
        [0.27, 1.72],
        [0.14, 1.92],
        [0, 2.04],
      ],
      8
    );
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(pierGeo, stoneMat);
      post.position.set(s * halfSpan, 0, 0);
      post.castShadow = true;
      post.receiveShadow = true;
      group.add(post);
      if (zoneId === 3 && s === 1) {
        const pierOrb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.09, 0),
          new THREE.MeshStandardMaterial({ color: 0xffc062, emissive: 0xff7b22, emissiveIntensity: 1.6 })
        );
        pierOrb.position.set(s * halfSpan, 2.15, 0);
        group.add(pierOrb);
      }
    }
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2, 0.085, 0.085), ironMat);
    topRail.position.y = 1.4;
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2, 0.06, 0.06), ironMat);
    midRail.position.y = 0.88;
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2, 0.085, 0.085), ironMat);
    botRail.position.y = 0.36;
    group.add(topRail, midRail, botRail);
    for (let k = -2; k <= 2; k++) {
      const px = (k * halfSpan) / 3.2;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.5, 8), ironMat);
      bar.position.set(px, 0.9, 0);
      bar.castShadow = true;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.22, 6), ironMat);
      spike.position.set(px, 1.74, 0);
      const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.02, 6, 14), ironMat);
      scroll.position.set(px, 1.24, 0);
      group.add(bar, spike, scroll);
    }
    return { group };
  }

  // 6. CART — Spoked 20-seg iron wheels, timber sideboard ribs & sculpted barrel/crate cargo
  if (obs.kind === 'cart') {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.16, 1.22), woodMat);
    bed.position.set(0, 0.64, 0);
    bed.rotation.z = -0.06;
    bed.castShadow = true;
    bed.receiveShadow = true;
    group.add(bed);

    for (const sz of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.38, 0.09), woodMat);
      rail.position.set(0, 0.9, sz * 0.56);
      rail.rotation.z = -0.06;
      rail.castShadow = true;
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.065, 10, 22), ironMat);
      wheel.position.set(0.1, 0.48, sz * 0.66);
      wheel.castShadow = true;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.18, 12), ironMat);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(0.1, 0.48, sz * 0.66);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.98, 8), woodMat);
      shaft.rotation.z = Math.PI / 2 + 0.22;
      shaft.position.set(-1.12, 0.42, sz * 0.36);
      group.add(rail, wheel, hub, shaft);
      for (let sp = 0; sp < 4; sp++) {
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.88, 6), woodMat);
        spoke.position.set(0.1, 0.48, sz * 0.66);
        spoke.rotation.z = (sp * Math.PI) / 4;
        group.add(spoke);
      }
    }
    const backBoard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 1.2), woodMat);
    backBoard.position.set(0.86, 0.88, 0);
    backBoard.rotation.z = -0.06;
    const cargoCrate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.58), woodMat);
    cargoCrate.position.set(0.28, 0.96, -0.14);
    cargoCrate.rotation.set(0.05, 0.25, -0.06);
    cargoCrate.castShadow = true;
    const crateTrim = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.62), ironMat);
    crateTrim.position.copy(cargoCrate.position);
    crateTrim.rotation.copy(cargoCrate.rotation);
    const sack = new THREE.Mesh(
      propLathe(
        [
          [0, 0],
          [0.28, 0.04],
          [0.31, 0.16],
          [0.24, 0.32],
          [0.09, 0.40],
          [0.14, 0.48],
          [0, 0.50],
        ],
        14
      ),
      new THREE.MeshStandardMaterial({ color: 0x6b5c49, roughness: 0.92 })
    );
    sack.position.set(-0.34, 0.7, 0.18);
    group.add(backBoard, cargoCrate, crateTrim, sack);
    return { group };
  }

  // 7. BARREL — 20-seg curved stave Lathe + rim lip + 3 riveted iron hoops + bung
  if (obs.kind === 'barrel') {
    const h = Math.max(0.6, obs.height ?? 1.05);
    const barrelProfile: Array<[number, number]> = [
      [0, 0],
      [obs.radius * 0.58, 0.02],
      [obs.radius * 0.72, h * 0.28],
      [obs.radius * 0.77, h * 0.52],
      [obs.radius * 0.71, h * 0.78],
      [obs.radius * 0.58, h - 0.03],
      [obs.radius * 0.56, h],
      [obs.radius * 0.49, h],
      [obs.radius * 0.49, h - 0.06],
      [0, h - 0.06],
    ];
    const barrelMesh = new THREE.Mesh(propLathe(barrelProfile, 20), woodMat);
    barrelMesh.castShadow = true;
    barrelMesh.receiveShadow = true;
    group.add(barrelMesh);
    for (const frac of [0.16, 0.52, 0.85]) {
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(obs.radius * (frac === 0.52 ? 0.775 : 0.685), 0.036, 8, 22),
        ironMat
      );
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = h * frac;
      group.add(hoop);
    }
    const bung = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 8), ironMat);
    bung.position.set(0.14, h - 0.04, 0.12);
    group.add(bung);
    return {
      group,
      animProp: { obsId: obs.id, mesh: group, kind: 'crate', hoverRing, shakeTimer: 0 },
    };
  }

  // 8. OBELISK — Stepped octagonal plinth, tapered faceted obelisk, floating capstone
  if (obs.kind === 'obelisk') {
    const r = obs.radius;
    const h = Math.max(1.8, obs.height ?? 3.2);
    const baseGeo = propLathe(
      [
        [0, 0],
        [r * 1.1, 0.02],
        [r * 1.1, 0.24],
        [r * 0.88, 0.34],
        [r * 0.88, 0.52],
        [0, 0.54],
      ],
      8
    );
    const base = new THREE.Mesh(baseGeo, stoneMat);
    base.castShadow = true;
    base.receiveShadow = true;

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.28, r * 0.72, h - 0.92, zoneId === 5 ? 6 : 4),
      stoneMat
    );
    spire.position.y = 0.52 + (h - 0.92) * 0.5;
    spire.rotation.y = Math.PI / 4;
    spire.castShadow = true;

    const apex = new THREE.Mesh(
      new THREE.ConeGeometry(r * 0.32, 0.52, zoneId === 5 ? 6 : 4),
      ironMat
    );
    apex.position.y = h - 0.14;
    apex.rotation.y = Math.PI / 4;

    const runeBand = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.58, r * 0.62, 0.22, zoneId === 5 ? 6 : 4),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: new THREE.Color(accentColor),
        emissiveIntensity: 1.55,
        roughness: 0.22,
      })
    );
    runeBand.position.y = h * 0.56;
    runeBand.rotation.y = Math.PI / 4;

    group.add(base, spire, apex, runeBand);
    if (zoneId === 2) {
      // Twisting bog vines climbing up the sunken swamp obelisk
      const vineMat = new THREE.MeshStandardMaterial({ color: 0x355a2c, roughness: 0.9 });
      const vine = new THREE.Mesh(
        propTube(
          [
            [r * 0.72, 0.36, 0],
            [0, h * 0.42, r * 0.66],
            [-r * 0.56, h * 0.68, 0],
            [0, h * 0.85, -r * 0.36],
          ],
          0.048,
          12,
          6
        ),
        vineMat
      );
      group.add(vine);
    }
    return {
      group,
      animProp: { obsId: obs.id, mesh: group, kind: 'obelisk', runeBand, hoverRing },
    };
  }

  // 9. BRAZIER — Forged tripod legs, fluted Lathe fire-bowl, multi-tongue flame
  if (obs.kind === 'brazier') {
    const fCol = zoneFlameColor[zoneId] ?? 0xff6b24;
    const r = obs.radius;
    const bowlGeo = propLathe(
      [
        [0, 0.36],
        [r * 0.38, 0.38],
        [r * 0.72, 0.62],
        [r * 0.94, 0.88],
        [r * 0.98, 0.98],
        [r * 0.82, 0.98],
        [r * 0.56, 0.68],
        [0, 0.62],
      ],
      18
    );
    const bowl = new THREE.Mesh(bowlGeo, ironMat);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    group.add(bowl);

    for (let l = 0; l < 3; l++) {
      const ang = (l * Math.PI * 2) / 3;
      const leg = new THREE.Mesh(
        propTube(
          [
            [Math.cos(ang) * r * 0.44, 0.6, Math.sin(ang) * r * 0.44],
            [Math.cos(ang) * r * 0.68, 0.28, Math.sin(ang) * r * 0.68],
            [Math.cos(ang) * r * 0.82, 0.02, Math.sin(ang) * r * 0.82],
          ],
          0.068,
          10,
          7
        ),
        ironMat
      );
      leg.castShadow = true;
      group.add(leg);
    }

    const flameMat = new THREE.MeshStandardMaterial({
      color: fCol,
      emissive: fCol,
      emissiveIntensity: 2.15,
      roughness: 0.25,
    });
    const flameGeo = propLathe(
      [
        [0, 0],
        [r * 0.52, 0.08],
        [r * 0.44, 0.36],
        [r * 0.22, 0.72],
        [0, 1.04],
      ],
      12
    );
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.y = 0.84;
    group.add(flame);
    return {
      group,
      animProp: { obsId: obs.id, mesh: group, kind: 'brazier', flame, hoverRing },
    };
  }

  // 10. PUMPKIN — 12-lobe ribbed pumpkin, curly TubeGeometry vine stem, carved glow
  if (obs.kind === 'pumpkin') {
    const pMat = new THREE.MeshStandardMaterial({ color: 0xeb6c1e, roughness: 0.48, metalness: 0.05 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xffd24d,
      emissive: 0xff8c1a,
      emissiveIntensity: 1.95,
    });
    const pGeo = new THREE.SphereGeometry(obs.radius * 0.96, 24, 14);
    const pos = pGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const rib = 1.0 + 0.095 * Math.abs(Math.cos(ang * 6));
      pos.setXYZ(i, vx * rib, vy * 0.8, vz * rib);
    }
    pGeo.computeVertexNormals();
    const pBody = new THREE.Mesh(pGeo, pMat);
    pBody.position.y = obs.radius * 0.72;
    pBody.castShadow = true;

    const stem = new THREE.Mesh(
      propTube(
        [
          [0, obs.radius * 1.38, 0],
          [0.05, obs.radius * 1.56, 0.02],
          [0.14, obs.radius * 1.66, -0.05],
        ],
        0.075,
        10,
        8
      ),
      new THREE.MeshStandardMaterial({ color: 0x3b5926, roughness: 0.82 })
    );

    const eyeL = new THREE.Mesh(
      propBevel(
        [
          [-0.1, -0.04],
          [0.09, 0.08],
          [0.06, -0.06],
        ],
        0.08,
        0.01,
        0.01
      ),
      glowMat
    );
    eyeL.position.set(-0.24, obs.radius * 0.86, obs.radius * 0.9);
    const eyeR = eyeL.clone();
    eyeR.scale.x = -1;
    eyeR.position.x = 0.24;
    const mouth = new THREE.Mesh(
      propBevel(
        [
          [-0.24, 0.04],
          [-0.12, -0.06],
          [0, 0.02],
          [0.12, -0.06],
          [0.24, 0.04],
          [0.16, -0.10],
          [-0.16, -0.10],
        ],
        0.08,
        0.01,
        0.01
      ),
      glowMat
    );
    mouth.position.set(0, obs.radius * 0.54, obs.radius * 0.92);

    group.add(pBody, stem, eyeL, eyeR, mouth);
    return {
      group,
      animProp: { obsId: obs.id, mesh: group, kind: 'pumpkin', flame: mouth, hoverRing, shakeTimer: 0 },
    };
  }

  // 11. SWAMP POOL — Organic rim, glowing toxic domes, curved cattails, notched lilypads
  if (obs.kind === 'swamp_pool') {
    const toxicMat = new THREE.MeshStandardMaterial({
      color: 0x397834,
      emissive: 0x2f8a36,
      emissiveIntensity: 0.72,
      roughness: 0.2,
      metalness: 0.16,
    });
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(obs.radius * 0.96, obs.radius, 0.06, 26), toxicMat);
    pool.position.y = 0.03;
    pool.receiveShadow = true;
    const mudRim = new THREE.Mesh(
      new THREE.TorusGeometry(obs.radius * 0.96, 0.13, 8, 26),
      new THREE.MeshStandardMaterial({ color: 0x263421, roughness: 0.94, metalness: 0.03 })
    );
    mudRim.rotation.x = Math.PI / 2;
    mudRim.position.y = 0.04;
    group.add(pool, mudRim);

    const stalkMat = new THREE.MeshStandardMaterial({ color: 0x3f5e2c, roughness: 0.86 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0x452b1a, roughness: 0.9 });
    const lilyMat = new THREE.MeshStandardMaterial({ color: 0x33692d, roughness: 0.62 });

    const lilyShape = new THREE.Shape();
    lilyShape.moveTo(0, 0);
    lilyShape.absarc(0, 0, 0.26, 0.35, Math.PI * 2 - 0.35, false);
    lilyShape.lineTo(0, 0);
    const lilyGeo = new THREE.ExtrudeGeometry(lilyShape, { depth: 0.025, bevelEnabled: false });
    lilyGeo.rotateX(-Math.PI / 2);

    for (let b = 0; b < 4; b++) {
      const ang = (b * Math.PI * 2) / 4 + 0.4;
      const r = obs.radius * (0.28 + (b % 2) * 0.28);
      const bubble = new THREE.Mesh(
        new THREE.SphereGeometry(0.11 + (b % 2) * 0.05, 10, 8),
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

      const reedAng = ang + 0.5;
      const rx = Math.cos(reedAng) * (obs.radius * 0.95);
      const rz = Math.sin(reedAng) * (obs.radius * 0.95);
      const lean = (b % 2 === 0 ? 1 : -1) * 0.14;
      const stalk = new THREE.Mesh(
        propTube(
          [
            [rx, 0.02, rz],
            [rx + lean * 0.4, 0.48, rz],
            [rx + lean, 0.95 + (b % 2) * 0.22, rz],
          ],
          0.024,
          8,
          6
        ),
        stalkMat
      );
      const cattail = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.22, 8), headMat);
      cattail.position.set(rx + lean * 0.85, 0.78 + (b % 2) * 0.16, rz);
      cattail.rotation.z = -lean * 0.9;
      const lily = new THREE.Mesh(lilyGeo, lilyMat);
      lily.position.set(Math.cos(ang + 1.1) * obs.radius * 0.52, 0.06, Math.sin(ang + 1.1) * obs.radius * 0.52);
      lily.rotation.y = ang;
      group.add(stalk, cattail, lily);

      // Rotting marsh timber piling & glowing cap clusters along bog edge
      if (b % 2 === 0) {
        const px = Math.cos(ang - 0.35) * obs.radius * 0.88;
        const pz = Math.sin(ang - 0.35) * obs.radius * 0.88;
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.78, 8), woodMat);
        piling.position.set(px, 0.36, pz);
        piling.rotation.z = (b === 0 ? 1 : -1) * 0.12;
        piling.castShadow = true;
        const mush = new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 8, 6),
          new THREE.MeshStandardMaterial({ color: 0x8ef57a, emissive: 0x4fbf3a, emissiveIntensity: 1.25 })
        );
        mush.scale.set(1.2, 0.6, 1.2);
        mush.position.set(px * 0.94, 0.14, pz * 0.94);
        group.add(piling, mush);
      }
    }
    return { group };
  }

  // 12. CRYPT — Vaulted beveled gable mausoleum, corner pilasters, urns, rose window & barred iron gate
  if (obs.kind === 'crypt') {
    const w = obs.radius * 1.48;
    const d = obs.radius * 1.75;
    const h = Math.max(2.0, obs.height ?? 3.2) * 0.62;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.42, 0.32, d + 0.42), stoneMat);
    plinth.position.y = 0.16;
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const cBody = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
    cBody.position.y = 0.32 + h * 0.5;
    cBody.castShadow = true;
    cBody.receiveShadow = true;

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, h + 0.18, 10), stoneMat);
        pil.position.set(sx * (w * 0.5), 0.32 + h * 0.5, sz * (d * 0.5));
        group.add(pil);
        // Decorative stone corner urns on front crypt plinth
        if (sz === 1) {
          const urn = new THREE.Mesh(
            propLathe(
              [
                [0, 0],
                [0.11, 0.02],
                [0.06, 0.10],
                [0.13, 0.22],
                [0.08, 0.34],
                [0.11, 0.38],
                [0, 0.38],
              ],
              10
            ),
            ironMat
          );
          urn.position.set(sx * (w * 0.5 + 0.12), 0.32, d * 0.5 + 0.12);
          group.add(urn);
        }
      }
    }

    const roof = new THREE.Mesh(
      propBevel(
        [
          [-w * 0.62, 0],
          [0, 0.88],
          [w * 0.62, 0],
        ],
        d + 0.28,
        0.04,
        0.03
      ),
      stoneMat
    );
    roof.position.y = 0.32 + h;
    roof.castShadow = true;

    const roofCross = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.1), ironMat);
    roofCross.position.set(0, 0.32 + h + 1.02, d * 0.36);
    const roofCrossBar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.1), ironMat);
    roofCrossBar.position.set(0, 0.32 + h + 1.12, d * 0.36);

    // Barred iron crypt door & sculpted tympanum arch
    const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(w * 0.54, h * 0.78, 0.12), ironMat);
    gateFrame.position.set(0, 0.32 + h * 0.39, d * 0.5 + 0.03);
    for (let gb = -2; gb <= 2; gb++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, h * 0.74, 6), ironMat);
      bar.position.set(gb * (w * 0.09), 0.32 + h * 0.37, d * 0.5 + 0.09);
      group.add(bar);
    }

    const roseRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 6, 16), ironMat);
    roseRing.position.set(0, 0.32 + h + 0.34, d * 0.5 + 0.15);

    const skullGlow = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 1),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 1.55,
        roughness: 0.28,
      })
    );
    skullGlow.position.set(0, 0.32 + h + 0.34, d * 0.5 + 0.12);
    group.add(plinth, cBody, roof, roofCross, roofCrossBar, gateFrame, roseRing, skullGlow);
    return { group };
  }

  // 13. TEMPLE COLUMN — 20-seg fluted Corinthian Lathe column & gilded frieze bands
  if (obs.kind === 'temple_column') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd4a44a,
      roughness: 0.28,
      metalness: 0.88,
    });
    const r = obs.radius;
    const h = Math.max(5.4, obs.height ?? 6.2);
    const shaftH = Math.max(4.0, h - 1.25);
    const colGeo = propLathe(
      [
        [0, 0],
        [r * 1.16, 0.02],
        [r * 1.16, 0.42],
        [r * 0.94, 0.46],
        [r * 0.94, 0.84],
        [r * 0.78, 0.96],
        [r * 0.70, 0.84 + shaftH * 0.55],
        [r * 0.62, 0.84 + shaftH],
        [r * 0.88, h - 0.52],
        [r * 1.12, h - 0.32],
        [r * 1.12, h],
        [0, h],
      ],
      20
    );
    const columnMesh = new THREE.Mesh(colGeo, stoneMat);
    columnMesh.castShadow = true;
    columnMesh.receiveShadow = true;
    group.add(columnMesh);

    for (let f = 0; f < 10; f++) {
      const ang = (f * Math.PI * 2) / 10;
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, shaftH * 0.94, 6), stoneMat);
      rib.position.set(Math.cos(ang) * r * 0.69, 0.84 + shaftH * 0.5, Math.sin(ang) * r * 0.69);
      group.add(rib);
    }

    const lowerGoldCollar = new THREE.Mesh(new THREE.TorusGeometry(r * 0.78, 0.075, 8, 22), goldMat);
    lowerGoldCollar.rotation.x = Math.PI / 2;
    lowerGoldCollar.position.y = 3.15;

    const upperGoldCollar = new THREE.Mesh(new THREE.TorusGeometry(r * 0.74, 0.08, 8, 22), goldMat);
    upperGoldCollar.rotation.x = Math.PI / 2;
    upperGoldCollar.position.y = h - 0.58;

    group.add(lowerGoldCollar, upperGoldCollar);
    return { group };
  }

  // 14. THRONE DAIS — Octagonal stepped dais, carved high-back Plague Throne & finials
  if (obs.kind === 'throne_dais') {
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: 0x6b1525,
      roughness: 0.72,
      metalness: 0.14,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xc99640,
      roughness: 0.26,
      metalness: 0.9,
    });
    const r = obs.radius;
    const daisGeo = propLathe(
      [
        [0, 0],
        [r * 1.15, 0.02],
        [r * 1.15, 0.28],
        [r * 0.88, 0.30],
        [r * 0.88, 0.62],
        [0, 0.64],
      ],
      8
    );
    const dais = new THREE.Mesh(daisGeo, stoneMat);
    dais.castShadow = true;
    dais.receiveShadow = true;

    const carpet = new THREE.Mesh(new THREE.BoxGeometry(r * 0.95, 0.06, r * 1.55), crimsonMat);
    carpet.position.y = 0.64;

    const throneBack = new THREE.Mesh(
      propBevel(
        [
          [-r * 0.45, 0],
          [r * 0.45, 0],
          [r * 0.52, 1.35],
          [0, 1.92],
          [-r * 0.52, 1.35],
        ],
        0.24,
        0.04,
        0.03
      ),
      stoneMat
    );
    throneBack.position.set(0, 0.64, -r * 0.42);
    throneBack.castShadow = true;

    const seat = new THREE.Mesh(new THREE.BoxGeometry(r * 0.82, 0.32, r * 0.62), stoneMat);
    seat.position.set(0, 0.78, -r * 0.14);
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, r * 0.64), goldMat);
      arm.position.set(sx * r * 0.42, 0.96, -r * 0.14);
      group.add(arm);
    }

    const runeRing = new THREE.Mesh(
      new THREE.TorusGeometry(r * 0.46, 0.055, 8, 24),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 1.7,
        roughness: 0.2,
      })
    );
    runeRing.position.set(0, 1.62, -r * 0.25);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.89, 0.045, 8, 8), goldMat);
    trim.rotation.x = Math.PI / 2;
    trim.rotation.z = Math.PI / 8;
    trim.position.y = 0.62;

    for (const sx of [-1, 1]) {
      const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.56, 8), goldMat);
      finial.position.set(sx * r * 0.64, 0.9, r * 0.56);
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.12, 1),
        new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 1.85 })
      );
      orb.position.set(sx * r * 0.64, 1.24, r * 0.56);
      group.add(finial, orb);
    }

    group.add(dais, carpet, throneBack, seat, runeRing, trim);
    return { group };
  }

  // 15. DESTRUCTIBLE CRATE / VOID CRYSTAL CLUSTER
  const crateH = Math.max(0.6, obs.height ?? (zoneId === 5 ? 1.5 : 1.05));
  if (zoneId === 5) {
    const voidMat = new THREE.MeshStandardMaterial({
      color: 0x5c2642,
      emissive: 0xb8285c,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.65,
    });
    const mainShard = new THREE.Mesh(new THREE.OctahedronGeometry(obs.radius * 0.72, 0), voidMat);
    mainShard.scale.set(0.8, 1.5, 0.8);
    mainShard.position.y = crateH * 0.62;
    mainShard.castShadow = true;
    group.add(mainShard);
    for (let s = 0; s < 3; s++) {
      const ang = (s * Math.PI * 2) / 3 + 0.4;
      const sub = new THREE.Mesh(new THREE.OctahedronGeometry(obs.radius * 0.44, 0), voidMat);
      sub.scale.set(0.75, 1.45, 0.75);
      sub.position.set(Math.cos(ang) * obs.radius * 0.46, crateH * 0.42, Math.sin(ang) * obs.radius * 0.46);
      sub.rotation.set(Math.sin(ang) * 0.4, ang, -Math.cos(ang) * 0.4);
      group.add(sub);
    }
  } else {
    const sz = obs.radius * 1.48;
    const h = crateH;
    const core = new THREE.Mesh(new THREE.BoxGeometry(sz * 0.88, h * 0.9, sz * 0.88), woodMat);
    core.position.y = h * 0.5;
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);

    // Raised wooden corner posts + top/bottom frame rails + iron corner straps
    for (const sx of [-1, 1]) {
      for (const szSide of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, h, 0.16), woodMat);
        post.position.set(sx * sz * 0.44, h * 0.5, szSide * sz * 0.44);
        post.castShadow = true;
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), ironMat);
        bracket.position.set(sx * sz * 0.44, h - 0.1, szSide * sz * 0.44);
        group.add(post, bracket);
      }
    }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(sz * 0.96, 0.12, sz * 0.96), ironMat);
    strap.position.y = h * 0.55;
    group.add(strap);
  }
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

      const wallHeight = zoneId === 5 ? 18.5 : 18.5;
      const paintCount = textures.templePaintings.length;
      const bannerMat = new THREE.MeshStandardMaterial({
        color: 0x6a1426,
        roughness: 0.72,
        metalness: 0.14,
      });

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

        // Eye-level wainscot dado molding & floor plinth trim facing inward toward walkable nave
        const inwardX = midX < 0 ? w.maxX + 0.08 : w.minX - 0.08;
        const plinthTrim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.45, lenZ), trimWallMat);
        plinthTrim.position.set(inwardX, 0.225, midZ);
        const dadoTrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, lenZ), trimWallMat);
        dadoTrim.position.set(inwardX, 4.6, midZ);
        decals.add(plinthTrim, dadoTrim);

        const sconceCount = Math.max(1, Math.floor(lenZ / 9));
        for (let s = 0; s < sconceCount; s++) {
          const sz = minZ + ((s + 0.5) / sconceCount) * lenZ;
          const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.54, wallHeight, 0.78), wallStoneMat);
          pilaster.position.set(inwardX, wallHeight * 0.5, sz);
          pilaster.castShadow = true;
          const sconce = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), sconceMat);
          sconce.position.set(inwardX + (midX < 0 ? 0.3 : -0.3), 2.7, sz);
          decals.add(pilaster, sconce);
        }

        // Zone 4 (Храм предков): framed sacred fresco paintings hung on the side temple walls
        if (zoneId === 4 && paintCount > 0 && lenZ >= 12) {
          const panelSlots = 2;
          for (let p = 0; p < panelSlots; p++) {
            const pz = minZ + ((p + 0.5) / panelSlots) * lenZ;
            const paintingTex = textures.templePaintings[(Math.abs(cz) + p + (midX < 0 ? 0 : 1)) % paintCount];
            const paintX = midX < 0 ? w.maxX + 0.12 : w.minX - 0.12;
            const faceRotY = midX < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;

            const frame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 3.3, 0.14), trimWallMat);
            frame.position.set(paintX, 2.75, pz);
            frame.rotation.y = faceRotY;

            const canvasPlane = new THREE.Mesh(
              new THREE.PlaneGeometry(2.05, 3.0),
              new THREE.MeshStandardMaterial({
                map: paintingTex,
                roughness: 0.45,
                metalness: 0.12,
                emissive: 0x16121f,
                emissiveIntensity: 0.35,
              })
            );
            canvasPlane.position.set(paintX + (midX < 0 ? 0.08 : -0.08), 2.75, pz);
            canvasPlane.rotation.y = faceRotY;
            decals.add(frame, canvasPlane);
          }
        }

        // Zone 5 (Тронный зал Чумы): crimson plague banners draped between wide-hall pilasters
        if (zoneId === 5 && lenZ >= 10 && Math.abs(lenX - (bounds.outerWallExtent - bounds.hallHalfWidth)) < 0.8) {
          for (const offset of [-6.0, 0.0, 6.0]) {
            const bz = midZ + offset;
            if (bz < minZ + 1.5 || bz > maxZ - 1.5) continue;
            const bx = midX < 0 ? w.maxX + 0.14 : w.minX - 0.14;
            const bannerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.35, 6), trimWallMat);
            bannerRod.rotation.x = Math.PI * 0.5;
            bannerRod.position.set(bx, 4.35, bz);
            const banner = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.75, 1.08), bannerMat);
            banner.position.set(bx, 2.95, bz);
            decals.add(bannerRod, banner);
          }
        }
      }

      // Zone 5 architectural threshold portals marking each 10m narrow corridor doorway into wide halls
      if (zoneId === 5) {
        const bay = bounds.bayLength;
        const startBay = Math.floor((chunkMinZ + bay * 0.5) / bay) - 1;
        const endBay = Math.floor((chunkMaxZ + bay * 0.5) / bay) + 1;
        for (let b = startBay; b <= endBay; b++) {
          for (const doorZ of [b * bay - bounds.hallSpan, b * bay + bounds.hallSpan]) {
            if (doorZ < chunkMinZ || doorZ >= chunkMaxZ) continue;
            const thresholdMat = new THREE.MeshStandardMaterial({
              color: 0x7b2136,
              roughness: 0.45,
              metalness: 0.45,
              polygonOffset: true,
              polygonOffsetFactor: -1,
              polygonOffsetUnits: -1,
            });
            const band = new THREE.Mesh(
              new THREE.PlaneGeometry(bounds.corridorHalfWidth * 2, 1.35),
              thresholdMat
            );
            band.rotation.x = -Math.PI / 2;
            band.position.set(0, 0.036, doorZ);
            decals.add(band);

            const archY = 5.4;
            const lintel = new THREE.Mesh(
              new THREE.BoxGeometry(bounds.corridorHalfWidth * 2 + 1.4, 0.55, 0.82),
              wallStoneMat
            );
            lintel.position.set(0, archY, doorZ);
            const lintelTrim = new THREE.Mesh(
              new THREE.BoxGeometry(bounds.corridorHalfWidth * 2 + 1.5, 0.14, 0.9),
              trimWallMat
            );
            lintelTrim.position.set(0, archY - 0.28, doorZ);
            decals.add(lintel, lintelTrim);
          }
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

    // Outer abyssal chasm void beyond walls in Zones 4 & 5 (NO walkable flat outer platforms)
    if (Math.abs(cx) === 1) {
      const sign = Math.sign(cx);
      const chasmMat = new THREE.MeshStandardMaterial({
        color: zoneId === 5 ? 0x09050e : 0x0b0a14,
        roughness: 0.98,
        metalness: 0.02,
      });
      const wingCenterX = sign * (bounds.outerWallExtent + 12.0);
      const chasmDrop = new THREE.Mesh(new THREE.PlaneGeometry(24, chunkSize), chasmMat);
      chasmDrop.rotation.x = -Math.PI / 2;
      chasmDrop.position.set(wingCenterX, -3.6, baseZ);
      decals.add(chasmDrop);

      // Deep vertical outer wall drop-off into the chasm
      const sheerMat = new THREE.MeshStandardMaterial({
        color: zoneId === 5 ? 0x150e1f : 0x221d30,
        map: textures.carvedStone,
        roughness: 0.9,
      });
      const sheerWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 22.0, chunkSize), sheerMat);
      sheerWall.position.set(sign * (bounds.outerWallExtent + 0.4), 7.2, baseZ);
      decals.add(sheerWall);
    }

    return decals;
  }

  // === ZONES 1, 2, 3 OPEN ARENA LANES & GROUND DETAIL ===
  const curbEdgingMat = new THREE.MeshStandardMaterial({
    color: zoneId === 2 ? 0x3f2e1d : zoneId === 3 ? 0x3b3a44 : 0x45403a,
    map: zoneId === 2 ? textures.woodGrain : textures.carvedStone,
    roughness: 0.88,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  if (cx === 0) {
    const geo = scaleUVs(new THREE.PlaneGeometry(4.4, chunkSize), 1.4, chunkSize / 3.2);
    const roadNS = new THREE.Mesh(geo, roadMat);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.set(baseX, 0.025, baseZ);
    roadNS.receiveShadow = true;
    decals.add(roadNS);

    if (zoneId === 2) {
      // Weathered marsh pier boardwalk: stringer rails, thick planks & flanking timber pilings
      const plankMat = new THREE.MeshStandardMaterial({
        color: 0x5c4128,
        map: textures.woodGrain,
        roughness: 0.84,
      });
      for (const sx of [-2.22, 2.22]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, chunkSize), curbEdgingMat);
        stringer.position.set(baseX + sx, 0.045, baseZ);
        decals.add(stringer);
      }
      for (let pz = -chunkSize * 0.5 + 1.2; pz < chunkSize * 0.5; pz += 2.2) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.06, 0.55), plankMat);
        plank.position.set(baseX, 0.045, baseZ + pz);
        plank.receiveShadow = true;
        decals.add(plank);
      }
    } else {
      // Zone 1 & Zone 3 raised stone road border kerbs
      for (const sx of [-2.26, 2.26]) {
        const curbRail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, chunkSize), curbEdgingMat);
        curbRail.position.set(baseX + sx, 0.035, baseZ);
        curbRail.receiveShadow = true;
        decals.add(curbRail);
      }
    }
  }
  if (cz === 0) {
    const geo = scaleUVs(new THREE.PlaneGeometry(chunkSize, 4.4), chunkSize / 3.2, 1.4);
    const roadEW = new THREE.Mesh(geo, roadMat);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.position.set(baseX, 0.026, baseZ);
    roadEW.receiveShadow = true;
    decals.add(roadEW);

    if (zoneId === 2 && cx !== 0) {
      const plankMat = new THREE.MeshStandardMaterial({
        color: 0x5c4128,
        map: textures.woodGrain,
        roughness: 0.84,
      });
      for (const sz of [-2.22, 2.22]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(chunkSize, 0.08, 0.22), curbEdgingMat);
        stringer.position.set(baseX, 0.045, baseZ + sz);
        decals.add(stringer);
      }
      for (let px = -chunkSize * 0.5 + 1.2; px < chunkSize * 0.5; px += 2.2) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 4.65), plankMat);
        plank.position.set(baseX + px, 0.045, baseZ);
        plank.receiveShadow = true;
        decals.add(plank);
      }
    } else if (cx !== 0) {
      for (const sz of [-2.26, 2.26]) {
        const curbRail = new THREE.Mesh(new THREE.BoxGeometry(chunkSize, 0.07, 0.22), curbEdgingMat);
        curbRail.position.set(baseX, 0.035, baseZ + sz);
        curbRail.receiveShadow = true;
        decals.add(curbRail);
      }
    }
  }
  if (cx === 0 && cz === 0) {
    const plazaGeo = scaleUVs(new THREE.CircleGeometry(6.4, 32), 4.0, 4.0);
    const plaza = new THREE.Mesh(plazaGeo, roadMat);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(0, 0.028, 0);
    plaza.receiveShadow = true;
    decals.add(plaza);

    const curb = new THREE.Mesh(new THREE.RingGeometry(6.22, 6.62, 32), curbEdgingMat);
    curb.rotation.x = -Math.PI / 2;
    curb.position.set(0, 0.034, 0);
    curb.receiveShadow = true;
    decals.add(curb);

    const innerSeal = new THREE.Mesh(
      new THREE.RingGeometry(3.35, 3.65, 32),
      new THREE.MeshBasicMaterial({
        color: zoneId === 2 ? 0x6ce66a : zoneId === 3 ? 0x9ca4c8 : 0xd4a44a,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    innerSeal.rotation.x = -Math.PI / 2;
    innerSeal.position.set(0, 0.036, 0);
    decals.add(innerSeal);
  } else if (zoneId === 1) {
    // Zone 1 Ruined Village Courtyards: multi-slab flagstone patios & raised ash-stone rims
    const patchSize = 6.8 + hashChunk(cx, cz, 91) * 3.4;
    const px = baseX + (hashChunk(cx, cz, 93) - 0.5) * 10;
    const pz = baseZ + (hashChunk(cx, cz, 94) - 0.5) * 10;
    const rot = hashChunk(cx, cz, 92) * Math.PI;
    const patchGeo = scaleUVs(
      new THREE.PlaneGeometry(patchSize, patchSize * 0.74),
      patchSize / 3.0,
      (patchSize * 0.74) / 3.0
    );
    const patch = new THREE.Mesh(patchGeo, roadMat);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = rot;
    patch.position.set(px, 0.024, pz);
    patch.receiveShadow = true;

    const border = new THREE.Mesh(new THREE.BoxGeometry(patchSize + 0.35, 0.05, patchSize * 0.74 + 0.35), curbEdgingMat);
    border.rotation.y = rot;
    border.position.set(px, 0.014, pz);
    border.receiveShadow = true;
    decals.add(border, patch);
  } else if (zoneId === 2) {
    // Zone 2 Rotting Swamps: layered murky mire pools with glowing bioluminescent rings
    const mireMat = new THREE.MeshStandardMaterial({
      color: 0x265e26,
      emissive: 0x27732d,
      emissiveIntensity: 0.62,
      roughness: 0.22,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (let m = 0; m < 2; m++) {
      const pRad = 2.4 + hashChunk(cx, cz, 81 + m * 5) * 2.1;
      const mx = baseX + (hashChunk(cx, cz, 82 + m * 5) - 0.5) * 16;
      const mz = baseZ + (hashChunk(cx, cz, 83 + m * 5) - 0.5) * 16;
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(pRad, 22), mireMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(mx, 0.023, mz);
      const bank = new THREE.Mesh(new THREE.RingGeometry(pRad * 0.92, pRad * 1.18, 22), curbEdgingMat);
      bank.rotation.x = -Math.PI / 2;
      bank.position.set(mx, 0.025, mz);
      decals.add(puddle, bank);
    }
  } else if (zoneId === 3) {
    // Zone 3 Forgotten Graveyard: structured ash-stone cemetery plots + raised stone curbs
    const plotMat = new THREE.MeshStandardMaterial({
      color: 0x45444d,
      map: textures.carvedStone,
      roughness: 0.92,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (let r = 0; r < 2; r++) {
      const gx = baseX + (hashChunk(cx, cz, 71 + r) - 0.5) * 11;
      const gz = baseZ + (r === 0 ? -7.5 : 7.5) + (hashChunk(cx, cz, 73 + r) - 0.5) * 3.5;
      const plot = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 4.6), plotMat);
      plot.rotation.x = -Math.PI / 2;
      plot.position.set(gx, 0.024, gz);
      plot.receiveShadow = true;
      const plotRim = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.05, 4.9), curbEdgingMat);
      plotRim.position.set(gx, 0.015, gz);
      decals.add(plotRim, plot);
    }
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
    roughness: 0.68,
    metalness: 0.08,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe5b74c,
    roughness: 0.24,
    metalness: 0.9,
    emissive: 0x805610,
    emissiveIntensity: 0.45,
  });
  const jewelMat = new THREE.MeshStandardMaterial({
    color: 0xffe49a,
    emissive: 0xffb838,
    emissiveIntensity: 1.6,
    roughness: 0.18,
  });

  const base = new THREE.Mesh(
    propBevel(
      [
        [-0.54, 0],
        [0.54, 0],
        [0.58, 0.52],
        [-0.58, 0.52],
      ],
      0.72,
      0.03,
      0.025
    ),
    woodMat
  );
  base.castShadow = true;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 0.8), goldMat);
  trim.position.y = 0.52;

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.55, -0.375);
  const lidShape = new THREE.Shape();
  lidShape.moveTo(-0.37, 0);
  lidShape.absarc(0, 0, 0.37, Math.PI, 0, true);
  lidShape.closePath();
  const lidGeo = new THREE.ExtrudeGeometry(lidShape, {
    depth: 1.14,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 14,
  });
  lidGeo.rotateY(Math.PI / 2);
  lidGeo.translate(-0.57, 0, 0.375);
  const lid = new THREE.Mesh(lidGeo, woodMat);
  lid.castShadow = true;

  for (const sx of [-0.36, 0, 0.36]) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.028, 8, 16, Math.PI), goldMat);
    strap.rotation.y = Math.PI / 2;
    strap.position.set(sx, 0, 0.375);
    lidPivot.add(strap);
  }
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.08), goldMat);
  clasp.position.set(0, 0.04, 0.76);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), jewelMat);
  gem.position.set(0, 0.04, 0.81);
  lidPivot.add(lid, clasp, gem);

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.08, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffcf56,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.03;

  group.add(base, trim, lidPivot, glowRing);
  return { group, lidPivot, glowRing };
}

export function buildStoryAltarModel(textures?: ProceduralTexturePack): {
  group: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
} {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x3b3352,
    ...(textures?.carvedStone ? { map: textures.carvedStone } : {}),
    roughness: 0.68,
    metalness: 0.22,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xc9a054,
    roughness: 0.28,
    metalness: 0.88,
  });

  const pedGeo = propLathe(
    [
      [0, 0],
      [1.24, 0.02],
      [1.24, 0.22],
      [0.98, 0.28],
      [0.92, 0.78],
      [1.06, 0.98],
      [1.06, 1.12],
      [0, 1.14],
    ],
    8
  );
  const base = new THREE.Mesh(pedGeo, stoneMat);
  base.castShadow = true;
  base.receiveShadow = true;

  for (let p = 0; p < 4; p++) {
    const ang = (p * Math.PI) / 2 + Math.PI / 4;
    const prong = new THREE.Mesh(
      propTube(
        [
          [Math.cos(ang) * 0.78, 1.06, Math.sin(ang) * 0.78],
          [Math.cos(ang) * 0.68, 1.48, Math.sin(ang) * 0.68],
          [Math.cos(ang) * 0.44, 1.82, Math.sin(ang) * 0.44],
        ],
        0.048,
        10,
        7
      ),
      goldMat
    );
    group.add(prong);
  }

  const crystal = new THREE.Mesh(
    propLathe(
      [
        [0, -0.42],
        [0.26, -0.12],
        [0.30, 0.14],
        [0, 0.48],
      ],
      6
    ),
    new THREE.MeshStandardMaterial({
      color: 0xc278ff,
      emissive: 0x9b30ff,
      emissiveIntensity: 1.85,
      roughness: 0.14,
      metalness: 0.42,
    })
  );
  crystal.position.y = 1.68;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.35, 1.56, 36),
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
        ? 19.5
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
