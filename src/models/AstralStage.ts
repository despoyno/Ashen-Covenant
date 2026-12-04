import * as THREE from 'three';
import type { HeroId } from '../core/types';
import type { ProceduralTexturePack } from './Materials';

export interface AstralStage {
  root: THREE.Group;
  waterMesh: THREE.Mesh;
  waterMat: THREE.ShaderMaterial;
  sigilGroup: THREE.Group;
  sigilOuterMesh: THREE.Mesh;
  sigilInnerMesh: THREE.Mesh;
  fogLayers: THREE.Mesh[];
  fogMats: THREE.ShaderMaterial[];
  skyBackdrop: THREE.Mesh;
  skyMat: THREE.ShaderMaterial;
  zoneVistaMesh: THREE.Mesh;
  zoneVistaMat: THREE.ShaderMaterial;
  astrolabeGroup: THREE.Group;
  astrolabeRings: THREE.Mesh[];
  meteors: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    timer: number;
    cooldown: number;
    startX: number;
    startY: number;
    vx: number;
    vy: number;
  }>;
  accentColor: THREE.Color;
  rippleTime: number;
  rippleOrigin: THREE.Vector2;
}

const WATER_VERTEX_SHADER = /* glsl */ `
  varying vec2 vWorldXZ;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldXZ = worldPos.xz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uAccentColor;
  uniform vec2 uHero0;
  uniform vec2 uHero1;
  uniform vec2 uHero2;
  uniform vec2 uActiveHero;
  uniform vec2 uRippleOrigin;
  uniform float uRippleAge;
  uniform float uDetailLevel;

  varying vec2 vWorldXZ;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    float n = hash21(p);
    return vec2(n, hash21(p + n + 17.3));
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec2(11.3, 5.7);
      a *= 0.5;
    }
    return v;
  }

  // Smooth circular pinpoint glints on water (zero square/rectangular cells)
  float waterSparkle(vec2 uv, float t) {
    vec2 i = floor(uv);
    vec2 f = fract(uv);
    float h = hash21(i);
    if (h < 0.90) return 0.0;
    vec2 jitter = 0.25 + 0.50 * hash22(i);
    float d = length(f - jitter);
    float dotMask = smoothstep(0.085, 0.018, d);
    float tw = 0.4 + 0.6 * sin(t * 2.8 + h * 42.0);
    return dotMask * tw * tw;
  }

  float footRing(vec2 p, vec2 center, float t) {
    float d = length(p - center);
    float ring1 = sin(d * 13.0 - t * 2.6) * exp(-d * 1.15);
    float ring2 = sin(d * 20.0 - t * 3.4 + 1.2) * exp(-d * 1.75);
    return (ring1 * 0.6 + ring2 * 0.4) * smoothstep(2.9, 0.08, d);
  }

  float waveHeight(vec2 p, float t) {
    float h = sin(p.x * 1.35 + t * 0.95) * cos(p.y * 1.15 - t * 0.78) * 0.28;
    h += sin((p.x + p.y) * 2.1 - t * 1.25) * 0.14;
    h += fbm(p * 0.62 + vec2(t * 0.16, -t * 0.11)) * 0.58;
    return h;
  }

  void main() {
    vec2 p = vWorldXZ;
    float dist = length(p);

    // Finite-difference surface normal for fluid shader wave highlights
    float eps = 0.08;
    float h0 = waveHeight(p, uTime);
    float hx = waveHeight(p + vec2(eps, 0.0), uTime);
    float hz = waveHeight(p + vec2(0.0, eps), uTime);
    vec2 grad = vec2(hx - h0, hz - h0) / eps;
    vec3 nrm = normalize(vec3(-grad.x * 0.28, 1.0, -grad.y * 0.28));

    float rippleSum = footRing(p, uHero0, uTime) * 0.45
                    + footRing(p, uHero1, uTime + 1.1) * 0.45
                    + footRing(p, uHero2, uTime + 2.2) * 0.45
                    + footRing(p, uActiveHero, uTime * 1.12) * 0.85;

    if (uRippleAge >= 0.0 && uRippleAge < 2.2) {
      float rd = length(p - uRippleOrigin);
      float front = uRippleAge * 3.4;
      float band = exp(-pow((rd - front) * 3.2, 2.0)) * (1.0 - uRippleAge / 2.2);
      rippleSum += sin((rd - front) * 16.0) * band * 1.3;
    }

    vec2 reflUv = p * 0.22 + grad * 0.18 + vec2(rippleSum * 0.04, 0.0);
    float cloudRefl = fbm(reflUv + vec2(uTime * 0.045, -uTime * 0.02));
    float causticBand = smoothstep(0.42, 0.82, fbm(p * 0.48 - vec2(uTime * 0.12, uTime * 0.08)));

    // Deep obsidian mirror water + soft horizon sky/accent reflection
    vec3 baseWater = vec3(0.014, 0.018, 0.030);
    vec3 skyTint = mix(vec3(0.045, 0.062, 0.125), uAccentColor * 0.44, 0.36);
    float fresnel = smoothstep(1.6, 22.0, dist);
    vec3 col = mix(baseWater, skyTint, fresnel * 0.52 + cloudRefl * 0.22);

    // Directional sky sheen & smooth circular reflected stars
    float specWave = pow(max(0.0, dot(nrm, normalize(vec3(0.28, 0.88, -0.38)))), 14.0);
    float shimmer = max(0.0, rippleSum) * 0.38 + specWave * 0.24 + causticBand * 0.10 * fresnel;
    col += mix(vec3(0.76, 0.86, 1.0), uAccentColor, 0.50) * shimmer * uDetailLevel;

    float sparkles = waterSparkle(p * 1.7 + grad * 0.45, uTime) * 0.55
                   + waterSparkle(p * 3.1 - vec2(uTime * 0.05, 0.0), uTime + 1.9) * 0.35;
    col += mix(vec3(0.92, 0.94, 1.0), uAccentColor, 0.25) * sparkles * (1.0 - smoothstep(12.0, 32.0, dist)) * uDetailLevel;

    // Chromatic underglow beneath active hero
    float activeDist = length(p - uActiveHero);
    float heroPool = exp(-activeDist * activeDist * 0.34);
    col += uAccentColor * heroPool * 0.36;

    float edgeFade = smoothstep(38.0, 14.0, dist);
    gl_FragColor = vec4(col, 0.90 * edgeFade + 0.10);
  }
`;

