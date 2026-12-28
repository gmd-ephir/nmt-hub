import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Dumbbell,
  BookMarked,
  ListChecks,
  ShieldCheck,
  TrendingUp,
  Sparkles,
  Loader2,
} from 'lucide-react';
import {
  CompactTask,
  NmtPersistedState,
  NmtStorageAdapter,
  TaskAttempt,
  compactToTaskRecord,
} from '../data/archiveTypes';
import { PROGRAM_TOPICS, MathSection } from '../data/types';
import { loadAllArchiveTasks } from '../data/archiveLoader';
import {
  DEFAULT_STORAGE_PREFIX,
  EMPTY_PERSISTED_STATE,
  createBrowserStorageAdapter,
  createMemoryStorageAdapter,
  SavedVariantTaskAnswer,
  VariantProgressMap,
  loadNmtState,
  loadVariantProgress,
  saveNmtState,
  saveVariantProgress,
} from '../lib/storage';
import { computeTemplateStats } from '../lib/trainer';
import {
  computeForecastModel,
  computeTrendsAnalytics,
  generatePredictedVariant,
  getGreedyPlan,
  getProgramAudit,
  getTemplateCatalog,
  getUniqueTests,
} from '../analytics';
import { TrainerDeepLink, TrainerView } from './TrainerView';
import { TemplatesView } from './TemplatesView';
import { TrackerView } from './TrackerView';
import { AuditView } from './AuditView';
import { TrendsView } from './TrendsView';
import { ForecastView } from './ForecastView';

export type NmtTabId = 'trainer' | 'templates' | 'tracker' | 'audit' | 'trends' | 'forecast';

export interface NmtMathTrainerProps {
  /** Custom storage adapter for seamless embedding into «НМТ Хаб» (never touches localStorage when passed) */
  storageAdapter?: NmtStorageAdapter;
  /** Initial persisted state injected directly by parent hub (skips reading storage on mount) */
  initialState?: NmtPersistedState;
  /** Callback fired on every state mutation so parent hub can persist to its own database/state */
  onStateChange?: (state: NmtPersistedState) => void;
  /** Disable fallback to window.localStorage (uses in-memory adapter if storageAdapter is omitted) */
  disableBrowserStorage?: boolean;
  /** Optional CDN/sub-path prefix for `/diagrams/...` assets when mounted inside parent hub */
  assetBaseUrl?: string;
  /** Namespace prefix for persisted keys (default: `nmt_math_`) */
  storageKeyPrefix?: string;
  /** Initial active tab */
  initialTab?: NmtTabId;
  /** Controlled active tab (for unified hub header navigation) */
  activeTab?: NmtTabId;
  /** Callback fired when active tab changes */
  onTabChange?: (tab: NmtTabId) => void;
  /** Compact header mode when embedded inside parent portal */
  embedded?: boolean;
  /** Optional Dev Mode hooks injected by host hub */
  devMode?: {
    enabled: boolean;
    highlightAnswers: boolean;
    onReportBug?: (taskId: string, label?: string) => void;
  };
}

const NAV_TABS: Array<{ id: NmtTabId; label: string; icon: React.ReactNode }> = [
  { id: 'trainer', label: 'Тренажер', icon: <Dumbbell className="h-4 w-4" /> },
  { id: 'templates', label: 'Шаблони', icon: <BookMarked className="h-4 w-4" /> },
  { id: 'tracker', label: 'Трекер', icon: <ListChecks className="h-4 w-4" /> },
  { id: 'audit', label: 'Аудит', icon: <ShieldCheck className="h-4 w-4" /> },
  { id: 'trends', label: 'Тренди', icon: <TrendingUp className="h-4 w-4" /> },
  { id: 'forecast', label: 'Прогноз', icon: <Sparkles className="h-4 w-4" /> },
];

