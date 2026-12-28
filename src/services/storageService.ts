/**
 * Hub-level storage service.
 *
 * Implements the «Strategy» pattern: `'api'` (SQLite + HTTP API via TMA initData),
 * `'local'` (SSR-safe window.localStorage), and legacy `'telegram'` (CloudStorage,
 * also reused for one-time chunk-aware migration).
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

const MIGRATION_MARKER_KEY = 'migrated_from_cloud_v1';
const DEFAULT_DEBOUNCE_MS = 300;
const KEEPALIVE_MAX_BYTES = 60_000;
const LEGACY_KEYS = [
  'math_state_v2',
  'math_variant_progress_v1',
  'nmt_math_lab_progress_v1',
  'physics_templates_progress_v1',
  'physics_trainer_progress_v1',
  'physics_official_answers_v1',
  'active_subject_v1',
] as const;

export type StorageMode = 'local' | 'telegram' | 'api';
export type StorageNamespace = 'math' | 'physics' | 'shared';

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

export function parseStorageKey(logicalKey: string): { namespace: StorageNamespace; key: string } {
  if (logicalKey.startsWith('math_')) {
    return { namespace: 'math', key: logicalKey.slice(5) };
  }
  if (logicalKey.startsWith('physics_')) {
    return { namespace: 'physics', key: logicalKey.slice(8) };
  }
  if (logicalKey === 'nmt_math_lab_progress_v1') {
    return { namespace: 'math', key: 'legacy_progress_v1' };
  }
  return { namespace: 'shared', key: logicalKey };
}

export function formatLogicalKey(namespace: StorageNamespace, key: string): string {
  if (namespace === 'math') {
    return key === 'legacy_progress_v1' ? 'nmt_math_lab_progress_v1' : `math_${key}`;
  }
  if (namespace === 'physics') return `physics_${key}`;
  return key;
}

function safeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function getTelegramInitData(): string | null {
  const raw = telegramWebApp()?.initData;
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

class LocalStorageAdapter implements NmtStorageAdapter {
  constructor(private readonly prefix: string) {}

  getItem(key: string): string | null {
    const ls = safeLocalStorage();
    if (!ls) return null;
    try {
      return ls.getItem(this.prefix + key);
    } catch {
      return null;
    }
  }

  setItem(key: string, value: string): void {
    const ls = safeLocalStorage();
    if (!ls) return;
    try {
      ls.setItem(this.prefix + key, value);
    } catch (err) {
      console.warn('[storageService] localStorage write failed', key, err);
    }
  }

  removeItem(key: string): void {
    const ls = safeLocalStorage();
    if (!ls) return;
    try {
      ls.removeItem(this.prefix + key);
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

export interface ApiSqliteAdapterOptions {
  prefix?: string;
  baseUrl?: string;
  debounceMs?: number;
  fetchImpl?: typeof fetch;
  getInitData?: () => string | null;
  readLegacyCloudItem?: (fullKey: string) => Promise<string | null>;
  readLegacyLocalItem?: (fullKey: string) => string | null;
  onUnauthorized?: () => void;
}

export class ApiSqliteStorageAdapter implements NmtStorageAdapter {
  private readonly prefix: string;
  private readonly baseUrl: string;
  private readonly debounceMs: number;
  private readonly fetchImpl?: typeof fetch;
  private readonly getInitData: () => string | null;
  private readonly readLegacyCloudItem: (fullKey: string) => Promise<string | null>;
  private readonly readLegacyLocalItem: (fullKey: string) => string | null;
  private readonly onUnauthorized?: () => void;

  private readonly cache = new Map<string, string>();
  private readonly dirty = new Map<
    string,
    { namespace: StorageNamespace; key: string; value: string; updatedAt: number }
  >();
  private preloadPromise: Promise<void> | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private hydratedFromServer = false;

  constructor(opts: ApiSqliteAdapterOptions = {}) {
    this.prefix = opts.prefix ?? DEFAULT_STORAGE_PREFIX;
    this.baseUrl = (opts.baseUrl ?? '').replace(/\/+$/, '');
    this.debounceMs = opts.debounceMs ?? DEFAULT_DEBOUNCE_MS;
    this.fetchImpl =
      opts.fetchImpl ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
    this.getInitData = opts.getInitData ?? getTelegramInitData;
    this.onUnauthorized = opts.onUnauthorized;

    const cloudReader = new TelegramCloudStorageAdapter('');
    this.readLegacyCloudItem =
      opts.readLegacyCloudItem ?? ((fullKey) => cloudReader.getItem(fullKey));
    this.readLegacyLocalItem =
      opts.readLegacyLocalItem ??
      ((fullKey) => {
        const ls = safeLocalStorage();
        if (!ls) return null;
        try {
          return ls.getItem(fullKey);
        } catch {
          return null;
        }
      });

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const flushNow = () => void this.flush(true);
      window.addEventListener('pagehide', flushNow);
      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') flushNow();
        });
      }
    }
  }

  private headers(): Record<string, string> | null {
    const initData = this.getInitData();
    if (!initData) return null;
    return {
      Authorization: `tma ${initData}`,
      'Content-Type': 'application/json',
    };
  }

  private async ensurePreloaded(): Promise<void> {
    if (!this.preloadPromise) {
      this.preloadPromise = this.preload();
    }
    return this.preloadPromise;
  }

  private async preload(): Promise<void> {
    const headers = this.headers();
    if (!headers || !this.fetchImpl) return;

    try {
      const res = await this.fetchImpl(`${this.baseUrl}/api/storage`, { method: 'GET', headers });
      if (res.status === 401) {
        this.onUnauthorized?.();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: Array<{ namespace: StorageNamespace; key: string; value: string }>;
      };
      for (const item of data.items ?? []) {
        this.cache.set(formatLogicalKey(item.namespace, item.key), item.value);
      }
      this.hydratedFromServer = true;
      if (!this.cache.has(MIGRATION_MARKER_KEY)) {
        await this.migrateLegacyIfNeeded(headers);
      }
    } catch (err) {
      console.warn('[storageService] api preload failed', err);
    }
  }

  private async migrateLegacyIfNeeded(headers: Record<string, string>): Promise<void> {
    if (!this.fetchImpl) return;
    const items: Array<{ namespace: StorageNamespace; key: string; value: string; updatedAt: number }> = [];
    const now = Date.now();

    for (const logicalKey of LEGACY_KEYS) {
      const target = parseStorageKey(logicalKey);
      const candidates =
        logicalKey === 'nmt_math_lab_progress_v1'
          ? [this.prefix + logicalKey, logicalKey]
          : [this.prefix + logicalKey];
      let value: string | null = null;
      for (const fullKey of candidates) {
        value =
          (await this.readLegacyCloudItem(fullKey).catch(() => null)) ??
          this.readLegacyLocalItem(fullKey);
        if (value !== null) break;
      }
      if (value !== null && !this.cache.has(logicalKey)) {
        this.cache.set(logicalKey, value);
        items.push({ namespace: target.namespace, key: target.key, value, updatedAt: now });
      }
    }

    const markerValue = String(now);
    this.cache.set(MIGRATION_MARKER_KEY, markerValue);
    items.push({
      namespace: 'shared',
      key: MIGRATION_MARKER_KEY,
      value: markerValue,
      updatedAt: now,
    });

    try {
      const res = await this.fetchImpl(`${this.baseUrl}/api/storage/batch`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ items, onlyIfMissing: true }),
      });
      if (res.status === 401) this.onUnauthorized?.();
    } catch (err) {
      console.warn('[storageService] legacy migration failed', err);
    }
  }

  async getItem(key: string): Promise<string | null> {
    await this.ensurePreloaded();
    return this.cache.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    // Deduplicates echo-writes (e.g. NmtMathTrainer persisting immediately after hydration).
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    const { namespace, key: scopedKey } = parseStorageKey(key);
    this.dirty.set(key, { namespace, key: scopedKey, value, updatedAt: Date.now() });
    this.scheduleFlush();
  }

  async removeItem(key: string): Promise<void> {
    this.cache.delete(key);
    this.dirty.delete(key);
    const headers = this.headers();
    if (!headers || !this.fetchImpl) return;
    const { namespace, key: scopedKey } = parseStorageKey(key);
    try {
      const res = await this.fetchImpl(
        `${this.baseUrl}/api/storage/${encodeURIComponent(namespace)}/${encodeURIComponent(scopedKey)}`,
        { method: 'DELETE', headers }
      );
      if (res.status === 401) this.onUnauthorized?.();
    } catch (err) {
      console.warn('[storageService] api removeItem failed', key, err);
    }
  }

  private scheduleFlush(): void {
    if (this.flushTimer !== null) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush(false);
    }, this.debounceMs);
  }

  async flush(keepalive = false): Promise<void> {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.dirty.size === 0) return;
    const headers = this.headers();
    if (!headers || !this.fetchImpl) return;

    const entries = [...this.dirty.entries()];
    const payload = JSON.stringify({ items: entries.map(([, item]) => item) });
    this.dirty.clear();

    try {
      const canKeepalive = keepalive && utf8ByteLength(payload) <= KEEPALIVE_MAX_BYTES;
      const res = await this.fetchImpl(`${this.baseUrl}/api/storage/batch`, {
        method: 'POST',
        headers,
        body: payload,
        keepalive: canKeepalive,
      });
      if (res.status === 401) {
        this.onUnauthorized?.();
        return;
      }
      if (!res.ok) {
        for (const [k, item] of entries) {
          if (!this.dirty.has(k)) this.dirty.set(k, item);
        }
      }
    } catch (err) {
      for (const [k, item] of entries) {
        if (!this.dirty.has(k)) this.dirty.set(k, item);
      }
      console.warn('[storageService] api batch flush failed', err);
    }
  }

  isHydrated(): boolean {
    return this.hydratedFromServer;
  }

  getCacheEntries(): Array<{ logicalKey: string; namespace: StorageNamespace; key: string; value: string }> {
    return [...this.cache.entries()].map(([logicalKey, value]) => {
      const { namespace, key } = parseStorageKey(logicalKey);
      return { logicalKey, namespace, key, value };
    });
  }

  async fetchDevStateFromServer(): Promise<unknown> {
    const headers = this.headers();
    if (!headers || !this.fetchImpl) {
      return { source: 'local-cache', items: this.getCacheEntries() };
    }
    const devRes = await this.fetchImpl(`${this.baseUrl}/api/dev/state`, { method: 'GET', headers });
    if (devRes.ok) return devRes.json();
    const storageRes = await this.fetchImpl(`${this.baseUrl}/api/storage`, { method: 'GET', headers });
    if (storageRes.ok) return storageRes.json();
    return { error: `HTTP ${devRes.status}`, items: this.getCacheEntries() };
  }
}

/* -------------------------------------------------------------- service */

