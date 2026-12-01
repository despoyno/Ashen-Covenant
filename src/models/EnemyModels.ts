import * as THREE from 'three/webgpu';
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

export function buildEnemyModel(
  type: EnemyType,
  textures: ProceduralTexturePack
): { group: THREE.Group; rig: EnemyRig; radius: number } {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const head = new THREE.Group();
  const hitMeshes: THREE.Mesh[] = [];

  // Ground shadow disc
  const isFinalBoss =
    type === 'sahur' ||
    type === 'plague_doctor' ||
    type === 'blight_matriarch' ||
    type === 'ashen_behemoth' ||
    type === 'blight_archon' ||
    type === 'void_sovereign';
  const shadowRadius = isFinalBoss
    ? 1.45
    : type === 'mini_boss_1' || type === 'mini_boss_2'
    ? 1.25
    : type === 'plague_knight' || type === 'gargoyle'
    ? 0.85
    : 0.52;
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(shadowRadius, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.44, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const track = (m: THREE.Mesh) => {
    m.castShadow = true;
    hitMeshes.push(m);
    return m;
  };

  if (type === 'rat') {
    const furMat = new THREE.MeshStandardMaterial({ color: 0x4f443c, roughness: 0.88, metalness: 0.06 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff2233, emissive: 0xff1122, emissiveIntensity: 1.6 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x916361, roughness: 0.68 });

    body.position.y = 0.26;
    const torso = track(new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), furMat));
    torso.scale.set(0.85, 0.78, 1.48);
    body.add(torso);

    head.position.set(0, 0.06, 0.36);
    const snout = track(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 8), furMat));
    snout.rotation.x = Math.PI / 2;
    const earL = track(new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), tailMat));
    earL.position.set(-0.1, 0.11, -0.05);
    const earR = earL.clone();
    earR.position.x = 0.1;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.034, 6, 6), eyeMat);
    eyeL.position.set(-0.065, 0.05, 0.06);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.065;
    head.add(snout, earL, earR, eyeL, eyeR);
    body.add(head);

    const makePaw = (x: number, z: number) => {
      const p = new THREE.Group();
      p.position.set(x, -0.05, z);
      const leg = track(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.24, 6), furMat));
      leg.position.y = -0.1;
      p.add(leg);
      body.add(p);
      return p;
    };
    const leftLeg = makePaw(-0.16, 0.16);
    const rightLeg = makePaw(0.16, 0.16);
    const backLeftLeg = makePaw(-0.16, -0.18);
    const backRightLeg = makePaw(0.16, -0.18);

    const tail = new THREE.Group();
    tail.position.set(0, 0.02, -0.34);
    const tMesh = track(new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.6, 6), tailMat));
    tMesh.rotation.x = -Math.PI / 2.2;
    tMesh.position.z = -0.26;
    tail.add(tMesh);
    body.add(tail);

    return {
      group: root,
      rig: { root, body, head, leftLeg, rightLeg, backLeftLeg, backRightLeg, tail, hitMeshes },
      radius: 0.45,
    };
  }

  if (type === 'skeleton') {
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xe0d8c5, roughness: 0.62, metalness: 0.1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8994a6, roughness: 0.35, metalness: 0.8 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x5effa8, emissive: 0x30d97d, emissiveIntensity: 1.5 });

    body.position.y = 0.68;
    const pelvis = track(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.14, 8), boneMat));
    const spine = track(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.56, 6), boneMat));
    spine.position.y = 0.32;
    body.add(pelvis, spine);

    // Sculpted rib rings + collar bone instead of plain box
    for (let r = 0; r < 3; r++) {
      const rib = track(new THREE.Mesh(new THREE.TorusGeometry(0.15 + r * 0.02, 0.032, 6, 10), boneMat));
      rib.rotation.x = Math.PI / 2;
      rib.scale.set(1.15, 0.72, 1);
      rib.position.y = 0.25 + r * 0.12;
      body.add(rib);
    }

    head.position.set(0, 0.68, 0);
    const skull = track(new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 8), boneMat));
    skull.position.y = 0.13;
    const jaw = track(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.15), boneMat));
    jaw.position.set(0, 0.0, 0.05);
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
    eL.position.set(-0.06, 0.15, 0.14);
    const eR = eL.clone();
    eR.position.x = 0.06;
    head.add(skull, jaw, eL, eR);
    body.add(head);

    const makeBoneLimb = (x: number, y: number, len: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      const m = track(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, len, 6), boneMat));
      m.position.y = -len / 2;
      g.add(m);
      body.add(g);
      return g;
    };
    const leftLeg = makeBoneLimb(-0.12, 0, 0.68);
    const rightLeg = makeBoneLimb(0.12, 0, 0.68);
    const leftArm = makeBoneLimb(-0.26, 0.54, 0.48);
    const rightArm = makeBoneLimb(0.26, 0.54, 0.48);

    const blade = track(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.68), steelMat));
    blade.position.set(0, -0.46, 0.3);
    rightArm.add(blade);

    return {
      group: root,
      rig: { root, body, head, jaw, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 0.52,
    };
  }

  if (type === 'fanatic') {
    const robeMat = new THREE.MeshStandardMaterial({ color: 0x521b31, roughness: 0.82, metalness: 0.1 });
    const maskMat = new THREE.MeshStandardMaterial({ color: 0xded6cb, roughness: 0.48, metalness: 0.22 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xff4d6d, emissive: 0xff1f4b, emissiveIntensity: 1.65 });

    body.position.y = 0.64;
    // Truncated cloak cylinder + shoulder mantle so head sits cleanly above it
    const robe = track(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.38, 0.92, 10), robeMat));
    robe.position.y = 0.22;
    const mantle = track(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.18, 10), robeMat));
    mantle.position.y = 0.65;
    body.add(robe, mantle);

    head.position.set(0, 0.82, 0);
    const hood = track(new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.4, 8), robeMat));
    hood.position.set(0, 0.18, -0.02);
    hood.rotation.x = -0.18;
    const mask = track(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.1), maskMat));
    mask.position.set(0, 0.1, 0.12);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), glowMat);
    eyeL.position.set(-0.045, 0.13, 0.17);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.045;
    head.add(hood, mask, eyeL, eyeR);
    body.add(head);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.28, 0.58, 0);
    leftArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.44, 6), robeMat)).translateY(-0.2));
    const rightArm = new THREE.Group();
    rightArm.position.set(0.28, 0.58, 0);
    rightArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.44, 6), robeMat)).translateY(-0.2));
    const censer = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat);
    censer.position.set(0, -0.48, 0.16);
    rightArm.add(censer);
    body.add(leftArm, rightArm);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.12, -0.22, 0);
    leftLeg.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.4, 0.15), robeMat)).translateY(-0.2));
    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.12, -0.22, 0);
    rightLeg.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.4, 0.15), robeMat)).translateY(-0.2));
    body.add(leftLeg, rightLeg);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 0.55,
    };
  }

  if (type === 'plague_knight') {
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x415044,
      map: textures.metalBrushed,
      roughness: 0.34,
      metalness: 0.82,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x7be05b,
      emissive: 0x3d9927,
      emissiveIntensity: 0.72,
      roughness: 0.28,
      metalness: 0.65,
    });
    const shieldCoreMat = new THREE.MeshStandardMaterial({
      color: 0x52d6ff,
      emissive: 0x1a96d9,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.8,
    });

    body.position.y = 0.82;
    const torso = track(new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.78, 0.42), armorMat));
    torso.position.y = 0.38;
    body.add(torso);

    head.position.set(0, 0.85, 0);
    const helm = track(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.34, 8), armorMat));
    helm.position.y = 0.16;
    const hornL = track(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 6), trimMat));
    hornL.position.set(-0.2, 0.3, 0);
    hornL.rotation.z = 0.5;
    const hornR = hornL.clone();
    hornR.position.x = 0.2;
    hornR.rotation.z = -0.5;
    head.add(helm, hornL, hornR);
    body.add(head);

    const makeLeg = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, 0);
      g.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 0.22), armorMat)).translateY(-0.4));
      body.add(g);
      return g;
    };
    const leftLeg = makeLeg(-0.18);
    const rightLeg = makeLeg(0.18);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.38, 0.62, 0);
    leftArm.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.16), armorMat)).translateY(-0.22));
    // Physical frontal tower shield with luminous defensive rim!
    const shieldMesh = track(new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.15, 0.13), armorMat));
    shieldMesh.position.set(0.22, -0.2, 0.42);
    const shieldCrest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.92, 0.15), shieldCoreMat);
    shieldCrest.position.copy(shieldMesh.position);
    leftArm.add(shieldMesh, shieldCrest);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.38, 0.62, 0);
    rightArm.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.16), armorMat)).translateY(-0.22));
    const halberd = track(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6), trimMat));
    halberd.rotation.x = Math.PI / 3;
    halberd.position.set(0, -0.35, 0.42);
    rightArm.add(halberd);
    body.add(leftArm, rightArm);

    // Commander aura ring
    const auraRing = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 1.65, 28),
      new THREE.MeshBasicMaterial({ color: 0x62d945, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false })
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

  if (type === 'mini_boss_1' || type === 'mini_boss_2') {
    const isArchon = type === 'mini_boss_2';
    const mainMat = new THREE.MeshStandardMaterial({
      color: isArchon ? 0x42215e : 0x662222,
      map: textures.metalBrushed,
      roughness: 0.32,
      metalness: 0.72,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: isArchon ? 0xb76eff : 0xff5a2b,
      emissive: isArchon ? 0x9b30ff : 0xff3b1f,
      emissiveIntensity: 1.55,
    });

    body.position.y = 1.25;
    const torso = track(
      new THREE.Mesh(
        isArchon ? new THREE.ConeGeometry(0.72, 1.65, 8) : new THREE.BoxGeometry(1.05, 1.25, 0.72),
        mainMat
      )
    );
    torso.position.y = 0.55;
    const core = track(new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), coreMat));
    core.position.set(0, 0.65, 0.38);
    body.add(torso, core);

    head.position.set(0, 1.35, 0);
    const crown = track(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.46, 8), mainMat));
    crown.position.y = 0.2;
    head.add(crown);
    body.add(head);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.32, 0, 0);
    leftLeg.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.22, 0.32), mainMat)).translateY(-0.6));
    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.32, 0, 0);
    rightLeg.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.22, 0.32), mainMat)).translateY(-0.6));
    body.add(leftLeg, rightLeg);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.68, 0.95, 0);
    leftArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.95, 8), mainMat)).translateY(-0.45));
    const rightArm = new THREE.Group();
    rightArm.position.set(0.68, 0.95, 0);
    rightArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.95, 8), mainMat)).translateY(-0.45));
    const hammer = track(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.9), coreMat));
    hammer.position.set(0, -0.9, 0.35);
    rightArm.add(hammer);
    body.add(leftArm, rightArm);

    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 1.65;
    for (let i = 0; i < 4; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), coreMat);
      const ang = (i * Math.PI) / 2;
      shard.position.set(Math.cos(ang) * 1.35, 0, Math.sin(ang) * 1.35);
      orbitGroup.add(shard);
    }
    root.add(orbitGroup);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, orbitGroup, hitMeshes },
      radius: 1.15,
    };
  }

  if (type === 'plague_doctor') {
    const coatMat = new THREE.MeshStandardMaterial({ color: 0x1e2028, roughness: 0.76, metalness: 0.15 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xebe4d8, roughness: 0.42, metalness: 0.1 });
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0x62ff9a, emissive: 0x2cd46b, emissiveIntensity: 1.7 });

    body.position.y = 1.05;
    const coat = track(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.68, 1.85, 10), coatMat));
    coat.position.y = 0.25;
    body.add(coat);

    head.position.set(0, 1.28, 0);
    const hatBrim = track(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 16), coatMat));
    hatBrim.position.y = 0.26;
    const hatCrown = track(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.34, 12), coatMat));
    hatCrown.position.y = 0.44;
    const skull = track(new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), coatMat));
    skull.position.y = 0.12;
    const beak = track(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48, 8), beakMat));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.09, 0.34);
    head.add(hatBrim, hatCrown, skull, beak);
    body.add(head);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.42, 0.85, 0);
    leftArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.72, 8), coatMat)).translateY(-0.34));
    const rightArm = new THREE.Group();
    rightArm.position.set(0.42, 0.85, 0);
    rightArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.72, 8), coatMat)).translateY(-0.34));
    const staff = track(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 8), coatMat));
    staff.position.set(0, -0.2, 0.32);
    const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), lanternMat);
    lantern.position.set(0, 0.9, 0.32);
    rightArm.add(staff, lantern);
    body.add(leftArm, rightArm);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.2, -0.3, 0);
    leftLeg.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.22), coatMat)).translateY(-0.36));
    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.2, -0.3, 0);
    rightLeg.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.22), coatMat)).translateY(-0.36));
    body.add(leftLeg, rightLeg);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 1.15,
    };
  }

  if (type === 'mire_crawler') {
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x2f422b, roughness: 0.72, metalness: 0.14 });
    const sacMat = new THREE.MeshStandardMaterial({
      color: 0x76e053,
      emissive: 0x3ba822,
      emissiveIntensity: 1.4,
      roughness: 0.35,
    });
    const fangMat = new THREE.MeshStandardMaterial({ color: 0xd9d2b8, roughness: 0.45 });

    body.position.y = 0.34;
    const carapace = track(new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), shellMat));
    carapace.scale.set(1.15, 0.7, 1.45);
    body.add(carapace);

    // Glowing dorsal plague sacs
    for (let s = 0; s < 3; s++) {
      const sac = track(new THREE.Mesh(new THREE.SphereGeometry(0.14 - s * 0.02, 8, 8), sacMat));
      sac.position.set(s === 1 ? 0.12 : -0.08 * s, 0.24, 0.12 - s * 0.22);
      body.add(sac);
    }

    head.position.set(0, 0.05, 0.48);
    const mandL = track(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 6), fangMat));
    mandL.rotation.x = Math.PI / 2.2;
    mandL.rotation.z = 0.28;
    mandL.position.set(-0.12, -0.02, 0.12);
    const mandR = mandL.clone();
    mandR.rotation.z = -0.28;
    mandR.position.x = 0.12;
    head.add(mandL, mandR);
    body.add(head);

    const makeCrawlerLeg = (x: number, z: number) => {
      const g = new THREE.Group();
      g.position.set(x, -0.02, z);
      const limb = track(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.025, 0.36, 6), shellMat));
      limb.position.set(x > 0 ? 0.1 : -0.1, -0.14, 0);
      limb.rotation.z = x > 0 ? -0.45 : 0.45;
      g.add(limb);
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

  if (type === 'ash_wraith') {
    const shroudMat = new THREE.MeshStandardMaterial({ color: 0x2a2426, roughness: 0.88, metalness: 0.1 });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xff6b2b,
      emissive: 0xff3c12,
      emissiveIntensity: 1.75,
    });
    const boneMat = new THREE.MeshStandardMaterial({ color: 0x9c8c82, roughness: 0.6 });

    body.position.y = 0.92;
    const cloak = track(new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.18, 9), shroudMat));
    cloak.position.y = 0.12;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), emberMat);
    core.position.set(0, 0.36, 0.12);
    body.add(cloak, core);

    head.position.set(0, 0.78, 0);
    const cowl = track(new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 8), shroudMat));
    cowl.position.y = 0.16;
    const visage = track(new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), boneMat));
    visage.position.set(0, 0.08, 0.06);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), emberMat);
    eyeL.position.set(-0.05, 0.1, 0.17);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.05;
    head.add(cowl, visage, eyeL, eyeR);
    body.add(head);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.28, 0.56, 0);
    leftArm.add(track(new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.55, 6), shroudMat)).translateY(-0.24));
    const rightArm = new THREE.Group();
    rightArm.position.set(0.28, 0.56, 0);
    rightArm.add(track(new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.55, 6), shroudMat)).translateY(-0.24));
    body.add(leftArm, rightArm);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, hitMeshes },
      radius: 0.54,
    };
  }

  if (type === 'cinder_imp') {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x5c2019, roughness: 0.72, metalness: 0.12 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0x1e1818, roughness: 0.5 });
    const fireMat = new THREE.MeshStandardMaterial({
      color: 0xff8c2b,
      emissive: 0xff5214,
      emissiveIntensity: 1.7,
    });

    body.position.y = 0.52;
    const torso = track(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.52, 8), skinMat));
    torso.position.y = 0.24;
    const sigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), fireMat);
    sigil.position.set(0, 0.28, 0.18);
    body.add(torso, sigil);

    head.position.set(0, 0.56, 0.04);
    const cranium = track(new THREE.Mesh(new THREE.SphereGeometry(0.18, 9, 8), skinMat));
    cranium.position.y = 0.12;
    const hornL = track(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 6), hornMat));
    hornL.position.set(-0.13, 0.28, -0.02);
    hornL.rotation.z = 0.45;
    hornL.rotation.x = -0.25;
    const hornR = hornL.clone();
    hornR.position.x = 0.13;
    hornR.rotation.z = -0.45;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), fireMat);
    eyeL.position.set(-0.06, 0.13, 0.15);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.06;
    head.add(cranium, hornL, hornR, eyeL, eyeR);
    body.add(head);

    const makeImpLimb = (x: number, y: number, len: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      g.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.035, len, 6), skinMat)).translateY(-len / 2));
      body.add(g);
      return g;
    };
    const leftLeg = makeImpLimb(-0.12, 0.04, 0.52);
    const rightLeg = makeImpLimb(0.12, 0.04, 0.52);
    const leftArm = makeImpLimb(-0.24, 0.44, 0.44);
    const rightArm = makeImpLimb(0.24, 0.44, 0.44);
    const tail = new THREE.Group();
    tail.position.set(0, 0.08, -0.18);
    const tSpike = track(new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.52, 6), hornMat));
    tSpike.rotation.x = -Math.PI / 2.4;
    tSpike.position.z = -0.22;
    tail.add(tSpike);
    body.add(tail);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, tail, hitMeshes },
      radius: 0.48,
    };
  }

  if (type === 'gargoyle') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x3b384d,
      map: textures.carvedStone,
      roughness: 0.65,
      metalness: 0.25,
    });
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0xb17bff,
      emissive: 0x8544f0,
      emissiveIntensity: 1.5,
    });

    body.position.y = 0.86;
    const torso = track(new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.72, 0.42), stoneMat));
    torso.position.y = 0.36;
    body.add(torso);

    // Chiseled gargoyle wings
    const wingL = track(new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.62, 0.08), stoneMat));
    wingL.position.set(-0.56, 0.56, -0.24);
    wingL.rotation.set(0.15, -0.35, 0.35);
    const wingR = track(new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.62, 0.08), stoneMat));
    wingR.position.set(0.56, 0.56, -0.24);
    wingR.rotation.set(0.15, 0.35, -0.35);
    body.add(wingL, wingR);

    head.position.set(0, 0.82, 0.06);
    const headMesh = track(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.32), stoneMat));
    headMesh.position.y = 0.14;
    const hornL = track(new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 6), stoneMat));
    hornL.position.set(-0.14, 0.34, -0.04);
    hornL.rotation.z = 0.35;
    const hornR = hornL.clone();
    hornR.position.x = 0.14;
    hornR.rotation.z = -0.35;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), runeMat);
    eyeL.position.set(-0.07, 0.16, 0.17);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.07;
    head.add(headMesh, hornL, hornR, eyeL, eyeR);
    body.add(head);

    const makeStoneLimb = (x: number, y: number, len: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      g.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.15, len, 0.16), stoneMat)).translateY(-len / 2));
      body.add(g);
      return g;
    };
    const leftLeg = makeStoneLimb(-0.17, 0, 0.82);
    const rightLeg = makeStoneLimb(0.17, 0, 0.82);
    const leftArm = makeStoneLimb(-0.36, 0.6, 0.62);
    const rightArm = makeStoneLimb(0.36, 0.6, 0.62);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 0.72,
    };
  }

  if (type === 'void_stalker') {
    const obsidianMat = new THREE.MeshStandardMaterial({ color: 0x191324, roughness: 0.32, metalness: 0.68 });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xf2466e,
      emissive: 0xc81e48,
      emissiveIntensity: 1.55,
      roughness: 0.25,
    });

    body.position.y = 0.72;
    const torso = track(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.92, 6), obsidianMat));
    torso.rotation.x = Math.PI;
    torso.position.y = 0.38;
    body.add(torso);

    for (let sp = 0; sp < 3; sp++) {
      const spine = track(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.38, 5), bladeMat));
      spine.position.set(0, 0.26 + sp * 0.22, -0.2);
      spine.rotation.x = -0.75;
      body.add(spine);
    }

    head.position.set(0, 0.86, 0.1);
    const helm = track(new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 6), obsidianMat));
    helm.rotation.x = Math.PI / 2.6;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.08), bladeMat);
    visor.position.set(0, 0.02, 0.16);
    head.add(helm, visor);
    body.add(head);

    const makeStalkerLeg = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, 0);
      g.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.04, 0.72, 6), obsidianMat)).translateY(-0.36));
      body.add(g);
      return g;
    };
    const leftLeg = makeStalkerLeg(-0.14);
    const rightLeg = makeStalkerLeg(0.14);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.3, 0.64, 0);
    leftArm.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.65, 0.14), bladeMat)).translateY(-0.3).translateZ(0.14));
    const rightArm = new THREE.Group();
    rightArm.position.set(0.3, 0.64, 0);
    rightArm.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.65, 0.14), bladeMat)).translateY(-0.3).translateZ(0.14));
    body.add(leftArm, rightArm);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 0.58,
    };
  }

  if (type === 'astral_sentinel') {
    const brassMat = new THREE.MeshStandardMaterial({ color: 0x38344c, roughness: 0.3, metalness: 0.86 });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x8ad0ff,
      emissive: 0x458cff,
      emissiveIntensity: 1.6,
      roughness: 0.18,
    });

    body.position.y = 1.05;
    const core = track(new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), crystalMat));
    body.add(core);
    head.position.set(0, 0.54, 0);
    const crown = track(new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 4), brassMat));
    head.add(crown);
    body.add(head);

    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 1.05;
    const ring1 = track(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 6, 20), brassMat));
    ring1.rotation.x = Math.PI / 3;
    const ring2 = track(new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.035, 6, 20), crystalMat));
    ring2.rotation.y = Math.PI / 4;
    orbitGroup.add(ring1, ring2);
    root.add(orbitGroup);

    return {
      group: root,
      rig: { root, body, head, orbitGroup, hitMeshes },
      radius: 0.68,
    };
  }

  if (type === 'blight_matriarch') {
    const vestMat = new THREE.MeshStandardMaterial({ color: 0x1b2c22, roughness: 0.72, metalness: 0.18 });
    const blightMat = new THREE.MeshStandardMaterial({
      color: 0x7df264,
      emissive: 0x3eb828,
      emissiveIntensity: 1.55,
    });
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xdfd8c6, roughness: 0.45 });

    body.position.y = 1.15;
    const robe = track(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.86, 2.05, 12), vestMat));
    robe.position.y = 0.32;
    const chestSigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), blightMat);
    chestSigil.position.set(0, 0.82, 0.36);
    body.add(robe, chestSigil);

    // 4 tattered plague wings
    for (const side of [-1, 1]) {
      const upperWing = track(new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.55, 0.08), vestMat));
      upperWing.position.set(side * 0.92, 1.05, -0.32);
      upperWing.rotation.set(0.15, side * 0.3, side * -0.4);
      const lowerWing = track(new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.4, 0.08), blightMat));
      lowerWing.position.set(side * 0.74, 0.55, -0.34);
      lowerWing.rotation.set(0.1, side * 0.25, side * 0.25);
      body.add(upperWing, lowerWing);
    }

    head.position.set(0, 1.48, 0);
    const skull = track(new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), boneMat));
    skull.position.y = 0.14;
    const crownHalo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 8, 24), blightMat);
    crownHalo.position.set(0, 0.26, -0.14);
    head.add(skull, crownHalo);
    body.add(head);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.48, 1.02, 0);
    leftArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.82, 8), vestMat)).translateY(-0.36));
    const rightArm = new THREE.Group();
    rightArm.position.set(0.48, 1.02, 0);
    rightArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.82, 8), vestMat)).translateY(-0.36));
    const censerStaff = track(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.35, 8), boneMat));
    censerStaff.position.set(0, -0.25, 0.34);
    const censerOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), blightMat);
    censerOrb.position.set(0, 0.95, 0.34);
    rightArm.add(censerStaff, censerOrb);
    body.add(leftArm, rightArm);

    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 1.65;
    for (let i = 0; i < 6; i++) {
      const spore = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), blightMat);
      const ang = (i * Math.PI * 2) / 6;
      spore.position.set(Math.cos(ang) * 1.55, 0, Math.sin(ang) * 1.55);
      orbitGroup.add(spore);
    }
    root.add(orbitGroup);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, orbitGroup, hitMeshes },
      radius: 1.32,
    };
  }

  if (type === 'ashen_behemoth') {
    const basaltMat = new THREE.MeshStandardMaterial({
      color: 0x2c2220,
      map: textures.carvedStone,
      roughness: 0.7,
      metalness: 0.3,
    });
    const magmaMat = new THREE.MeshStandardMaterial({
      color: 0xff7029,
      emissive: 0xff3b10,
      emissiveIntensity: 1.7,
    });

    body.position.y = 1.25;
    const torso = track(new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.48, 0.96), basaltMat));
    torso.position.y = 0.68;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), magmaMat);
    core.position.set(0, 0.72, 0.35);
    body.add(torso, core);

    head.position.set(0, 1.52, 0.08);
    const skull = track(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.46, 0.5), basaltMat));
    skull.position.y = 0.22;
    const hornL = track(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.76, 8), magmaMat));
    hornL.position.set(-0.38, 0.42, 0.08);
    hornL.rotation.z = 0.65;
    hornL.rotation.x = 0.28;
    const hornR = hornL.clone();
    hornR.position.x = 0.38;
    hornR.rotation.z = -0.65;
    head.add(skull, hornL, hornR);
    body.add(head);

    const makeLeg = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, 0);
      g.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.24, 0.42), basaltMat)).translateY(-0.62));
      body.add(g);
      return g;
    };
    const leftLeg = makeLeg(-0.42);
    const rightLeg = makeLeg(0.42);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.92, 1.22, 0);
    leftArm.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, 0.32), basaltMat)).translateY(-0.56));
    const rightArm = new THREE.Group();
    rightArm.position.set(0.92, 1.22, 0);
    rightArm.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, 0.32), basaltMat)).translateY(-0.56));
    const maulHead = track(new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 1.15), magmaMat));
    maulHead.position.set(0, -1.12, 0.45);
    rightArm.add(maulHead);
    body.add(leftArm, rightArm);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 1.4,
    };
  }

  if (type === 'blight_archon') {
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x2d2444,
      map: textures.metalBrushed,
      roughness: 0.3,
      metalness: 0.8,
    });
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0xb17bff,
      emissive: 0x7e3df2,
      emissiveIntensity: 1.65,
    });

    body.position.y = 1.22;
    const torso = track(new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.85, 8), armorMat));
    torso.position.y = 0.55;
    const sigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), runeMat);
    sigil.position.set(0, 0.85, 0.42);
    body.add(torso, sigil);

    head.position.set(0, 1.58, 0);
    const mitre = track(new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.72, 6), armorMat));
    mitre.position.y = 0.34;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.14), runeMat);
    visor.position.set(0, 0.14, 0.22);
    head.add(mitre, visor);
    body.add(head);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.66, 1.12, 0);
    leftArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.9, 8), armorMat)).translateY(-0.42));
    const rightArm = new THREE.Group();
    rightArm.position.set(0.66, 1.12, 0);
    rightArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.9, 8), armorMat)).translateY(-0.42));
    const spear = track(new THREE.Mesh(new THREE.ConeGeometry(0.12, 2.1, 6), runeMat));
    spear.rotation.x = Math.PI / 2.2;
    spear.position.set(0, -0.6, 0.7);
    rightArm.add(spear);
    body.add(leftArm, rightArm);

    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 1.75;
    for (let r = 0; r < 2; r++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35 + r * 0.35, 0.04, 8, 28), runeMat);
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

  if (type === 'void_sovereign') {
    const abyssMat = new THREE.MeshStandardMaterial({
      color: 0x160f20,
      map: textures.metalBrushed,
      roughness: 0.28,
      metalness: 0.85,
    });
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: 0xff4668,
      emissive: 0xd91a46,
      emissiveIntensity: 1.8,
    });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd8a852, roughness: 0.25, metalness: 0.9 });

    body.position.y = 1.35;
    const torso = track(new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.48, 0.68), abyssMat));
    torso.position.y = 0.7;
    const singularity = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), crimsonMat);
    singularity.position.set(0, 0.82, 0.36);
    body.add(torso, singularity);

    head.position.set(0, 1.65, 0);
    const helm = track(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.48, 8), abyssMat));
    helm.position.y = 0.2;
    const crown = track(new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.56, 6), goldMat));
    crown.position.y = 0.55;
    const eyeBand = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.14), crimsonMat);
    eyeBand.position.set(0, 0.22, 0.26);
    head.add(helm, crown, eyeBand);
    body.add(head);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.32, 0, 0);
    leftLeg.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.32, 0.34), abyssMat)).translateY(-0.66));
    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.32, 0, 0);
    rightLeg.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.32, 0.34), abyssMat)).translateY(-0.66));
    body.add(leftLeg, rightLeg);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.74, 1.24, 0);
    leftArm.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.05, 0.22), abyssMat)).translateY(-0.48));
    const rightArm = new THREE.Group();
    rightArm.position.set(0.74, 1.24, 0);
    rightArm.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.05, 0.22), abyssMat)).translateY(-0.48));
    const voidBlade = track(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 2.55), crimsonMat));
    voidBlade.position.set(0, -0.95, 1.05);
    rightArm.add(voidBlade);
    body.add(leftArm, rightArm);

    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 1.95;
    const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.05, 8, 32), goldMat);
    ringOuter.rotation.x = Math.PI / 2.6;
    const ringInner = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.045, 8, 28), crimsonMat);
    ringInner.rotation.y = Math.PI / 3;
    orbitGroup.add(ringOuter, ringInner);
    root.add(orbitGroup);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, orbitGroup, hitMeshes },
      radius: 1.42,
    };
  }

  // ZONE 1 FINAL BOSS: ANCIENT ELDER TREANT (Древень Мора, internal key 'sahur')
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
  // Gnarled twisted oak trunk (strictly ascending Y LatheGeometry!)
  const trunkGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.76, 0.05),
      new THREE.Vector2(0.58, 0.45),
      new THREE.Vector2(0.50, 1.05),
      new THREE.Vector2(0.64, 1.72),
      new THREE.Vector2(0.56, 2.28),
      new THREE.Vector2(0.0, 2.42),
    ],
    12
  );
  const trunkMesh = track(new THREE.Mesh(trunkGeo, barkMat));
  trunkMesh.scale.set(1.06, 1.0, 0.94);
  body.add(trunkMesh);

  // Flared root buttresses & vertical bark ribs + glowing amber blight heart cavity
  for (let r = 0; r < 5; r++) {
    const ang = (r * Math.PI * 2) / 5 + 0.2;
    const ridge = track(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, 1.85, 6), darkBarkMat));
    ridge.position.set(Math.cos(ang) * 0.54, 0.92, Math.sin(ang) * 0.50);
    ridge.rotation.z = Math.cos(ang) * -0.14;
    ridge.rotation.x = Math.sin(ang) * 0.14;
    body.add(ridge);
  }
  const heartCavity = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), blightCoreMat);
  heartCavity.scale.set(0.95, 1.35, 0.55);
  heartCavity.position.set(0, 1.18, 0.44);
  body.add(heartCavity);

  // Carved bark visage with glowing amber eyes, jagged brow & mossy crown
  head.position.set(0, 1.92, 0.48);
  const browRidge = track(new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.28), darkBarkMat));
  browRidge.position.set(0, 0.16, 0.06);
  const treantEyeL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), blightCoreMat);
  treantEyeL.scale.set(1.3, 0.72, 0.65);
  treantEyeL.position.set(-0.19, 0.02, 0.11);
  const treantEyeR = treantEyeL.clone();
  treantEyeR.position.x = 0.19;
  const mouthHollow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.12), blightCoreMat);
  mouthHollow.position.set(0, -0.22, 0.06);
  head.add(browRidge, treantEyeL, treantEyeR, mouthHollow);
  body.add(head);

  // Antler canopy boughs & foliage clusters crowning the Elder Treant
  const crownBoughs: Array<{ x: number; y: number; z: number; rz: number; rx: number; h: number }> = [
    { x: -0.45, y: 2.38, z: -0.06, rz: 0.62, rx: -0.15, h: 1.15 },
    { x: 0.46, y: 2.42, z: 0.05, rz: -0.58, rx: 0.18, h: 1.22 },
    { x: -0.18, y: 2.52, z: -0.28, rz: 0.22, rx: -0.52, h: 0.98 },
    { x: 0.22, y: 2.55, z: -0.24, rz: -0.25, rx: -0.46, h: 1.04 },
  ];
  for (const cb of crownBoughs) {
    const bough = track(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, cb.h, 7), darkBarkMat));
    bough.position.set(cb.x, cb.y, cb.z);
    bough.rotation.set(cb.rx, 0, cb.rz);
    const leafCluster = track(new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), mossCanopyMat));
    leafCluster.scale.set(1.25, 0.78, 1.15);
    leafCluster.position.set(cb.x * 1.48, cb.y + cb.h * 0.46, cb.z * 1.4);
    body.add(bough, leafCluster);
  }

  // Four heavy articulated root legs planted on the forest floor
  const buildRootLeg = (lx: number, lz: number) => {
    const leg = new THREE.Group();
    leg.position.set(lx, 0.08, lz);
    const upper = track(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.14, 0.96, 8), darkBarkMat));
    upper.position.y = -0.48;
    const rootToe = track(new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.38, 6), barkMat));
    rootToe.position.set(0, -0.96, 0.08);
    leg.add(upper, rootToe);
    body.add(leg);
    return leg;
  };
  const leftLeg = buildRootLeg(-0.42, 0.18);
  const rightLeg = buildRootLeg(0.42, 0.18);
  const backLeftLeg = buildRootLeg(-0.36, -0.30);
  const backRightLeg = buildRootLeg(0.36, -0.30);

  // Gnarled branch claw arms + massive Elder Root-Club weapon
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.76, 1.56, 0.06);
  const lUpper = track(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 1.05, 8), barkMat));
  lUpper.position.y = -0.48;
  for (let cl = -1; cl <= 1; cl++) {
    const claw = track(new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.34, 5), darkBarkMat));
    claw.rotation.x = Math.PI;
    claw.position.set(cl * 0.09, -1.06, 0.06);
    leftArm.add(claw);
  }
  leftArm.add(lUpper);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.76, 1.56, 0.06);
  const rUpper = track(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 1.05, 8), barkMat));
  rUpper.position.y = -0.48;
  rightArm.add(rUpper);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.95, 0.12);
  const rootClub = track(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.11, 2.35, 9), darkBarkMat));
  rootClub.rotation.x = Math.PI / 2.2;
  rootClub.position.z = 1.0;
  const clubKnot = track(new THREE.Mesh(new THREE.DodecahedronGeometry(0.31, 0), barkMat));
  clubKnot.position.set(0, 0.25, 1.88);
  const clubCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), blightCoreMat);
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

  // Bipedal & floating animations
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
    rig.body.rotation.y += 0.32;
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
