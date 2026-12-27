/**
 * Hub-level storage service.
 *
 * Implements the «Strategy» pattern: two interchangeable backends —
 * `'local'` (window.localStorage) and `'telegram'` (Telegram.WebApp.CloudStorage),
 * with automatic fallback to `'local'` when Telegram is unavailable inside a TMA.
 *
 * Both subject modules (`mathematics`, `physics`) consume storage exclusively through
 * the `NmtStorageAdapter` contract, so this service only *wraps* their interfaces —
 * it never modifies module internals (isomorphism constraint).
 */

const DEFAULT_STORAGE_PREFIX = 'nmt_hub_';

/** Telegram CloudStorage hard limit: 4096 bytes per value. */
const MAX_VALUE_BYTES = 4096;

export type StorageMode = 'local' | 'telegram';

/** Contract shared by both subject modules. */
export interface NmtStorageAdapter {
  getItem: (key: string) => string | null | Promise<string | null>;
  setItem: (key: string, value: string) => void | Promise<void>;
  removeItem?: (key: string) => void | Promise<void>;
}

function telegramCloud(): any {
  if (typeof window === 'undefined') return undefined;
  return (window as any).Telegram?.WebApp?.CloudStorage;
}

/* ---------------------------------------------------------- strategies */

class LocalStorageAdapter implements NmtStorageAdapter {
  constructor(private readonly prefix: string) {}

  getItem(key: string): string | null {
    try {
      return window.localStorage.getItem(this.prefix + key);
    } catch {
      return null;
    }
  }

  setItem(key: string, value: string): void {
    try {
      window.localStorage.setItem(this.prefix + key, value);
    } catch (err) {
      console.warn('[storageService] localStorage write failed', key, err);
    }
  }

  removeItem(key: string): void {
    try {
      window.localStorage.removeItem(this.prefix + key);
    } catch {
      /* ignore */
    }
  }
}

class TelegramCloudStorageAdapter implements NmtStorageAdapter {
  constructor(private readonly prefix: string) {}

  getItem(key: string): Promise<string | null> {
    const cloud = telegramCloud();
    if (!cloud) return Promise.resolve(null);
    return new Promise<string | null>((resolve) => {
      cloud.getItem(this.prefix + key, (_err: unknown, value?: string | null) => {
        resolve(value ?? null);
      });
    });
  }

  setItem(key: string, value: string): Promise<void> {
    const cloud = telegramCloud();
    if (!cloud) return Promise.resolve();
    const bytes = new TextEncoder().encode(value).length;
    if (bytes > MAX_VALUE_BYTES) {
      console.error(
        `[storageService] value for key "${key}" is ${bytes}B which exceeds the ${MAX_VALUE_BYTES}B CloudStorage limit`
      );
      return Promise.reject(new Error(`CloudStorage value too large (${bytes} bytes)`));
    }
    return new Promise<void>((resolve, reject) => {
      cloud.setItem(this.prefix + key, value, (err?: unknown) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  removeItem(key: string): Promise<void> {
    const cloud = telegramCloud();
    if (!cloud) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      cloud.removeItem(this.prefix + key, (err?: unknown) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }
}

/* -------------------------------------------------------------- service */

export class StorageService {
  private mode: StorageMode;
  private readonly prefix: string;

  constructor(opts: { mode?: StorageMode; prefix?: string } = {}) {
    this.prefix = opts.prefix ?? DEFAULT_STORAGE_PREFIX;
    const requested = opts.mode ?? (this.isTelegramAvailable() ? 'telegram' : 'local');
    this.mode = requested === 'telegram' && !this.isTelegramAvailable() ? 'local' : requested;

    if (opts.mode === 'telegram' && this.mode !== 'telegram') {
      console.warn('[storageService] telegram mode requested but unavailable; falling back to local');
    }
    console.log(
      `[storageService] initialized mode=${this.mode} telegramAvailable=${this.isTelegramAvailable()}`
    );
  }

  getStorageMode(): StorageMode {
    return this.mode;
  }

  setStorageMode(next: StorageMode): void {
    if (next === this.mode) return;
    if (next === 'telegram' && !this.isTelegramAvailable()) {
      console.warn('[storageService] cannot switch to telegram: unavailable');
      return;
    }
    console.log(`[storageService] mode ${this.mode} -> ${next}`);
    this.mode = next;
  }

  isTelegramAvailable(): boolean {
    return Boolean(telegramCloud());
  }

  private adapter(): NmtStorageAdapter {
    return this.mode === 'telegram'
      ? new TelegramCloudStorageAdapter(this.prefix)
      : new LocalStorageAdapter(this.prefix);
  }

  getItem(key: string): string | null | Promise<string | null> {
    return this.adapter().getItem(key);
  }

  setItem(key: string, value: string): void | Promise<void> {
    return this.adapter().setItem(key, value);
  }

  removeItem(key: string): void | Promise<void> {
    const adapter = this.adapter();
    return adapter.removeItem ? adapter.removeItem(key) : undefined;
  }

  /** Number of localStorage keys living under this service prefix (fallback meter). */
  keyCount(): number {
    try {
      let count = 0;
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(this.prefix)) count += 1;
      }
      return count;
    } catch {
      return 0;
    }
  }
}


/** Singleton used across the hub. */
export const storageService = new StorageService();

/** Build an adapter bound to the current mode (drop-in for module props). */
export function createStorageAdapter(mode?: StorageMode): NmtStorageAdapter {
  return mode === 'telegram' ? new TelegramCloudStorageAdapter(DEFAULT_STORAGE_PREFIX) : new LocalStorageAdapter(DEFAULT_STORAGE_PREFIX);
}
