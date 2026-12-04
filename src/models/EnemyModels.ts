import * as THREE from 'three';
import type { EnemyType } from '../core/types';
import type { ProceduralTexturePack } from './Materials';

export interface EnemyRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  jaw?: THREE.Mesh;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  leftLeg?: THREE.Group;
  rightLeg?: THREE.Group;
  backLeftLeg?: THREE.Group;
  backRightLeg?: THREE.Group;
  tail?: THREE.Group;
  weaponPivot?: THREE.Group;
  shieldMesh?: THREE.Mesh;
  auraRing?: THREE.Mesh;
  orbitGroup?: THREE.Group;
  hitMeshes: THREE.Mesh[];
}

// --- Geometry Sculpting Helpers (fresh instances per enemy so disposal is safe) ---

function makeLatheProfile(
  pts: Array<[number, number]>,
  segments = 16
): THREE.LatheGeometry {
  const vecs = pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
  return new THREE.LatheGeometry(vecs, segments);
}

function makeBeveledShape(
  pts: Array<[number, number]>,
  depth: number,
  bevelThickness = 0.02,
  bevelSize = 0.015,
  bevelSegments = 2
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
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

function makeTubeLimb(
  pts: Array<[number, number, number]>,
  radius: number,
  tubularSegments = 12,
  radialSegments = 8
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

export function buildEnemyModel(
  type: EnemyType,
  textures: ProceduralTexturePack
): { group: THREE.Group; rig: EnemyRig; radius: number } {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const head = new THREE.Group();
  const hitMeshes: THREE.Mesh[] = [];

  const isFinalBoss =
    type === 'sahur' ||
    type === 'plague_doctor' ||
    type === 'blight_matriarch' ||
    type === 'ashen_behemoth' ||
    type === 'blight_archon' ||
    type === 'void_sovereign';

  const shadowRadius = isFinalBoss
    ? 1.5
    : type === 'mini_boss_1' || type === 'mini_boss_2'
    ? 1.28
    : type === 'plague_knight' || type === 'gargoyle'
    ? 0.88
    : 0.54;

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(shadowRadius, 22),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const track = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    hitMeshes.push(m);
    return m;
  };

  // =========================================================================
  // 1. PLAGUE RAT — Sculpted arched spine, clawed paws, curved segmented tail
  // =========================================================================
  if (type === 'rat') {
    const furMat = new THREE.MeshStandardMaterial({
      color: 0x4b4038,
      map: textures.leatherGrain,
      roughness: 0.88,
      metalness: 0.04,
    });
    const darkFurMat = new THREE.MeshStandardMaterial({
      color: 0x2e2621,
      roughness: 0.92,
      metalness: 0.04,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x8f5f5e,
      roughness: 0.62,
      metalness: 0.08,
    });
    const fangMat = new THREE.MeshStandardMaterial({
      color: 0xe6decb,
      roughness: 0.38,
      metalness: 0.1,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xff2b3c,
      emissive: 0xff1122,
      emissiveIntensity: 1.75,
      roughness: 0.2,
    });
    const pustuleMat = new THREE.MeshStandardMaterial({
      color: 0x8be04b,
      emissive: 0x4ca622,
      emissiveIntensity: 1.15,
      roughness: 0.3,
    });

    body.position.y = 0.26;
    // Arched torso oriented along Z via X rotation
    const torsoGeo = makeLatheProfile(
      [
        [0, 0],
        [0.14, 0.04],
        [0.24, 0.18],
        [0.21, 0.36],
        [0.25, 0.54],
        [0.18, 0.70],
        [0.08, 0.78],
        [0, 0.80],
      ],
      16
    );
    torsoGeo.rotateX(Math.PI / 2);
    torsoGeo.translate(0, 0, -0.38);
    const torso = track(new THREE.Mesh(torsoGeo, furMat));
    torso.scale.set(0.95, 0.88, 1.0);
    body.add(torso);

    // Hackle fur ridge + blight pustules along spine
    const hackles = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [-0.18, -0.02],
            [0.02, 0.12],
            [0.18, 0.08],
            [0.24, -0.02],
          ],
          0.06,
          0.015,
          0.015
        ),
        darkFurMat
      )
    );
    hackles.rotation.y = Math.PI / 2;
    hackles.position.set(0, 0.18, 0.08);
    body.add(hackles);

    for (let p = 0; p < 3; p++) {
      const sac = new THREE.Mesh(new THREE.SphereGeometry(0.048 - p * 0.008, 8, 8), pustuleMat);
      sac.position.set(p === 1 ? 0.06 : -0.05, 0.19 - p * 0.02, 0.12 - p * 0.18);
      body.add(sac);
    }

    // Sculpted skull & pointed snout
    head.position.set(0, 0.06, 0.36);
    const skullGeo = makeLatheProfile(
      [
        [0, 0],
        [0.12, 0.04],
        [0.145, 0.11],
        [0.105, 0.21],
        [0.062, 0.31],
        [0.025, 0.38],
        [0, 0.40],
      ],
      14
    );
    skullGeo.rotateX(Math.PI / 2);
    skullGeo.translate(0, 0, -0.06);
    const snout = track(new THREE.Mesh(skullGeo, furMat));
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skinMat);
    nose.position.set(0, -0.01, 0.34);

    const earGeo = makeBeveledShape(
      [
        [0, 0],
        [-0.065, 0.12],
        [0.015, 0.16],
        [0.075, 0.07],
      ],
      0.018,
      0.008,
      0.008
    );
    const earL = track(new THREE.Mesh(earGeo, skinMat));
    earL.position.set(-0.095, 0.1, -0.02);
    earL.rotation.set(-0.2, -0.35, 0.35);
    const earR = track(new THREE.Mesh(earGeo, skinMat));
    earR.position.set(0.095, 0.1, -0.02);
    earR.rotation.set(-0.2, 0.35, -0.35);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeMat);
    eyeL.scale.set(0.75, 0.85, 1.3);
    eyeL.position.set(-0.078, 0.055, 0.12);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.078;

    const fangL = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.06, 6), fangMat);
    fangL.rotation.x = Math.PI;
    fangL.position.set(-0.024, -0.065, 0.27);
    const fangR = fangL.clone();
    fangR.position.x = 0.024;
    head.add(snout, nose, earL, earR, eyeL, eyeR, fangL, fangR);
    body.add(head);

    const makePaw = (x: number, z: number, rear: boolean) => {
      const p = new THREE.Group();
      p.position.set(x, -0.04, z);
      const upper = track(
        new THREE.Mesh(
          makeLatheProfile(
            [
              [0.028, 0],
              [0.036, 0.08],
              [0.056, 0.16],
              [0.03, 0.20],
            ],
            10
          ),
          furMat
        )
      );
      upper.position.y = -0.18;
      upper.rotation.x = rear ? -0.32 : 0.22;
      const paw = track(new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.036, 0.11), skinMat));
      paw.position.set(0, -0.19, 0.035);
      p.add(upper, paw);
      body.add(p);
      return p;
    };
    const leftLeg = makePaw(-0.16, 0.16, false);
    const rightLeg = makePaw(0.16, 0.16, false);
    const backLeftLeg = makePaw(-0.17, -0.18, true);
    const backRightLeg = makePaw(0.17, -0.18, true);

    const tail = new THREE.Group();
    tail.position.set(0, 0.02, -0.34);
    const tMesh = track(
      new THREE.Mesh(
        makeTubeLimb(
          [
            [0, 0, 0],
            [0.04, 0.03, -0.22],
            [-0.05, 0.08, -0.46],
            [0.03, 0.14, -0.68],
          ],
          0.028,
          14,
          8
        ),
        skinMat
      )
    );
    tail.add(tMesh);
    body.add(tail);

    return {
      group: root,
      rig: { root, body, head, leftLeg, rightLeg, backLeftLeg, backRightLeg, tail, hitMeshes },
      radius: 0.45,
    };
  }

  // =========================================================================
  // 2. RISEN SKELETON — Sculpted bones, curved ribs, cheekbones, scimitar
  // =========================================================================
  if (type === 'skeleton') {
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xe3dac7,
      roughness: 0.58,
      metalness: 0.08,
    });
    const darkBoneMat = new THREE.MeshStandardMaterial({
      color: 0x8f8574,
      roughness: 0.72,
      metalness: 0.06,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x9aa6b8,
      map: textures.metalBrushed,
      roughness: 0.28,
      metalness: 0.85,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x9f7a44,
      roughness: 0.34,
      metalness: 0.82,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0x62ffab,
      emissive: 0x2ad97a,
      emissiveIntensity: 1.85,
    });

    body.position.y = 0.68;
    // Winged pelvic bone
    const pelvis = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [-0.17, 0.07],
            [0.17, 0.07],
            [0.13, -0.08],
            [0, -0.11],
            [-0.13, -0.08],
          ],
          0.14,
          0.02,
          0.015
        ),
        boneMat
      )
    );
    body.add(pelvis);

    // Segmented spine vertebrae + sternum
    for (let v = 0; v < 5; v++) {
      const vert = track(
        new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.085, 8), darkBoneMat)
      );
      vert.position.set(0, 0.1 + v * 0.11, -0.05);
      body.add(vert);
    }
    const sternum = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [-0.048, 0.16],
            [0.048, 0.16],
            [0.032, -0.14],
            [0, -0.18],
            [-0.032, -0.14],
          ],
          0.035,
          0.01,
          0.01
        ),
        boneMat
      )
    );
    sternum.position.set(0, 0.42, 0.11);
    body.add(sternum);

    // Curved paired ribs + clavicles
    for (let r = 0; r < 4; r++) {
      const y = 0.24 + r * 0.095;
      const w = 0.15 + (r === 2 ? 0.04 : r * 0.015);
      for (const side of [-1, 1]) {
        const rib = track(
          new THREE.Mesh(
            makeTubeLimb(
              [
                [0, y + 0.02, -0.05],
                [side * w * 0.85, y + 0.01, -0.02],
                [side * w, y - 0.01, 0.06],
                [side * 0.04, y - 0.03, 0.11],
              ],
              0.019,
              10,
              6
            ),
            boneMat
          )
        );
        body.add(rib);
      }
    }
    const clavicle = track(
      new THREE.Mesh(
        makeTubeLimb(
          [
            [-0.25, 0.56, 0.02],
            [-0.08, 0.58, 0.08],
            [0.08, 0.58, 0.08],
            [0.25, 0.56, 0.02],
          ],
          0.024,
          10,
          6
        ),
        boneMat
      )
    );
    body.add(clavicle);

    // Sculpted cranium + cheekbones + toothed jaw
    head.position.set(0, 0.68, 0);
    const skull = track(
      new THREE.Mesh(
        makeLatheProfile(
          [
            [0, 0.02],
            [0.105, 0.05],
            [0.16, 0.14],
            [0.175, 0.24],
            [0.13, 0.32],
            [0, 0.35],
          ],
          16
        ),
        boneMat
      )
    );
    skull.scale.set(0.95, 1.0, 1.08);
    const brow = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [-0.13, 0.03],
            [0, 0.01],
            [0.13, 0.03],
            [0.11, -0.02],
            [-0.11, -0.02],
          ],
          0.08,
          0.012,
          0.01
        ),
        boneMat
      )
    );
    brow.position.set(0, 0.19, 0.12);
    const jaw = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [-0.095, 0.04],
            [-0.075, -0.05],
            [0.075, -0.05],
            [0.095, 0.04],
          ],
          0.14,
          0.014,
          0.012
        ),
        boneMat
      )
    );
    jaw.position.set(0, 0.0, 0.05);
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    eL.position.set(-0.06, 0.145, 0.145);
    const eR = eL.clone();
    eR.position.x = 0.06;
    head.add(skull, brow, jaw, eL, eR);
    body.add(head);

    const makeBoneLimb = (x: number, y: number, len: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      const boneGeo = makeLatheProfile(
        [
          [0, 0],
          [0.055, 0.03],
          [0.034, 0.12],
          [0.03, len * 0.5],
          [0.035, len - 0.1],
          [0.058, len - 0.02],
          [0, len],
        ],
        10
      );
      boneGeo.translate(0, -len, 0);
      const m = track(new THREE.Mesh(boneGeo, boneMat));
      g.add(m);
      body.add(g);
      return g;
    };
    const leftLeg = makeBoneLimb(-0.12, 0, 0.68);
    const rightLeg = makeBoneLimb(0.12, 0, 0.68);
    const leftArm = makeBoneLimb(-0.27, 0.55, 0.48);
    const rightArm = makeBoneLimb(0.27, 0.55, 0.48);

    // Scarred round iron buckler on left forearm
    const buckler = track(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 14), darkBoneMat));
    buckler.rotation.z = Math.PI / 2;
    buckler.position.set(-0.05, -0.34, 0.08);
    const bucklerRim = track(new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.02, 8, 16), bronzeMat));
    bucklerRim.rotation.y = Math.PI / 2;
    bucklerRim.position.copy(buckler.position);
    leftArm.add(buckler, bucklerRim);

    // Curved beveled scimitar in right hand
    const hilt = track(new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.18, 8), bronzeMat));
    hilt.rotation.x = Math.PI / 2;
    hilt.position.set(0, -0.46, 0.06);
    const guard = track(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.04), bronzeMat));
    guard.position.set(0, -0.46, 0.14);
    const bladeGeo = makeBeveledShape(
      [
        [0, 0.02],
        [0.42, 0.04],
        [0.68, 0.13],
        [0.76, 0.16],
        [0.54, 0.01],
        [0, -0.02],
      ],
      0.024,
      0.01,
      0.01
    );
    bladeGeo.rotateY(-Math.PI / 2);
    const blade = track(new THREE.Mesh(bladeGeo, steelMat));
    blade.position.set(0, -0.46, 0.15);
    rightArm.add(hilt, guard, blade);

    return {
      group: root,
      rig: { root, body, head, jaw, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 0.52,
    };
  }

  // =========================================================================
  // 3. BLOOD FANATIC — Fluted Lathe robe, beveled cultist mask, chained censer
  // =========================================================================
  if (type === 'fanatic') {
    const robeMat = new THREE.MeshStandardMaterial({
      color: 0x52182e,
      map: textures.saintCloth,
      roughness: 0.84,
      metalness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x99733c,
      roughness: 0.35,
      metalness: 0.8,
    });
    const maskMat = new THREE.MeshStandardMaterial({
      color: 0xe6ded0,
      roughness: 0.42,
      metalness: 0.18,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xff4d6d,
      emissive: 0xff1a48,
      emissiveIntensity: 1.75,
    });

    body.position.y = 0.64;
    const robeGeo = makeLatheProfile(
      [
        [0.39, -0.22],
        [0.33, 0.05],
        [0.24, 0.34],
        [0.20, 0.54],
        [0.27, 0.66],
        [0.16, 0.74],
        [0, 0.76],
      ],
      18
    );
    const robe = track(new THREE.Mesh(robeGeo, robeMat));
    const sash = track(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.032, 8, 18), trimMat));
    sash.rotation.x = Math.PI / 2;
    sash.position.y = 0.38;
    const stole = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [-0.06, 0.25],
            [0.06, 0.25],
            [0.08, -0.35],
            [0, -0.44],
            [-0.08, -0.35],
          ],
          0.03,
          0.008,
          0.008
        ),
        trimMat
      )
    );
    stole.position.set(0, 0.25, 0.25);
    body.add(robe, sash, stole);

    head.position.set(0, 0.82, 0);
    const hoodGeo = makeLatheProfile(
      [
        [0.24, -0.02],
        [0.23, 0.14],
        [0.15, 0.28],
        [0.06, 0.38],
        [0, 0.43],
      ],
      14
    );
    const hood = track(new THREE.Mesh(hoodGeo, robeMat));
    hood.rotation.x = -0.18;
    const maskGeo = makeBeveledShape(
      [
        [0, 0.14],
        [0.105, 0.06],
        [0.085, -0.10],
        [0, -0.16],
        [-0.085, -0.10],
        [-0.105, 0.06],
      ],
      0.065,
      0.018,
      0.015
    );
    const mask = track(new THREE.Mesh(maskGeo, maskMat));
    mask.position.set(0, 0.1, 0.13);
    const browSeal = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), glowMat);
    browSeal.position.set(0, 0.19, 0.17);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.018, 0.03), glowMat);
    eyeL.position.set(-0.044, 0.125, 0.165);
    eyeL.rotation.z = -0.18;
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.044;
    eyeR.rotation.z = 0.18;
    head.add(hood, mask, browSeal, eyeL, eyeR);
    body.add(head);

    const makeSleevedArm = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0.58, 0);
      const sleeveGeo = makeLatheProfile(
        [
          [0.095, -0.42],
          [0.075, -0.24],
          [0.062, -0.04],
          [0, 0],
        ],
        12
      );
      g.add(track(new THREE.Mesh(sleeveGeo, robeMat)));
      body.add(g);
      return g;
    };
    const leftArm = makeSleevedArm(-0.28);
    const rightArm = makeSleevedArm(0.28);

    const chain = track(
      new THREE.Mesh(
        makeTubeLimb(
          [
            [0, -0.38, 0.04],
            [0, -0.45, 0.16],
            [0, -0.58, 0.22],
          ],
          0.014,
          8,
          6
        ),
        trimMat
      )
    );
    const thurible = track(new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), trimMat));
    thurible.position.set(0, -0.64, 0.22);
    const emberCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), glowMat);
    emberCore.position.copy(thurible.position);
    rightArm.add(chain, thurible, emberCore);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.12, -0.22, 0);
    leftLeg.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.4, 10), robeMat)).translateY(-0.2));
    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.12, -0.22, 0);
    rightLeg.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.4, 10), robeMat)).translateY(-0.2));
    body.add(leftLeg, rightLeg);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 0.55,
    };
  }

  // =========================================================================
  // 4. PLAGUE KNIGHT — Fluted armor cuirass, plumed greathelm, tower shield, halberd
  // =========================================================================
  if (type === 'plague_knight') {
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x3b4a3e,
      map: textures.paladinArmor ?? textures.metalBrushed,
      roughness: 0.3,
      metalness: 0.84,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xb08a46,
      roughness: 0.32,
      metalness: 0.86,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x7be05b,
      emissive: 0x3d9927,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.65,
    });
    const shieldCoreMat = new THREE.MeshStandardMaterial({
      color: 0x52d6ff,
      emissive: 0x1a96d9,
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.82,
    });

    body.position.y = 0.82;
    // Fluted cuirass & armored fauld skirt
    const cuirassGeo = makeLatheProfile(
      [
        [0.33, -0.04],
        [0.25, 0.14],
        [0.24, 0.32],
        [0.34, 0.54],
        [0.32, 0.72],
        [0.18, 0.79],
        [0, 0.80],
      ],
      18
    );
    const torso = track(new THREE.Mesh(cuirassGeo, armorMat));
    torso.scale.set(1.06, 1.0, 0.78);
    const chestSeal = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), trimMat);
    chestSeal.scale.set(0.9, 1.35, 0.45);
    chestSeal.position.set(0, 0.52, 0.26);
    const belt = track(new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.275, 0.1, 16), brassMat));
    belt.scale.set(1.06, 1, 0.8);
    belt.position.y = 0.2;
    body.add(torso, chestSeal, belt);

    // Layered beveled pauldrons
    const pauldronGeo = makeBeveledShape(
      [
        [-0.14, 0.08],
        [0.14, 0.06],
        [0.18, -0.14],
        [0, -0.20],
        [-0.16, -0.12],
      ],
      0.24,
      0.025,
      0.02
    );
    for (const s of [-1, 1]) {
      const pld = track(new THREE.Mesh(pauldronGeo, armorMat));
      pld.position.set(s * 0.38, 0.68, 0);
      pld.rotation.z = s * -0.45;
      body.add(pld);
    }

    // Greathelm with curved horns & visor slit
    head.position.set(0, 0.86, 0);
    const helmGeo = makeLatheProfile(
      [
        [0, 0],
        [0.22, 0.02],
        [0.23, 0.22],
        [0.18, 0.36],
        [0.09, 0.44],
        [0, 0.46],
      ],
      16
    );
    const helm = track(new THREE.Mesh(helmGeo, armorMat));
    const visor = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [-0.14, 0.08],
            [0.14, 0.08],
            [0.12, -0.10],
            [0, -0.16],
            [-0.12, -0.10],
          ],
          0.05,
          0.015,
          0.012
        ),
        brassMat
      )
    );
    visor.position.set(0, 0.18, 0.20);
    const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.032, 0.04), trimMat);
    eyeSlit.position.set(0, 0.21, 0.22);

    for (const s of [-1, 1]) {
      const horn = track(
        new THREE.Mesh(
          makeTubeLimb(
            [
              [s * 0.16, 0.28, 0],
              [s * 0.28, 0.40, -0.02],
              [s * 0.24, 0.56, 0.05],
            ],
            0.038,
            10,
            8
          ),
          brassMat
        )
      );
      head.add(horn);
    }
    head.add(helm, visor, eyeSlit);
    body.add(head);

    const makeLeg = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, 0);
      const greaveGeo = makeLatheProfile(
        [
          [0, 0],
          [0.11, 0.02],
          [0.09, 0.32],
          [0.12, 0.56],
          [0.11, 0.78],
          [0, 0.80],
        ],
        12
      );
      greaveGeo.translate(0, -0.80, 0);
      const legMesh = track(new THREE.Mesh(greaveGeo, armorMat));
      const knee = track(new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), brassMat));
      knee.position.set(0, -0.36, 0.09);
      g.add(legMesh, knee);
      body.add(g);
      return g;
    };
    const leftLeg = makeLeg(-0.18);
    const rightLeg = makeLeg(0.18);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.4, 0.62, 0);
    leftArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.54, 10), armorMat)).translateY(-0.24)
    );

    // Ornate beveled tower shield (keep shieldMesh ref!)
    const shieldGeo = makeBeveledShape(
      [
        [-0.38, 0.56],
        [0, 0.64],
        [0.38, 0.56],
        [0.35, -0.38],
        [0, -0.58],
        [-0.35, -0.38],
      ],
      0.11,
      0.025,
      0.02
    );
    const shieldMesh = track(new THREE.Mesh(shieldGeo, armorMat));
    shieldMesh.position.set(0.22, -0.2, 0.44);
    const shieldCrest = new THREE.Mesh(
      makeBeveledShape(
        [
          [-0.24, 0.42],
          [0, 0.48],
          [0.24, 0.42],
          [0.21, -0.28],
          [0, -0.44],
          [-0.21, -0.28],
        ],
        0.04,
        0.01,
        0.01
      ),
      shieldCoreMat
    );
    shieldCrest.position.set(0.22, -0.2, 0.51);
    leftArm.add(shieldMesh, shieldCrest);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.4, 0.62, 0);
    rightArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.54, 10), armorMat)).translateY(-0.24)
    );
    const pole = track(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.75, 10), brassMat));
    pole.rotation.x = Math.PI / 3;
    pole.position.set(0, -0.36, 0.44);
    const axeHead = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [0, 0.16],
            [0.26, 0.24],
            [0.32, 0.0],
            [0.24, -0.22],
            [0, -0.14],
          ],
          0.032,
          0.012,
          0.01
        ),
        trimMat
      )
    );
    axeHead.rotation.y = Math.PI / 2;
    axeHead.rotation.z = -Math.PI / 6;
    axeHead.position.set(0, 0.02, 1.05);
    const spearTip = track(new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 6), trimMat));
    spearTip.rotation.x = Math.PI / 3;
    spearTip.position.set(0, 0.18, 1.24);
    rightArm.add(pole, axeHead, spearTip);
    body.add(leftArm, rightArm);

    const auraRing = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 1.66, 36),
      new THREE.MeshBasicMaterial({
        color: 0x62d945,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.04;
    root.add(auraRing);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, shieldMesh, auraRing, hitMeshes },
      radius: 0.78,
    };
  }

  // =========================================================================
  // 5. MIRE CRAWLER — Segmented chitin carapace, glowing sacs, pincer mandibles
  // =========================================================================
  if (type === 'mire_crawler') {
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0x2a3e27,
      roughness: 0.36,
      metalness: 0.24,
    });
    const underMat = new THREE.MeshStandardMaterial({
      color: 0x1a2618,
      roughness: 0.85,
      metalness: 0.05,
    });
    const sacMat = new THREE.MeshStandardMaterial({
      color: 0x7df056,
      emissive: 0x3ba822,
      emissiveIntensity: 1.5,
      roughness: 0.22,
    });
    const fangMat = new THREE.MeshStandardMaterial({
      color: 0xe3dbc0,
      roughness: 0.38,
      metalness: 0.12,
    });

    body.position.y = 0.34;
    const belly = track(new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 10), underMat));
    belly.scale.set(1.1, 0.58, 1.48);
    body.add(belly);

    // 3 overlapping armored carapace plates
    for (let p = 0; p < 3; p++) {
      const w = 0.42 - p * 0.05;
      const plate = track(
        new THREE.Mesh(
          makeBeveledShape(
            [
              [-w, -0.02],
              [-w * 0.7, 0.14],
              [0, 0.2],
              [w * 0.7, 0.14],
              [w, -0.02],
            ],
            0.24,
            0.025,
            0.02
          ),
          shellMat
        )
      );
      plate.position.set(0, 0.1 - p * 0.02, 0.24 - p * 0.24);
      plate.rotation.x = -0.18;
      body.add(plate);
    }

    // Glowing dorsal plague sacs with vein collars
    for (let s = 0; s < 3; s++) {
      const r = 0.135 - s * 0.02;
      const px = s === 1 ? 0.11 : -0.07 * s;
      const pz = 0.14 - s * 0.22;
      const sac = track(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), sacMat));
      sac.position.set(px, 0.24, pz);
      const collar = track(new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, 0.022, 8, 14), underMat));
      collar.rotation.x = Math.PI / 2;
      collar.position.set(px, 0.21, pz);
      body.add(sac, collar);
    }

    head.position.set(0, 0.04, 0.48);
    for (const s of [-1, 1]) {
      const mandible = track(
        new THREE.Mesh(
          makeTubeLimb(
            [
              [s * 0.14, -0.02, -0.02],
              [s * 0.22, -0.02, 0.16],
              [s * 0.08, 0.0, 0.28],
            ],
            0.038,
            10,
            8
          ),
          fangMat
        )
      );
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), sacMat);
      eye.position.set(s * 0.1, 0.07, 0.08);
      head.add(mandible, eye);
    }
    body.add(head);

    const makeCrawlerLeg = (x: number, z: number) => {
      const g = new THREE.Group();
      g.position.set(x, -0.02, z);
      const s = Math.sign(x);
      const legTube = track(
        new THREE.Mesh(
          makeTubeLimb(
            [
              [0, 0, 0],
              [s * 0.18, 0.08, 0],
              [s * 0.28, -0.14, 0.02],
              [s * 0.24, -0.32, 0.04],
            ],
            0.035,
            10,
            7
          ),
          shellMat
        )
      );
      g.add(legTube);
      body.add(g);
      return g;
    };
    const leftLeg = makeCrawlerLeg(-0.34, 0.22);
    const rightLeg = makeCrawlerLeg(0.34, 0.22);
    const backLeftLeg = makeCrawlerLeg(-0.34, -0.2);
    const backRightLeg = makeCrawlerLeg(0.34, -0.2);

    return {
      group: root,
      rig: { root, body, head, leftLeg, rightLeg, backLeftLeg, backRightLeg, hitMeshes },
      radius: 0.58,
    };
  }

  // =========================================================================
  // 6. ASH WRAITH — Multi-fold Lathe shroud, hollow ember core, skull cowl
  // =========================================================================
  if (type === 'ash_wraith') {
    const shroudMat = new THREE.MeshStandardMaterial({
      color: 0x262023,
      map: textures.saintCloth,
      roughness: 0.88,
      metalness: 0.06,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xff6e2b,
      emissive: 0xff3c12,
      emissiveIntensity: 1.85,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xa6968b,
      roughness: 0.54,
      metalness: 0.12,
    });

    body.position.y = 0.92;
    const cloakGeo = makeLatheProfile(
      [
        [0.42, -0.45],
        [0.34, -0.15],
        [0.24, 0.22],
        [0.22, 0.54],
        [0.28, 0.68],
        [0.14, 0.76],
        [0, 0.78],
      ],
      18
    );
    const cloak = track(new THREE.Mesh(cloakGeo, shroudMat));
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), emberMat);
    core.position.set(0, 0.38, 0.16);
    body.add(cloak, core);

    // Floating cinder rib rings & trailing smoke tendrils
    for (let r = 0; r < 3; r++) {
      const rib = track(new THREE.Mesh(new THREE.TorusGeometry(0.16 + r * 0.02, 0.018, 6, 14), boneMat));
      rib.rotation.x = Math.PI / 2;
      rib.position.set(0, 0.28 + r * 0.11, 0.12);
      body.add(rib);
    }
    for (const s of [-1, 1]) {
      const wisp = track(
        new THREE.Mesh(
          makeTubeLimb(
            [
              [s * 0.22, 0.3, -0.16],
              [s * 0.38, -0.05, -0.32],
              [s * 0.26, -0.48, -0.28],
            ],
            0.036,
            10,
            6
          ),
          shroudMat
        )
      );
      body.add(wisp);
    }

    head.position.set(0, 0.78, 0);
    const cowlGeo = makeLatheProfile(
      [
        [0.24, -0.02],
        [0.23, 0.14],
        [0.15, 0.30],
        [0.05, 0.42],
        [0, 0.47],
      ],
      14
    );
    const cowl = track(new THREE.Mesh(cowlGeo, shroudMat));
    cowl.rotation.x = -0.16;
    const visage = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [0, 0.13],
            [0.10, 0.05],
            [0.075, -0.10],
            [0, -0.15],
            [-0.075, -0.10],
            [-0.10, 0.05],
          ],
          0.09,
          0.02,
          0.015
        ),
        boneMat
      )
    );
    visage.position.set(0, 0.1, 0.1);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), emberMat);
    eyeL.position.set(-0.048, 0.11, 0.16);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.048;
    head.add(cowl, visage, eyeL, eyeR);
    body.add(head);

    const makeWraithArm = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0.56, 0);
      const sleeve = track(
        new THREE.Mesh(
          makeTubeLimb(
            [
              [0, 0, 0],
              [Math.sign(x) * 0.05, -0.24, 0.08],
              [0, -0.46, 0.18],
            ],
            0.052,
            10,
            7
          ),
          shroudMat
        )
      );
      g.add(sleeve);
      for (let c = -1; c <= 1; c++) {
        const claw = track(new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.14, 5), boneMat));
        claw.rotation.x = Math.PI * 0.82;
        claw.position.set(c * 0.03, -0.52, 0.22);
        g.add(claw);
      }
      body.add(g);
      return g;
    };
    const leftArm = makeWraithArm(-0.28);
    const rightArm = makeWraithArm(0.28);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, hitMeshes },
      radius: 0.54,
    };
  }

  // =========================================================================
  // 7. CINDER IMP — Bat wings, curved ram horns, cracked magma core, barbed tail
  // =========================================================================
  if (type === 'cinder_imp') {
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x5c1d16,
      roughness: 0.72,
      metalness: 0.12,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x381210,
      roughness: 0.78,
      metalness: 0.08,
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0x1c1515,
      roughness: 0.36,
      metalness: 0.35,
    });
    const fireMat = new THREE.MeshStandardMaterial({
      color: 0xff8c2b,
      emissive: 0xff5214,
      emissiveIntensity: 1.8,
    });

    body.position.y = 0.52;
    const torsoGeo = makeLatheProfile(
      [
        [0, 0],
        [0.16, 0.03],
        [0.14, 0.18],
        [0.21, 0.36],
        [0.22, 0.48],
        [0.12, 0.54],
        [0, 0.55],
      ],
      14
    );
    const torso = track(new THREE.Mesh(torsoGeo, skinMat));
    torso.scale.set(1.05, 1.0, 0.85);
    const sigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), fireMat);
    sigil.position.set(0, 0.32, 0.18);
    body.add(torso, sigil);

    // Swept folded leather bat wings
    const impWingGeo = makeBeveledShape(
      [
        [0, 0.08],
        [0.34, 0.28],
        [0.48, 0.05],
        [0.32, -0.14],
        [0.16, -0.06],
        [0, -0.14],
      ],
      0.025,
      0.008,
      0.008
    );
    for (const s of [-1, 1]) {
      const wing = track(new THREE.Mesh(impWingGeo, wingMat));
      wing.scale.x = s;
      wing.position.set(s * 0.16, 0.42, -0.18);
      wing.rotation.y = s * -0.48;
      body.add(wing);
    }

    head.position.set(0, 0.56, 0.04);
    const cranium = track(new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 12), skinMat));
    cranium.position.y = 0.12;
    cranium.scale.set(0.95, 1.02, 1.1);
    const jawSnout = track(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.14), skinMat));
    jawSnout.position.set(0, 0.06, 0.13);
    for (const s of [-1, 1]) {
      const horn = track(
        new THREE.Mesh(
          makeTubeLimb(
            [
              [s * 0.09, 0.22, -0.02],
              [s * 0.18, 0.36, -0.10],
              [s * 0.14, 0.46, -0.04],
            ],
            0.032,
            10,
            7
          ),
          hornMat
        )
      );
      const ear = track(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 6), skinMat));
      ear.rotation.z = s * -1.1;
      ear.position.set(s * 0.19, 0.14, 0.0);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), fireMat);
      eye.position.set(s * 0.062, 0.14, 0.155);
      head.add(horn, ear, eye);
    }
    head.add(cranium, jawSnout);
    body.add(head);

    const makeImpLeg = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0.04, 0);
      const legTube = track(
        new THREE.Mesh(
          makeTubeLimb(
            [
              [0, 0, 0],
              [0, -0.22, 0.07],
              [0, -0.42, -0.04],
              [0, -0.52, 0.04],
            ],
            0.044,
            10,
            7
          ),
          skinMat
        )
      );
      const hoof = track(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.08, 8), hornMat));
      hoof.position.set(0, -0.52, 0.05);
      g.add(legTube, hoof);
      body.add(g);
      return g;
    };
    const leftLeg = makeImpLeg(-0.12);
    const rightLeg = makeImpLeg(0.12);

    const makeImpArm = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0.44, 0);
      g.add(
        track(
          new THREE.Mesh(
            makeLatheProfile(
              [
                [0, -0.44],
                [0.036, -0.42],
                [0.032, -0.22],
                [0.052, -0.02],
                [0, 0],
              ],
              10
            ),
            skinMat
          )
        )
      );
      body.add(g);
      return g;
    };
    const leftArm = makeImpArm(-0.24);
    const rightArm = makeImpArm(0.24);

    const tail = new THREE.Group();
    tail.position.set(0, 0.08, -0.18);
    const tCurve = track(
      new THREE.Mesh(
        makeTubeLimb(
          [
            [0, 0, 0],
            [0, 0.06, -0.22],
            [0.04, 0.24, -0.42],
            [0, 0.38, -0.34],
          ],
          0.026,
          12,
          7
        ),
        skinMat
      )
    );
    const barb = track(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 4), hornMat));
    barb.rotation.x = Math.PI / 3;
    barb.position.set(0, 0.41, -0.30);
    tail.add(tCurve, barb);
    body.add(tail);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, tail, hitMeshes },
      radius: 0.48,
    };
  }

  // =========================================================================
  // 8. CRYPT GARGOYLE — Chiseled granite anatomy, scalloped wings, horned head
  // =========================================================================
  if (type === 'gargoyle') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x3c394f,
      map: textures.carvedStone,
      roughness: 0.64,
      metalness: 0.24,
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: 0x262336,
      roughness: 0.78,
      metalness: 0.16,
    });
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0xb17bff,
      emissive: 0x8544f0,
      emissiveIntensity: 1.6,
    });

    body.position.y = 0.86;
    const torsoGeo = makeLatheProfile(
      [
        [0, 0],
        [0.24, 0.04],
        [0.20, 0.24],
        [0.32, 0.50],
        [0.30, 0.68],
        [0.16, 0.75],
        [0, 0.76],
      ],
      16
    );
    const torso = track(new THREE.Mesh(torsoGeo, stoneMat));
    torso.scale.set(1.12, 1.0, 0.8);
    const chestRune = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), runeMat);
    chestRune.scale.set(0.85, 1.3, 0.4);
    chestRune.position.set(0, 0.48, 0.25);
    body.add(torso, chestRune);

    // Sculpted scalloped bat-wings with bone spars
    const wingGeo = makeBeveledShape(
      [
        [0, 0.12],
        [0.48, 0.44],
        [0.95, 0.34],
        [0.80, -0.08],
        [0.54, -0.22],
        [0.30, -0.10],
        [0, -0.22],
      ],
      0.06,
      0.018,
      0.015
    );
    for (const s of [-1, 1]) {
      const wing = track(new THREE.Mesh(wingGeo, darkStoneMat));
      wing.scale.x = s;
      wing.position.set(s * 0.22, 0.56, -0.2);
      wing.rotation.set(0.14, s * -0.35, s * 0.12);
      body.add(wing);
    }

    head.position.set(0, 0.82, 0.06);
    const headMesh = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [-0.14, 0.24],
            [0.14, 0.24],
            [0.16, 0.04],
            [0.10, -0.06],
            [-0.10, -0.06],
            [-0.16, 0.04],
          ],
          0.26,
          0.025,
          0.02
        ),
        stoneMat
      )
    );
    headMesh.position.y = 0.08;
    const snout = track(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.16), darkStoneMat));
    snout.position.set(0, 0.05, 0.16);
    for (const s of [-1, 1]) {
      const horn = track(
        new THREE.Mesh(
          makeTubeLimb(
            [
              [s * 0.11, 0.24, 0.02],
              [s * 0.22, 0.40, -0.08],
              [s * 0.20, 0.54, -0.16],
            ],
            0.042,
            10,
            7
          ),
          darkStoneMat
        )
      );
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), runeMat);
      eye.position.set(s * 0.075, 0.16, 0.165);
      head.add(horn, eye);
    }
    head.add(headMesh, snout);
    body.add(head);

    const makeStoneLimb = (x: number, y: number, len: number, r: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      const limbGeo = makeLatheProfile(
        [
          [0, -len],
          [r * 0.9, -len + 0.04],
          [r * 0.72, -len * 0.5],
          [r * 1.1, -len * 0.12],
          [0, 0],
        ],
        12
      );
      const limb = track(new THREE.Mesh(limbGeo, stoneMat));
      g.add(limb);
      body.add(g);
      return g;
    };
    const leftLeg = makeStoneLimb(-0.18, 0, 0.82, 0.095);
    const rightLeg = makeStoneLimb(0.18, 0, 0.82, 0.095);
    const leftArm = makeStoneLimb(-0.38, 0.62, 0.62, 0.085);
    const rightArm = makeStoneLimb(0.38, 0.62, 0.62, 0.085);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 0.72,
    };
  }

  // =========================================================================
  // 9. VOID STALKER — Obsidian chitin hourglass, curved scythe blades, dorsal fins
  // =========================================================================
  if (type === 'void_stalker') {
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x181124,
      roughness: 0.28,
      metalness: 0.72,
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xf2466e,
      emissive: 0xc81e48,
      emissiveIntensity: 1.6,
      roughness: 0.22,
    });

    body.position.y = 0.72;
    const carapaceGeo = makeLatheProfile(
      [
        [0, 0],
        [0.14, 0.05],
        [0.11, 0.28],
        [0.27, 0.62],
        [0.24, 0.78],
        [0.12, 0.86],
        [0, 0.88],
      ],
      14
    );
    const torso = track(new THREE.Mesh(carapaceGeo, obsidianMat));
    torso.scale.set(1.08, 1.0, 0.82);
    body.add(torso);

    // Swept dorsal void-crest fins
    const finGeo = makeBeveledShape(
      [
        [0, 0],
        [-0.08, 0.24],
        [-0.24, 0.36],
        [-0.10, 0.06],
      ],
      0.036,
      0.01,
      0.01
    );
    finGeo.rotateY(Math.PI / 2);
    for (let sp = 0; sp < 3; sp++) {
      const spine = track(new THREE.Mesh(finGeo, bladeMat));
      spine.position.set(0, 0.24 + sp * 0.22, -0.18);
      spine.scale.setScalar(1.0 - sp * 0.12);
      body.add(spine);
    }

    head.position.set(0, 0.88, 0.08);
    const helmGeo = makeBeveledShape(
      [
        [0, 0.22],
        [0.14, 0.06],
        [0.09, -0.10],
        [-0.09, -0.10],
        [-0.14, 0.06],
      ],
      0.34,
      0.025,
      0.02
    );
    const helm = track(new THREE.Mesh(helmGeo, obsidianMat));
    helm.rotation.x = 0.32;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.08), bladeMat);
    visor.position.set(0, 0.03, 0.17);
    head.add(helm, visor);
    body.add(head);

    const makeStalkerLeg = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, 0);
      g.add(
        track(
          new THREE.Mesh(
            makeTubeLimb(
              [
                [0, 0, 0],
                [0, -0.32, 0.10],
                [0, -0.72, -0.02],
              ],
              0.05,
              10,
              8
            ),
            obsidianMat
          )
        )
      );
      body.add(g);
      return g;
    };
    const leftLeg = makeStalkerLeg(-0.14);
    const rightLeg = makeStalkerLeg(0.14);

    // Mantis scythe forearm blades
    const scytheGeo = makeBeveledShape(
      [
        [0, 0.06],
        [0.24, 0.02],
        [0.58, -0.24],
        [0.72, -0.44],
        [0.44, -0.28],
        [0, -0.06],
      ],
      0.03,
      0.01,
      0.01
    );
    scytheGeo.rotateY(-Math.PI / 2);
    const makeBladeArm = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0.64, 0);
      const forearm = track(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.34, 8), obsidianMat));
      forearm.position.y = -0.16;
      const blade = track(new THREE.Mesh(scytheGeo, bladeMat));
      blade.position.set(0, -0.3, 0.06);
      g.add(forearm, blade);
      body.add(g);
      return g;
    };
    const leftArm = makeBladeArm(-0.3);
    const rightArm = makeBladeArm(0.3);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 0.58,
    };
  }

  // =========================================================================
  // 10. ASTRAL SENTINEL — Celestial astrolabe construct, 3 gimbal rings, pylons
  // =========================================================================
  if (type === 'astral_sentinel') {
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0x3b3552,
      roughness: 0.28,
      metalness: 0.88,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xcfa45c,
      roughness: 0.24,
      metalness: 0.9,
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x8ad0ff,
      emissive: 0x458cff,
      emissiveIntensity: 1.75,
      roughness: 0.16,
      metalness: 0.4,
    });

    body.position.y = 1.05;
    const core = track(new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 1), crystalMat));
    core.scale.set(0.85, 1.35, 0.85);
    const cageRing = track(new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.032, 8, 24), goldMat));
    body.add(core, cageRing);

    head.position.set(0, 0.56, 0);
    const crown = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [-0.18, 0],
            [-0.1, 0.22],
            [0, 0.36],
            [0.1, 0.22],
            [0.18, 0],
          ],
          0.06,
          0.015,
          0.012
        ),
        brassMat
      )
    );
    head.add(crown);
    body.add(head);

    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 1.05;
    const ring1 = track(new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.042, 8, 28), brassMat));
    ring1.rotation.x = Math.PI / 3;
    const ring2 = track(new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.032, 8, 28), crystalMat));
    ring2.rotation.y = Math.PI / 4;
    const ring3 = track(new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.025, 8, 28), goldMat));
    ring3.rotation.set(-Math.PI / 5, Math.PI / 6, 0);
    orbitGroup.add(ring1, ring2, ring3);

    // 4 floating prism pylons
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const pylon = track(new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat));
      pylon.scale.set(0.65, 1.8, 0.65);
      pylon.position.set(Math.cos(ang) * 0.88, Math.sin(ang) * 0.14, Math.sin(ang) * 0.88);
      orbitGroup.add(pylon);
    }
    root.add(orbitGroup);

    return {
      group: root,
      rig: { root, body, head, orbitGroup, hitMeshes },
      radius: 0.68,
    };
  }

  // =========================================================================
  // 11 & 12. MINI-BOSS 1 (Inquisition Punisher) & MINI-BOSS 2 (Blight Herald)
  // =========================================================================
  if (type === 'mini_boss_1' || type === 'mini_boss_2') {
    const isArchon = type === 'mini_boss_2';
    const mainMat = new THREE.MeshStandardMaterial({
      color: isArchon ? 0x3b1e54 : 0x5c1d1d,
      map: textures.metalBrushed,
      roughness: 0.3,
      metalness: 0.78,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: isArchon ? 0x9b74c9 : 0xc2954e,
      roughness: 0.28,
      metalness: 0.86,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: isArchon ? 0xb76eff : 0xff5a2b,
      emissive: isArchon ? 0x9b30ff : 0xff3b1f,
      emissiveIntensity: 1.65,
    });

    body.position.y = 1.25;
    const torsoGeo = isArchon
      ? makeLatheProfile(
          [
            [0.68, -0.30],
            [0.52, 0.15],
            [0.34, 0.65],
            [0.42, 1.05],
            [0.24, 1.24],
            [0, 1.28],
          ],
          18
        )
      : makeLatheProfile(
          [
            [0, 0],
            [0.44, 0.04],
            [0.36, 0.36],
            [0.54, 0.78],
            [0.48, 1.12],
            [0.26, 1.22],
            [0, 1.24],
          ],
          18
        );
    const torso = track(new THREE.Mesh(torsoGeo, mainMat));
    torso.scale.set(1.08, 1.0, 0.78);
    const core = track(new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 1), coreMat));
    core.scale.set(0.85, 1.35, 0.5);
    core.position.set(0, 0.74, 0.39);
    const coreRing = track(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.036, 8, 20), trimMat));
    coreRing.position.copy(core.position);
    body.add(torso, core, coreRing);

    // Layered beveled pauldrons (and 4 bladed void wings on Archon mini-boss)
    const pldGeo = makeBeveledShape(
      [
        [-0.22, 0.14],
        [0.22, 0.10],
        [0.28, -0.22],
        [0, -0.32],
        [-0.24, -0.18],
      ],
      0.34,
      0.03,
      0.025
    );
    for (const s of [-1, 1]) {
      const pld = track(new THREE.Mesh(pldGeo, mainMat));
      pld.position.set(s * 0.58, 1.04, 0);
      pld.rotation.z = s * -0.4;
      body.add(pld);
    }

    if (isArchon) {
      const wingGeo = makeBeveledShape(
        [
          [0, 0.08],
          [0.75, 0.42],
          [1.25, 0.12],
          [0.82, -0.18],
          [0.32, -0.10],
          [0, -0.22],
        ],
        0.045,
        0.015,
        0.015
      );
      for (const s of [-1, 1]) {
        const wTop = track(new THREE.Mesh(wingGeo, coreMat));
        wTop.scale.x = s;
        wTop.position.set(s * 0.28, 1.0, -0.32);
        wTop.rotation.set(0.15, s * -0.3, s * 0.25);
        const wBot = track(new THREE.Mesh(wingGeo, mainMat));
        wBot.scale.set(s * 0.76, 0.76, 1);
        wBot.position.set(s * 0.24, 0.62, -0.34);
        wBot.rotation.set(0.1, s * -0.25, s * -0.2);
        body.add(wTop, wBot);
      }
    }

    head.position.set(0, 1.35, 0);
    const helmGeo = makeLatheProfile(
      [
        [0, 0],
        [0.32, 0.02],
        [0.34, 0.28],
        [0.24, 0.46],
        [0, 0.52],
      ],
      16
    );
    const crown = track(new THREE.Mesh(helmGeo, mainMat));
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.12), coreMat);
    visor.position.set(0, 0.24, 0.29);
    head.add(crown, visor);
    for (const s of [-1, 1]) {
      const horn = track(
        new THREE.Mesh(
          makeTubeLimb(
            [
              [s * 0.2, 0.34, 0],
              [s * 0.38, 0.56, 0.04],
              [s * 0.28, 0.78, 0.12],
            ],
            0.055,
            10,
            8
          ),
          trimMat
        )
      );
      head.add(horn);
    }
    body.add(head);

    const makeHeavyLeg = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, 0);
      const legGeo = makeLatheProfile(
        [
          [0, -1.22],
          [0.18, -1.18],
          [0.14, -0.65],
          [0.19, -0.2],
          [0.17, 0],
        ],
        12
      );
      g.add(track(new THREE.Mesh(legGeo, mainMat)));
      const knee = track(new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), trimMat));
      knee.position.set(0, -0.56, 0.15);
      g.add(knee);
      body.add(g);
      return g;
    };
    const leftLeg = makeHeavyLeg(-0.32);
    const rightLeg = makeHeavyLeg(0.32);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.7, 0.96, 0);
    leftArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.96, 12), mainMat)).translateY(-0.45)
    );
    const rightArm = new THREE.Group();
    rightArm.position.set(0.7, 0.96, 0);
    rightArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.96, 12), mainMat)).translateY(-0.45)
    );

    const haft = track(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 1.8, 10), trimMat));
    haft.rotation.x = Math.PI / 2;
    haft.position.set(0, -0.9, 0.45);
    const hammerGeo = makeBeveledShape(
      [
        [-0.24, 0.24],
        [0.24, 0.24],
        [0.30, 0],
        [0.24, -0.24],
        [-0.24, -0.24],
        [-0.30, 0],
      ],
      0.55,
      0.04,
      0.03
    );
    const hammer = track(new THREE.Mesh(hammerGeo, mainMat));
    hammer.position.set(0, -0.9, 1.05);
    const hammerCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), coreMat);
    hammerCore.position.set(0, -0.9, 1.05);
    rightArm.add(haft, hammer, hammerCore);
    body.add(leftArm, rightArm);

    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 1.65;
    for (let i = 0; i < 4; i++) {
      const shard = new THREE.Mesh(
        makeBeveledShape(
          [
            [0, 0.22],
            [0.12, 0],
            [0, -0.22],
            [-0.12, 0],
          ],
          0.06,
          0.015,
          0.012
        ),
        coreMat
      );
      const ang = (i * Math.PI) / 2;
      shard.position.set(Math.cos(ang) * 1.38, 0, Math.sin(ang) * 1.38);
      shard.rotation.y = -ang;
      orbitGroup.add(shard);
    }
    root.add(orbitGroup);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, orbitGroup, hitMeshes },
      radius: 1.15,
    };
  }

  // =========================================================================
  // 13. PLAGUE DOCTOR — Tailored greatcoat, curved Venetian beak, lantern staff
  // =========================================================================
  if (type === 'plague_doctor') {
    const coatMat = new THREE.MeshStandardMaterial({
      color: 0x1a1c24,
      map: textures.leatherGrain,
      roughness: 0.7,
      metalness: 0.14,
    });
    const mantleMat = new THREE.MeshStandardMaterial({
      color: 0x262933,
      roughness: 0.62,
      metalness: 0.18,
    });
    const beakMat = new THREE.MeshStandardMaterial({
      color: 0xebe3d5,
      roughness: 0.36,
      metalness: 0.1,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc29b4e,
      roughness: 0.28,
      metalness: 0.88,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0x62ff9a,
      emissive: 0x2cd46b,
      emissiveIntensity: 1.85,
    });

    body.position.y = 1.05;
    // Tailored double-flared Baroque Plague Greatcoat
    const coatGeo = makeLatheProfile(
      [
        [0.72, -0.58],
        [0.54, -0.10],
        [0.32, 0.42],
        [0.35, 0.88],
        [0.44, 1.06],
        [0.24, 1.22],
        [0, 1.25],
      ],
      20
    );
    const coat = track(new THREE.Mesh(coatGeo, coatMat));
    const capeletGeo = makeLatheProfile(
      [
        [0.56, 0.72],
        [0.44, 0.98],
        [0.26, 1.18],
        [0, 1.22],
      ],
      18
    );
    const capelet = track(new THREE.Mesh(capeletGeo, mantleMat));
    const belt = track(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 8, 20), brassMat));
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.44;
    // Glowing alchemical vials on waist belt
    for (let v = -1; v <= 1; v += 2) {
      const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 8), lanternMat);
      vial.position.set(v * 0.28, 0.38, 0.26);
      vial.rotation.z = v * 0.22;
      body.add(vial);
    }
    body.add(coat, capelet, belt);

    head.position.set(0, 1.28, 0);
    const hatGeo = makeLatheProfile(
      [
        [0.64, 0.26],
        [0.48, 0.24],
        [0.30, 0.27],
        [0.26, 0.56],
        [0.22, 0.62],
        [0, 0.63],
      ],
      22
    );
    const hat = track(new THREE.Mesh(hatGeo, coatMat));
    const hatBand = track(new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.03, 8, 20), brassMat));
    hatBand.rotation.x = Math.PI / 2;
    hatBand.position.y = 0.30;

    const hood = track(new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), mantleMat));
    hood.position.y = 0.12;
    // Curved Venetian Plague Bird-Beak
    const beak = track(
      new THREE.Mesh(
        makeTubeLimb(
          [
            [0, 0.13, 0.16],
            [0, 0.10, 0.36],
            [0, 0.01, 0.54],
            [0, -0.07, 0.62],
          ],
          0.072,
          12,
          10
        ),
        beakMat
      )
    );
    const beakTip = track(new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 8), beakMat));
    beakTip.rotation.x = Math.PI * 0.65;
    beakTip.position.set(0, -0.10, 0.66);
    for (const s of [-1, 1]) {
      const goggleRim = track(new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 8, 16), brassMat));
      goggleRim.position.set(s * 0.1, 0.16, 0.22);
      goggleRim.rotation.y = s * 0.28;
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), lanternMat);
      lens.scale.z = 0.45;
      lens.position.copy(goggleRim.position);
      head.add(goggleRim, lens);
    }
    head.add(hat, hatBand, hood, beak, beakTip);
    body.add(head);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.44, 0.88, 0);
    leftArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.74, 12), coatMat)).translateY(-0.34)
    );
    const rightArm = new THREE.Group();
    rightArm.position.set(0.44, 0.88, 0);
    rightArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.74, 12), coatMat)).translateY(-0.34)
    );

    const staff = track(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 2.25, 10), brassMat));
    staff.position.set(0, -0.2, 0.34);
    const crook = track(
      new THREE.Mesh(
        makeTubeLimb(
          [
            [0, 0.9, 0.34],
            [0, 1.18, 0.36],
            [0, 1.24, 0.56],
            [0, 1.05, 0.62],
          ],
          0.035,
          12,
          8
        ),
        brassMat
      )
    );
    const lanternCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 1), lanternMat);
    lanternCore.position.set(0, 0.88, 0.62);
    const lanternCageMat = brassMat.clone();
    lanternCageMat.wireframe = true;
    const lanternCage = track(new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), lanternCageMat));
    lanternCage.position.copy(lanternCore.position);
    rightArm.add(staff, crook, lanternCore, lanternCage);
    body.add(leftArm, rightArm);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.2, -0.32, 0);
    leftLeg.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.72, 10), coatMat)).translateY(-0.36)
    );
    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.2, -0.32, 0);
    rightLeg.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.72, 10), coatMat)).translateY(-0.36)
    );
    body.add(leftLeg, rightLeg);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 1.15,
    };
  }

  // =========================================================================
  // 14. BLIGHT MATRIARCH (Zone 2 Boss) — Root corset, 4 moth wings, bog antlers
  // =========================================================================
  if (type === 'blight_matriarch') {
    const vestMat = new THREE.MeshStandardMaterial({
      color: 0x1b2e22,
      map: textures.saintCloth,
      roughness: 0.72,
      metalness: 0.16,
    });
    const blightMat = new THREE.MeshStandardMaterial({
      color: 0x7df264,
      emissive: 0x3eb828,
      emissiveIntensity: 1.65,
      roughness: 0.22,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xe3dcc9,
      roughness: 0.44,
      metalness: 0.1,
    });

    body.position.y = 1.15;
    const gownGeo = makeLatheProfile(
      [
        [0.88, -0.68],
        [0.64, -0.15],
        [0.36, 0.48],
        [0.32, 0.92],
        [0.42, 1.24],
        [0.24, 1.38],
        [0, 1.42],
      ],
      20
    );
    const robe = track(new THREE.Mesh(gownGeo, vestMat));
    const chestSigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), blightMat);
    chestSigil.scale.set(0.85, 1.35, 0.5);
    chestSigil.position.set(0, 0.92, 0.36);
    body.add(robe, chestSigil);

    // Skeletal ribcage corset framing heart
    for (let r = 0; r < 3; r++) {
      const rib = track(new THREE.Mesh(new THREE.TorusGeometry(0.32 + r * 0.03, 0.028, 8, 16), boneMat));
      rib.rotation.x = Math.PI / 2;
      rib.scale.set(1.1, 0.78, 1);
      rib.position.y = 0.72 + r * 0.16;
      body.add(rib);
    }

    // 4 sculpted moth / bog-dragon wings
    const upperWingGeo = makeBeveledShape(
      [
        [0, 0.12],
        [0.85, 0.48],
        [1.52, 0.22],
        [1.18, -0.24],
        [0.52, -0.18],
        [0, -0.12],
      ],
      0.04,
      0.015,
      0.012
    );
    const lowerWingGeo = makeBeveledShape(
      [
        [0, 0.08],
        [0.64, 0.16],
        [1.08, -0.18],
        [0.68, -0.34],
        [0, -0.12],
      ],
      0.03,
      0.01,
      0.01
    );
    for (const s of [-1, 1]) {
      const uW = track(new THREE.Mesh(upperWingGeo, vestMat));
      uW.scale.x = s;
      uW.position.set(s * 0.28, 1.08, -0.28);
      uW.rotation.set(0.15, s * -0.32, s * 0.22);
      const lW = track(new THREE.Mesh(lowerWingGeo, blightMat));
      lW.scale.x = s;
      lW.position.set(s * 0.26, 0.62, -0.30);
      lW.rotation.set(0.1, s * -0.25, s * -0.22);
      body.add(uW, lW);
    }

    head.position.set(0, 1.48, 0);
    const skull = track(new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), boneMat));
    skull.position.y = 0.14;
    skull.scale.set(0.92, 1.12, 1.05);
    const crownHalo = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.042, 8, 28), blightMat);
    crownHalo.position.set(0, 0.28, -0.14);
    for (const s of [-1, 1]) {
      const antler = track(
        new THREE.Mesh(
          makeTubeLimb(
            [
              [s * 0.14, 0.26, 0],
              [s * 0.34, 0.56, -0.06],
              [s * 0.44, 0.86, 0.06],
            ],
            0.038,
            12,
            7
          ),
          boneMat
        )
      );
      head.add(antler);
    }
    head.add(skull, crownHalo);
    body.add(head);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.48, 1.04, 0);
    leftArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.84, 10), vestMat)).translateY(-0.36)
    );
    const rightArm = new THREE.Group();
    rightArm.position.set(0.48, 1.04, 0);
    rightArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.84, 10), vestMat)).translateY(-0.36)
    );
    const censerStaff = track(new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 2.38, 10), boneMat));
    censerStaff.position.set(0, -0.25, 0.34);
    const staffRing = track(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 8, 20), boneMat));
    staffRing.position.set(0, 0.96, 0.34);
    const censerOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 1), blightMat);
    censerOrb.position.copy(staffRing.position);
    rightArm.add(censerStaff, staffRing, censerOrb);
    body.add(leftArm, rightArm);

    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 1.65;
    for (let i = 0; i < 6; i++) {
      const spore = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), blightMat);
      const ang = (i * Math.PI * 2) / 6;
      spore.position.set(Math.cos(ang) * 1.58, 0, Math.sin(ang) * 1.58);
      orbitGroup.add(spore);
    }
    root.add(orbitGroup);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, orbitGroup, hitMeshes },
      radius: 1.32,
    };
  }

  // =========================================================================
  // 15. ASHEN BEHEMOTH (Zone 3 Boss) — Volcanic basalt colossus & obsidian maul
  // =========================================================================
  if (type === 'ashen_behemoth') {
    const basaltMat = new THREE.MeshStandardMaterial({
      color: 0x2c2220,
      map: textures.carvedStone,
      roughness: 0.72,
      metalness: 0.28,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x3b3536,
      map: textures.metalBrushed,
      roughness: 0.36,
      metalness: 0.82,
    });
    const magmaMat = new THREE.MeshStandardMaterial({
      color: 0xff7029,
      emissive: 0xff3b10,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });

    body.position.y = 1.25;
    const torsoGeo = makeLatheProfile(
      [
        [0, 0],
        [0.54, 0.05],
        [0.48, 0.42],
        [0.78, 0.96],
        [0.72, 1.34],
        [0.36, 1.48],
        [0, 1.50],
      ],
      16
    );
    const torso = track(new THREE.Mesh(torsoGeo, basaltMat));
    torso.scale.set(1.12, 1.0, 0.78);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), magmaMat);
    core.scale.set(0.95, 1.2, 0.55);
    core.position.set(0, 0.82, 0.44);
    body.add(torso, core);

    // Shoulder boulder crags + chest chain binds
    for (const s of [-1, 1]) {
      const boulder = track(
        new THREE.Mesh(
          makeBeveledShape(
            [
              [-0.3, 0.16],
              [0.28, 0.22],
              [0.34, -0.18],
              [0, -0.28],
              [-0.28, -0.14],
            ],
            0.52,
            0.05,
            0.04
          ),
          basaltMat
        )
      );
      boulder.position.set(s * 0.78, 1.24, 0);
      boulder.rotation.z = s * -0.32;
      body.add(boulder);
    }

    head.position.set(0, 1.52, 0.08);
    const skullGeo = makeBeveledShape(
      [
        [-0.24, 0.28],
        [0.24, 0.28],
        [0.28, 0.04],
        [0.18, -0.10],
        [-0.18, -0.10],
        [-0.28, 0.04],
      ],
      0.42,
      0.04,
      0.03
    );
    const skull = track(new THREE.Mesh(skullGeo, ironMat));
    skull.position.y = 0.18;
    const eyeVisor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.12), magmaMat);
    eyeVisor.position.set(0, 0.22, 0.24);
    for (const s of [-1, 1]) {
      const horn = track(
        new THREE.Mesh(
          makeTubeLimb(
            [
              [s * 0.22, 0.30, 0.02],
              [s * 0.48, 0.52, 0.14],
              [s * 0.42, 0.84, 0.24],
            ],
            0.075,
            12,
            8
          ),
          magmaMat
        )
      );
      head.add(horn);
    }
    head.add(skull, eyeVisor);
    body.add(head);

    const makeLeg = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, 0);
      const legGeo = makeLatheProfile(
        [
          [0, -1.24],
          [0.24, -1.2],
          [0.18, -0.62],
          [0.23, -0.18],
          [0.20, 0],
        ],
        12
      );
      g.add(track(new THREE.Mesh(legGeo, basaltMat)));
      body.add(g);
      return g;
    };
    const leftLeg = makeLeg(-0.42);
    const rightLeg = makeLeg(0.42);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.96, 1.22, 0);
    leftArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 1.15, 10), basaltMat)).translateY(-0.56)
    );
    const rightArm = new THREE.Group();
    rightArm.position.set(0.96, 1.22, 0);
    rightArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 1.15, 10), basaltMat)).translateY(-0.56)
    );

    const maulShaft = track(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 2.1, 10), ironMat));
    maulShaft.rotation.x = Math.PI / 2;
    maulShaft.position.set(0, -1.12, 0.55);
    const maulGeo = makeBeveledShape(
      [
        [-0.32, 0.34],
        [0.32, 0.34],
        [0.42, 0],
        [0.32, -0.34],
        [-0.32, -0.34],
        [-0.42, 0],
      ],
      0.88,
      0.06,
      0.04
    );
    const maulHead = track(new THREE.Mesh(maulGeo, basaltMat));
    maulHead.position.set(0, -1.12, 1.24);
    const maulCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), magmaMat);
    maulCore.position.copy(maulHead.position);
    rightArm.add(maulShaft, maulHead, maulCore);
    body.add(leftArm, rightArm);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 1.4,
    };
  }

  // =========================================================================
  // 16. HIGH ARCHON (Zone 4 Boss) — Cathedral spire mitre, lancet wings, rune spear
  // =========================================================================
  if (type === 'blight_archon') {
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x2d2346,
      map: textures.metalBrushed,
      roughness: 0.28,
      metalness: 0.84,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xc9a054,
      roughness: 0.26,
      metalness: 0.88,
    });
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0xb17bff,
      emissive: 0x7e3df2,
      emissiveIntensity: 1.75,
    });

    body.position.y = 1.22;
    const torsoGeo = makeLatheProfile(
      [
        [0.74, -0.45],
        [0.54, 0.15],
        [0.36, 0.72],
        [0.48, 1.22],
        [0.28, 1.44],
        [0, 1.48],
      ],
      20
    );
    const torso = track(new THREE.Mesh(torsoGeo, armorMat));
    const sigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), runeMat);
    sigil.scale.set(0.85, 1.35, 0.5);
    sigil.position.set(0, 0.96, 0.44);
    const gorget = track(new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 8, 22), goldMat));
    gorget.rotation.x = Math.PI / 2;
    gorget.position.y = 1.36;
    body.add(torso, sigil, gorget);

    // Sweeping cathedral lancet wings
    const lancetWingGeo = makeBeveledShape(
      [
        [0, 0.14],
        [0.78, 0.65],
        [1.45, 0.42],
        [1.08, -0.15],
        [0.55, -0.28],
        [0, -0.18],
      ],
      0.05,
      0.015,
      0.015
    );
    for (const s of [-1, 1]) {
      const wing = track(new THREE.Mesh(lancetWingGeo, armorMat));
      wing.scale.x = s;
      wing.position.set(s * 0.26, 1.15, -0.32);
      wing.rotation.set(0.14, s * -0.3, s * 0.18);
      body.add(wing);
    }

    head.position.set(0, 1.58, 0);
    const mitreGeo = makeBeveledShape(
      [
        [-0.28, 0.02],
        [-0.22, 0.44],
        [0, 0.86],
        [0.22, 0.44],
        [0.28, 0.02],
      ],
      0.28,
      0.03,
      0.02
    );
    const mitre = track(new THREE.Mesh(mitreGeo, armorMat));
    const haloArc = track(new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.036, 8, 24), goldMat));
    haloArc.position.set(0, 0.44, -0.14);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.075, 0.14), runeMat);
    visor.position.set(0, 0.18, 0.20);
    head.add(mitre, haloArc, visor);
    body.add(head);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.68, 1.14, 0);
    leftArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.92, 12), armorMat)).translateY(-0.42)
    );
    const rightArm = new THREE.Group();
    rightArm.position.set(0.68, 1.14, 0);
    rightArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.92, 12), armorMat)).translateY(-0.42)
    );

    const spearShaft = track(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 2.35, 10), goldMat));
    spearShaft.rotation.x = Math.PI / 2.2;
    spearShaft.position.set(0, -0.62, 0.72);
    const spearBlade = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [0, 0.56],
            [0.14, 0.16],
            [0.06, -0.12],
            [-0.06, -0.12],
            [-0.14, 0.16],
          ],
          0.04,
          0.015,
          0.012
        ),
        runeMat
      )
    );
    spearBlade.rotation.x = Math.PI / 2.2;
    spearBlade.position.set(0, -0.42, 1.82);
    rightArm.add(spearShaft, spearBlade);
    body.add(leftArm, rightArm);

    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 1.75;
    for (let r = 0; r < 2; r++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.38 + r * 0.35, 0.04, 10, 36),
        r === 0 ? goldMat : runeMat
      );
      ring.rotation.x = r === 0 ? Math.PI / 3 : -Math.PI / 4;
      orbitGroup.add(ring);
    }
    root.add(orbitGroup);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, orbitGroup, hitMeshes },
      radius: 1.32,
    };
  }

  // =========================================================================
  // 17. VOID SOVEREIGN (Zone 5 Final Boss) — Eclipse Emperor & Flamberge Blade
  // =========================================================================
  if (type === 'void_sovereign') {
    const abyssMat = new THREE.MeshStandardMaterial({
      color: 0x150e20,
      map: textures.paladinArmor ?? textures.metalBrushed,
      roughness: 0.26,
      metalness: 0.88,
    });
    const cloakMat = new THREE.MeshStandardMaterial({
      color: 0x4f0e1f,
      roughness: 0.78,
      metalness: 0.12,
    });
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: 0xff4668,
      emissive: 0xd91a46,
      emissiveIntensity: 1.9,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd9aa54,
      roughness: 0.22,
      metalness: 0.92,
    });

    body.position.y = 1.35;
    const cuirassGeo = makeLatheProfile(
      [
        [0, 0],
        [0.44, 0.05],
        [0.34, 0.45],
        [0.54, 0.96],
        [0.48, 1.36],
        [0.24, 1.48],
        [0, 1.50],
      ],
      20
    );
    const torso = track(new THREE.Mesh(cuirassGeo, abyssMat));
    torso.scale.set(1.1, 1.0, 0.76);
    const singularity = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), crimsonMat);
    singularity.position.set(0, 0.92, 0.36);
    const chestEclipse = track(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 8, 24), goldMat));
    chestEclipse.position.copy(singularity.position);
    body.add(torso, singularity, chestEclipse);

    // Royal tattered cloak behind torso
    const royalCloak = track(
      new THREE.Mesh(
        makeBeveledShape(
          [
            [-0.46, 0.65],
            [0.46, 0.65],
            [0.74, -1.05],
            [0.24, -0.82],
            [0, -1.16],
            [-0.24, -0.82],
            [-0.74, -1.05],
          ],
          0.05,
          0.015,
          0.015
        ),
        cloakMat
      )
    );
    royalCloak.position.set(0, 0.68, -0.38);
    royalCloak.rotation.x = 0.14;
    body.add(royalCloak);

    // Layered flanged pauldrons
    const pldGeo = makeBeveledShape(
      [
        [-0.22, 0.16],
        [0.24, 0.14],
        [0.32, -0.22],
        [0, -0.34],
        [-0.26, -0.18],
      ],
      0.34,
      0.03,
      0.025
    );
    for (const s of [-1, 1]) {
      const pld = track(new THREE.Mesh(pldGeo, abyssMat));
      pld.position.set(s * 0.62, 1.24, 0);
      pld.rotation.z = s * -0.42;
      body.add(pld);
    }

    head.position.set(0, 1.65, 0);
    const helmGeo = makeLatheProfile(
      [
        [0, 0],
        [0.30, 0.02],
        [0.32, 0.28],
        [0.24, 0.44],
        [0, 0.48],
      ],
      18
    );
    const helm = track(new THREE.Mesh(helmGeo, abyssMat));
    const eyeBand = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.14), crimsonMat);
    eyeBand.position.set(0, 0.24, 0.26);
    const crownHalo = track(new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.042, 8, 28), goldMat));
    crownHalo.position.set(0, 0.48, -0.1);
    head.add(helm, eyeBand, crownHalo);
    // Multi-spired eclipse crown points
    for (let sp = 0; sp < 5; sp++) {
      const ang = ((sp - 2) * Math.PI) / 5;
      const spike = track(new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.46, 6), goldMat));
      spike.position.set(Math.sin(ang) * 0.24, 0.56, Math.cos(ang) * 0.22);
      spike.rotation.z = -Math.sin(ang) * 0.25;
      head.add(spike);
    }
    body.add(head);

    const makeSovLeg = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, 0);
      const legGeo = makeLatheProfile(
        [
          [0, -1.32],
          [0.18, -1.28],
          [0.13, -0.68],
          [0.18, -0.22],
          [0.16, 0],
        ],
        14
      );
      g.add(track(new THREE.Mesh(legGeo, abyssMat)));
      body.add(g);
      return g;
    };
    const leftLeg = makeSovLeg(-0.32);
    const rightLeg = makeSovLeg(0.32);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.76, 1.24, 0);
    leftArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.095, 1.05, 12), abyssMat)).translateY(-0.48)
    );
    const rightArm = new THREE.Group();
    rightArm.position.set(0.76, 1.24, 0);
    rightArm.add(
      track(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.095, 1.05, 12), abyssMat)).translateY(-0.48)
    );

    // Monumental Beveled Eclipse Greatsword
    const crossguard = track(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.1), goldMat));
    crossguard.position.set(0, -0.95, 0.14);
    const greatswordGeo = makeBeveledShape(
      [
        [0, 0.10],
        [1.15, 0.13],
        [2.15, 0.09],
        [2.52, 0],
        [2.15, -0.09],
        [1.15, -0.13],
        [0, -0.10],
      ],
      0.05,
      0.018,
      0.015
    );
    greatswordGeo.rotateY(-Math.PI / 2);
    const voidBlade = track(new THREE.Mesh(greatswordGeo, crimsonMat));
    voidBlade.position.set(0, -0.95, 0.16);
    rightArm.add(crossguard, voidBlade);
    body.add(leftArm, rightArm);

    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 1.95;
    const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.05, 10, 38), goldMat);
    ringOuter.rotation.x = Math.PI / 2.6;
    const ringInner = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.045, 10, 34), crimsonMat);
    ringInner.rotation.y = Math.PI / 3;
    orbitGroup.add(ringOuter, ringInner);
    root.add(orbitGroup);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, orbitGroup, hitMeshes },
      radius: 1.42,
    };
  }

  // =========================================================================
  // 18. ZONE 1 FINAL BOSS: ANCIENT ELDER TREANT (Древень Мора, key 'sahur')
  // =========================================================================
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x4b3425,
    map: textures.woodGrain,
    roughness: 0.88,
    metalness: 0.04,
  });
  const darkBarkMat = new THREE.MeshStandardMaterial({
    color: 0x2d1e15,
    map: textures.woodGrain,
    roughness: 0.92,
    metalness: 0.04,
  });
  const mossCanopyMat = new THREE.MeshStandardMaterial({
    color: 0x3b5828,
    roughness: 0.82,
    metalness: 0.04,
  });
  const blightCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffb238,
    emissive: new THREE.Color(0xe87d14),
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });

  body.position.y = 1.05;
  const trunkGeo = makeLatheProfile(
    [
      [0.0, 0.0],
      [0.78, 0.06],
      [0.58, 0.48],
      [0.49, 1.05],
      [0.65, 1.72],
      [0.56, 2.28],
      [0.0, 2.44],
    ],
    18
  );
  const trunkMesh = track(new THREE.Mesh(trunkGeo, barkMat));
  trunkMesh.scale.set(1.06, 1.0, 0.94);
  body.add(trunkMesh);

  for (let r = 0; r < 6; r++) {
    const ang = (r * Math.PI * 2) / 6 + 0.2;
    const ridge = track(
      new THREE.Mesh(
        makeTubeLimb(
          [
            [Math.cos(ang) * 0.72, 0.02, Math.sin(ang) * 0.66],
            [Math.cos(ang) * 0.50, 0.92, Math.sin(ang) * 0.46],
            [Math.cos(ang + 0.18) * 0.58, 1.92, Math.sin(ang + 0.18) * 0.54],
          ],
          0.11,
          10,
          7
        ),
        darkBarkMat
      )
    );
    body.add(ridge);
  }
  const heartCavity = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), blightCoreMat);
  heartCavity.scale.set(0.95, 1.35, 0.55);
  heartCavity.position.set(0, 1.18, 0.44);
  body.add(heartCavity);

  head.position.set(0, 1.92, 0.48);
  const browRidge = track(
    new THREE.Mesh(
      makeBeveledShape(
        [
          [-0.38, 0.1],
          [0, 0.02],
          [0.38, 0.1],
          [0.32, -0.08],
          [-0.32, -0.08],
        ],
        0.24,
        0.03,
        0.025
      ),
      darkBarkMat
    )
  );
  browRidge.position.set(0, 0.16, 0.06);
  const treantEyeL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), blightCoreMat);
  treantEyeL.scale.set(1.3, 0.72, 0.65);
  treantEyeL.position.set(-0.19, 0.02, 0.11);
  const treantEyeR = treantEyeL.clone();
  treantEyeR.position.x = 0.19;
  const mouthHollow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.12), blightCoreMat);
  mouthHollow.position.set(0, -0.22, 0.06);
  head.add(browRidge, treantEyeL, treantEyeR, mouthHollow);
  body.add(head);

  const crownBoughs: Array<{ pts: Array<[number, number, number]>; leaf: [number, number, number] }> = [
    {
      pts: [
        [-0.25, 2.05, 0],
        [-0.58, 2.48, -0.06],
        [-0.86, 2.98, -0.14],
      ],
      leaf: [-0.88, 3.05, -0.14],
    },
    {
      pts: [
        [0.25, 2.08, 0.02],
        [0.58, 2.52, 0.06],
        [0.88, 3.04, 0.12],
      ],
      leaf: [0.90, 3.12, 0.12],
    },
    {
      pts: [
        [-0.12, 2.15, -0.15],
        [-0.24, 2.68, -0.42],
        [-0.32, 3.06, -0.62],
      ],
      leaf: [-0.34, 3.14, -0.64],
    },
    {
      pts: [
        [0.14, 2.18, -0.14],
        [0.28, 2.72, -0.38],
        [0.36, 3.10, -0.58],
      ],
      leaf: [0.38, 3.18, -0.60],
    },
  ];
  for (const cb of crownBoughs) {
    const bough = track(new THREE.Mesh(makeTubeLimb(cb.pts, 0.12, 10, 8), darkBarkMat));
    const leafCluster = track(new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 1), mossCanopyMat));
    leafCluster.scale.set(1.28, 0.80, 1.18);
    leafCluster.position.set(cb.leaf[0], cb.leaf[1], cb.leaf[2]);
    const subLeaf = track(new THREE.Mesh(new THREE.DodecahedronGeometry(0.30, 1), mossCanopyMat));
    subLeaf.position.set(cb.leaf[0] * 0.72, cb.leaf[1] + 0.24, cb.leaf[2] * 0.72);
    body.add(bough, leafCluster, subLeaf);
  }
  const mossCollar = track(new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.12, 8, 18), mossCanopyMat));
  mossCollar.rotation.x = Math.PI / 2;
  mossCollar.position.y = 2.02;
  body.add(mossCollar);

  const buildRootLeg = (lx: number, lz: number) => {
    const leg = new THREE.Group();
    leg.position.set(lx, 0.08, lz);
    const upper = track(
      new THREE.Mesh(
        makeLatheProfile(
          [
            [0, -0.96],
            [0.24, -0.92],
            [0.15, -0.52],
            [0.20, -0.10],
            [0, 0],
          ],
          12
        ),
        darkBarkMat
      )
    );
    leg.add(upper);
    body.add(leg);
    return leg;
  };
  const leftLeg = buildRootLeg(-0.42, 0.18);
  const rightLeg = buildRootLeg(0.42, 0.18);
  const backLeftLeg = buildRootLeg(-0.36, -0.30);
  const backRightLeg = buildRootLeg(0.36, -0.30);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.76, 1.56, 0.06);
  const lUpper = track(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 1.05, 10), barkMat));
  lUpper.position.y = -0.48;
  for (let cl = -1; cl <= 1; cl++) {
    const claw = track(new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.34, 6), darkBarkMat));
    claw.rotation.x = Math.PI;
    claw.position.set(cl * 0.09, -1.06, 0.06);
    leftArm.add(claw);
  }
  leftArm.add(lUpper);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.76, 1.56, 0.06);
  const rUpper = track(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 1.05, 10), barkMat));
  rUpper.position.y = -0.48;
  rightArm.add(rUpper);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.95, 0.12);
  const rootClub = track(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.11, 2.35, 12), darkBarkMat));
  rootClub.rotation.x = Math.PI / 2.2;
  rootClub.position.z = 1.0;
  const clubKnot = track(new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), barkMat));
  clubKnot.position.set(0, 0.25, 1.88);
  const clubCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), blightCoreMat);
  clubCore.position.set(0, 0.34, 1.98);
  weaponPivot.add(rootClub, clubKnot, clubCore);
  rightArm.add(weaponPivot);
  body.add(leftArm, rightArm);

  return {
    group: root,
    rig: {
      root,
      body,
      head,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      backLeftLeg,
      backRightLeg,
      weaponPivot,
      hitMeshes,
    },
    radius: 1.32,
  };
}

