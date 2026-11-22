import * as THREE from 'three';
import type { EnemyType } from '../core/types';
import type { ProceduralTexturePack } from './Materials';

export interface EnemyRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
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
  const shadowRadius =
    type === 'sahur' || type === 'plague_doctor'
      ? 1.35
      : type === 'mini_boss_1' || type === 'mini_boss_2'
      ? 1.25
      : type === 'plague_knight'
      ? 0.8
      : 0.5;
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(shadowRadius, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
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
    const furMat = new THREE.MeshStandardMaterial({ color: 0x4b423b, roughness: 0.9, metalness: 0.05 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff2233, emissive: 0xff1122, emissiveIntensity: 1.5 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x8b6260, roughness: 0.7 });

    body.position.y = 0.25;
    const torso = track(new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), furMat));
    torso.scale.set(0.85, 0.75, 1.45);
    body.add(torso);

    head.position.set(0, 0.04, 0.36);
    const snout = track(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 8), furMat));
    snout.rotation.x = Math.PI / 2;
    const earL = track(new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), tailMat));
    earL.position.set(-0.1, 0.1, -0.05);
    const earR = earL.clone();
    earR.position.x = 0.1;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eyeMat);
    eyeL.position.set(-0.06, 0.05, 0.05);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.06;
    head.add(snout, earL, earR, eyeL, eyeR);
    body.add(head);

    const makePaw = (x: number, z: number) => {
      const p = new THREE.Group();
      p.position.set(x, -0.05, z);
      const leg = track(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.22, 6), furMat));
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
    const tMesh = track(new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.58, 6), tailMat));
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
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c0, roughness: 0.65, metalness: 0.1 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x76808f, roughness: 0.4, metalness: 0.75 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x5effa8, emissive: 0x30d97d, emissiveIntensity: 1.4 });

    body.position.y = 0.68;
    const pelvis = track(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.14, 8), boneMat));
    const spine = track(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 6), boneMat));
    spine.position.y = 0.3;
    const ribcage = track(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.22), boneMat));
    ribcage.position.y = 0.38;
    body.add(pelvis, spine, ribcage);

    head.position.set(0, 0.68, 0);
    const skull = track(new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), boneMat));
    skull.position.y = 0.12;
    const jaw = track(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.15), boneMat));
    jaw.position.set(0, 0.01, 0.05);
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eyeMat);
    eL.position.set(-0.06, 0.14, 0.14);
    const eR = eL.clone();
    eR.position.x = 0.06;
    head.add(skull, jaw, eL, eR);
    body.add(head);

    const makeBoneLimb = (x: number, y: number, len: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      const m = track(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, len, 6), boneMat));
      m.position.y = -len / 2;
      g.add(m);
      body.add(g);
      return g;
    };
    const leftLeg = makeBoneLimb(-0.12, 0, 0.68);
    const rightLeg = makeBoneLimb(0.12, 0, 0.68);
    const leftArm = makeBoneLimb(-0.24, 0.52, 0.48);
    const rightArm = makeBoneLimb(0.24, 0.52, 0.48);

    const blade = track(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.65), steelMat));
    blade.position.set(0, -0.46, 0.28);
    rightArm.add(blade);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 0.52,
    };
  }

  if (type === 'fanatic') {
    const robeMat = new THREE.MeshStandardMaterial({ color: 0x451829, roughness: 0.85, metalness: 0.08 });
    const maskMat = new THREE.MeshStandardMaterial({ color: 0xcfc7bc, roughness: 0.5, metalness: 0.2 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xff4d6d, emissive: 0xff1f4b, emissiveIntensity: 1.5 });

    body.position.y = 0.62;
    const robe = track(new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.05, 10), robeMat));
    robe.position.y = 0.12;
    body.add(robe);

    head.position.set(0, 0.72, 0);
    const hood = track(new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.36, 8), robeMat));
    hood.position.y = 0.16;
    const mask = track(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.1), maskMat));
    mask.position.set(0, 0.12, 0.12);
    head.add(hood, mask);
    body.add(head);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.26, 0.5, 0);
    leftArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.42, 6), robeMat)).translateY(-0.2));
    const rightArm = new THREE.Group();
    rightArm.position.set(0.26, 0.5, 0);
    rightArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.42, 6), robeMat)).translateY(-0.2));
    const censer = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), glowMat);
    censer.position.set(0, -0.46, 0.14);
    rightArm.add(censer);
    body.add(leftArm, rightArm);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.12, -0.25, 0);
    leftLeg.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.14), robeMat)).translateY(-0.18));
    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.12, -0.25, 0);
    rightLeg.add(track(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.14), robeMat)).translateY(-0.18));
    body.add(leftLeg, rightLeg);

    return {
      group: root,
      rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, hitMeshes },
      radius: 0.55,
    };
  }

  if (type === 'plague_knight') {
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x3b483d,
      map: textures.metalBrushed,
      roughness: 0.35,
      metalness: 0.8,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x7be05b,
      emissive: 0x3d9927,
      emissiveIntensity: 0.65,
      roughness: 0.3,
      metalness: 0.6,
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
    // Physical frontal tower shield!
    const shieldMesh = track(new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.1, 0.12), armorMat));
    shieldMesh.position.set(0.15, -0.25, 0.35);
    leftArm.add(shieldMesh);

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
      new THREE.MeshBasicMaterial({ color: 0x62d945, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })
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
      color: isArchon ? 0x3b1f54 : 0x5c2020,
      map: textures.metalBrushed,
      roughness: 0.32,
      metalness: 0.72,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: isArchon ? 0xb76eff : 0xff5a2b,
      emissive: isArchon ? 0x9b30ff : 0xff3b1f,
      emissiveIntensity: 1.5,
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
    const coatMat = new THREE.MeshStandardMaterial({ color: 0x1b1c22, roughness: 0.78, metalness: 0.15 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.45, metalness: 0.1 });
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0x62ff9a, emissive: 0x2cd46b, emissiveIntensity: 1.6 });

    body.position.y = 1.05;
    const coat = track(new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.85, 10), coatMat));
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

  // FINAL ANOMALY BOSS: TUNG TUNG TUNG SAHUR
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xa66a3d,
    map: textures.woodGrain,
    roughness: 0.72,
    metalness: 0.08,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x6b3f20,
    map: textures.woodGrain,
    roughness: 0.8,
    metalness: 0.05,
  });
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.25 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.1 });

  body.position.y = 1.05;
  // Iconic tall wooden log body
  const logBody = track(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 2.35, 16), woodMat));
  logBody.position.y = 1.08;
  body.add(logBody);

  // Top wood rim / cap
  const topCap = track(new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.56, 0.14, 16), darkWoodMat));
  topCap.position.y = 2.26;
  body.add(topCap);

  // Expressive face on upper log
  head.position.set(0, 1.65, 0.52);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), scleraMat);
  eyeL.position.set(-0.2, 0.08, 0);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.2;
  const pupL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), pupilMat);
  pupL.position.set(-0.2, 0.08, 0.1);
  const pupR = pupL.clone();
  pupR.position.x = 0.2;
  const nose = track(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.26, 8), darkWoodMat));
  nose.rotation.x = Math.PI / 2.3;
  nose.position.set(0, -0.04, 0.1);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.06), pupilMat);
  mouth.position.set(0, -0.22, 0.04);
  head.add(eyeL, eyeR, pupL, pupR, nose, mouth);
  body.add(head);

  // Wooden legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.26, 0, 0);
  leftLeg.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 1.02, 10), darkWoodMat)).translateY(-0.5));
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.26, 0, 0);
  rightLeg.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 1.02, 10), darkWoodMat)).translateY(-0.5));
  body.add(leftLeg, rightLeg);

  // Wooden arms + GIANT WOODEN BAT
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.66, 1.35, 0);
  leftArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.92, 8), darkWoodMat)).translateY(-0.42));

  const rightArm = new THREE.Group();
  rightArm.position.set(0.66, 1.35, 0);
  rightArm.add(track(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.92, 8), darkWoodMat)).translateY(-0.42));

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.82, 0.12);
  const bat = track(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.09, 2.35, 10), woodMat));
  bat.rotation.x = Math.PI / 2.2;
  bat.position.z = 1.0;
  weaponPivot.add(bat);
  rightArm.add(weaponPivot);
  body.add(leftArm, rightArm);

  return {
    group: root,
    rig: { root, body, head, leftArm, rightArm, leftLeg, rightLeg, weaponPivot, hitMeshes },
    radius: 1.28,
  };
}

