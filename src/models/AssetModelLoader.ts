import * as THREE from 'three/webgpu';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { HeroId, PartyAnimState, PauseEmoteKind } from '../core/types';

interface ModelManifest {
  heroes?: Partial<Record<HeroId, string>>;
  enemies?: Record<string, string>;
}

export type GlbAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'attack'
  | 'ult'
  | 'pose'
  | 'in'
  | 'out'
  | PauseEmoteKind;

export interface LoadedGlbHero {
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction>;
  currentAction: THREE.AnimationAction | null;
  currentStateKey: string;
  clothMeshes: THREE.Mesh[];
  emissiveMaterials: THREE.MeshStandardMaterial[];
}

class AssetModelLoader {
  private loader = new GLTFLoader();
  private manifestPromise: Promise<ModelManifest> | null = null;
  private gltfCache = new Map<string, GLTF>();
  private inFlight = new Map<string, Promise<GLTF>>();

  async getManifest(): Promise<ModelManifest> {
    if (!this.manifestPromise) {
      this.manifestPromise = fetch('/models/manifest.json', { cache: 'no-store' })
        .then((res) => (res.ok ? (res.json() as Promise<ModelManifest>) : {}))
        .catch(() => ({}));
    }
    return this.manifestPromise;
  }

  async preloadAll(): Promise<void> {
    const manifest = await this.getManifest();
    const urls = Object.values(manifest.heroes ?? {}).filter((u): u is string => Boolean(u));
    await Promise.allSettled(urls.map((u) => this.loadCachedGltf(u)));
  }

  private loadCachedGltf(url: string): Promise<GLTF> {
    const cached = this.gltfCache.get(url);
    if (cached) return Promise.resolve(cached);

    const existing = this.inFlight.get(url);
    if (existing) return existing;

    const promise = this.loader
      .loadAsync(url)
      .then((gltf) => {
        this.gltfCache.set(url, gltf);
        this.inFlight.delete(url);
        return gltf;
      })
      .catch((err) => {
        this.inFlight.delete(url);
        throw err;
      });
    this.inFlight.set(url, promise);
    return promise;
  }

