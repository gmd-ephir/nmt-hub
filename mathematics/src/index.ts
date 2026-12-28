/**
 * Public entry point for embedding NMT Math Lab inside «НМТ Хаб»
 * or consuming its pre-built JSON archive and helpers directly.
 */
export { NmtMathTrainer } from './components/NmtMathTrainer';
export type { NmtMathTrainerProps, NmtTabId } from './components/NmtMathTrainer';

export type {
  CompactTask,
  MatchColKey,
  NmtPersistedState,
  NmtStorageAdapter,
  TaskAttempt,
  TaskKind,
  TemplateStats,
} from './data/archiveTypes';
export { MATCH_COLS, compactToTaskRecord } from './data/archiveTypes';

export {
  ARCHIVE_YEARS,
  clearArchiveCache,
  loadAllArchiveTasks,
  loadYearTasks,
} from './data/archiveLoader';

export {
  DEFAULT_STORAGE_PREFIX,
  EMPTY_PERSISTED_STATE,
  buildStorageKey,
  clearNmtState,
  createBrowserStorageAdapter,
  createMemoryStorageAdapter,
  findFirstUnsolvedTaskIndex,
  loadNmtState,
  loadVariantProgress,
  parsePersistedState,
  parseVariantProgress,
  saveNmtState,
  saveVariantProgress,
} from './lib/storage';
export type { SavedVariantTaskAnswer, VariantProgressMap } from './lib/storage';

export {
  buildDistilledExplanation,
  computeTemplateStats,
  getTaskMaxScore,
  gradeTask,
  numbersEqual,
  parseFlexibleNumber,
  rawToNmt200,
  selectSmartQueue,
  splitBridgeLines,
} from './lib/trainer';
export type {
  BridgeLine,
  DistilledExplanationParts,
  GradeResult,
  SmartPickerOptions,
} from './lib/trainer';

export {
  createHubSyncAdapter,
  getRecommendedGreedyTest,
  loadNmtManifest,
  loadNmtTestTasks,
  loadNmtYearShard,
  resolveNmtAssetUrl,
  serializeNmtState,
} from './lib/hubExport';
export type { NmtManifest, NmtManifestTestEntry } from './lib/hubExport';

export {
  ALL_SECTIONS,
  computeForecastModel,
  computeTrendsAnalytics,
  generatePredictedVariant,
  getGreedyPlan,
  getProgramAudit,
  getTemplateCatalog,
  getUniqueTests,
  parseTestYear,
} from './analytics';
export type { GreedyPlan, GreedyStep, TestSummary } from './analytics';