// Seamless 360-degree cylindrical fog shader: samples noise using periodic circle coords (cos/sin) so zero vertical tear!
const FOG_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;
  void main() {
    vUv = uv;
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FOG_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying vec3 vLocalPos;

  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(
        mix(hash3(i + vec3(0, 0, 0)), hash3(i + vec3(1, 0, 0)), f.x),
        mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x),
        f.y
      ),
      mix(
        mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x),
        mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x),
        f.y
      ),
      f.z
    );
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3(p);
      p = p * 2.02 + vec3(1.7, 3.1, 5.3);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float angle = atan(vLocalPos.z, vLocalPos.x) - uTime * uSpeed;
    vec3 samplePos = vec3(cos(angle) * 2.4, vUv.y * 2.8, sin(angle) * 2.4);
    float n = fbm3(samplePos);
    float n2 = fbm3(samplePos * 1.7 + vec3(uTime * uSpeed * 0.35, 0.4, -uTime * uSpeed * 0.25));
    float density = smoothstep(0.32, 0.78, n * 0.65 + n2 * 0.35);

    // Smooth vertical mist fade only (horizontal wraps continuously across 360 degrees with zero borders)
    float maskY = smoothstep(0.0, 0.26, vUv.y) * smoothstep(1.0, 0.32, vUv.y);
    float alpha = density * maskY * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

