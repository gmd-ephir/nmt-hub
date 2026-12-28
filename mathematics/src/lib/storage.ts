import { NmtPersistedState, NmtStorageAdapter } from '../data/archiveTypes';

export const DEFAULT_STORAGE_PREFIX = 'nmt_math_';
const VARIANT_PROGRESS_KEY = 'variant_progress_v1';

export interface SavedVariantTaskAnswer {
  kind: string;
  userAns: unknown;
  correct: boolean;
  score: number;
  maxScore: number;
  detail?: string;
  openText?: string;
  at: number;
}

export type VariantProgressMap = Record<string, Record<string, SavedVariantTaskAnswer>>;

export const EMPTY_PERSISTED_STATE: NmtPersistedState = {
  completedTestIds: [],
  attempts: {},
  sessionHistory: [],
};

export function createBrowserStorageAdapter(): NmtStorageAdapter {
  return {
    getItem(key: string): string | null {
      try {
        if (typeof window === 'undefined' || !window.localStorage) return null;
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key: string, value: string): void {
      try {
        if (typeof window === 'undefined' || !window.localStorage) return;
        window.localStorage.setItem(key, value);
      } catch {
        // Ignore storage quota errors in restricted sandboxes
      }
    },
    removeItem(key: string): void {
      try {
        if (typeof window === 'undefined' || !window.localStorage) return;
        window.localStorage.removeItem(key);
      } catch {
        // Ignore
      }
    },
  };
}

export function createMemoryStorageAdapter(initial: Record<string, string> = {}): NmtStorageAdapter {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string): string | null {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

export function buildStorageKey(prefix: string, name: string): string {
  const cleanPrefix = prefix || DEFAULT_STORAGE_PREFIX;
  return `${cleanPrefix}${name}`;
}

export function parsePersistedState(raw: string | null): NmtPersistedState {
  if (!raw) return { ...EMPTY_PERSISTED_STATE, completedTestIds: [], attempts: {}, sessionHistory: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<NmtPersistedState>;
    return {
      completedTestIds: Array.isArray(parsed.completedTestIds)
        ? parsed.completedTestIds.filter((x): x is string => typeof x === 'string')
        : [],
      attempts: parsed.attempts && typeof parsed.attempts === 'object' ? parsed.attempts : {},
      sessionHistory: Array.isArray(parsed.sessionHistory) ? parsed.sessionHistory : [],
      lastActive: parsed.lastActive && typeof parsed.lastActive === 'object' ? parsed.lastActive : undefined,
    };
  } catch {
    return { ...EMPTY_PERSISTED_STATE, completedTestIds: [], attempts: {}, sessionHistory: [] };
  }
}

export async function loadNmtState(
  adapter: NmtStorageAdapter,
  prefix: string = DEFAULT_STORAGE_PREFIX
): Promise<NmtPersistedState> {
  const key = buildStorageKey(prefix, 'state_v2');
  const raw = await adapter.getItem(key);
  if (raw) return parsePersistedState(raw);

  // Seamless migration from legacy v1 tracker key (completed test IDs)
  const legacyRaw = await adapter.getItem('nmt_math_lab_progress_v1');
  if (legacyRaw) {
    try {
      const legacy = JSON.parse(legacyRaw);
      const ids = Array.isArray(legacy)
        ? legacy
        : Array.isArray(legacy?.completedTestIds)
          ? legacy.completedTestIds
          : [];
      const migrated: NmtPersistedState = {
        completedTestIds: ids.filter((x: unknown): x is string => typeof x === 'string'),
        attempts: {},
        sessionHistory: [],
      };
      await adapter.setItem(key, JSON.stringify(migrated));
      return migrated;
    } catch {
      // Ignore invalid legacy data
    }
  }
  return { ...EMPTY_PERSISTED_STATE, completedTestIds: [], attempts: {}, sessionHistory: [] };
}

export async function saveNmtState(
  adapter: NmtStorageAdapter,
  state: NmtPersistedState,
  prefix: string = DEFAULT_STORAGE_PREFIX
): Promise<void> {
  const key = buildStorageKey(prefix, 'state_v2');
  await adapter.setItem(key, JSON.stringify(state));
}

export async function clearNmtState(
  adapter: NmtStorageAdapter,
  prefix: string = DEFAULT_STORAGE_PREFIX
): Promise<void> {
  const key = buildStorageKey(prefix, 'state_v2');
  await adapter.removeItem(key);
}

export function parseVariantProgress(raw: string | null): VariantProgressMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: VariantProgressMap = {};
    for (const [testId, taskMap] of Object.entries(parsed)) {
      if (!testId || !taskMap || typeof taskMap !== 'object' || Array.isArray(taskMap)) continue;
      const cleanTasks: Record<string, SavedVariantTaskAnswer> = {};
      for (const [taskId, entry] of Object.entries(taskMap as Record<string, unknown>)) {
        if (!taskId || !entry || typeof entry !== 'object') continue;
        const e = entry as Partial<SavedVariantTaskAnswer>;
        if (typeof e.correct !== 'boolean' || typeof e.score !== 'number' || typeof e.maxScore !== 'number') continue;
        cleanTasks[taskId] = {
          kind: typeof e.kind === 'string' ? e.kind : 'choice',
          userAns: e.userAns,
          correct: e.correct,
          score: e.score,
          maxScore: e.maxScore,
          ...(typeof e.detail === 'string' ? { detail: e.detail } : {}),
          ...(typeof e.openText === 'string' ? { openText: e.openText } : {}),
          at: typeof e.at === 'number' && Number.isFinite(e.at) ? e.at : 0,
        };
      }
      if (Object.keys(cleanTasks).length > 0) result[testId] = cleanTasks;
    }
    return result;
  } catch {
    return {};
  }
}

export async function loadVariantProgress(
  adapter: NmtStorageAdapter,
  prefix: string = DEFAULT_STORAGE_PREFIX
): Promise<VariantProgressMap> {
  const raw = await adapter.getItem(buildStorageKey(prefix, VARIANT_PROGRESS_KEY));
  return parseVariantProgress(raw);
}

export async function saveVariantProgress(
  adapter: NmtStorageAdapter,
  progress: VariantProgressMap,
  prefix: string = DEFAULT_STORAGE_PREFIX
): Promise<void> {
  await adapter.setItem(buildStorageKey(prefix, VARIANT_PROGRESS_KEY), JSON.stringify(progress));
}

export function findFirstUnsolvedTaskIndex<T extends { id: string }>(
  tasks: T[],
  savedMap?: Record<string, SavedVariantTaskAnswer>
): number {
  if (tasks.length === 0) return -1;
  if (!savedMap) return 0;
  return tasks.findIndex((t) => !savedMap[t.id]);
}