export class StorageService implements NmtStorageAdapter {
  private mode: StorageMode;
  private readonly prefix: string;
  private readonly localAdapter: LocalStorageAdapter;
  private readonly telegramAdapter: TelegramCloudStorageAdapter;
  private readonly apiAdapter: ApiSqliteStorageAdapter;

  constructor(opts: { mode?: StorageMode; prefix?: string } = {}) {
    this.prefix = opts.prefix ?? DEFAULT_STORAGE_PREFIX;
    this.localAdapter = new LocalStorageAdapter(this.prefix);
    this.telegramAdapter = new TelegramCloudStorageAdapter(this.prefix);
    this.apiAdapter = new ApiSqliteStorageAdapter({
      prefix: this.prefix,
      onUnauthorized: () => {
        if (this.mode === 'api') {
          console.warn('[storageService] api auth rejected; falling back to local');
          this.mode = 'local';
        }
      },
    });

    const requested = opts.mode ?? (this.isApiAvailable() ? 'api' : 'local');
    if (requested === 'api' && !this.isApiAvailable()) {
      this.mode = 'local';
    } else if (requested === 'telegram' && !this.isTelegramAvailable()) {
      this.mode = 'local';
    } else {
      this.mode = requested;
    }

    if (opts.mode === 'telegram' && this.mode !== 'telegram') {
      console.warn('[storageService] telegram mode requested but unavailable; falling back to local');
    }
    if (opts.mode === 'api' && this.mode !== 'api') {
      console.warn('[storageService] api mode requested without initData; falling back to local');
    }
    console.log(
      `[storageService] initialized mode=${this.mode} apiAvailable=${this.isApiAvailable()} telegramAvailable=${this.isTelegramAvailable()}`
    );
  }

