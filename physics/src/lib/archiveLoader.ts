import type { ArchiveTask } from '../types/physics';

type ArchiveShardModule = { default?: ArchiveTask[] } | ArchiveTask[];

function extractShard(mod: ArchiveShardModule): ArchiveTask[] {
  if (Array.isArray(mod)) return mod;
  if (mod && Array.isArray(mod.default)) return mod.default;
  return [];
}

function loadArchiveFromNodeFsFallback(): Record<string, ArchiveShardModule> {
  try {
    const proc = globalThis.process as
      | (NodeJS.Process & {
          getBuiltinModule?: <T = unknown>(id: string) => T | undefined;
        })
      | undefined;
    if (!proc || typeof proc.getBuiltinModule !== 'function') return {};
    const fs = proc.getBuiltinModule<typeof import('node:fs')>('node:fs');
    const path = proc.getBuiltinModule<typeof import('node:path')>('node:path');
    if (!fs || !path) return {};

    const archiveDir = path.resolve(proc.cwd(), 'src/data/archive');
    if (!fs.existsSync(archiveDir)) return {};
    const files = fs
      .readdirSync(archiveDir)
      .filter((f) => f.endsWith('.json'))
      .sort();

    const out: Record<string, ArchiveShardModule> = {};
    for (const file of files) {
      const raw = fs.readFileSync(path.join(archiveDir, file), 'utf8');
      out[file] = JSON.parse(raw) as ArchiveTask[];
    }
    return out;
  } catch {
    return {};
  }
}

function loadArchiveTasks(): ArchiveTask[] {
  let modules: Record<string, ArchiveShardModule> = {};
  try {
    modules = import.meta.glob('../data/archive/*.json', {
      eager: true,
    }) as Record<string, ArchiveShardModule>;
  } catch {
    modules = loadArchiveFromNodeFsFallback();
  }

  if (!modules || Object.keys(modules).length === 0) {
    modules = loadArchiveFromNodeFsFallback();
  }

  const collected: ArchiveTask[] = [];
  const keys = Object.keys(modules).sort();
  for (const key of keys) {
    collected.push(...extractShard(modules[key]));
  }
  return collected;
}

export const ALL_ARCHIVE_TASKS: ArchiveTask[] = loadArchiveTasks();

export const ARCHIVE_BY_TEST: Map<string, ArchiveTask[]> = (() => {
  const map = new Map<string, ArchiveTask[]>();
  for (const task of ALL_ARCHIVE_TASKS) {
    const arr = map.get(task.testId);
    if (arr) arr.push(task);
    else map.set(task.testId, [task]);
  }
  for (const arr of map.values()) {
    arr.sort((a, b) => a.qNum - b.qNum);
  }
  return map;
})();

export const ARCHIVE_WITH_IMAGES: ArchiveTask[] = ALL_ARCHIVE_TASKS.filter(
  (t) => Boolean(t.imgs && t.imgs.length > 0),
);

export const ARCHIVE_WITH_DUAL_IMAGES: ArchiveTask[] = ALL_ARCHIVE_TASKS.filter(
  (t) =>
    Boolean(t.imgs && t.imgs.length > 0) &&
    Boolean(t.imgExps && t.imgExps.length > 0),
);

export function normalizeNumericAnswer(value: string): number | null {
  const cleaned = value.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function isNumericMatch(userValue: string, expectedValue: string): boolean {
  const u = normalizeNumericAnswer(userValue);
  const e = normalizeNumericAnswer(expectedValue);
  if (u === null || e === null) {
    return (
      userValue.trim().replace(',', '.').toLowerCase() ===
      expectedValue.trim().replace(',', '.').toLowerCase()
    );
  }
  return Math.abs(u - e) <= Math.max(1e-4, Math.abs(e) * 1e-3);
}
