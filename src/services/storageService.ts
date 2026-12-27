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
/** Safe chunk size leaving headroom for UTF-8 encoding boundaries. */
const SAFE_CHUNK_BYTES = 3500;
/** Timeout guard so CloudStorage calls never hang hydration forever. */
const CLOUD_TIMEOUT_MS = 5000;
const CHUNK_SUFFIX = '__c';

export type StorageMode = 'local' | 'telegram';

/** Contract shared by both subject modules. */
export interface NmtStorageAdapter {
  getItem: (key: string) => string | null | Promise<string | null>;
  setItem: (key: string, value: string) => void | Promise<void>;
  removeItem?: (key: string) => void | Promise<void>;
}

interface ChunkManifest {
  __nmtChunks: number;
}

const textEncoder = new TextEncoder();

function utf8ByteLength(str: string): number {
  return textEncoder.encode(str).length;
}

function chunkByUtf8Bytes(str: string, maxBytes: number): string[] {
  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of str) {
    const chBytes = utf8ByteLength(ch);
    if (currentBytes + chBytes > maxBytes && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }

  if (current.length > 0 || chunks.length === 0) {
    chunks.push(current);
  }
  return chunks;
}

function parseChunkManifest(raw: string | null): ChunkManifest | null {
  if (!raw || !raw.startsWith('{"__nmtChunks":')) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ChunkManifest>;
    if (
      parsed &&
      typeof parsed.__nmtChunks === 'number' &&
      Number.isInteger(parsed.__nmtChunks) &&
      parsed.__nmtChunks > 0
    ) {
      return { __nmtChunks: parsed.__nmtChunks };
    }
  } catch {
    /* not a manifest */
  }
  return null;
}

function telegramWebApp(): any {
  if (typeof window === 'undefined') return undefined;
  return (window as any).Telegram?.WebApp;
}

function telegramCloud(): any {
  return telegramWebApp()?.CloudStorage;
}

function cloudGetRaw(cloud: any, fullKey: string): Promise<string | null> {
  return new Promise<string | null>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, CLOUD_TIMEOUT_MS);

    try {
      cloud.getItem(fullKey, (err: unknown, value?: string | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) {
          console.warn('[storageService] CloudStorage getItem failed', fullKey, err);
          resolve(null);
          return;
        }
        resolve(typeof value === 'string' && value.length > 0 ? value : null);
      });
    } catch (err) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        console.warn('[storageService] CloudStorage getItem threw', fullKey, err);
        resolve(null);
      }
    }
  });
}

function cloudSetRaw(cloud: any, fullKey: string, value: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(`CloudStorage setItem timeout for "${fullKey}"`));
      }
    }, CLOUD_TIMEOUT_MS);

    try {
      cloud.setItem(fullKey, value, (err?: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) reject(err);
        else resolve();
      });
    } catch (err) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    }
  });
}

function cloudRemoveRaw(cloud: any, fullKey: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve();
      }
    }, CLOUD_TIMEOUT_MS);

    try {
      cloud.removeItem(fullKey, (err?: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) reject(err);
        else resolve();
      });
    } catch (err) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    }
  });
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

  async getItem(key: string): Promise<string | null> {
    const cloud = telegramCloud();
    if (!cloud) return null;

    const fullKey = this.prefix + key;
    const raw = await cloudGetRaw(cloud, fullKey);
    if (!raw) return null;

    const manifest = parseChunkManifest(raw);
    if (!manifest) return raw;

    const chunkKeys = Array.from(
      { length: manifest.__nmtChunks },
      (_, idx) => `${fullKey}${CHUNK_SUFFIX}${idx}`
    );
    const parts = await Promise.all(chunkKeys.map((ck) => cloudGetRaw(cloud, ck)));
    if (parts.some((p) => p === null)) {
      console.warn('[storageService] incomplete chunked payload for', fullKey);
      return null;
    }
    return parts.join('');
  }

  async setItem(key: string, value: string): Promise<void> {
    const cloud = telegramCloud();
    if (!cloud) return;

    const fullKey = this.prefix + key;
    const bytes = utf8ByteLength(value);

    if (bytes <= SAFE_CHUNK_BYTES) {
      await cloudSetRaw(cloud, fullKey, value);
      return;
    }

    const chunks = chunkByUtf8Bytes(value, SAFE_CHUNK_BYTES);
    for (const chunk of chunks) {
      if (utf8ByteLength(chunk) > MAX_VALUE_BYTES) {
        throw new Error(`CloudStorage chunk exceeds ${MAX_VALUE_BYTES} bytes`);
      }
    }

    await Promise.all(
      chunks.map((chunk, idx) => cloudSetRaw(cloud, `${fullKey}${CHUNK_SUFFIX}${idx}`, chunk))
    );
    const manifest: ChunkManifest = { __nmtChunks: chunks.length };
    await cloudSetRaw(cloud, fullKey, JSON.stringify(manifest));
  }

  async removeItem(key: string): Promise<void> {
    const cloud = telegramCloud();
    if (!cloud) return;

    const fullKey = this.prefix + key;
    const raw = await cloudGetRaw(cloud, fullKey);
    const manifest = parseChunkManifest(raw);

    if (manifest) {
      const chunkKeys = Array.from(
        { length: manifest.__nmtChunks },
        (_, idx) => `${fullKey}${CHUNK_SUFFIX}${idx}`
      );
      await Promise.all(chunkKeys.map((ck) => cloudRemoveRaw(cloud, ck).catch(() => undefined)));
    }

    await cloudRemoveRaw(cloud, fullKey);
  }
}

/* -------------------------------------------------------------- service */

export class StorageService implements NmtStorageAdapter {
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
    const tg = telegramWebApp();
    if (!tg?.CloudStorage) return false;
    const inTelegramContext =
      Boolean(tg.initData) || (Boolean(tg.platform) && tg.platform !== 'unknown');
    const supportsCloudStorage =
      typeof tg.isVersionAtLeast === 'function' ? tg.isVersionAtLeast('6.9') : true;
    return inTelegramContext && supportsCloudStorage;
  }

  private adapter(): NmtStorageAdapter {
    return this.mode === 'telegram'
      ? new TelegramCloudStorageAdapter(this.prefix)
      : new LocalStorageAdapter(this.prefix);
  }

  getItem = (key: string): string | null | Promise<string | null> => {
    return this.adapter().getItem(key);
  };

  setItem = (key: string, value: string): void | Promise<void> => {
    return this.adapter().setItem(key, value);
  };

  removeItem = (key: string): void | Promise<void> => {
    const adapter = this.adapter();
    return adapter.removeItem ? adapter.removeItem(key) : undefined;
  };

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
  const resolvedMode = mode ?? storageService.getStorageMode();
  return resolvedMode === 'telegram'
    ? new TelegramCloudStorageAdapter(DEFAULT_STORAGE_PREFIX)
    : new LocalStorageAdapter(DEFAULT_STORAGE_PREFIX);
}