  getStorageMode(): StorageMode {
    return this.mode;
  }

  setStorageMode(next: StorageMode): void {
    if (next === this.mode) return;
    if (next === 'api' && !this.isApiAvailable()) {
      console.warn('[storageService] cannot switch to api: initData unavailable');
      return;
    }
    if (next === 'telegram' && !this.isTelegramAvailable()) {
      console.warn('[storageService] cannot switch to telegram: unavailable');
      return;
    }
    console.log(`[storageService] mode ${this.mode} -> ${next}`);
    this.mode = next;
  }

  isApiAvailable(): boolean {
    return Boolean(getTelegramInitData());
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
    if (this.mode === 'api') return this.apiAdapter;
    if (this.mode === 'telegram') return this.telegramAdapter;
    return this.localAdapter;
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

  flush = (): Promise<void> => {
    return this.mode === 'api' ? this.apiAdapter.flush(false) : Promise.resolve();
  };

  async resetProgressKeys(): Promise<void> {
    const progressKeys = [
      'math_state_v2',
      'math_variant_progress_v1',
      'nmt_math_lab_progress_v1',
      'physics_templates_progress_v1',
      'physics_trainer_progress_v1',
      'physics_official_answers_v1',
    ];
    for (const key of progressKeys) {
      await this.removeItem(key);
      this.localAdapter.removeItem(key);
    }
    await this.flush();
  }

  async migrateLocalToSqlite(): Promise<number> {
    if (!this.isApiAvailable()) {
      throw new Error('SQLite API недоступний без Telegram initData.');
    }
    let count = 0;
    for (const key of LEGACY_KEYS) {
      const localVal = this.localAdapter.getItem(key);
      if (localVal !== null) {
        this.apiAdapter.setItem(key, localVal);
        count += 1;
      }
    }
    await this.apiAdapter.flush(false);
    return count;
  }

  async migrateSqliteToLocal(): Promise<number> {
    let count = 0;
    for (const key of LEGACY_KEYS) {
      const val = await this.apiAdapter.getItem(key);
      if (val !== null) {
        this.localAdapter.setItem(key, val);
        count += 1;
      }
    }
    return count;
  }

  async getRawDebugState(): Promise<unknown> {
    if (this.isApiAvailable()) {
      return this.apiAdapter.fetchDevStateFromServer();
    }
    const localItems: Record<string, string | null> = {};
    for (const key of LEGACY_KEYS) {
      localItems[key] = this.localAdapter.getItem(key);
    }
    return { mode: this.mode, source: 'localStorage', items: localItems };
  }

  /** Number of localStorage keys living under this service prefix (fallback meter). */
  keyCount(): number {
    const ls = safeLocalStorage();
    if (!ls) return 0;
    try {
      let count = 0;
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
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
  if (resolvedMode === 'api') return new ApiSqliteStorageAdapter({ prefix: DEFAULT_STORAGE_PREFIX });
  if (resolvedMode === 'telegram') return new TelegramCloudStorageAdapter(DEFAULT_STORAGE_PREFIX);
  return new LocalStorageAdapter(DEFAULT_STORAGE_PREFIX);
}
