export type PhysicsBackendKind = 'wasm' | 'typescript-fallback';

interface WasmPhysicsModule {
  default: () => Promise<unknown>;
  init_physics: () => string;
}

class PhysicsBridge {
  public backend: PhysicsBackendKind = 'typescript-fallback';
  public engineBanner = 'SpatialHash Engine (TS Preview Runtime — ready for wasm-pack)';

  async tryLoadWasm(): Promise<PhysicsBackendKind> {
    try {
      const wasmModules =
        typeof (import.meta as { glob?: (pattern: string) => Record<string, () => Promise<unknown>> }).glob ===
        'function'
          ? (
              import.meta as { glob: (pattern: string) => Record<string, () => Promise<unknown>> }
            ).glob('../wasm/pkg/wasm_physics.js')
          : {};
      const loader = wasmModules['../wasm/pkg/wasm_physics.js'];
      if (!loader) {
        this.backend = 'typescript-fallback';
        return 'typescript-fallback';
      }
      const mod = (await loader()) as WasmPhysicsModule;
      await mod.default();
      this.backend = 'wasm';
      this.engineBanner = mod.init_physics();
      return 'wasm';
    } catch {
      this.backend = 'typescript-fallback';
      return 'typescript-fallback';
    }
  }
}

export const physicsBridge = new PhysicsBridge();