export function animateEnemyRig(
  rig: EnemyRig,
  type: EnemyType,
  time: number,
  speed: number,
  actionState: 'chase' | 'windup' | 'strike' | 'spin' | 'point' = 'chase'
): void {
  const spdFactor = Math.min(1.5, speed / 3.2);
  const cycle = time * (type === 'rat' ? 18 : type === 'sahur' ? 11 : 9) * Math.max(0.5, spdFactor);
  const swing = Math.sin(cycle) * 0.65;

  if (type === 'rat') {
    if (rig.leftLeg) rig.leftLeg.rotation.x = swing;
    if (rig.rightLeg) rig.rightLeg.rotation.x = -swing;
    if (rig.backLeftLeg) rig.backLeftLeg.rotation.x = -swing;
    if (rig.backRightLeg) rig.backRightLeg.rotation.x = swing;
    if (rig.tail) rig.tail.rotation.y = Math.sin(time * 14) * 0.55;
    rig.body.position.y = 0.25 + Math.abs(Math.sin(cycle)) * 0.06;
    rig.head.rotation.y = Math.sin(time * 9) * 0.15;
    return;
  }

  // Bipedal walk cycle
  if (rig.leftLeg) rig.leftLeg.rotation.x = swing;
  if (rig.rightLeg) rig.rightLeg.rotation.x = -swing;

  if (rig.leftArm) {
    rig.leftArm.rotation.x =
      type === 'plague_knight' ? -0.45 : -swing * 0.65;
  }

  if (rig.rightArm) {
    if (actionState === 'windup') {
      rig.rightArm.rotation.x = -2.4;
    } else if (actionState === 'strike') {
      rig.rightArm.rotation.x = 0.85;
    } else if (actionState === 'point') {
      rig.rightArm.rotation.x = -Math.PI / 2;
    } else {
      rig.rightArm.rotation.x = swing * 0.65 - (type === 'plague_doctor' ? 0.3 : 0.1);
    }
  }

  // Body bob & spin
  const baseBodyY =
    type === 'skeleton'
      ? 0.68
      : type === 'fanatic'
      ? 0.62
      : type === 'plague_knight'
      ? 0.82
      : type === 'mini_boss_1' || type === 'mini_boss_2'
      ? 1.25
      : 1.05;

  if (type === 'mini_boss_2') {
    // Levitating Archon bob
    rig.body.position.y = baseBodyY + Math.sin(time * 3.5) * 0.22;
  } else {
    rig.body.position.y = baseBodyY + Math.abs(Math.sin(cycle)) * 0.08;
  }

  if (actionState === 'spin') {
    rig.body.rotation.y += 0.28;
  } else {
    rig.body.rotation.y = 0;
  }

  if (rig.orbitGroup) {
    rig.orbitGroup.rotation.y = time * 2.4;
  }
  if (rig.auraRing) {
    rig.auraRing.rotation.z = time * 1.4;
  }
}
