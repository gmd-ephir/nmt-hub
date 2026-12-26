import { CompactTask } from './archiveTypes';

const shardModules = import.meta.glob<{ default: CompactTask[] }>('./archive/y*.json');

export const ARCHIVE_YEARS: number[] = Object.keys(shardModules)
  .map((p) => {
    const m = p.match(/y(\d{4})\.json$/);
    return m ? Number(m[1]) : 0;
  })
  .filter((y) => y > 0)
  .sort((a, b) => b - a);

const yearCache = new Map<number, CompactTask[]>();
let allTasksPromise: Promise<CompactTask[]> | null = null;

function pathForYear(year: number): string {
  return `./archive/y${year}.json`;
}

export async function loadYearTasks(year: number): Promise<CompactTask[]> {
  if (yearCache.has(year)) return yearCache.get(year)!;
  const loader = shardModules[pathForYear(year)];
  if (!loader) return [];
  const mod = await loader();
  const list = Array.isArray(mod.default) ? mod.default : (mod as unknown as CompactTask[]);
  yearCache.set(year, list);
  return list;
}

export async function loadAllArchiveTasks(): Promise<CompactTask[]> {
  if (!allTasksPromise) {
    allTasksPromise = (async () => {
      const chunks = await Promise.all(ARCHIVE_YEARS.map((y) => loadYearTasks(y)));
      return chunks.flat();
    })();
  }
  return allTasksPromise;
}

export function clearArchiveCache(): void {
  yearCache.clear();
  allTasksPromise = null;
}
