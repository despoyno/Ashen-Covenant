import type { EnemyType, HeroId, SecondaryWeaponId } from './types';

export interface GameEvents {
  'combat:hit': {
    x: number;
    z: number;
    damage: number;
    tier: 'normal' | 'crit' | 'super';
    isBoss: boolean;
    enemyType: EnemyType;
  };
  'combat:kill': {
    x: number;
    z: number;
    enemyType: EnemyType;
    isElite: boolean;
    isBoss: boolean;
  };
  'combat:playerHit': {
    amount: number;
    blocked: boolean;
  };
  'combat:dash': {
    x: number;
    z: number;
    nearEnemies: number;
  };
  'combat:ult': {
    heroId: HeroId;
    x: number;
    z: number;
  };
  'pickup:xp': {
    value: number;
  };
  'pickup:gold': {
    value: number;
  };
  'levelup:open': {
    level: number;
  };
  'levelup:close': {
    choiceId: string;
  };
  'weapon:evolved': {
    weaponId: SecondaryWeaponId | string;
  };
  'camera:trauma': {
    amount: number;
    dirX?: number;
    dirZ?: number;
  };
  'combat:hitstop': {
    durationMs: number;
  };
  'run:quicksave': {
    slotId: number;
  };
}

type EventKey = keyof GameEvents;
type Listener<K extends EventKey> = (payload: GameEvents[K]) => void;

export class TypedEventBus {
  private listeners = new Map<EventKey, Set<Listener<EventKey>>>();

  on<K extends EventKey>(event: K, fn: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Listener<EventKey>);
    return () => {
      set?.delete(fn as Listener<EventKey>);
    };
  }

  emit<K extends EventKey>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;
    for (const fn of set) {
      (fn as Listener<K>)(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}

export const gameEvents = new TypedEventBus();
