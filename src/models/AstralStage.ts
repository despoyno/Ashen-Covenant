import * as THREE from 'three';
import type { HeroId } from '../core/types';
import type { ProceduralTexturePack } from './Materials';

export interface AstralStage {
  root: THREE.Group;
  waterMesh: THREE.Mesh;
  waterMat: THREE.ShaderMaterial;
  reflectionRT: THREE.WebGLRenderTarget;
  reflectionCamera: THREE.PerspectiveCamera;
  textureMatrix: THREE.Matrix4;
  sigilGroup: THREE.Group;
  sigilOuterMesh: THREE.Mesh;
  sigilInnerMesh: THREE.Mesh;
  groundMistMesh: THREE.Mesh;
  groundMistMat: THREE.ShaderMaterial;
  fogLayers: THREE.Mesh[];
  fogMats: THREE.ShaderMaterial[];
  skyBackdrop: THREE.Mesh;
  skyMat: THREE.ShaderMaterial;
  zoneVistaMesh: THREE.Mesh;
  zoneVistaMat: THREE.ShaderMaterial;
  ruinsGroup: THREE.Group;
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
  partyVistaActive: boolean;
}

// Reusable reflection math helpers (zero GC in render loop)
const _reflectorPlane = new THREE.Plane();
const _normal = new THREE.Vector3();
const _reflectorWorldPosition = new THREE.Vector3();
const _cameraWorldPosition = new THREE.Vector3();
const _rotationMatrix = new THREE.Matrix4();
const _lookAtPosition = new THREE.Vector3(0, 0, -1);
const _clipPlane = new THREE.Vector4();
const _view = new THREE.Vector3();
const _target = new THREE.Vector3();
const _q = new THREE.Vector4();