// Seamless 360-degree celestial sky dome: pure normalized 3D direction vectors (zero UV seam anywhere!)
const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uAccentColor;
  varying vec3 vDir;

  float hash31(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(
        mix(hash31(i + vec3(0, 0, 0)), hash31(i + vec3(1, 0, 0)), f.x),
        mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x),
        f.y
      ),
      mix(
        mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x),
        mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x),
        f.y
      ),
      f.z
    );
  }

  float starLayer(vec3 dir, float scale, float threshold) {
    vec3 p = dir * scale;
    vec3 i = floor(p);
    vec3 f = fract(p);
    float h = hash31(i);
    if (h < threshold) return 0.0;
    vec3 jitter = vec3(
      hash31(i + vec3(1.0, 2.0, 3.0)),
      hash31(i + vec3(4.0, 5.0, 6.0)),
      hash31(i + vec3(7.0, 8.0, 9.0))
    );
    vec3 center = 0.25 + 0.50 * jitter;
    float d = length(f - center);
    float tw = 0.55 + 0.45 * sin(uTime * 2.1 + h * 75.0);
    return smoothstep(0.14, 0.02, d) * tw;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float elev = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

    vec3 topCol = vec3(0.012, 0.015, 0.032);
    vec3 midCol = mix(vec3(0.032, 0.040, 0.082), uAccentColor * 0.22, 0.34);
    vec3 horCol = mix(vec3(0.056, 0.066, 0.118), uAccentColor * 0.30, 0.38);

    vec3 col = mix(horCol, midCol, smoothstep(0.46, 0.68, elev));
    col = mix(col, topCol, smoothstep(0.66, 0.94, elev));

    // Seamless diagonal galactic nebula dust band via 3D coordinates
    float bandAxis = dot(dir, normalize(vec3(0.55, 0.72, -0.42)));
    float nebulaMask = exp(-bandAxis * bandAxis * 7.5) * smoothstep(0.38, 0.60, elev);
    float dust = noise3(dir * 5.2 + vec3(uTime * 0.012, 0.0, -uTime * 0.008));
    col += mix(vec3(0.14, 0.18, 0.34), uAccentColor * 0.48, 0.42) * nebulaMask * dust * 0.48;

    // Tiny crisp round stars (multi-scale, completely seamless across 360 degrees)
    float s1 = starLayer(dir, 58.0, 0.955);
    float s2 = starLayer(dir + vec3(0.31, 0.17, 0.47), 92.0, 0.968);
    float skyFade = smoothstep(0.44, 0.56, elev);
    col += vec3(0.95, 0.94, 1.0) * (s1 * 0.9 + s2 * 0.65) * skyFade;

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Distant Curved Location Vista Backdrop (shown ONLY in party_setup behind ruins & mist)
const ZONE_VISTA_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ZONE_VISTA_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uHasTex;
  uniform vec3 uFogColor;
  uniform float uTime;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    if (uHasTex < 0.5) discard;
    vec3 texCol = texture2D(uTex, vUv).rgb;
    // Veiled deep in distance fog so location reads organically behind mist & arches
    float fogNoise = noise(vUv * vec2(5.5, 3.0) + vec2(uTime * 0.05, 0.0));
    float lowFogMask = smoothstep(0.0, 0.42, vUv.y);
    float edgeMask = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x)
                   * smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.72, vUv.y);

    float mistFactor = clamp(0.46 + (1.0 - lowFogMask) * 0.44 + (fogNoise - 0.5) * 0.16, 0.35, 0.94);
    vec3 blended = mix(texCol * 0.85, uFogColor, mistFactor);
    float alpha = edgeMask * (0.48 + lowFogMask * 0.24);
    gl_FragColor = vec4(blended, alpha);
  }