export function animateEnemyRig(
  rig: EnemyRig,
  type: EnemyType,
  time: number,
  speed: number,
  actionState: 'chase' | 'windup' | 'strike' | 'spin' | 'point' = 'chase'
): void {
  const spdFactor = Math.min(1.5, Math.max(0.45, speed / 3.2));
  const cycle =
    time *
    (type === 'rat' || type === 'mire_crawler'
      ? 18
      : type === 'sahur' || type === 'void_sovereign'
      ? 11
      : 9) *
    spdFactor;
  const swing = Math.sin(cycle) * 0.65;

  if (type === 'rat' || type === 'mire_crawler') {
    if (rig.leftLeg) rig.leftLeg.rotation.x = swing;
    if (rig.rightLeg) rig.rightLeg.rotation.x = -swing;
    if (rig.backLeftLeg) rig.backLeftLeg.rotation.x = -swing;
    if (rig.backRightLeg) rig.backRightLeg.rotation.x = swing;
    if (rig.tail) rig.tail.rotation.y = Math.sin(time * 14) * 0.55;
    rig.body.position.y = (type === 'mire_crawler' ? 0.34 : 0.26) + Math.abs(Math.sin(cycle)) * 0.06;
    rig.head.rotation.y = Math.sin(time * 9) * 0.16;
    return;
  }

  if (type === 'plague_doctor') {
    if (rig.leftArm) rig.leftArm.rotation.x = -0.35 + Math.sin(time * 4.5) * 0.25;
    if (rig.rightArm) rig.rightArm.rotation.x = -0.6 + Math.cos(time * 5.2) * 0.35;
    rig.head.rotation.y = Math.sin(time * 2.5) * 0.22;
    rig.body.position.y = 1.05 + Math.sin(time * 3.0) * 0.05;
    return;
  }

  if (rig.leftLeg) rig.leftLeg.rotation.x = swing;
  if (rig.rightLeg) rig.rightLeg.rotation.x = -swing;
  if (rig.backLeftLeg) rig.backLeftLeg.rotation.x = -swing * 0.85;
  if (rig.backRightLeg) rig.backRightLeg.rotation.x = swing * 0.85;
  if (rig.jaw) rig.jaw.position.y = Math.sin(time * 12) * 0.02;
  if (rig.tail) rig.tail.rotation.y = Math.sin(time * 10) * 0.42;

  if (rig.leftArm) {
    if (actionState === 'point') {
      rig.leftArm.rotation.x = -1.45;
    } else if (type === 'plague_knight') {
      rig.leftArm.rotation.x = -0.42 + Math.sin(time * 3) * 0.08;
    } else {
      rig.leftArm.rotation.x = -swing * 0.65;
    }
  }

  if (rig.rightArm) {
    if (actionState === 'windup') {
      rig.rightArm.rotation.x = -2.45;
      rig.rightArm.rotation.z = -0.25;
    } else if (actionState === 'strike') {
      rig.rightArm.rotation.x = 0.9;
      rig.rightArm.rotation.z = 0.2;
    } else if (actionState === 'point') {
      rig.rightArm.rotation.x = -Math.PI / 2;
      rig.rightArm.rotation.z = 0;
    } else {
      rig.rightArm.rotation.x = swing * 0.65 - (type === 'fanatic' || type === 'blight_matriarch' ? 0.35 : 0.1);
      rig.rightArm.rotation.z = 0;
    }
  }

  const baseBodyY =
    type === 'cinder_imp'
      ? 0.52
      : type === 'skeleton'
      ? 0.68
      : type === 'fanatic'
      ? 0.64
      : type === 'void_stalker'
      ? 0.72
      : type === 'plague_knight'
      ? 0.82
      : type === 'gargoyle'
      ? 0.86
      : type === 'ash_wraith'
      ? 0.92
      : type === 'astral_sentinel'
      ? 1.05
      : type === 'blight_matriarch'
      ? 1.15
      : type === 'blight_archon'
      ? 1.22
      : type === 'mini_boss_1' || type === 'mini_boss_2' || type === 'ashen_behemoth'
      ? 1.25
      : type === 'void_sovereign'
      ? 1.35
      : 1.05;

  const isFloater =
    type === 'mini_boss_2' ||
    type === 'ash_wraith' ||
    type === 'astral_sentinel' ||
    type === 'blight_matriarch' ||
    type === 'blight_archon';

  if (isFloater) {
    rig.body.position.y = baseBodyY + Math.sin(time * 3.5) * 0.22;
  } else {
    rig.body.position.y = baseBodyY + Math.abs(Math.sin(cycle)) * 0.08;
  }

  if (actionState === 'spin') {
    rig.body.rotation.y = (rig.body.rotation.y + 0.32) % (Math.PI * 2);
  } else {
    rig.body.rotation.y = 0;
  }

  if (rig.orbitGroup) {
    rig.orbitGroup.rotation.y = time * 2.4;
    if (type === 'astral_sentinel' || type === 'blight_archon' || type === 'void_sovereign') {
      rig.orbitGroup.rotation.x = Math.sin(time * 1.3) * 0.18;
    }
  }
  if (rig.auraRing) {
    rig.auraRing.rotation.z = time * 1.4;
  }
}