  async tryLoadHeroGlb(heroId: HeroId): Promise<LoadedGlbHero | null> {
    const manifest = await this.getManifest();
    const url = manifest.heroes?.[heroId];
    if (!url) return null;

    try {
      const gltf = await this.loadCachedGltf(url);
      // SkeletonUtils.clone preserves SkinnedMesh bone bindings cleanly
      const sceneClone = SkeletonUtils.clone(gltf.scene) as THREE.Group;
      sceneClone.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(sceneClone);
      const size = new THREE.Vector3();
      box.getSize(size);
      const targetHeight = 1.9;
      const scale = size.y > 0.05 ? targetHeight / size.y : 1;
      sceneClone.scale.setScalar(scale);
      sceneClone.updateMatrixWorld(true);

      // Re-ground bottom center at y = 0
      const normalizedBox = new THREE.Box3().setFromObject(sceneClone);
      const center = new THREE.Vector3();
      normalizedBox.getCenter(center);
      sceneClone.position.set(-center.x, -normalizedBox.min.y, -center.z);

      const clothMeshes: THREE.Mesh[] = [];
      const emissiveMaterials: THREE.MeshStandardMaterial[] = [];

      sceneClone.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;

          const isSkinned = Boolean((mesh as THREE.SkinnedMesh).isSkinnedMesh);
          if (isSkinned) {
            mesh.frustumCulled = false;
          }

          const nameLower = mesh.name.toLowerCase();
          if (
            !isSkinned &&
            (nameLower.includes('cape') ||
              nameLower.includes('cloth') ||
              nameLower.includes('robe') ||
              nameLower.includes('skirt') ||
              nameLower.includes('cloak'))
          ) {
            clothMeshes.push(mesh);
          }

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (!mat) continue;
            const std = mat as THREE.MeshStandardMaterial;
            const matName = (std.name || '').toLowerCase();

            if (matName.includes('hair')) {
              std.alphaTest = 0.18;
              std.depthWrite = true;
              std.side = THREE.DoubleSide;
              std.envMapIntensity = 0.6;
              std.needsUpdate = true;
            } else if (matName.includes('eye_lens')) {
              std.transparent = true;
              std.depthWrite = false;
              std.opacity = 0.22;
              std.needsUpdate = true;
            } else if (matName.includes('skin')) {
              std.envMapIntensity = 0.55;
              std.needsUpdate = true;
            } else {
              std.envMapIntensity = 0.9;
            }

            if (std.isMeshStandardMaterial) {
              if (std.emissiveMap || std.emissiveIntensity > 0.05 || nameLower.includes('rune')) {
                std.emissiveIntensity = Math.max(std.emissiveIntensity, 1.8);
                emissiveMaterials.push(std);
              }
            }
          }
        }
      });

      const root = new THREE.Group();
      root.add(sceneClone);

      let mixer: THREE.AnimationMixer | null = null;
      const actions: Record<string, THREE.AnimationAction> = {};
      if (gltf.animations && gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(sceneClone);
        for (const clip of gltf.animations) {
          actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
        }
        const idle =
          actions['idle'] ?? actions['girl_idle'] ?? actions[Object.keys(actions)[0]];
        idle?.play();
        return {
          root,
          mixer,
          actions,
          currentAction: idle ?? null,
          currentStateKey: 'idle',
          clothMeshes,
          emissiveMaterials,
        };
      }

      return {
        root,
        mixer: null,
        actions,
        currentAction: null,
        currentStateKey: 'idle',
        clothMeshes,
        emissiveMaterials,
      };
    } catch (err) {
      console.warn(`[AssetModelLoader] Failed to load hero GLB (${url}), falling back to procedural rig:`, err);
      return null;
    }
  }

  private findAction(
    actions: Record<string, THREE.AnimationAction>,
    candidates: string[]
  ): THREE.AnimationAction | null {
    // 1. Exact match first
    for (const k of candidates) {
      if (actions[k]) return actions[k];
    }
    // 2. Substring fallback
    const allKeys = Object.keys(actions);
    for (const k of candidates) {
      for (const actName of allKeys) {
        if (actName.includes(k)) return actions[actName];
      }
    }
    return null;
  }

  playGlbState(
    glb: LoadedGlbHero,
    state: GlbAnimState,
    variant = 0
  ): void {
    if (!glb.mixer) return;
    const stateTag = state === 'pose' || state === 'in' ? `${state}_${variant}` : state;
    if (glb.currentStateKey === stateTag) return;

    const posePool = ['girl_idle_1', 'girl_idle', 'girl_idle_2', 'idle_rare_1', 'idle_rare_3'];
    const pickedPose = posePool[Math.abs(variant) % posePool.length];

    const candidates: Record<string, string[]> = {
      idle: ['idle', 'stand', 'breath'],
      out: ['idle', 'stand'],
      in: [pickedPose, 'girl_idle', 'girl_idle_1', 'idle'],
      pose: [pickedPose, 'girl_idle', 'girl_idle_2', 'idle'],
      walk: ['run', 'walk', 'sprint'],
      run: ['run', 'walk', 'sprint'],
      attack: ['ult', 'attack', 'slash', 'cast'],
      ult: ['ult', 'attack', 'slash'],
      check_boot: ['idle_rare_2', 'idle_rare_5', 'inspect', 'idle'],
      inspect_weapon: ['idle_rare_1', 'idle_rare_6', 'inspect_weapon', 'idle'],
      pray: ['idle_rare_3', 'girl_idle_2', 'pray', 'idle'],
      cast_runes: ['idle_rare_5', 'girl_idle_1', 'cast', 'idle'],
    };

    const keys = candidates[state] ?? ['idle'];
    const target = this.findAction(glb.actions, keys);
    glb.currentStateKey = stateTag;

    if (target && target !== glb.currentAction) {
      glb.currentAction?.fadeOut(0.22);
      target.reset().fadeIn(0.22).play();
      glb.currentAction = target;
    }
  }

  mapPartyState(partyState: PartyAnimState): GlbAnimState {
    if (partyState === 'in') return 'in';
    if (partyState === 'pose') return 'pose';
    if (partyState === 'out') return 'out';
    return 'idle';
  }
}

export const assetModelLoader = new AssetModelLoader();
