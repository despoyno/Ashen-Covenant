import * as THREE from 'three/webgpu';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { HeroId, PauseEmoteKind } from '../core/types';

interface ModelManifest {
  heroes?: Partial<Record<HeroId, string>>;
  enemies?: Record<string, string>;
}

export interface LoadedGlbHero {
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction>;
  currentAction: THREE.AnimationAction | null;
  clothMeshes: THREE.Mesh[];
  emissiveMaterials: THREE.MeshStandardMaterial[];
}

class AssetModelLoader {
  private loader = new GLTFLoader();
  private manifestPromise: Promise<ModelManifest> | null = null;
  private gltfCache = new Map<string, GLTF>();

  async getManifest(): Promise<ModelManifest> {
    if (!this.manifestPromise) {
      this.manifestPromise = fetch('/models/manifest.json')
        .then((res) => (res.ok ? (res.json() as Promise<ModelManifest>) : {}))
        .catch(() => ({}));
    }
    return this.manifestPromise;
  }

  async tryLoadHeroGlb(heroId: HeroId): Promise<LoadedGlbHero | null> {
    const manifest = await this.getManifest();
    const url = manifest.heroes?.[heroId];
    if (!url) return null;

    try {
      let gltf = this.gltfCache.get(url);
      if (!gltf) {
        gltf = await this.loader.loadAsync(url);
        this.gltfCache.set(url, gltf);
      }

      const sceneClone = gltf.scene.clone(true);
      const box = new THREE.Box3().setFromObject(sceneClone);
      const size = new THREE.Vector3();
      box.getSize(size);
      const targetHeight = 1.9;
      const scale = size.y > 0.01 ? targetHeight / size.y : 1;
      sceneClone.scale.setScalar(scale);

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

          const nameLower = mesh.name.toLowerCase();
          if (
            nameLower.includes('cape') ||
            nameLower.includes('cloth') ||
            nameLower.includes('robe') ||
            nameLower.includes('skirt') ||
            nameLower.includes('cloak')
          ) {
            clothMeshes.push(mesh);
          }

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (mat && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
              const std = mat as THREE.MeshStandardMaterial;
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
        const idle = actions['idle'] ?? actions[Object.keys(actions)[0]];
        idle?.play();
        return {
          root,
          mixer,
          actions,
          currentAction: idle ?? null,
          clothMeshes,
          emissiveMaterials,
        };
      }

      return {
        root,
        mixer: null,
        actions,
        currentAction: null,
        clothMeshes,
        emissiveMaterials,
      };
    } catch (err) {
      console.warn(`[AssetModelLoader] Failed to load hero GLB (${url}), falling back to procedural rig:`, err);
      return null;
    }
  }

  playGlbState(
    glb: LoadedGlbHero,
    state: 'idle' | 'walk' | 'attack' | PauseEmoteKind
  ): void {
    if (!glb.mixer) return;
    const candidates: Record<string, string[]> = {
      idle: ['idle', 'stand', 'breath'],
      walk: ['walk', 'run', 'sprint'],
      attack: ['attack', 'slash', 'cast'],
      check_boot: ['inspect', 'boot', 'idle'],
      inspect_weapon: ['inspect_weapon', 'weapon', 'idle'],
      pray: ['pray', 'kneel', 'idle'],
      cast_runes: ['cast', 'spell', 'pray', 'idle'],
    };
    const keys = candidates[state] ?? ['idle'];
    let target: THREE.AnimationAction | null = null;
    for (const k of keys) {
      for (const actName of Object.keys(glb.actions)) {
        if (actName.includes(k)) {
          target = glb.actions[actName];
          break;
        }
      }
      if (target) break;
    }
    if (target && target !== glb.currentAction) {
      glb.currentAction?.fadeOut(0.18);
      target.reset().fadeIn(0.18).play();
      glb.currentAction = target;
    }
  }
}

export const assetModelLoader = new AssetModelLoader();
