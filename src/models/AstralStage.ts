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
  mistArcs: THREE.Mesh[];
  mistArcMats: THREE.ShaderMaterial[];
  partyMistArcs: THREE.Mesh[];
  partyMistArcMats: THREE.ShaderMaterial[];
  structureFogUniforms: {
    uCustomFogColor: { value: THREE.Color };
    uCustomFogDensity: { value: number };
    uRimColor: { value: THREE.Color };
  };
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
    angle: number;
    startY: number;
    tanSpeed: number;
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
  varying vec2 vStageXZ;
  varying vec2 vUv;
  varying vec4 vReflCoord;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vStageXZ = vec2(position.x, -position.y);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vReflCoord = uTextureMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uAccentColor;
  uniform vec3 uHorizonFogColor;
  uniform float uWaterFogDensity;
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

  varying vec2 vStageXZ;
  varying vec2 vUv;
  varying vec4 vReflCoord;
  varying vec3 vWorldPos;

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
    float ring1 = sin(d * 13.0 - t * 2.6) * exp(-d * 1.25);
    float ring2 = sin(d * 20.0 - t * 3.4 + 1.2) * exp(-d * 1.85);
    return (ring1 * 0.6 + ring2 * 0.4) * smoothstep(2.7, 0.08, d);
  }

  float waveHeight(vec2 p, float t) {
    float h = sin(p.x * 1.15 + t * 0.85) * cos(p.y * 1.45 - t * 0.72) * 0.22;
    h += sin(p.y * 4.4 + p.x * 0.55 - t * 1.35) * 0.10;
    h += fbm(vec2(p.x * 0.52, p.y * 1.15) + vec2(t * 0.14, -t * 0.09)) * 0.45;
    return h;
  }

  void main() {
    vec2 p = vStageXZ;
    float camDist = length(vWorldPos - cameraPosition);

    float eps = 0.08;
    float h0 = waveHeight(p, uTime);
    float hx = waveHeight(p + vec2(eps, 0.0), uTime);
    float hz = waveHeight(p + vec2(0.0, eps), uTime);
    vec2 grad = vec2(hx - h0, hz - h0) / eps;
    vec3 nrm = normalize(vec3(-grad.x * 0.24, 1.0, -grad.y * 0.24));

    float rippleSum = 0.0;
    if (uPartyVistaActive > 0.5) {
      rippleSum = footRing(p, uHero0, uTime) * 0.30
                + footRing(p, uHero1, uTime + 1.1) * 0.30
                + footRing(p, uHero2, uTime + 2.2) * 0.30
                + footRing(p, uActiveHero, uTime * 1.12) * 0.52;
    } else {
      rippleSum = footRing(p, uActiveHero, uTime * 1.12) * 0.52;
    }

    if (uRippleAge >= 0.0 && uRippleAge < 2.2) {
      float rd = length(p - uRippleOrigin);
      float front = uRippleAge * 3.4;
      float band = exp(-pow((rd - front) * 3.2, 2.0)) * (1.0 - uRippleAge / 2.2);
      rippleSum += sin((rd - front) * 16.0) * band * 1.0;
    }

    vec2 reflUv = p * 0.22 + grad * 0.16 + vec2(rippleSum * 0.035, 0.0);
    float cloudRefl = fbm(reflUv + vec2(uTime * 0.045, -uTime * 0.02));
    float causticBand = smoothstep(0.46, 0.86, fbm(p * 0.48 - vec2(uTime * 0.12, uTime * 0.08)));

    // Deep obsidian mirror water (linear values matched for ACES + sRGB output)
    vec3 baseWater = mix(vec3(0.0016, 0.0024, 0.0052), vec3(0.0014, 0.0020, 0.0044), uPartyVistaActive);
    vec3 skyTint = mix(
      mix(uHorizonFogColor * 0.52, uAccentColor * 0.09, 0.14),
      uHorizonFogColor * 0.58,
      uPartyVistaActive
    );
    float fresnel = smoothstep(1.5, 18.0, camDist);
    vec3 col = mix(baseWater, skyTint, fresnel * 0.24 + cloudRefl * 0.06);

    // Real-time Planar Water Reflection (fades softly as close fog thickens)
    if (uHasReflection > 0.5 && vReflCoord.w > 0.001) {
      vec2 projUv = vReflCoord.xy / vReflCoord.w;
      vec2 distort = vec2(
        grad.x * 0.012 + rippleSum * 0.007,
        grad.y * 0.024 + rippleSum * 0.011
      );
      vec2 sampleUv = clamp(projUv + distort, vec2(0.002), vec2(0.998));
      vec3 reflCol = texture2D(uReflectionTex, sampleUv).rgb;
      float reflDistFade = mix(
        smoothstep(28.0, 5.8, camDist),
        smoothstep(16.0, 5.1, camDist),
        uPartyVistaActive
      );
      float reflStrength = mix(0.46, 0.78, fresnel) * reflDistFade * mix(0.92, 1.05, uPartyVistaActive);
      float streak = 0.85 + 0.15 * sin(p.y * 5.6 + grad.y * 2.8 - uTime * 1.1);
      col = mix(col, reflCol * streak, clamp(reflStrength, 0.0, 0.88));
    }

    float specWave = pow(max(0.0, nrm.y), 18.0) * (0.35 + 0.65 * fresnel);
    float shimmer = max(0.0, rippleSum) * 0.14 + specWave * 0.04 + causticBand * 0.028 * fresnel;
    vec3 shimmerTint = mix(mix(vec3(0.55, 0.68, 0.92), uAccentColor, 0.30), vec3(0.54, 0.62, 0.78), uPartyVistaActive * 0.65);
    col += shimmerTint * shimmer * uDetailLevel * (1.0 - smoothstep(9.0, 22.0, camDist) * uPartyVistaActive);

    float sparkles = waterSparkle(p * 1.7 + grad * 0.45, uTime) * 0.26
                   + waterSparkle(p * 3.1 - vec2(uTime * 0.05, 0.0), uTime + 1.9) * 0.14;
    vec3 sparkleCol = mix(mix(vec3(0.85, 0.88, 1.0), uAccentColor, 0.20), vec3(0.92, 0.80, 0.58), uPartyVistaActive * 0.72);
    col += sparkleCol * sparkles * (1.0 - smoothstep(10.0, 22.0, camDist)) * uDetailLevel;

    // Continuous camera-space volumetric depth fog starting cleanly right behind heroes
    float fogStart = mix(4.8, 5.4, uPartyVistaActive);
    float depthFog = 1.0 - exp(-pow(max(0.0, camDist - fogStart) * uWaterFogDensity, 1.40));
    float horizonLock = mix(smoothstep(32.0, 54.0, camDist), smoothstep(17.5, 26.5, camDist), uPartyVistaActive);
    depthFog = clamp(max(depthFog, horizonLock), 0.0, 1.0);

    // Subtle swirling surface mist modulated inside the fog envelope (zero hard ring edges)
    float mistCurl = fbm(p * 0.24 + vec2(uTime * 0.032, -uTime * 0.018));
    float mistCurl2 = fbm(p * 0.52 - vec2(uTime * 0.022, uTime * 0.026));
    float mistTex = mistCurl * 0.65 + mistCurl2 * 0.35;
    float mistEnvelope = depthFog * (1.0 - depthFog * 0.65) * uPartyVistaActive;
    vec3 targetFogColor = uHorizonFogColor * (1.0 + mistTex * mistEnvelope * 0.28);

    col = mix(col, targetFogColor, depthFog);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Ground-hugging shader kept unused (hidden) so no second floor plane ever creates a seam over water
const GROUND_MIST_VERTEX_SHADER = /* glsl */ `
  varying vec2 vStageXZ;
  void main() {
    vStageXZ = vec2(position.x, -position.y);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const GROUND_MIST_FRAGMENT_SHADER = /* glsl */ `
  void main() {
    discard;
  }
`;

// Feathered atmospheric mist wisps hovering above y=0 (strictly alpha=0 at vUv.y=0 so zero floor line!)
const MIST_ARC_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;
  void main() {
    vUv = uv;
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MIST_ARC_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uOpacity;
  uniform vec3 uHorizonFogColor;
  uniform vec3 uCrestColor;
  uniform float uArcFade;
  uniform float uSeedOffset;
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
    // Softly feather only the top & side edges; bottom extends below y=0 and is Z-clipped by waterMesh so mist touches water seamlessly!
    float maskY = smoothstep(1.0, 0.20, vUv.y);
    float maskX = uArcFade > 0.5
      ? smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x)
      : 1.0;
    if (maskY <= 0.002 || maskX <= 0.002) discard;

    float angle = atan(vLocalPos.z, vLocalPos.x) - uTime * uSpeed;
    vec3 p = vec3(cos(angle) * 2.0 + uSeedOffset, vUv.y * 1.65, sin(angle) * 2.0 - uSeedOffset * 0.7);
    vec3 warp = vec3(
      fbm3(p + vec3(0.4, 0.8, 1.2)),
      fbm3(p + vec3(3.1, 1.7, 0.5)) * 0.45,
      fbm3(p + vec3(2.2, 4.1, 2.9))
    );
    float n = fbm3(p + 1.15 * warp);
    // Denser, smoother atmospheric veil near the water (low vUv.y) breaking into curling wisps higher up
    float lowDensityBoost = smoothstep(0.55, 0.12, vUv.y) * 0.48;
    float wisp = clamp(smoothstep(0.16, 0.76, n) + lowDensityBoost, 0.0, 1.0);
    float crest = smoothstep(0.32, 0.84, n);

    vec3 col = mix(uHorizonFogColor, uCrestColor, 0.25 + crest * 0.52);
    float alpha = clamp(wisp * maskY * maskX * uOpacity, 0.0, 0.78);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Seamless 360-degree celestial sky dome with camera-relative analytic height fog
const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uAccentColor;
  uniform vec3 uHorizonColor;
  uniform float uPartyVistaActive;
  varying vec3 vWorldPos;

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
    vec3 dir = normalize(vWorldPos - cameraPosition);
    float rayY = dir.y;
    float h = max(0.0, rayY);
    float elev = clamp(rayY * 0.5 + 0.5, 0.0, 1.0);

    vec3 topHero = vec3(0.0024, 0.0036, 0.0092);
    vec3 midHero = mix(uHorizonColor * 0.78, uAccentColor * 0.06, 0.14);

    vec3 topVista = vec3(0.0032, 0.0046, 0.0095);
    vec3 midVista = mix(uHorizonColor * 0.86, vec3(0.012, 0.018, 0.032), 0.38);

    vec3 topCol = mix(topHero, topVista, uPartyVistaActive);
    vec3 midCol = mix(midHero, midVista, uPartyVistaActive);
    vec3 horCol = uHorizonColor;

    vec3 skyCol = mix(midCol, topCol, smoothstep(0.55, 0.92, elev));

    // 360-degree balanced overhead celestial nebula
    float bandA = dot(dir, normalize(vec3(0.50, 0.74, -0.45)));
    float bandB = dot(dir, normalize(vec3(-0.50, 0.74, 0.45)));
    float nebulaArc = max(exp(-bandA * bandA * 6.5), exp(-bandB * bandB * 6.5));
    float nebulaMask = nebulaArc * smoothstep(0.54, 0.72, elev);
    float dust = noise3(dir * 5.2 + vec3(uTime * 0.012, 0.0, -uTime * 0.008));
    vec3 nebCol = mix(mix(vec3(0.04, 0.06, 0.14), uAccentColor * 0.16, 0.34), vec3(0.035, 0.05, 0.10), uPartyVistaActive);
    skyCol += nebCol * nebulaMask * dust * 0.36;

    float s1 = starLayer(dir, 58.0, 0.955);
    float s2 = starLayer(dir + vec3(0.31, 0.17, 0.47), 92.0, 0.968);
    float starFade = smoothstep(0.08, 0.28, h);
    vec3 starTint = mix(vec3(0.90, 0.90, 1.0), vec3(0.98, 0.88, 0.68), uPartyVistaActive);
    skyCol += starTint * (s1 * 0.72 + s2 * 0.50) * starFade;

    // Continuous analytic exponential height fog matching waterMesh 1:1 at rayY <= 0.0 (zero horizon seam!)
    float heightFalloff = mix(10.5, 5.2, uPartyVistaActive);
    float baseHeightFog = rayY <= 0.0 ? 1.0 : exp(-pow(h * heightFalloff, 1.22));

    // Drifting volumetric mist wisps gently rising from horizon into night sky
    vec3 mistCoord = vec3(dir.x * 3.8 + uTime * 0.022, h * 9.5 - uTime * 0.012, dir.z * 3.8 - uTime * 0.015);
    float billow = noise3(mistCoord) * 0.62 + noise3(mistCoord * 2.15 + vec3(4.1, 1.7, 2.9)) * 0.38;
    float billowEnv = smoothstep(0.005, 0.07, h) * exp(-h * mix(7.5, 4.0, uPartyVistaActive));
    float skyFog = clamp(baseHeightFog + billow * billowEnv * mix(0.22, 0.42, uPartyVistaActive), 0.0, 1.0);
    vec3 fogShade = horCol * (1.0 + billow * billowEnv * mix(0.06, 0.16, uPartyVistaActive));

    vec3 col = mix(skyCol, fogShade, skyFog);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Distant Curved Horizon Vista Panorama (for party_setup)
const ZONE_VISTA_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ZONE_VISTA_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uHasTex;
  uniform float uIsPartyVista;
  uniform vec3 uFogColor;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;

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

    vec3 dir = normalize(vWorldPos - cameraPosition);
    float h = max(0.0, dir.y);

    if (uIsPartyVista > 0.5) {
      vec2 sampleUv = vec2(1.0 - vUv.x, mix(0.435, 0.985, vUv.y));
      vec3 texCol = texture2D(uTex, sampleUv).rgb;

      float mistDrift1 = noise(vec2(sampleUv.x * 5.2 + uTime * 0.025, vUv.y * 4.0 - uTime * 0.01));
      float mistDrift2 = noise(vec2(sampleUv.x * 9.5 - uTime * 0.032, vUv.y * 7.5));
      float mistPattern = mistDrift1 * 0.62 + mistDrift2 * 0.38;

      // Match the exact analytic sky height fog so distant silhouettes emerge organically from deep mist
      float skyFog = dir.y <= 0.0 ? 1.0 : exp(-pow(h * 5.2, 1.22));
      float aerialHaze = mix(0.56, 0.86, 1.0 - vUv.y) + mistPattern * 0.12;
      float totalFog = clamp(max(aerialHaze, skyFog), 0.0, 0.98);
      vec3 col = mix(texCol, uFogColor, totalFog);

      // Zero visibility below eye horizon so vista never creates an edge on water/reflection
      float sideMask = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
      float topMask = smoothstep(1.0, 0.70, vUv.y);
      float bottomMask = smoothstep(0.08, 0.38, vUv.y) * smoothstep(0.005, 0.055, dir.y);
      float alpha = sideMask * topMask * bottomMask;
      gl_FragColor = vec4(col, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    vec3 texCol = texture2D(uTex, vUv).rgb;
    float fogNoise = noise(vUv * vec2(5.5, 3.0) + vec2(uTime * 0.05, 0.0));
    float lowFogMask = smoothstep(0.05, 0.44, vUv.y);
    float edgeMask = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x)
                   * smoothstep(0.05, 0.24, vUv.y) * smoothstep(1.0, 0.72, vUv.y);

    float mistFactor = clamp(0.46 + (1.0 - lowFogMask) * 0.44 + (fogNoise - 0.5) * 0.16, 0.35, 0.94);
    vec3 blended = mix(texCol * 0.85, uFogColor, mistFactor);
    float alpha = edgeMask * (0.48 + lowFogMask * 0.24);
    gl_FragColor = vec4(blended, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const STRUCTURE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const STRUCTURE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uCustomFogColor;
  uniform vec3 uRimColor;
  uniform float uCustomFogDensity;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 n = normalize(vWorldNormal);
    vec3 v = normalize(cameraPosition - vWorldPos);
    float topLight = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
    float fresnel = pow(1.0 - max(0.0, dot(n, v)), 3.2);
    vec3 stoneCol = uBaseColor * (0.42 + 0.58 * topLight) + uRimColor * fresnel * 0.05;

    float camDist = length(vWorldPos - cameraPosition);
    float distFog = 1.0 - exp(-pow(max(0.0, camDist - 6.0) * uCustomFogDensity, 1.25));
    float rayY = (vWorldPos.y - cameraPosition.y) / max(1.0, camDist);
    float heightFog = (rayY <= 0.0 ? 1.0 : exp(-pow(max(0.0, rayY) * 10.5, 1.22))) * smoothstep(8.0, 22.0, camDist);
    float groundMist = smoothstep(1.6, -0.1, vWorldPos.y) * 0.68;
    float totalFog = clamp(max(distFog, max(heightFog * 0.88, groundMist * smoothstep(6.0, 14.0, camDist))), 0.0, 0.94);

    vec3 finalCol = mix(stoneCol, uCustomFogColor, totalFog);
    gl_FragColor = vec4(finalCol, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createStructureMistMaterial(
  baseHex: number,
  sharedUniforms: {
    uCustomFogColor: { value: THREE.Color };
    uCustomFogDensity: { value: number };
    uRimColor: { value: THREE.Color };
  }
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: new THREE.Color(baseHex) },
      uCustomFogColor: sharedUniforms.uCustomFogColor,
      uCustomFogDensity: sharedUniforms.uCustomFogDensity,
      uRimColor: sharedUniforms.uRimColor,
    },
    vertexShader: STRUCTURE_VERTEX_SHADER,
    fragmentShader: STRUCTURE_FRAGMENT_SHADER,
  });
}

function buildGothicPillar(
  height: number,
  radius: number,
  mat: THREE.Material,
  brokenTop = false
): THREE.Group {
  const g = new THREE.Group();
  const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.45, radius * 1.65, 0.55, 8), mat);
  basePlinth.position.y = 0.275;
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * (brokenTop ? 0.86 : 0.92), radius * 1.12, height, 8),
    mat
  );
  shaft.position.y = 0.55 + height * 0.5;
  g.add(basePlinth, shaft);

  if (!brokenTop) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.38, radius * 0.96, 0.36, 8), mat);
    cap.position.y = 0.55 + height + 0.18;
    g.add(cap);
  }
  return g;
}

function buildSanctuaryArch(
  span: number,
  height: number,
  mat: THREE.Material,
  broken = false
): THREE.Group {
  const g = new THREE.Group();
  const half = span * 0.5;
  const left = buildGothicPillar(height, 0.36, mat, false);
  left.position.set(-half, 0, 0);
  const right = buildGothicPillar(broken ? height * 0.78 : height, 0.36, mat, broken);
  right.position.set(half, 0, 0);

  const archArc = broken ? Math.PI * 0.64 : Math.PI;
  const archSpan = new THREE.Mesh(new THREE.TorusGeometry(half, 0.28, 7, 20, archArc), mat);
  archSpan.position.set(0, height + 0.55, 0);
  if (broken) archSpan.rotation.z = 0.32;

  g.add(left, right, archSpan);
  return g;
}

export function getHeroThemeHex(heroId: HeroId): number {
  if (heroId === 'saint') return 0xf4c44e;
  if (heroId === 'astrologer') return 0x4ba3ff;
  return 0xe83b4c;
}

export function getAstralHorizonHex(heroId: HeroId, partyVistaActive: boolean): number {
  if (partyVistaActive) return 0x1e283b;
  const base = new THREE.Color(0x0e1628);
  const accent = new THREE.Color(getHeroThemeHex(heroId));
  base.lerp(accent, 0.07);
  return base.getHex();
}

export function buildAstralStage(textures: ProceduralTexturePack, isSoftwareGl = false): AstralStage {
  const root = new THREE.Group();
  const accentColor = new THREE.Color(0xe83b4c);
  const initialHorizon = new THREE.Color(getAstralHorizonHex('paladin', false));
  const rtSize = isSoftwareGl ? 384 : 768;
  const reflectionRT = new THREE.WebGLRenderTarget(rtSize, rtSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
  });
  const reflectionCamera = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();

  const structureFogUniforms = {
    uCustomFogColor: { value: initialHorizon.clone() },
    uCustomFogDensity: { value: 0.048 },
    uRimColor: { value: accentColor.clone() },
  };

  // Layer 1: Wide Mirror Water Floor dissolving seamlessly far outside the camera frustum
  const waterMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAccentColor: { value: accentColor.clone() },
      uHorizonFogColor: { value: initialHorizon.clone() },
      uWaterFogDensity: { value: 0.032 },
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
    transparent: false,
    depthWrite: true,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(160, 160, 1, 1), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -0.002;
  waterMesh.renderOrder = 0;
  root.add(waterMesh);

  // Hidden sigil group (no magic circles under heroes' feet)
  const sigilGroup = new THREE.Group();
  sigilGroup.visible = false;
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
      uHorizonColor: { value: initialHorizon.clone() },
      uPartyVistaActive: { value: 0.0 },
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyBackdrop = new THREE.Mesh(new THREE.SphereGeometry(84, 48, 28), skyMat);
  skyBackdrop.renderOrder = -10;
  root.add(skyBackdrop);

  // Distant Curved Panorama Horizon Vista (party_setup)
  const zoneVistaMat = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: null },
      uHasTex: { value: 0.0 },
      uIsPartyVista: { value: 0.0 },
      uFogColor: { value: initialHorizon.clone() },
      uTime: { value: 0.0 },
    },
    vertexShader: ZONE_VISTA_VERTEX_SHADER,
    fragmentShader: ZONE_VISTA_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const zoneVistaGeo = new THREE.CylinderGeometry(35, 35, 16.5, 64, 1, true, Math.PI * 0.72, Math.PI * 0.56);
  const zoneVistaMesh = new THREE.Mesh(zoneVistaGeo, zoneVistaMat);
  zoneVistaMesh.position.set(0, 7.85, 0);
  zoneVistaMesh.visible = false;
  zoneVistaMesh.renderOrder = -5;
  root.add(zoneVistaMesh);

  // Layer 3b: Multi-Depth Sculpted Sanctuary Ruins & Astrolabe using matching linear depth fog
  const ruinMat = createStructureMistMaterial(0x060912, structureFogUniforms);

  const ruinsGroup = new THREE.Group();

  const midFrontArch = buildSanctuaryArch(2.6, 3.8, ruinMat, false);
  midFrontArch.position.set(-7.6, -0.1, -13.5);
  midFrontArch.rotation.y = 0.34;

  const farFrontArch = buildSanctuaryArch(2.2, 3.6, ruinMat, true);
  farFrontArch.position.set(-4.2, -0.1, -22.5);
  farFrontArch.rotation.y = -0.15;

  const midRearArch = buildSanctuaryArch(2.5, 3.6, ruinMat, true);
  midRearArch.position.set(7.8, -0.1, 14.0);
  midRearArch.rotation.y = Math.PI + 0.30;

  const farRearArch = buildSanctuaryArch(2.2, 3.5, ruinMat, false);
  farRearArch.position.set(-6.5, -0.1, 22.8);
  farRearArch.rotation.y = Math.PI - 0.22;

  const sidePillarW = buildGothicPillar(3.1, 0.32, ruinMat, true);
  sidePillarW.position.set(-16.2, -0.1, 2.5);
  const sidePillarE = buildGothicPillar(2.9, 0.30, ruinMat, true);
  sidePillarE.position.set(16.8, -0.1, -3.2);

  ruinsGroup.add(midFrontArch, farFrontArch, midRearArch, farRearArch, sidePillarW, sidePillarE);
  root.add(ruinsGroup);

  const astrolabeGroup = new THREE.Group();
  astrolabeGroup.position.set(9.8, 3.8, -18.5);
  const astroDarkMat = createStructureMistMaterial(0x080d19, structureFogUniforms);
  const astroCore = new THREE.Mesh(new THREE.SphereGeometry(0.65, 20, 16), ruinMat);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.08, 10, 48), astroDarkMat);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.06, 10, 44), astroDarkMat);
  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.045, 8, 36), astroDarkMat);
  ring1.rotation.set(0.45, 0.2, 0.3);
  ring2.rotation.set(-0.6, 0.8, 0.1);
  ring3.rotation.set(0.9, -0.35, 0.5);
  astrolabeGroup.add(astroCore, ring1, ring2, ring3);
  root.add(astrolabeGroup);

  // Kept hidden: eliminates any secondary floor disc cutting across the mirror water
  const groundMistMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHorizonFogColor: { value: initialHorizon.clone() },
      uCrestColor: { value: new THREE.Color(0x28364e) },
      uOpacity: { value: 0.0 },
      uScale: { value: 0.15 },
      uSpeed: { value: 0.04 },
      uFogDensity: { value: 0.032 },
    },
    vertexShader: GROUND_MIST_VERTEX_SHADER,
    fragmentShader: GROUND_MIST_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
  const groundMistMesh = new THREE.Mesh(new THREE.PlaneGeometry(4, 4, 1, 1), groundMistMat);
  groundMistMesh.visible = false;
  root.add(groundMistMesh);

  // Kept hidden: avoids floor-intersecting cylinder seams over water (replaced by continuous volumetric sky/water fog)
  const mistArcs: THREE.Mesh[] = [];
  const mistArcMats: THREE.ShaderMaterial[] = [];
  const mistConfigs = [
    { y: 2.0, r: 15.5, h: 5.0, speed: 0.042, opacity: 0.0, seed: 1.3 },
    { y: 2.9, r: 23.5, h: 6.8, speed: -0.028, opacity: 0.0, seed: 5.1 },
  ];
  for (let idx = 0; idx < mistConfigs.length; idx++) {
    const cfg = mistConfigs[idx];
    const mMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: cfg.speed },
        uOpacity: { value: cfg.opacity },
        uHorizonFogColor: { value: initialHorizon.clone() },
        uCrestColor: { value: new THREE.Color(0x283750) },
        uArcFade: { value: 0.0 },
        uSeedOffset: { value: cfg.seed },
      },
      vertexShader: MIST_ARC_VERTEX_SHADER,
      fragmentShader: MIST_ARC_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
    });
    const mMesh = new THREE.Mesh(new THREE.CylinderGeometry(cfg.r, cfg.r, cfg.h, 64, 1, true), mMat);
    mMesh.position.set(0, cfg.y, 0);
    mMesh.visible = false;
    mMesh.renderOrder = 4 - idx;
    root.add(mMesh);
    mistArcs.push(mMesh);
    mistArcMats.push(mMat);
  }

  // Layer 2c: Close volumetric-style 3D fog banks in party_setup (start right behind heroes, Z-clipped cleanly by waterMesh)
  const partyMistArcs: THREE.Mesh[] = [];
  const partyMistArcMats: THREE.ShaderMaterial[] = [];
  const partyArcConfigs = [
    { y: 1.70, r: 4.8, h: 4.6, speed: 0.052, opacity: 0.32, seed: 2.2 },
    { y: 2.25, r: 7.4, h: 5.7, speed: -0.038, opacity: 0.44, seed: 7.4 },
    { y: 2.85, r: 10.8, h: 6.9, speed: 0.028, opacity: 0.56, seed: 12.1 },
    { y: 3.45, r: 15.6, h: 8.1, speed: -0.020, opacity: 0.66, seed: 18.6 },
    { y: 4.10, r: 22.0, h: 9.4, speed: 0.014, opacity: 0.74, seed: 24.3 },
  ];
  for (let idx = 0; idx < partyArcConfigs.length; idx++) {
    const cfg = partyArcConfigs[idx];
    const pMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: cfg.speed },
        uOpacity: { value: cfg.opacity },
        uHorizonFogColor: { value: initialHorizon.clone() },
        uCrestColor: { value: new THREE.Color(0x4a5e7d) },
        uArcFade: { value: 1.0 },
        uSeedOffset: { value: cfg.seed },
      },
      vertexShader: MIST_ARC_VERTEX_SHADER,
      fragmentShader: MIST_ARC_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(cfg.r, cfg.r, cfg.h, 64, 1, true, Math.PI * 0.48, Math.PI * 1.04),
      pMat
    );
    pMesh.position.set(0, cfg.y, 0);
    pMesh.visible = false;
    pMesh.renderOrder = 9 - idx;
    root.add(pMesh);
    partyMistArcs.push(pMesh);
    partyMistArcMats.push(pMat);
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
      angle: i * ((Math.PI * 2) / 3) - 0.8,
      startY: 11.5 + (i % 2) * 2.5,
      tanSpeed: 0.42,
      vy: -7.5,
    });
  }

  // Planar reflection pass onto waterMesh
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

    waterMesh.visible = false;
    sigilGroup.visible = false;
    groundMistMesh.visible = false;
    for (const m of mistArcs) m.visible = false;
    for (const p of partyMistArcs) p.visible = false;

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
    sigilGroup.visible = false;
    groundMistMesh.visible = false;
    for (const m of mistArcs) m.visible = false;
    for (const p of partyMistArcs) p.visible = false;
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
    mistArcs,
    mistArcMats,
    partyMistArcs,
    partyMistArcMats,
    structureFogUniforms,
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

  const horizonColor = new THREE.Color(getAstralHorizonHex(heroId, stage.partyVistaActive));
  stage.waterMat.uniforms.uHorizonFogColor.value.copy(horizonColor);
  stage.skyMat.uniforms.uHorizonColor.value.copy(horizonColor);
  stage.zoneVistaMat.uniforms.uFogColor.value.copy(horizonColor);
  stage.groundMistMat.uniforms.uHorizonFogColor.value.copy(horizonColor);
  stage.structureFogUniforms.uCustomFogColor.value.copy(horizonColor);
  stage.structureFogUniforms.uRimColor.value.setHex(hex);

  const waterDensity = stage.partyVistaActive ? 0.145 : 0.042;
  stage.waterMat.uniforms.uWaterFogDensity.value = waterDensity;
  stage.groundMistMat.uniforms.uFogDensity.value = waterDensity;
  stage.structureFogUniforms.uCustomFogDensity.value = stage.partyVistaActive ? 0.14 : 0.048;

  if (stage.partyVistaActive) {
    const mistCrest = new THREE.Color(0x465a78);
    stage.groundMistMat.uniforms.uCrestColor.value.copy(mistCrest);
    stage.groundMistMat.uniforms.uOpacity.value = 0.0;

    for (let i = 0; i < stage.mistArcMats.length; i++) {
      stage.mistArcMats[i].uniforms.uHorizonFogColor.value.copy(horizonColor);
      stage.mistArcMats[i].uniforms.uCrestColor.value.copy(mistCrest);
      stage.mistArcMats[i].uniforms.uOpacity.value = 0.0;
      if (stage.mistArcs[i]) stage.mistArcs[i].visible = false;
    }

    for (let i = 0; i < stage.partyMistArcMats.length; i++) {
      stage.partyMistArcMats[i].uniforms.uHorizonFogColor.value.copy(horizonColor);
      stage.partyMistArcMats[i].uniforms.uCrestColor.value.copy(mistCrest);
      stage.partyMistArcMats[i].uniforms.uOpacity.value = 0.0;
      if (stage.partyMistArcs[i]) stage.partyMistArcs[i].visible = false;
    }
  } else {
    const mistCrest = new THREE.Color(0x283750).lerp(stage.accentColor, 0.10);
    stage.groundMistMat.uniforms.uCrestColor.value.copy(mistCrest);
    stage.groundMistMat.uniforms.uOpacity.value = 0.0;

    for (let i = 0; i < stage.mistArcMats.length; i++) {
      stage.mistArcMats[i].uniforms.uHorizonFogColor.value.copy(horizonColor);
      stage.mistArcMats[i].uniforms.uCrestColor.value.copy(mistCrest);
      stage.mistArcMats[i].uniforms.uOpacity.value = 0.0;
      if (stage.mistArcs[i]) stage.mistArcs[i].visible = false;
    }
  }
}

export function setAstralPartyVista(stage: AstralStage, tex: THREE.Texture | null): void {
  const active = Boolean(tex);
  stage.partyVistaActive = active;
  stage.ruinsGroup.visible = !active;
  stage.astrolabeGroup.visible = !active;
  for (const arc of stage.mistArcs) {
    arc.visible = false;
  }
  for (const arc of stage.partyMistArcs) {
    arc.visible = false;
  }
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
  for (const arc of stage.partyMistArcs) {
    arc.visible = false;
  }
  stage.waterMat.uniforms.uPartyVistaActive.value = 0.0;
  stage.skyMat.uniforms.uPartyVistaActive.value = 0.0;
  stage.zoneVistaMat.uniforms.uTex.value = tex;
  stage.zoneVistaMat.uniforms.uHasTex.value = tex ? 1.0 : 0.0;
  stage.zoneVistaMat.uniforms.uIsPartyVista.value = 0.0;
  stage.zoneVistaMesh.visible = Boolean(tex);
}

export function triggerAstralRipple(stage: AstralStage, x: number, z: number): void {
  stage.rippleOrigin.set(x - stage.root.position.x, z - stage.root.position.z);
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

  const dx = activeX - stage.root.position.x;
  const dz = activeZ - stage.root.position.z;
  const cosR = Math.cos(-stage.root.rotation.y);
  const sinR = Math.sin(-stage.root.rotation.y);
  const localX = dx * cosR - dz * sinR;
  const localZ = dx * sinR + dz * cosR;

  stage.waterMat.uniforms.uTime.value = time;
  stage.waterMat.uniforms.uActiveHero.value.set(localX, localZ);
  stage.waterMat.uniforms.uRippleOrigin.value.copy(stage.rippleOrigin);
  stage.waterMat.uniforms.uRippleAge.value = stage.rippleTime;
  stage.waterMat.uniforms.uDetailLevel.value = waterShadersEnabled ? 1.0 : 0.35;

  stage.skyMat.uniforms.uTime.value = time;
  stage.zoneVistaMat.uniforms.uTime.value = time;
  stage.groundMistMat.uniforms.uTime.value = time;

  stage.sigilGroup.visible = false;

  for (const mm of stage.mistArcMats) {
    mm.uniforms.uTime.value = time;
  }
  for (const pm of stage.partyMistArcMats) {
    pm.uniforms.uTime.value = time;
  }

  if (stage.astrolabeRings[0]) stage.astrolabeRings[0].rotation.z += dt * 0.14;
  if (stage.astrolabeRings[1]) stage.astrolabeRings[1].rotation.y -= dt * 0.19;
  if (stage.astrolabeRings[2]) stage.astrolabeRings[2].rotation.x += dt * 0.24;

  const meteorR = 31.0;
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
      m.angle = Math.random() * Math.PI * 2;
      m.startY = 10.5 + Math.random() * 5.0;
    } else {
      const a = m.angle + m.tanSpeed * m.timer;
      m.mesh.position.set(Math.sin(a) * meteorR, m.startY + m.vy * m.timer, Math.cos(a) * meteorR);
      m.mesh.rotation.y = a;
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
