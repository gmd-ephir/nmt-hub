import { CompactTask, NmtPersistedState, NmtStorageAdapter, compactToTaskRecord } from '../data/archiveTypes';
import { GreedyPlan, GreedyStep, getGreedyPlan } from '../analytics';

export interface NmtManifestTestEntry {
  testId: string;
  testLabel: string;
  year: number;
  mode: 'rich_verbatim' | 'official_pdf_cards';
  totalTasks: number;
  maxScore: number;
  fullCount: number;
  counts: {
    choice: number;
    match: number;
    numeric: number;
    multi_numeric: number;
    open: number;
  };
  greedyOrder: number | null;
  shardUrl: string;
  assetCount: number;
}

export interface NmtManifest {
  version: string;
  generatedAt: string;
  totalTests: number;
  totalTasks: number;
  fullTasks: number;
  richVerbatimTasks: number;
  latexConvertedTasks?: number;
  pdfCardTasks: number;
  years: number[];
  recommendedFirstTestId: string;
  greedySequence: Array<{
    step: number;
    testId: string;
    testLabel: string;
    newTemplatesCount: number;
    cumulativePercent: number;
  }>;
  assetRoots: string[];
  shardUrlPattern: string;
  tests: NmtManifestTestEntry[];
}

/**
 * Resolves a relative NMT asset/data path (e.g. `/diagrams/official/2007_main/p05_o42.png`
 * or `/data/nmt_manifest.json`) against an optional CDN or sub-path base URL.
 */
export function resolveNmtAssetUrl(assetPath: string, baseUrl?: string): string {
  if (!assetPath) return '';
  if (/^https?:\/\//i.test(assetPath) || assetPath.startsWith('data:')) return assetPath;
  if (!baseUrl) return assetPath;
  const trimmedBase = baseUrl.replace(/\/+$/, '');
  const trimmedPath = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
  return `${trimmedBase}${trimmedPath}`;
}

/** Fetches the pre-built JSON manifest indexing all 53 official NMT/ZNO tests (2007–2026). */
export async function loadNmtManifest(assetBaseUrl?: string): Promise<NmtManifest> {
  const url = resolveNmtAssetUrl('/data/nmt_manifest.json', assetBaseUrl);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Не вдалося завантажити маніфест НМТ (${res.status}): ${url}`);
  }
  return (await res.json()) as NmtManifest;
}

/** Fetches a single year shard JSON (2007–2026) directly from `public/data/archive/`. */
export async function loadNmtYearShard(year: number, assetBaseUrl?: string): Promise<CompactTask[]> {
  const url = resolveNmtAssetUrl(`/data/archive/y${year}.json`, assetBaseUrl);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Не вдалося завантажити архів за ${year} рік (${res.status}): ${url}`);
  }
  return (await res.json()) as CompactTask[];
}

/**
 * Fetches all tasks of a specific official test by `testId` (e.g. `"2007_main"` or `"2026_session1"`).
 * Rewrites image paths with `assetBaseUrl` when provided.
 */
export async function loadNmtTestTasks(
  testId: string,
  opts?: { allTasks?: CompactTask[]; assetBaseUrl?: string }
): Promise<CompactTask[]> {
  let pool: CompactTask[];
  if (opts?.allTasks) {
    pool = opts.allTasks;
  } else {
    const manifest = await loadNmtManifest(opts?.assetBaseUrl);
    const meta = manifest.tests.find((t) => t.testId === testId);
    if (!meta) return [];
    pool = await loadNmtYearShard(meta.year, opts?.assetBaseUrl);
  }
  const list = pool
    .filter((t) => t.testId === testId)
    .sort((a, b) => a.qNum - b.qNum);

  if (!opts?.assetBaseUrl) return list;
  const base = opts.assetBaseUrl;
  return list.map((t) => ({
    ...t,
    condImg: t.condImg ? resolveNmtAssetUrl(t.condImg, base) : undefined,
    expImg: t.expImg ? resolveNmtAssetUrl(t.expImg, base) : undefined,
    imgs: t.imgs?.map((p) => resolveNmtAssetUrl(p, base)),
    imgExps: t.imgExps?.map((p) => resolveNmtAssetUrl(p, base)),
    optImgs: t.optImgs?.map((p) => resolveNmtAssetUrl(p, base)),
    matchRowImgs: t.matchRowImgs?.map((p) => resolveNmtAssetUrl(p, base)),
    matchColImgs: t.matchColImgs?.map((p) => resolveNmtAssetUrl(p, base)),
  }));
}

/** Computes the greedy set-cover plan and returns the recommended next official test. */
export function getRecommendedGreedyTest(
  allTasks: CompactTask[],
  completedTestIds: string[] = []
): { plan: GreedyPlan; recommended: GreedyStep | null } {
  const records = allTasks.map(compactToTaskRecord);
  const plan = getGreedyPlan(records, completedTestIds);
  return { plan, recommended: plan.recommendedNext };
}

/**
 * Convenience factory for wiring NMT Hub's own backend/database/state storage
 * into `NmtMathTrainer` without ever using `window.localStorage`.
 */
export function createHubSyncAdapter(handlers: {
  load: (key: string) => Promise<string | null> | string | null;
  save: (key: string, serializedState: string) => Promise<void> | void;
  remove?: (key: string) => Promise<void> | void;
}): NmtStorageAdapter {
  return {
    getItem: (key) => handlers.load(key),
    setItem: (key, value) => handlers.save(key, value),
    removeItem: (key) => (handlers.remove ? handlers.remove(key) : undefined),
  };
}

/** Helper to serialize/deserialize `NmtPersistedState` safely in parent hub databases. */
export function serializeNmtState(state: NmtPersistedState): string {
  return JSON.stringify(state);
}