const WATER_VERTEX_SHADER = /* glsl */ `
  uniform mat4 uTextureMatrix;
  varying vec2 vWorldXZ;
  varying vec2 vUv;
  varying vec4 vReflCoord;
  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldXZ = worldPos.xz;
    vReflCoord = uTextureMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uAccentColor;
  uniform vec3 uHorizonFogColor;
  uniform vec2 uHero0;
  uniform vec2 uHero1;
  uniform vec2 uHero2;
  uniform vec2 uActiveHero;
  uniform vec2 uRippleOrigin;
  uniform float uRippleAge;
  uniform float uDetailLevel;
  uniform sampler2D uReflectionTex;
  uniform float uHasReflection;
  uniform float uPartyVistaActive;

  varying vec2 vWorldXZ;
  varying vec2 vUv;
  varying vec4 vReflCoord;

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
    // Broad swells + horizontal water wavelets for authentic dark fantasy mirror ripples
    float h = sin(p.x * 1.15 + t * 0.85) * cos(p.y * 1.45 - t * 0.72) * 0.24;
    h += sin(p.y * 4.4 + p.x * 0.55 - t * 1.35) * 0.11;
    h += fbm(vec2(p.x * 0.52, p.y * 1.15) + vec2(t * 0.14, -t * 0.09)) * 0.48;
    return h;
  }

  void main() {
    vec2 p = vWorldXZ;
    float dist = length(p);

    // Finite-difference surface normal for fluid shader wave highlights & reflection distortion
    float eps = 0.08;
    float h0 = waveHeight(p, uTime);
    float hx = waveHeight(p + vec2(eps, 0.0), uTime);
    float hz = waveHeight(p + vec2(0.0, eps), uTime);
    vec2 grad = vec2(hx - h0, hz - h0) / eps;
    vec3 nrm = normalize(vec3(-grad.x * 0.26, 1.0, -grad.y * 0.26));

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

    // Deep obsidian mirror water + soft horizon sky reflection
    vec3 baseWater = mix(vec3(0.012, 0.016, 0.028), vec3(0.009, 0.012, 0.022), uPartyVistaActive);
    vec3 skyTint = mix(
      mix(vec3(0.045, 0.062, 0.125), uAccentColor * 0.42, 0.34),
      uHorizonFogColor * 0.82,
      uPartyVistaActive
    );
    float fresnel = smoothstep(1.2, 24.0, dist);
    vec3 col = mix(baseWater, skyTint, fresnel * 0.44 + cloudRefl * 0.16);

    // Real-time Planar Water Reflection (heroes + distant arches/astrolabe/nebula/mist)
    if (uHasReflection > 0.5 && vReflCoord.w > 0.001) {
      vec2 projUv = vReflCoord.xy / vReflCoord.w;
      vec2 distort = vec2(
        grad.x * 0.013 + rippleSum * 0.008,
        grad.y * 0.028 + rippleSum * 0.012
      );
      vec2 sampleUv = clamp(projUv + distort, vec2(0.002), vec2(0.998));
      vec3 reflCol = texture2D(uReflectionTex, sampleUv).rgb;
      float reflStrength = mix(0.36, 0.72, fresnel) * mix(0.85, 1.12, uPartyVistaActive);
      // Horizontal ripple streak modulation so reflected silhouettes shimmer across water waves
      float streak = 0.82 + 0.18 * sin(p.y * 5.6 + grad.y * 3.0 - uTime * 1.1);
      col = mix(col, reflCol * streak, clamp(reflStrength, 0.0, 0.88));
    }

    // Directional sky sheen & smooth circular reflected stars
    float specWave = pow(max(0.0, dot(nrm, normalize(vec3(0.28, 0.88, -0.38)))), 14.0);
    float shimmer = max(0.0, rippleSum) * 0.34 + specWave * 0.20 + causticBand * 0.08 * fresnel;
    vec3 shimmerTint = mix(mix(vec3(0.76, 0.86, 1.0), uAccentColor, 0.48), vec3(0.74, 0.80, 0.94), uPartyVistaActive * 0.65);
    col += shimmerTint * shimmer * uDetailLevel;

    float sparkles = waterSparkle(p * 1.7 + grad * 0.45, uTime) * 0.50
                   + waterSparkle(p * 3.1 - vec2(uTime * 0.05, 0.0), uTime + 1.9) * 0.32;
    vec3 sparkleCol = mix(mix(vec3(0.92, 0.94, 1.0), uAccentColor, 0.25), vec3(0.98, 0.87, 0.64), uPartyVistaActive * 0.72);
    col += sparkleCol * sparkles * (1.0 - smoothstep(14.0, 34.0, dist)) * uDetailLevel;

    // Chromatic underglow beneath active hero
    float activeDist = length(p - uActiveHero);
    float heroPool = exp(-activeDist * activeDist * 0.36);
    col += uAccentColor * heroPool * mix(0.36, 0.28, uPartyVistaActive);

    // Blend far horizon smoothly into horizon mist so water meets vista with zero hard seam
    float horizonMistBlend = smoothstep(22.0, 42.0, dist);
    col = mix(col, uHorizonFogColor * 0.72, horizonMistBlend * 0.78);

    float edgeFade = smoothstep(43.5, 34.0, dist);
    gl_FragColor = vec4(col, 0.96 * edgeFade + 0.04);
  }
`;

