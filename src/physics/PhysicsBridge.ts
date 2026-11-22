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
      // Dynamic URL prevents Vite/Rollup from failing when wasm-pack hasn't been run in Web Preview
      const pkgPath = '../wasm/pkg/wasm_physics.js';
      const mod = (await import(/* @vite-ignore */ pkgPath)) as WasmPhysicsModule;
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