`;

export function getHeroThemeHex(heroId: HeroId): number {
  if (heroId === 'saint') return 0xf4c44e;
  if (heroId === 'astrologer') return 0x4ba3ff;
  return 0xe83b4c;
}

export function buildAstralStage(textures: ProceduralTexturePack): AstralStage {
  const root = new THREE.Group();
  const accentColor = new THREE.Color(0xe83b4c);

  // Layer 1: Pure GLSL Mirror Water Floor (zero square cells)
  const waterMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAccentColor: { value: accentColor.clone() },
      uHero0: { value: new THREE.Vector2(-2.05, -0.35) },
      uHero1: { value: new THREE.Vector2(0, 0) },
      uHero2: { value: new THREE.Vector2(2.05, -0.35) },
      uActiveHero: { value: new THREE.Vector2(0, 0) },
      uRippleOrigin: { value: new THREE.Vector2(0, 0) },
      uRippleAge: { value: 10.0 },
      uDetailLevel: { value: 1.0 },
    },
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(88, 88, 1, 1), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = 0.002;
  root.add(waterMesh);

  // Active Hero Floor Magic Circle Sigil
  const sigilGroup = new THREE.Group();
  sigilGroup.position.set(0, 0.015, 0);
  const sigilOuterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.2),
    new THREE.MeshBasicMaterial({
      map: textures.saintUltCircle,
      color: accentColor,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  sigilOuterMesh.rotation.x = -Math.PI / 2;

  const sigilInnerMesh = new THREE.Mesh(
    new THREE.RingGeometry(1.18, 1.24, 64),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  sigilInnerMesh.rotation.x = -Math.PI / 2;
  sigilInnerMesh.position.y = 0.003;
  sigilGroup.add(sigilOuterMesh, sigilInnerMesh);
  root.add(sigilGroup);

  // Layer 3a: Seamless 360-degree Celestial Sky Dome (replaces flat plane -> zero vertical edge/seam!)
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAccentColor: { value: accentColor.clone() },
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyBackdrop = new THREE.Mesh(new THREE.SphereGeometry(52, 48, 28), skyMat);
  root.add(skyBackdrop);

  // Distant Fog-Veiled Zone Vista Arc (ONLY visible in party_setup!)
  const zoneVistaMat = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: null },
      uHasTex: { value: 0.0 },
      uFogColor: { value: new THREE.Color(0x161b2a) },
      uTime: { value: 0.0 },
    },
    vertexShader: ZONE_VISTA_VERTEX_SHADER,
    fragmentShader: ZONE_VISTA_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // Arc spanning the rear horizon behind ruins & astrolabe (-Z side, facing +Z toward camera)
  const zoneVistaGeo = new THREE.CylinderGeometry(28, 28, 17, 48, 1, true, Math.PI * 0.64, Math.PI * 0.72);
  const zoneVistaMesh = new THREE.Mesh(zoneVistaGeo, zoneVistaMat);
  zoneVistaMesh.position.set(0, 6.2, 0);
  zoneVistaMesh.visible = false;
  root.add(zoneVistaMesh);

  // Layer 3b: Ruined Stone Arch Silhouette (left-back) & Floating Astrolabe Rings (right-back)
  const ruinMat = new THREE.MeshStandardMaterial({
    color: 0x11131b,
    roughness: 0.92,
    metalness: 0.08,
  });
  const ruinsGroup = new THREE.Group();
  ruinsGroup.position.set(-6.8, 0, -11.5);
  ruinsGroup.rotation.y = 0.28;

  const colGeo = new THREE.BoxGeometry(0.95, 5.2, 0.95);
  const leftPillar = new THREE.Mesh(colGeo, ruinMat);
  leftPillar.position.set(-1.35, 2.6, 0);
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.6, 0.95), ruinMat);
  rightPillar.position.set(1.35, 2.3, 0);
  const archSpan = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.42, 8, 22, Math.PI), ruinMat);
  archSpan.position.set(0, 4.85, 0);

  const farArch = new THREE.Group();
  farArch.position.set(3.2, -0.2, -3.5);
  farArch.scale.setScalar(0.62);
  const fp1 = new THREE.Mesh(colGeo, ruinMat);
  fp1.position.set(-1.1, 2.4, 0);
  const fp2 = new THREE.Mesh(colGeo, ruinMat);
  fp2.position.set(1.1, 2.4, 0);
  const fa = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.34, 8, 18, Math.PI), ruinMat);
  fa.position.set(0, 4.6, 0);
  farArch.add(fp1, fp2, fa);
  ruinsGroup.add(leftPillar, rightPillar, archSpan, farArch);
  root.add(ruinsGroup);

  const astrolabeGroup = new THREE.Group();
  astrolabeGroup.position.set(6.8, 3.8, -12.5);
  const astroDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e2a,
    roughness: 0.55,
    metalness: 0.65,
  });
  const astroCore = new THREE.Mesh(new THREE.SphereGeometry(0.68, 20, 16), ruinMat);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.085, 10, 48), astroDarkMat);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.065, 10, 44), astroDarkMat);
  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.048, 8, 36), astroDarkMat);
  ring1.rotation.set(0.45, 0.2, 0.3);
  ring2.rotation.set(-0.6, 0.8, 0.1);
  ring3.rotation.set(0.9, -0.35, 0.5);
  astrolabeGroup.add(astroCore, ring1, ring2, ring3);
  root.add(astrolabeGroup);

  // Layer 2: Seamless 360-degree Cylindrical Mist Rings (NO flat plane edges/vertical tears when orbiting!)
  const fogLayers: THREE.Mesh[] = [];
  const fogMats: THREE.ShaderMaterial[] = [];
  const fogConfigs = [
    { y: 2.1, r: 21.0, h: 6.2, speed: 0.065, opacity: 0.44 },
    { y: 1.05, r: 12.5, h: 3.6, speed: 0.095, opacity: 0.32 },
    { y: 0.55, r: 7.2, h: 2.1, speed: 0.125, opacity: 0.22 },
  ];
  for (const cfg of fogConfigs) {
    const fMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: cfg.speed },
        uOpacity: { value: cfg.opacity },
        uColor: { value: new THREE.Color(0x28344c) },
      },
      vertexShader: FOG_VERTEX_SHADER,
      fragmentShader: FOG_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
    });
    const fMesh = new THREE.Mesh(new THREE.CylinderGeometry(cfg.r, cfg.r, cfg.h, 64, 1, true), fMat);
    fMesh.position.set(0, cfg.y, 0);
    root.add(fMesh);
    fogLayers.push(fMesh);
    fogMats.push(fMat);
  }

  // Layer 3c: Thin Sky Shooting Stars (high far backdrop so never reads as floor/foreground cards)
  const meteors: AstralStage['meteors'] = [];
  for (let i = 0; i < 3; i++) {
    const mMat = new THREE.MeshBasicMaterial({
      color: 0xffeacc,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mGeo = new THREE.CylinderGeometry(0.008, 0.024, 2.2, 6);
    mGeo.rotateZ(Math.PI / 2 - 0.55);
    const mMesh = new THREE.Mesh(mGeo, mMat);
    mMesh.visible = false;
    root.add(mMesh);
    meteors.push({
      mesh: mMesh,
      mat: mMat,
      timer: 0,
      cooldown: 1.5 + i * 3.1,
      startX: -8 + i * 6.5,
      startY: 11.5 + (i % 2) * 2.5,
      vx: 13.5,
      vy: -8.2,
    });
  }

  return {
    root,
    waterMesh,
    waterMat,
    sigilGroup,
    sigilOuterMesh,
    sigilInnerMesh,
    fogLayers,
    fogMats,
    skyBackdrop,
    skyMat,
    zoneVistaMesh,
    zoneVistaMat,
    astrolabeGroup,
    astrolabeRings: [ring1, ring2, ring3],
    meteors,
    accentColor,
    rippleTime: 10.0,
    rippleOrigin: new THREE.Vector2(0, 0),
  };
}

export function setAstralStageTheme(stage: AstralStage, heroId: HeroId): void {
  const hex = getHeroThemeHex(heroId);
  stage.accentColor.setHex(hex);
  stage.waterMat.uniforms.uAccentColor.value.setHex(hex);
  stage.skyMat.uniforms.uAccentColor.value.setHex(hex);
  (stage.sigilOuterMesh.material as THREE.MeshBasicMaterial).color.setHex(hex);
  (stage.sigilInnerMesh.material as THREE.MeshBasicMaterial).color.setHex(hex);
  const fogTint = new THREE.Color(0x1f283c).lerp(stage.accentColor, 0.24);
  for (const fm of stage.fogMats) {
    fm.uniforms.uColor.value.copy(fogTint);
  }
  stage.zoneVistaMat.uniforms.uFogColor.value.copy(fogTint);
}

export function setAstralZoneVista(stage: AstralStage, tex: THREE.Texture | null): void {
  stage.zoneVistaMat.uniforms.uTex.value = tex;
  stage.zoneVistaMat.uniforms.uHasTex.value = tex ? 1.0 : 0.0;
  stage.zoneVistaMesh.visible = Boolean(tex);
}

export function triggerAstralRipple(stage: AstralStage, x: number, z: number): void {
  stage.rippleOrigin.set(x, z);
  stage.rippleTime = 0;
}

export function animateAstralStage(
  stage: AstralStage,
  time: number,
  dt: number,
  activeX: number,
  activeZ: number,
  waterShadersEnabled = true
): void {
  if (!stage.root.visible) return;
  if (stage.rippleTime < 5.0) {
    stage.rippleTime += dt;
  }

  stage.waterMat.uniforms.uTime.value = time;
  stage.waterMat.uniforms.uActiveHero.value.set(activeX, activeZ);
  stage.waterMat.uniforms.uRippleOrigin.value.copy(stage.rippleOrigin);
  stage.waterMat.uniforms.uRippleAge.value = stage.rippleTime;
  stage.waterMat.uniforms.uDetailLevel.value = waterShadersEnabled ? 1.0 : 0.25;

  stage.skyMat.uniforms.uTime.value = time;
  stage.zoneVistaMat.uniforms.uTime.value = time;

  stage.sigilGroup.position.x = THREE.MathUtils.damp(stage.sigilGroup.position.x, activeX, 10, dt);
  stage.sigilGroup.position.z = THREE.MathUtils.damp(stage.sigilGroup.position.z, activeZ, 10, dt);
  stage.sigilOuterMesh.rotation.z = time * 0.24;
  stage.sigilInnerMesh.rotation.z = -time * 0.42;
  const sigilPulse = 0.65 + Math.sin(time * 2.1) * 0.12;
  (stage.sigilOuterMesh.material as THREE.MeshBasicMaterial).opacity = sigilPulse;

  for (const fm of stage.fogMats) {
    fm.uniforms.uTime.value = time;
  }

  if (stage.astrolabeRings[0]) stage.astrolabeRings[0].rotation.z += dt * 0.14;
  if (stage.astrolabeRings[1]) stage.astrolabeRings[1].rotation.y -= dt * 0.19;
  if (stage.astrolabeRings[2]) stage.astrolabeRings[2].rotation.x += dt * 0.24;

  for (const m of stage.meteors) {
    if (m.cooldown > 0) {
      m.cooldown -= dt;
      m.mesh.visible = false;
      continue;
    }
    m.mesh.visible = true;
    m.timer += dt;
    const progress = m.timer / 0.85;
    if (progress >= 1) {
      m.mesh.visible = false;
      m.timer = 0;
      m.cooldown = 3.5 + Math.random() * 5.0;
      m.startX = -14 + Math.random() * 18;
      m.startY = 10.2 + Math.random() * 5.0;
    } else {
      m.mesh.position.set(m.startX + m.vx * m.timer, m.startY + m.vy * m.timer, -32.0);
      m.mat.opacity = Math.sin(progress * Math.PI) * 0.72;
    }
  }
}

export function disposeAstralStage(stage: AstralStage): void {
  stage.root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    mesh.geometry?.dispose?.();
    if (Array.isArray(mesh.material)) {
      for (const m of mesh.material) m?.dispose?.();
    } else {
      mesh.material?.dispose?.();
    }
  });
}