export const NmtMathTrainer: React.FC<NmtMathTrainerProps> = ({
  storageAdapter,
  initialState,
  onStateChange,
  disableBrowserStorage = false,
  assetBaseUrl,
  storageKeyPrefix = DEFAULT_STORAGE_PREFIX,
  initialTab = 'trainer',
  activeTab: controlledTab,
  onTabChange,
  embedded = false,
  devMode,
}) => {
  const adapter = useMemo(
    () =>
      storageAdapter ??
      (disableBrowserStorage || initialState || onStateChange
        ? createMemoryStorageAdapter()
        : createBrowserStorageAdapter()),
    [storageAdapter, disableBrowserStorage, initialState, onStateChange]
  );

  const [internalTab, setInternalTab] = useState<NmtTabId>(initialTab);
  const tab = controlledTab ?? internalTab;
  const setTab = useCallback(
    (next: NmtTabId) => {
      if (controlledTab === undefined) {
        setInternalTab(next);
      }
      onTabChange?.(next);
    },
    [controlledTab, onTabChange]
  );
  const [tasks, setTasks] = useState<CompactTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [state, setState] = useState<NmtPersistedState>(initialState ?? EMPTY_PERSISTED_STATE);
  const [variantProgress, setVariantProgress] = useState<VariantProgressMap>({});
  const [stateHydrated, setStateHydrated] = useState(false);
  const [deepLink, setDeepLink] = useState<TrainerDeepLink | null>(null);
  const [forecastSeed, setForecastSeed] = useState<number>(2027);

  // Load sharded archive & persisted state in parallel
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [loadedTasks, loadedState, loadedVariantProgress] = await Promise.all([
          loadAllArchiveTasks(),
          initialState ? Promise.resolve(initialState) : loadNmtState(adapter, storageKeyPrefix),
          loadVariantProgress(adapter, storageKeyPrefix),
        ]);
        if (!active) return;
        setTasks(loadedTasks);
        setState(loadedState);
        setVariantProgress(loadedVariantProgress);
        setStateHydrated(true);
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Помилка завантаження бази задач.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [adapter, initialState, storageKeyPrefix]);

  // Persist state changes after hydration
  useEffect(() => {
    if (!stateHydrated) return;
    if (storageAdapter || !(disableBrowserStorage || onStateChange)) {
      void saveNmtState(adapter, state, storageKeyPrefix);
    }
    if (onStateChange) {
      onStateChange(state);
    }
  }, [adapter, state, storageKeyPrefix, stateHydrated, storageAdapter, disableBrowserStorage, onStateChange]);

  useEffect(() => {
    if (!stateHydrated) return;
    if (storageAdapter || !disableBrowserStorage) {
      void saveVariantProgress(adapter, variantProgress, storageKeyPrefix);
    }
  }, [adapter, variantProgress, storageKeyPrefix, stateHydrated, storageAdapter, disableBrowserStorage]);

  const taskRecords = useMemo(() => tasks.map(compactToTaskRecord), [tasks]);
  const tests = useMemo(() => getUniqueTests(taskRecords), [taskRecords]);
  const digitizedTaskIds = useMemo(
    () => new Set(tasks.filter((t) => !!t.full).map((t) => t.id)),
    [tasks]
  );
  const digitizedTestIds = useMemo(
    () => new Set(tasks.filter((t) => !!t.full).map((t) => t.testId)),
    [tasks]
  );
  const templateStats = useMemo(() => computeTemplateStats(state.attempts), [state.attempts]);
  const catalog = useMemo(
    () => getTemplateCatalog(taskRecords, state.completedTestIds),
    [taskRecords, state.completedTestIds]
  );
  const greedyPlan = useMemo(
    () => getGreedyPlan(taskRecords, state.completedTestIds),
    [taskRecords, state.completedTestIds]
  );
  const audit = useMemo(
    () => getProgramAudit(taskRecords, PROGRAM_TOPICS, state.completedTestIds),
    [taskRecords, state.completedTestIds]
  );
  const trends = useMemo(() => computeTrendsAnalytics(taskRecords), [taskRecords]);
  const forecastModel = useMemo(
    () => (taskRecords.length > 0 ? computeForecastModel(taskRecords) : null),
    [taskRecords]
  );
  const predictedVariant = useMemo(
    () => (forecastModel ? generatePredictedVariant(forecastModel, forecastSeed) : null),
    [forecastModel, forecastSeed]
  );

  const handleRecordAttempt = useCallback((attempt: TaskAttempt) => {
    setState((prev) => ({
      ...prev,
      attempts: {
        ...prev.attempts,
        [attempt.taskId]: attempt,
      },
    }));
  }, []);

  const handleSaveVariantAnswer = useCallback(
    (testId: string, taskId: string, entry: SavedVariantTaskAnswer) => {
      setVariantProgress((prev) => ({
        ...prev,
        [testId]: {
          ...(prev[testId] ?? {}),
          [taskId]: entry,
        },
      }));
    },
    []
  );

  const handleClearVariantProgress = useCallback((testId: string) => {
    setVariantProgress((prev) => {
      if (!prev[testId]) return prev;
      const next = { ...prev };
      delete next[testId];
      return next;
    });
  }, []);

  const handleToggleTest = useCallback((testId: string, forceComplete?: boolean) => {
    setState((prev) => {
      const exists = prev.completedTestIds.includes(testId);
      let nextIds: string[];
      if (forceComplete === true) nextIds = exists ? prev.completedTestIds : [...prev.completedTestIds, testId];
      else if (forceComplete === false) nextIds = prev.completedTestIds.filter((id) => id !== testId);
      else nextIds = exists ? prev.completedTestIds.filter((id) => id !== testId) : [...prev.completedTestIds, testId];
      return { ...prev, completedTestIds: nextIds };
    });
  }, []);

  const handleSaveSession = useCallback(
    (session: {
      mode: string;
      testId?: string;
      label: string;
      score: number;
      maxScore: number;
      nmtScore200?: number;
      totalTasks: number;
    }) => {
      setState((prev) => ({
        ...prev,
        sessionHistory: [
          {
            id: `${Date.now()}`,
            ...session,
            at: Date.now(),
          },
          ...prev.sessionHistory,
        ].slice(0, 50),
      }));
    },
    []
  );

  const jumpToTask = useCallback((testId: string, qNum: number) => {
    setDeepLink({ testId, qNum, token: Date.now() });
    setTab('trainer');
  }, []);

  const jumpToVariant = useCallback((testId: string) => {
    setDeepLink({ testId, mode: 'variant', token: Date.now() });
    setTab('trainer');
  }, []);

  const jumpToTemplate = useCallback((templateId: string) => {
    setDeepLink({ templateId, token: Date.now() });
    setTab('trainer');
  }, []);

  const jumpToSection = useCallback((section: MathSection) => {
    setDeepLink({ section, token: Date.now() });
    setTab('trainer');
  }, []);

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nmt_math_progress_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [state]);

  const handleImportJson = useCallback((jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText);
      const ids = Array.isArray(parsed?.completedTestIds)
        ? parsed.completedTestIds.filter((x: unknown): x is string => typeof x === 'string')
        : Array.isArray(parsed)
          ? parsed.filter((x: unknown): x is string => typeof x === 'string')
          : null;
      if (!ids) return false;
      setState((prev) => ({
        completedTestIds: Array.from(new Set([...prev.completedTestIds, ...ids])),
        attempts:
          parsed?.attempts && typeof parsed.attempts === 'object'
            ? { ...prev.attempts, ...parsed.attempts }
            : prev.attempts,
        sessionHistory: Array.isArray(parsed?.sessionHistory)
          ? parsed.sessionHistory
          : prev.sessionHistory,
      }));
      return true;
    } catch {
      return false;
    }
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-slate-600">
        <Loader2 className="h-7 w-7 animate-spin text-blue-700" />
        <p className="text-sm font-medium">Завантаження архіву задач 2007–2026…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-800">
        {loadError}
      </div>
    );
  }

  return (
    <div
      className={`${
        embedded ? 'min-h-0' : 'min-h-screen'
      } w-full overflow-x-hidden bg-[#F6F7F9] text-[#0F172A]`}
    >
      <div
        className={`mx-auto w-full ${
          embedded
            ? 'max-w-[1280px] px-4 sm:px-6 py-6 sm:py-7'
            : 'max-w-[1280px] px-4 py-4 sm:px-6 sm:py-6 space-y-4'
        }`}
      >
        {/* Header (shown only in standalone mode; hub renders unified header) */}
        {!embedded && (
          <header className="rounded-xl border border-[#E2E6EC] bg-white px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="font-display text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                  NMT Math Lab — Тренажер і аналітика НМТ
                </h1>
                <p className="text-xs text-slate-500 sm:text-sm">
                  {tests.length}{' '}
                  {tests.length % 10 >= 2 &&
                  tests.length % 10 <= 4 &&
                  (tests.length % 100 < 10 || tests.length % 100 >= 20)
                    ? 'офіційні тести'
                    : 'офіційних тестів'}{' '}
                  ({trends.minYear}–{trends.maxYear}) · {tasks.length} задач · {catalog.length}{' '}
                  {catalog.length % 10 >= 2 &&
                  catalog.length % 10 <= 4 &&
                  (catalog.length % 100 < 10 || catalog.length % 100 >= 20)
                    ? 'шаблони'
                    : 'шаблонів'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800 tabular-nums">
                  Тестів: {state.completedTestIds.length}/{tests.length}
                </span>
                <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-blue-800 tabular-nums">
                  Спроб: {Object.keys(state.attempts).length}
                </span>
              </div>
            </div>

            <nav
              aria-label="Розділи платформи"
              className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:flex lg:flex-wrap"
            >
              {NAV_TABS.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer sm:text-sm ${
                      active
                        ? 'bg-[#1D4ED8] text-white shadow-xs'
                        : 'border border-[#E2E6EC] bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </header>
        )}

        {/* Compact View Heading in embedded mode (matches Physics module) */}
        {embedded && (
          <div className="mb-5 sm:mb-6">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {tab === 'trainer' && 'Тренажер реальних тестів НМТ і ЗНО'}
              {tab === 'templates' && 'Готові алгоритми та схеми для типових задач'}
              {tab === 'tracker' && 'Персональний маршрут найлегших балів'}
              {tab === 'audit' && 'Пошук прогалин, на яких втрачаються бали'}
              {tab === 'trends' && 'Динаміка прогресу та теми минулих років'}
              {tab === 'forecast' && 'Реальний прогноз завдань на іспиті'}
            </h1>
            <p className="text-[13.5px] text-slate-500 mt-1">
              {tab === 'trainer' &&
                `${tests.length} офіційних тестів (${trends.minYear}–${trends.maxYear}) · першим відкривається тест, який додасть найбільше нових балів.`}
              {tab === 'templates' &&
                `${catalog.length} готових схем розв’язання з прикладами й короткими підказками.`}
              {tab === 'tracker' &&
                'Відмічай пройдені тести — система одразу підкаже наступний варіант, щоб підняти бал із мінімумом витраченого часу.'}
              {tab === 'audit' &&
                'Перевіряй усі теми програми НМТ: одразу видно, що ти вже вмієш, а де можна швидко добрати бали.'}
              {tab === 'trends' &&
                'Що реально виносять на іспит щороку та які типи задач повертаються з минулих років.'}
              {tab === 'forecast' &&
                'Імовірний варіант на сьогодні, щоб перевірити себе без несподіванок на реальному тесті.'}
            </p>
          </div>
        )}

        {/* Active View */}
        <main>
          {tab === 'trainer' && (
            <TrainerView
              allTasks={tasks}
              tests={tests}
              attempts={state.attempts}
              templateStats={templateStats}
              completedTestIds={state.completedTestIds}
              recommendedTestId={greedyPlan.recommendedNext?.testId ?? tests[0]?.testId}
              greedyNextStep={greedyPlan.recommendedNext}
              assetBaseUrl={assetBaseUrl}
              deepLink={deepLink}
              variantProgress={variantProgress}
              onRecordAttempt={handleRecordAttempt}
              onSaveVariantAnswer={handleSaveVariantAnswer}
              onClearVariantProgress={handleClearVariantProgress}
              onToggleTestComplete={handleToggleTest}
              onSaveSession={handleSaveSession}
              devMode={devMode}
            />
          )}

          {tab === 'templates' && (
            <TemplatesView
              catalog={catalog}
              templateStats={templateStats}
              digitizedTaskIds={digitizedTaskIds}
              onOpenTask={jumpToTask}
              onPracticeTemplate={jumpToTemplate}
            />
          )}

          {tab === 'tracker' && (
            <TrackerView
              tests={tests}
              completedTestIds={state.completedTestIds}
              digitizedTestIds={digitizedTestIds}
              greedyPlan={greedyPlan}
              variantProgress={variantProgress}
              onToggleTest={(id) => handleToggleTest(id)}
              onOpenVariant={jumpToVariant}
              onExportJson={handleExportJson}
              onImportJson={handleImportJson}
            />
          )}

          {tab === 'audit' && (
            <AuditView audit={audit} onPracticeSection={jumpToSection} />
          )}

          {tab === 'trends' && (
            <TrendsView trends={trends} onPracticeTemplate={jumpToTemplate} />
          )}

          {tab === 'forecast' && forecastModel && predictedVariant && (
            <ForecastView
              model={forecastModel}
              variant={predictedVariant}
              onRegenerate={() => setForecastSeed((s) => (s * 1664525 + 1013904223) >>> 0)}
              onPracticeTemplate={jumpToTemplate}
            />
          )}
        </main>
      </div>
    </div>
  );
};