// Low-lying swirling horizon mist right over the water surface
const GROUND_MIST_VERTEX_SHADER = /* glsl */ `
  varying vec2 vWorldXZ;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldXZ = worldPos.xz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const GROUND_MIST_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vWorldXZ;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.02 + vec2(7.3, 4.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float r = length(vWorldXZ);
    float innerFade = smoothstep(5.5, 13.5, r);
    float outerFade = smoothstep(37.5, 25.0, r);
    vec2 uv1 = vWorldXZ * vec2(0.11, 0.16) + vec2(uTime * 0.045, -uTime * 0.018);
    vec2 uv2 = vWorldXZ * vec2(0.21, 0.28) - vec2(uTime * 0.032, uTime * 0.022);
    float mist = fbm(uv1) * 0.62 + fbm(uv2) * 0.38;
    float wisps = smoothstep(0.30, 0.80, mist);
    float alpha = wisps * innerFade * outerFade * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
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
    float density = smoothstep(0.30, 0.78, n * 0.65 + n2 * 0.35);

    // Smooth vertical mist fade only (horizontal wraps continuously across 360 degrees with zero borders)
    float maskY = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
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
  uniform float uPartyVistaActive;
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

    vec3 topHero = vec3(0.012, 0.015, 0.032);
    vec3 midHero = mix(vec3(0.032, 0.040, 0.082), uAccentColor * 0.22, 0.34);
    vec3 horHero = mix(vec3(0.056, 0.066, 0.118), uAccentColor * 0.30, 0.38);

    // Nocturnal indigo-charcoal night sky matched to party vista artwork
    vec3 topVista = vec3(0.012, 0.014, 0.024);
    vec3 midVista = vec3(0.026, 0.032, 0.052);
    vec3 horVista = vec3(0.058, 0.072, 0.108);

    vec3 topCol = mix(topHero, topVista, uPartyVistaActive);
    vec3 midCol = mix(midHero, midVista, uPartyVistaActive);
    vec3 horCol = mix(horHero, horVista, uPartyVistaActive);

    vec3 col = mix(horCol, midCol, smoothstep(0.46, 0.68, elev));
    col = mix(col, topCol, smoothstep(0.66, 0.94, elev));

    // Seamless diagonal galactic nebula dust band via 3D coordinates
    float bandAxis = dot(dir, normalize(vec3(0.55, 0.72, -0.42)));
    float nebulaMask = exp(-bandAxis * bandAxis * 7.5) * smoothstep(0.38, 0.60, elev);
    float dust = noise3(dir * 5.2 + vec3(uTime * 0.012, 0.0, -uTime * 0.008));
    vec3 nebCol = mix(mix(vec3(0.14, 0.18, 0.34), uAccentColor * 0.48, 0.42), vec3(0.12, 0.15, 0.26), uPartyVistaActive);
    col += nebCol * nebulaMask * dust * 0.46;

    // Tiny crisp round stars (multi-scale, completely seamless across 360 degrees)
    float s1 = starLayer(dir, 58.0, 0.955);
    float s2 = starLayer(dir + vec3(0.31, 0.17, 0.47), 92.0, 0.968);
    float skyFade = smoothstep(0.44, 0.56, elev);
    vec3 starTint = mix(vec3(0.95, 0.94, 1.0), vec3(1.0, 0.93, 0.78), uPartyVistaActive);
    col += starTint * (s1 * 0.9 + s2 * 0.65) * skyFade;

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Distant Curved Horizon Vista Panorama (for party_setup: ruins, nebula, constellations, astrolabe + mist above waterline)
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
  uniform float uIsPartyVista;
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

    if (uIsPartyVista > 0.5) {
      // CylinderGeometry u=0 is on +X (right), u=1 is on -X (left); flip horizontally so ruins are left & astrolabe is right.
      // Crop bottom 41.5% (2D painted water) & top 1.5% border so 3D water handles real-time reflections cleanly.
      vec2 sampleUv = vec2(1.0 - vUv.x, mix(0.415, 0.985, vUv.y));
      vec3 texCol = texture2D(uTex, sampleUv).rgb;

      // Subtle living horizon mist shimmer along the waterline
      float mistDrift = noise(vec2(sampleUv.x * 7.5 + uTime * 0.035, vUv.y * 6.0));
      float baseMistZone = 1.0 - smoothstep(0.0, 0.20, vUv.y);
      vec3 col = mix(texCol, uFogColor, baseMistZone * (0.28 + mistDrift * 0.22));

      // Smooth seamless blending into the 360° sky dome at left/right/top and gently into water mist at bottom
      float sideMask = smoothstep(0.0, 0.11, vUv.x) * smoothstep(1.0, 0.89, vUv.x);
      float topMask = smoothstep(1.0, 0.78, vUv.y);
      float bottomMask = smoothstep(0.0, 0.04, vUv.y);
      float alpha = sideMask * topMask * bottomMask;
      gl_FragColor = vec4(col, alpha);
      return;
    }

    vec3 texCol = texture2D(uTex, vUv).rgb;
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

export function buildAstralStage(textures: ProceduralTexturePack, isSoftwareGl = false): AstralStage {
  const root = new THREE.Group();
  const accentColor = new THREE.Color(0xe83b4c);
  const rtSize = isSoftwareGl ? 384 : 768;
  const reflectionRT = new THREE.WebGLRenderTarget(rtSize, rtSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
  });
  const reflectionCamera = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();

  // Layer 1: Pure GLSL Mirror Water Floor with Real-Time Planar Reflections
  const waterMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAccentColor: { value: accentColor.clone() },
      uHorizonFogColor: { value: new THREE.Color(0x1f283c) },
      uHero0: { value: new THREE.Vector2(-2.05, -0.35) },
      uHero1: { value: new THREE.Vector2(0, 0) },
      uHero2: { value: new THREE.Vector2(2.05, -0.35) },
      uActiveHero: { value: new THREE.Vector2(0, 0) },
      uRippleOrigin: { value: new THREE.Vector2(0, 0) },
      uRippleAge: { value: 10.0 },
      uDetailLevel: { value: 1.0 },
      uReflectionTex: { value: reflectionRT.texture },
      uTextureMatrix: { value: textureMatrix },
      uHasReflection: { value: 0.0 },
      uPartyVistaActive: { value: 0.0 },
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

  // Layer 3a: Seamless 360-degree Celestial Sky Dome
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAccentColor: { value: accentColor.clone() },
      uPartyVistaActive: { value: 0.0 },
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyBackdrop = new THREE.Mesh(new THREE.SphereGeometry(52, 48, 28), skyMat);
  root.add(skyBackdrop);

  // Distant Curved Panorama Horizon Vista (replaces primitives in party_setup!)
  const zoneVistaMat = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: null },
      uHasTex: { value: 0.0 },
      uIsPartyVista: { value: 0.0 },
      uFogColor: { value: new THREE.Color(0x1b2334) },
      uTime: { value: 0.0 },
    },
    vertexShader: ZONE_VISTA_VERTEX_SHADER,
    fragmentShader: ZONE_VISTA_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // Wide curved panorama behind the heroes (-Z side, facing +Z toward camera)
  const zoneVistaGeo = new THREE.CylinderGeometry(34, 34, 16.5, 64, 1, true, Math.PI * 0.72, Math.PI * 0.56);
  const zoneVistaMesh = new THREE.Mesh(zoneVistaGeo, zoneVistaMat);
  zoneVistaMesh.position.set(0, 7.95, 0);
  zoneVistaMesh.visible = false;
  root.add(zoneVistaMesh);

  // Layer 3b: Ruined Stone Arch Silhouette & Astrolabe Rings (hidden in party_setup when panorama vista is active)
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

  // Layer 2a: Low-lying drifting water-surface horizon mist ring (blends foreground water into distant mist bank)
  const groundMistMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x3a4962) },
      uOpacity: { value: 0.42 },
    },
    vertexShader: GROUND_MIST_VERTEX_SHADER,
    fragmentShader: GROUND_MIST_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const groundMistMesh = new THREE.Mesh(new THREE.RingGeometry(4.8, 38.0, 72, 1), groundMistMat);
  groundMistMesh.rotation.x = -Math.PI / 2;
  groundMistMesh.position.y = 0.045;
  root.add(groundMistMesh);

  // Layer 2b: Seamless 360-degree Cylindrical Mist Rings
  const fogLayers: THREE.Mesh[] = [];
  const fogMats: THREE.ShaderMaterial[] = [];
  const fogConfigs = [
    { y: 2.35, r: 26.5, h: 6.8, speed: 0.055, opacity: 0.46 },
    { y: 1.25, r: 16.5, h: 4.2, speed: 0.085, opacity: 0.36 },
    { y: 0.62, r: 9.2, h: 2.3, speed: 0.115, opacity: 0.24 },
  ];
  for (const cfg of fogConfigs) {
    const fMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: cfg.speed },
        uOpacity: { value: cfg.opacity },
        uColor: { value: new THREE.Color(0x36445c) },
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

  // Layer 3c: Thin Sky Shooting Stars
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

  // Wire planar reflection pass onto waterMesh (mirrors heroes, vista, mist, stars into the water)
  waterMesh.onBeforeRender = (renderer, scene, camera) => {
    if (!root.visible || !waterMesh.visible) return;
    waterMesh.updateMatrixWorld();
    _reflectorWorldPosition.setFromMatrixPosition(waterMesh.matrixWorld);
    _cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
    _rotationMatrix.extractRotation(waterMesh.matrixWorld);
    _normal.set(0, 0, 1).applyMatrix4(_rotationMatrix);

    _view.subVectors(_reflectorWorldPosition, _cameraWorldPosition);
    if (_view.dot(_normal) > 0) return;

    _view.reflect(_normal).negate().add(_reflectorWorldPosition);
    _rotationMatrix.extractRotation(camera.matrixWorld);
    _lookAtPosition.set(0, 0, -1).applyMatrix4(_rotationMatrix).add(_cameraWorldPosition);
    _target.subVectors(_reflectorWorldPosition, _lookAtPosition).reflect(_normal).negate().add(_reflectorWorldPosition);

    reflectionCamera.position.copy(_view);
    reflectionCamera.up.set(0, 1, 0).applyMatrix4(_rotationMatrix).reflect(_normal);
    reflectionCamera.lookAt(_target);
    reflectionCamera.far = (camera as THREE.PerspectiveCamera).far || 200;
    reflectionCamera.updateMatrixWorld();
    reflectionCamera.projectionMatrix.copy(camera.projectionMatrix);

    textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    textureMatrix.multiply(reflectionCamera.projectionMatrix);
    textureMatrix.multiply(reflectionCamera.matrixWorldInverse);
    textureMatrix.multiply(waterMesh.matrixWorld);

    // Oblique clip plane at water surface y = 0
    _reflectorPlane.setFromNormalAndCoplanarPoint(_normal, _reflectorWorldPosition);
    _reflectorPlane.applyMatrix4(reflectionCamera.matrixWorldInverse);
    _clipPlane.set(
      _reflectorPlane.normal.x,
      _reflectorPlane.normal.y,
      _reflectorPlane.normal.z,
      _reflectorPlane.constant
    );
    const projMat = reflectionCamera.projectionMatrix;
    _q.x = (Math.sign(_clipPlane.x) + projMat.elements[8]) / projMat.elements[0];
    _q.y = (Math.sign(_clipPlane.y) + projMat.elements[9]) / projMat.elements[5];
    _q.z = -1.0;
    _q.w = (1.0 + projMat.elements[10]) / projMat.elements[14];
    _clipPlane.multiplyScalar(2.0 / _clipPlane.dot(_q));
    projMat.elements[2] = _clipPlane.x;
    projMat.elements[6] = _clipPlane.y;
    projMat.elements[10] = _clipPlane.z + 1.0 - 0.003;
    projMat.elements[14] = _clipPlane.w;

    const prevSigilVis = sigilGroup.visible;
    const prevGroundMistVis = groundMistMesh.visible;
    waterMesh.visible = false;
    sigilGroup.visible = false;
    groundMistMesh.visible = false;

    const currentRenderTarget = renderer.getRenderTarget();
    const currentXrEnabled = renderer.xr.enabled;
    const currentShadowAutoUpdate = renderer.shadowMap.autoUpdate;

    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(reflectionRT);
    renderer.state.buffers.depth.setMask(true);
    if (renderer.autoClear === false) renderer.clear();
    renderer.render(scene, reflectionCamera);

    renderer.xr.enabled = currentXrEnabled;
    renderer.shadowMap.autoUpdate = currentShadowAutoUpdate;
    renderer.setRenderTarget(currentRenderTarget);

    const viewport = (camera as THREE.PerspectiveCamera & { viewport?: THREE.Vector4 }).viewport;
    if (viewport !== undefined) {
      renderer.state.viewport(viewport);
    }

    waterMesh.visible = true;
    sigilGroup.visible = prevSigilVis;
    groundMistMesh.visible = prevGroundMistVis;
    waterMat.uniforms.uHasReflection.value = 1.0;
  };

  return {
    root,
    waterMesh,
    waterMat,
    reflectionRT,
    reflectionCamera,
    textureMatrix,
    sigilGroup,
    sigilOuterMesh,
    sigilInnerMesh,
    groundMistMesh,
    groundMistMat,
    fogLayers,
    fogMats,
    skyBackdrop,
    skyMat,
    zoneVistaMesh,
    zoneVistaMat,
    ruinsGroup,
    astrolabeGroup,
    astrolabeRings: [ring1, ring2, ring3],
    meteors,
    accentColor,
    rippleTime: 10.0,
    rippleOrigin: new THREE.Vector2(0, 0),
    partyVistaActive: false,
  };
}

export function resizeAstralReflection(
  stage: AstralStage,
  width: number,
  height: number,
  isSoftwareGl: boolean
): void {
  const scale = isSoftwareGl ? 0.35 : 0.65;
  const rtW = Math.max(256, Math.min(1024, Math.round(width * scale)));
  const rtH = Math.max(256, Math.min(1024, Math.round(height * scale)));
  stage.reflectionRT.setSize(rtW, rtH);
}

export function setAstralStageTheme(stage: AstralStage, heroId: HeroId): void {
  const hex = getHeroThemeHex(heroId);
  stage.accentColor.setHex(hex);
  stage.waterMat.uniforms.uAccentColor.value.setHex(hex);
  stage.skyMat.uniforms.uAccentColor.value.setHex(hex);
  (stage.sigilOuterMesh.material as THREE.MeshBasicMaterial).color.setHex(hex);
  (stage.sigilInnerMesh.material as THREE.MeshBasicMaterial).color.setHex(hex);

  if (stage.partyVistaActive) {
    const nocturnalMist = new THREE.Color(0x3a4760);
    const horizonFog = new THREE.Color(0x1b2335);
    stage.waterMat.uniforms.uHorizonFogColor.value.copy(horizonFog);
    stage.groundMistMat.uniforms.uColor.value.copy(nocturnalMist);
    stage.groundMistMat.uniforms.uOpacity.value = 0.52;
    for (let i = 0; i < stage.fogMats.length; i++) {
      stage.fogMats[i].uniforms.uColor.value.copy(nocturnalMist);
      stage.fogMats[i].uniforms.uOpacity.value = i === 0 ? 0.56 : i === 1 ? 0.44 : 0.30;
    }
    stage.zoneVistaMat.uniforms.uFogColor.value.copy(horizonFog);
  } else {
    const fogTint = new THREE.Color(0x1f283c).lerp(stage.accentColor, 0.24);
    stage.waterMat.uniforms.uHorizonFogColor.value.copy(fogTint);
    stage.groundMistMat.uniforms.uColor.value.copy(fogTint);
    stage.groundMistMat.uniforms.uOpacity.value = 0.34;
    for (let i = 0; i < stage.fogMats.length; i++) {
      stage.fogMats[i].uniforms.uColor.value.copy(fogTint);
      stage.fogMats[i].uniforms.uOpacity.value = i === 0 ? 0.44 : i === 1 ? 0.32 : 0.22;
    }
    stage.zoneVistaMat.uniforms.uFogColor.value.copy(fogTint);
  }
}

export function setAstralPartyVista(stage: AstralStage, tex: THREE.Texture | null): void {
  const active = Boolean(tex);
  stage.partyVistaActive = active;
  stage.ruinsGroup.visible = !active;
  stage.astrolabeGroup.visible = !active;
  stage.waterMat.uniforms.uPartyVistaActive.value = active ? 1.0 : 0.0;
  stage.skyMat.uniforms.uPartyVistaActive.value = active ? 1.0 : 0.0;
  stage.zoneVistaMat.uniforms.uTex.value = tex;
  stage.zoneVistaMat.uniforms.uHasTex.value = active ? 1.0 : 0.0;
  stage.zoneVistaMat.uniforms.uIsPartyVista.value = active ? 1.0 : 0.0;
  stage.zoneVistaMesh.visible = active;
}

export function setAstralZoneVista(stage: AstralStage, tex: THREE.Texture | null): void {
  if (stage.partyVistaActive && tex === null) {
    setAstralPartyVista(stage, null);
    return;
  }
  stage.partyVistaActive = false;
  stage.ruinsGroup.visible = true;
  stage.astrolabeGroup.visible = true;
  stage.waterMat.uniforms.uPartyVistaActive.value = 0.0;
  stage.skyMat.uniforms.uPartyVistaActive.value = 0.0;
  stage.zoneVistaMat.uniforms.uTex.value = tex;
  stage.zoneVistaMat.uniforms.uHasTex.value = tex ? 1.0 : 0.0;
  stage.zoneVistaMat.uniforms.uIsPartyVista.value = 0.0;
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
  stage.waterMat.uniforms.uDetailLevel.value = waterShadersEnabled ? 1.0 : 0.35;

  stage.skyMat.uniforms.uTime.value = time;
  stage.zoneVistaMat.uniforms.uTime.value = time;
  stage.groundMistMat.uniforms.uTime.value = time;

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
  stage.reflectionRT.dispose();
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
