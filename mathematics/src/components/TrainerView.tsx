import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  Sparkles,
  FileText,
  Image as ImageIcon,
  Target,
  BookOpen,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Award,
  Lightbulb,
  Layers,
  Filter,
  Info,
  Bug,
  AlertTriangle,
} from 'lucide-react';
import {
  CompactTask,
  MATCH_COLS,
  MatchColKey,
  TaskAttempt,
  TemplateStats,
} from '../data/archiveTypes';
import { MathSection } from '../data/types';
import { ALL_SECTIONS, GreedyStep, TestSummary } from '../analytics';
import {
  GradeResult,
  getTaskMaxScore,
  gradeTask,
  rawToNmt200,
  selectSmartQueue,
} from '../lib/trainer';
import {
  SavedVariantTaskAnswer,
  VariantProgressMap,
  findFirstUnsolvedTaskIndex,
} from '../lib/storage';
import { resolveNmtAssetUrl } from '../lib/hubExport';
import { SECTION_STYLES, hasHiddenTrick } from '../lib/uiHelpers';
import { MathText } from './MathText';
import { DualDiagramCard } from './DualDiagramCard';
import { DistilledExplanation } from './DistilledExplanation';
import { TheoryHintModal } from './TheoryHintModal';

export type TrainerMode = 'smart' | 'variant' | 'diagrams' | 'targeted';

export interface TrainerDeepLink {
  testId?: string;
  qNum?: number;
  section?: MathSection;
  templateId?: string;
  mode?: TrainerMode;
  token: number;
}

interface TrainerViewProps {
  allTasks: CompactTask[];
  tests: TestSummary[];
  attempts: Record<string, TaskAttempt>;
  templateStats: Record<string, TemplateStats>;
  completedTestIds: string[];
  recommendedTestId?: string;
  greedyNextStep?: GreedyStep | null;
  assetBaseUrl?: string;
  deepLink?: TrainerDeepLink | null;
  variantProgress?: VariantProgressMap;
  onRecordAttempt: (attempt: TaskAttempt) => void;
  onSaveVariantAnswer?: (testId: string, taskId: string, entry: SavedVariantTaskAnswer) => void;
  onClearVariantProgress?: (testId: string) => void;
  onToggleTestComplete: (testId: string, forceComplete?: boolean) => void;
  onSaveSession: (session: {
    mode: TrainerMode;
    testId?: string;
    label: string;
    score: number;
    maxScore: number;
    nmtScore200?: number;
    totalTasks: number;
  }) => void;
  devMode?: {
    enabled: boolean;
    highlightAnswers: boolean;
    onReportBug?: (taskId: string, label?: string) => void;
  };
}

interface DraftState {
  choice?: MatchColKey;
  match?: Array<MatchColKey | null>;
  numeric?: string;
  multiNumeric?: string[];
  openText?: string;
  openRevealed?: boolean;
  checked?: boolean;
  grade?: GradeResult;
}

function restoreDraftsFromVariantProgress(
  tasks: CompactTask[],
  savedMap?: Record<string, SavedVariantTaskAnswer>
): Record<string, DraftState> {
  if (!savedMap) return {};
  const restored: Record<string, DraftState> = {};
  for (const t of tasks) {
    const saved = savedMap[t.id];
    if (!saved) continue;
    const draft: DraftState = {
      checked: true,
      grade: {
        correct: saved.correct,
        score: saved.score,
        maxScore: saved.maxScore,
        detail: saved.detail,
      },
    };
    if (t.kind === 'choice' && typeof saved.userAns === 'string') {
      draft.choice = saved.userAns as MatchColKey;
    } else if (t.kind === 'match' && Array.isArray(saved.userAns)) {
      draft.match = saved.userAns as Array<MatchColKey | null>;
    } else if (t.kind === 'numeric' && typeof saved.userAns === 'string') {
      draft.numeric = saved.userAns;
    } else if (t.kind === 'multi_numeric' && Array.isArray(saved.userAns)) {
      draft.multiNumeric = saved.userAns.map((v) => String(v ?? ''));
    } else if (t.kind === 'open') {
      draft.openRevealed = true;
      draft.openText = typeof saved.openText === 'string' ? saved.openText : '';
    }
    restored[t.id] = draft;
  }
  return restored;
}

const MODE_TABS: Array<{ id: TrainerMode; label: string; icon: React.ReactNode }> = [
  { id: 'variant', label: 'Варіант НМТ/ЗНО', icon: <FileText className="h-3.5 w-3.5" /> },
  { id: 'smart', label: 'Під твої прогалини', icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: 'diagrams', label: 'З малюнками', icon: <ImageIcon className="h-3.5 w-3.5" /> },
  { id: 'targeted', label: 'За темою', icon: <Target className="h-3.5 w-3.5" /> },
];

export const TrainerView: React.FC<TrainerViewProps> = ({
  allTasks,
  tests,
  attempts,
  templateStats,
  completedTestIds,
  recommendedTestId,
  greedyNextStep,
  assetBaseUrl,
  deepLink,
  variantProgress,
  onRecordAttempt,
  onSaveVariantAnswer,
  onClearVariantProgress,
  onToggleTestComplete,
  onSaveSession,
  devMode,
}) => {
  const defaultGreedyTestId = recommendedTestId ?? greedyNextStep?.testId ?? tests[0]?.testId ?? '';
  const [mode, setMode] = useState<TrainerMode>('variant');
  const [selectedTestId, setSelectedTestId] = useState<string>(defaultGreedyTestId);
  const [onlyDualDiagrams, setOnlyDualDiagrams] = useState(false);
  const [targetSection, setTargetSection] = useState<MathSection | 'all'>('all');
  const [targetTemplate, setTargetTemplate] = useState<string>('all');
  const [onlyTricks, setOnlyTricks] = useState(false);
  const [smartSeed, setSmartSeed] = useState(0);

  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [hintOpen, setHintOpen] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  // All 53 official NMT/ZNO variants (2007–2026) are now interactively solvable
  const fullTasks = useMemo(() => allTasks.filter((t) => !!t.full), [allTasks]);

  const interactiveTests = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of fullTasks) {
      counts.set(t.testId, (counts.get(t.testId) ?? 0) + 1);
    }
    return tests
      .filter((t) => (counts.get(t.testId) ?? 0) > 0)
      .map((t) => ({ ...t, fullCount: counts.get(t.testId) ?? 0 }));
  }, [tests, fullTasks]);

  useEffect(() => {
    if (interactiveTests.length > 0 && !interactiveTests.some((t) => t.testId === selectedTestId)) {
      const preferred =
        (defaultGreedyTestId && interactiveTests.find((t) => t.testId === defaultGreedyTestId)) ||
        interactiveTests[0];
      setSelectedTestId(preferred.testId);
    }
  }, [interactiveTests, selectedTestId, defaultGreedyTestId]);

  const taskById = useMemo(() => {
    const m = new Map<string, CompactTask>();
    for (const t of fullTasks) m.set(t.id, t);
    return m;
  }, [fullTasks]);

  const templatesForSection = useMemo(() => {
    const pool = targetSection === 'all' ? fullTasks : fullTasks.filter((t) => t.sec === targetSection);
    return Array.from(new Set(pool.map((t) => t.tpl))).sort((a, b) => a.localeCompare(b, 'uk'));
  }, [fullTasks, targetSection]);

  const buildQueue = useCallback(
    (
      nextMode: TrainerMode,
      opts?: {
        testId?: string;
        dualOnly?: boolean;
        sec?: MathSection | 'all';
        tpl?: string;
        tricksOnly?: boolean;
        focusTaskId?: string;
        notice?: string | null;
        resetProgress?: boolean;
      }
    ) => {
      const testId = opts?.testId ?? selectedTestId;
      const dualOnly = opts?.dualOnly ?? onlyDualDiagrams;
      const sec = opts?.sec ?? targetSection;
      const tpl = opts?.tpl ?? targetTemplate;
      const tricksOnly = opts?.tricksOnly ?? onlyTricks;

      let list: CompactTask[] = [];
      let nextNotice: string | null = opts?.notice ?? null;
      let variantTargetTestId: string | null = null;

      if (nextMode === 'smart') {
        list = selectSmartQueue(fullTasks, attempts, { limit: 15, verifiedFirst: true });
      } else if (nextMode === 'variant') {
        const targetTestId = interactiveTests.some((t) => t.testId === testId)
          ? testId
          : (interactiveTests[0]?.testId ?? testId);
        variantTargetTestId = targetTestId;
        list = fullTasks
          .filter((t) => t.testId === targetTestId)
          .sort((a, b) => a.qNum - b.qNum);
      } else if (nextMode === 'diagrams') {
        list = fullTasks
          .filter((t) => {
            const hasImg =
              (t.imgs && t.imgs.length > 0) ||
              (t.optImgs && t.optImgs.length > 0) ||
              (t.matchRowImgs && t.matchRowImgs.length > 0) ||
              (t.matchColImgs && t.matchColImgs.length > 0) ||
              (t.imgExps && t.imgExps.length > 0);
            if (dualOnly) return !!t.hasDual && (t.imgs?.length ?? 0) > 0;
            return hasImg;
          })
          .sort((a, b) => Number(!!b.hasDual) - Number(!!a.hasDual) || b.year - a.year || a.qNum - b.qNum);
      } else {
        let pool = fullTasks;
        if (sec !== 'all') pool = pool.filter((t) => t.sec === sec);
        if (tpl !== 'all') {
          const exact = pool.filter((t) => t.tpl === tpl);
          if (exact.length > 0) {
            pool = exact;
          } else {
            const sectionPool = sec !== 'all' ? fullTasks.filter((t) => t.sec === sec) : fullTasks;
            pool = sectionPool;
            nextNotice =
              nextNotice ??
              `Для шаблону «${tpl}» показано реальні інтерактивні завдання розділу «${sec !== 'all' ? sec : 'Усі розділи'}».`;
          }
        }
        if (tricksOnly) pool = pool.filter((t) => hasHiddenTrick(t.trick));
        list = pool
          .slice()
          .sort((a, b) => Number(!!b.hasDual) - Number(!!a.hasDual) || b.year - a.year || a.qNum - b.qNum)
          .slice(0, 60);
      }

      setFallbackNotice(nextNotice);
      const ids = list.map((t) => t.id);
      setQueueIds(ids);
      setShowSummary(false);

      let resumeIdx = 0;
      if (nextMode === 'variant' && variantTargetTestId) {
        const savedMap = opts?.resetProgress ? undefined : variantProgress?.[variantTargetTestId];
        if (savedMap && Object.keys(savedMap).length > 0 && list.length > 0) {
          const firstUnsolvedIdx = findFirstUnsolvedTaskIndex(list, savedMap);
          if (firstUnsolvedIdx === -1) {
            onClearVariantProgress?.(variantTargetTestId);
            setDrafts({});
          } else {
            setDrafts(restoreDraftsFromVariantProgress(list, savedMap));
            resumeIdx = firstUnsolvedIdx;
          }
        } else {
          setDrafts({});
        }
      } else {
        setDrafts({});
      }

      if (opts?.focusTaskId) {
        const found = ids.indexOf(opts.focusTaskId);
        setCurrentIdx(found >= 0 ? found : 0);
      } else {
        setCurrentIdx(resumeIdx);
      }
    },
    [fullTasks, interactiveTests, attempts, selectedTestId, onlyDualDiagrams, targetSection, targetTemplate, onlyTricks, variantProgress, onClearVariantProgress]
  );

  // Initial queue build: ALWAYS opens the greedy-algorithm recommended official variant first
  useEffect(() => {
    if (fullTasks.length > 0 && queueIds.length === 0 && !deepLink) {
      const startTestId = defaultGreedyTestId || interactiveTests[0]?.testId;
      if (startTestId) {
        setSelectedTestId(startTestId);
        setMode('variant');
        buildQueue('variant', { testId: startTestId });
      } else {
        buildQueue('smart');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullTasks.length, defaultGreedyTestId]);

  // Handle deep-link navigation (from Templates, Audit, etc.)
  useEffect(() => {
    if (!deepLink || fullTasks.length === 0) return;
    if (deepLink.testId && deepLink.qNum) {
      const target = fullTasks.find((t) => t.testId === deepLink.testId && t.qNum === deepLink.qNum);
      if (target) {
        setMode('variant');
        setSelectedTestId(deepLink.testId);
        buildQueue('variant', { testId: deepLink.testId, focusTaskId: target.id, notice: null });
      } else {
        const arch = allTasks.find((t) => t.testId === deepLink.testId && t.qNum === deepLink.qNum);
        const tpl = arch?.tpl ?? 'all';
        const sec = arch?.sec ?? 'all';
        const sameTpl = fullTasks.some((t) => t.tpl === tpl);
        setMode('targeted');
        setTargetSection(sec);
        setTargetTemplate(sameTpl ? tpl : 'all');
        setOnlyTricks(false);
        buildQueue('targeted', {
          sec,
          tpl: sameTpl ? tpl : 'all',
          tricksOnly: false,
          notice: sameTpl
            ? `Архівна задача (${arch?.testLabel ?? deepLink.testId} №${deepLink.qNum}) ще не оцифрована — відкрито реальні інтерактивні завдання того самого шаблону «${tpl}».`
            : `Архівна задача (${arch?.testLabel ?? deepLink.testId} №${deepLink.qNum}) ще не оцифрована — відкрито реальні інтерактивні завдання розділу «${sec}».`,
        });
      }
    } else if (deepLink.testId && deepLink.mode === 'variant') {
      setMode('variant');
      setSelectedTestId(deepLink.testId);
      buildQueue('variant', { testId: deepLink.testId, notice: null });
    } else if (deepLink.templateId) {
      const sample = allTasks.find((t) => t.tpl === deepLink.templateId);
      const sec = sample?.sec ?? 'all';
      const hasTplInFull = fullTasks.some((t) => t.tpl === deepLink.templateId);
      setMode('targeted');
      setTargetSection(sec);
      setTargetTemplate(hasTplInFull ? deepLink.templateId : 'all');
      setOnlyTricks(false);
      buildQueue('targeted', {
        sec,
        tpl: deepLink.templateId,
        tricksOnly: false,
        notice: hasTplInFull ? null : undefined,
      });
    } else if (deepLink.section) {
      setMode('targeted');
      setTargetSection(deepLink.section);
      setTargetTemplate('all');
      setOnlyTricks(false);
      buildQueue('targeted', { sec: deepLink.section, tpl: 'all', tricksOnly: false, notice: null });
    } else if (deepLink.mode) {
      setMode(deepLink.mode);
      buildQueue(deepLink.mode, { notice: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLink?.token, fullTasks.length]);

  const queue = useMemo(
    () => queueIds.map((id) => taskById.get(id)).filter((x): x is CompactTask => !!x),
    [queueIds, taskById]
  );

  const currentTask = queue[currentIdx] ?? null;
  const draft: DraftState = currentTask ? drafts[currentTask.id] ?? {} : {};

  // Live session score stats
  const sessionStats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    let score = 0;
    let maxScore = 0;
    for (const t of queue) {
      const d = drafts[t.id];
      const ms = getTaskMaxScore(t);
      maxScore += ms;
      if (d?.checked && d.grade) {
        answered++;
        score += d.grade.score;
        if (d.grade.correct) correct++;
      }
    }
    const nmtScore200 = mode === 'variant' && maxScore > 0 ? rawToNmt200(score, maxScore) : undefined;
    return { answered, correct, score, maxScore, nmtScore200 };
  }, [queue, drafts, mode]);

  const switchMode = (next: TrainerMode) => {
    setMode(next);
    buildQueue(next);
  };

  const handleVariantChange = (testId: string) => {
    setSelectedTestId(testId);
    buildQueue('variant', { testId });
  };

  const handleDualToggle = (nextDual: boolean) => {
    setOnlyDualDiagrams(nextDual);
    buildQueue('diagrams', { dualOnly: nextDual });
  };

  const handleSectionChange = (sec: MathSection | 'all') => {
    setTargetSection(sec);
    setTargetTemplate('all');
    buildQueue('targeted', { sec, tpl: 'all' });
  };

  const handleTemplateChange = (tpl: string) => {
    setTargetTemplate(tpl);
    buildQueue('targeted', { tpl });
  };

  const handleTrickToggle = (val: boolean) => {
    setOnlyTricks(val);
    buildQueue('targeted', { tricksOnly: val });
  };

  const handleRefreshSmart = () => {
    setSmartSeed((s) => s + 1);
    setDrafts({});
    buildQueue('smart');
  };

  const updateDraft = (taskId: string, patch: Partial<DraftState>) => {
    setDrafts((prev) => ({
      ...prev,
      [taskId]: { ...(prev[taskId] ?? {}), ...patch },
    }));
  };

  const canCheck = (task: CompactTask, d: DraftState): boolean => {
    if (d.checked) return false;
    if (task.kind === 'choice') return !!d.choice;
    if (task.kind === 'match') {
      const len = task.matchRows?.length ?? task.matchAns?.length ?? 3;
      const arr = d.match ?? [];
      return arr.length >= len && arr.slice(0, len).some((x) => !!x);
    }
    if (task.kind === 'numeric') return !!(d.numeric && d.numeric.trim().length > 0);
    if (task.kind === 'multi_numeric') {
      const len = task.multiAns?.length ?? 2;
      const arr = d.multiNumeric ?? [];
      return arr.slice(0, len).some((x) => x && x.trim().length > 0);
    }
    if (task.kind === 'open') return false;
    return false;
  };

  const persistVariantStep = (
    task: CompactTask,
    userAns: unknown,
    grade: GradeResult,
    openText?: string,
    at = Date.now()
  ) => {
    if (mode !== 'variant' || !selectedTestId) return;
    const allSolved = queue.length > 0 && queue.every((t) => t.id === task.id || Boolean(drafts[t.id]?.checked));
    if (allSolved) {
      onClearVariantProgress?.(selectedTestId);
      return;
    }
    onSaveVariantAnswer?.(selectedTestId, task.id, {
      kind: task.kind,
      userAns,
      correct: grade.correct,
      score: grade.score,
      maxScore: grade.maxScore,
      detail: grade.detail,
      ...(openText !== undefined ? { openText } : {}),
      at,
    });
  };

  const handleOpenSelfGrade = (selfScore: number) => {
    if (!currentTask) return;
    const grade = gradeTask(currentTask, { selfScore });
    const at = Date.now();
    const userAns = { selfScore, note: draft.openText ?? '' };
    updateDraft(currentTask.id, { openRevealed: true, checked: true, grade });
    onRecordAttempt({
      taskId: currentTask.id,
      tpl: currentTask.tpl,
      sec: currentTask.sec,
      correct: grade.correct,
      score: grade.score,
      maxScore: grade.maxScore,
      userAns,
      at,
    });
    persistVariantStep(currentTask, userAns, grade, draft.openText ?? '', at);
  };

  const handleCheckAnswer = () => {
    if (!currentTask) return;
    let userAns: unknown;
    if (currentTask.kind === 'choice') userAns = draft.choice ?? '';
    else if (currentTask.kind === 'match') userAns = draft.match ?? [];
    else if (currentTask.kind === 'numeric') userAns = draft.numeric ?? '';
    else userAns = draft.multiNumeric ?? [];

    const grade = gradeTask(currentTask, userAns);
    const at = Date.now();
    updateDraft(currentTask.id, { checked: true, grade });
    onRecordAttempt({
      taskId: currentTask.id,
      tpl: currentTask.tpl,
      sec: currentTask.sec,
      correct: grade.correct,
      score: grade.score,
      maxScore: grade.maxScore,
      userAns,
      at,
    });
    persistVariantStep(currentTask, userAns, grade, undefined, at);
  };

  const handleFinishSession = () => {
    const testMeta = mode === 'variant' ? tests.find((t) => t.testId === selectedTestId) : null;
    const label = testMeta
      ? testMeta.testLabel
      : mode === 'smart'
        ? 'Розумний підбір'
        : mode === 'diagrams'
          ? onlyDualDiagrams
            ? 'Подвійні схеми НМТ'
            : 'Задачі з малюнками'
          : `Тренування: ${targetSection === 'all' ? 'усі розділи' : targetSection}`;

    onSaveSession({
      mode,
      testId: mode === 'variant' ? selectedTestId : undefined,
      label,
      score: sessionStats.score,
      maxScore: sessionStats.maxScore,
      nmtScore200: sessionStats.nmtScore200,
      totalTasks: queue.length,
    });
    if (mode === 'variant' && selectedTestId) {
      onToggleTestComplete(selectedTestId, true);
      onClearVariantProgress?.(selectedTestId);
    }
    setShowSummary(true);
  };

  const handleRestartVariant = () => {
    if (mode === 'variant' && selectedTestId) {
      onClearVariantProgress?.(selectedTestId);
    }
    setDrafts({});
    buildQueue(mode, { testId: selectedTestId, resetProgress: true });
  };

  const dualCount = useMemo(
    () => fullTasks.filter((t) => !!t.hasDual && t.imgs && t.imgs.length > 0).length,
    [fullTasks]
  );

  const selectedTestMeta = mode === 'variant' ? tests.find((t) => t.testId === selectedTestId) : null;
  const isVariantCompleted = selectedTestId ? completedTestIds.includes(selectedTestId) : false;

  return (
    <div className="space-y-4">
      {/* Mode Switcher Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap" role="tablist" aria-label="Режими тренажера">
            {MODE_TABS.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={mode === m.id}
                onClick={() => switchMode(m.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer sm:text-sm ${
                  mode === m.id
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {m.icon}
                <span className="truncate">{m.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-medium tabular-nums">
              {sessionStats.answered}/{queue.length} розв’язано
            </span>
            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 font-semibold text-emerald-800 tabular-nums">
              {sessionStats.score}/{sessionStats.maxScore} б.
            </span>
            {mode === 'variant' && sessionStats.nmtScore200 !== undefined && sessionStats.answered > 0 && (
              <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-1 font-semibold text-blue-800 tabular-nums">
                ~{sessionStats.nmtScore200}/200
              </span>
            )}
          </div>
        </div>

        {/* Mode-specific Controls */}
        <div className="mt-3 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3">
          {mode === 'smart' && (
            <>
              <p className="flex-1 text-xs text-slate-600">
                Усі {fullTasks.length}{' '}
                {fullTasks.length % 10 === 1 && fullTasks.length % 100 !== 11
                  ? 'задача'
                  : fullTasks.length % 10 >= 2 &&
                      fullTasks.length % 10 <= 4 &&
                      (fullTasks.length % 100 < 10 || fullTasks.length % 100 >= 20)
                    ? 'задачі'
                    : 'задач'}{' '}
                тренажера — реальні завдання офіційного формату НМТ (А–Д, відповідність 1–3, числова відповідь). Пріоритет: слабкі (&lt;75%) та нові шаблони.
              </p>
              <button
                type="button"
                onClick={handleRefreshSmart}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                data-seed={smartSeed}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Оновити підбірку
              </button>
            </>
          )}

          {mode === 'variant' && (
            <div className="w-full space-y-2.5">
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <label htmlFor="variant-select" className="text-xs font-semibold text-slate-600">
                    Варіант НМТ / ЗНО ({interactiveTests.length}):
                  </label>
                  <select
                    id="variant-select"
                    value={selectedTestId}
                    onChange={(e) => handleVariantChange(e.target.value)}
                    className="max-w-full flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 sm:max-w-md sm:text-sm"
                  >
                    {interactiveTests.map((t) => (
                      <option key={t.testId} value={t.testId}>
                        {t.testLabel} · {t.fullCount} завд.
                        {greedyNextStep?.testId === t.testId ? ' ★ +найбільше балів' : ''}
                        {completedTestIds.includes(t.testId) ? ' ✓' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleTestComplete(selectedTestId)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      isVariantCompleted
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {isVariantCompleted ? 'Позначено як пройдений' : 'Позначити пройденим'}
                  </button>
                  {sessionStats.answered > 0 && (
                    <button
                      type="button"
                      onClick={handleRestartVariant}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Пройти тест заново
                    </button>
                  )}
                </div>
              </div>
              {greedyNextStep && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-900">
                  <div className="flex min-w-0 items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                    <span className="leading-snug">
                      {selectedTestId === greedyNextStep.testId ? (
                        <>
                          Це твій найвигідніший тест зараз: додасть{' '}
                          <strong>+{greedyNextStep.newCount}</strong> нових типів задач (готовність стане{' '}
                          <strong>{greedyNextStep.cumulativePct}%</strong>).
                        </>
                      ) : (
                        <>
                          Наступний крок за маршрутом найлегших балів:{' '}
                          <strong>{greedyNextStep.testLabel}</strong> (+{greedyNextStep.newCount} нових
                          схем → {greedyNextStep.cumulativePct}%).
                        </>
                      )}
                    </span>
                  </div>
                  {selectedTestId !== greedyNextStep.testId && (
                    <button
                      type="button"
                      onClick={() => handleVariantChange(greedyNextStep.testId)}
                      className="shrink-0 rounded-md bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      Відкрити цей тест
                    </button>
                  )}
                </div>
              )}
              <p className="text-[11px] text-slate-500">
                Усі {interactiveTests.length} офіційних варіантів НМТ та ЗНО (2007–2026) — {fullTasks.length} завдань — у текстовому форматі з формулами LaTeX та оригінальними рисунками й графіками.
              </p>
            </div>
          )}

          {mode === 'diagrams' && (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Задачі з рисунками, графіками, таблицями та діаграмами ({queue.length} у поточній вибірці).
              </p>
              <button
                type="button"
                onClick={() => handleDualToggle(!onlyDualDiagrams)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  onlyDualDiagrams
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Офіційні подвійні ({dualCount})
              </button>
            </div>
          )}

          {mode === 'targeted' && (
            <div className="flex w-full flex-wrap items-center gap-2">
              <Filter className="h-3.5 w-3.5 text-slate-500" />
              <select
                value={targetSection}
                onChange={(e) => handleSectionChange(e.target.value as MathSection | 'all')}
                aria-label="Фільтр розділу"
                className="max-w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
              >
                <option value="all">Усі розділи</option>
                {ALL_SECTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={targetTemplate}
                onChange={(e) => handleTemplateChange(e.target.value)}
                aria-label="Фільтр шаблону"
                className="max-w-full flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 sm:max-w-sm"
              >
                <option value="all">Усі шаблони ({templatesForSection.length})</option>
                {templatesForSection.map((tpl) => (
                  <option key={tpl} value={tpl}>
                    {tpl}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleTrickToggle(!onlyTricks)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  onlyTricks
                    ? 'border-amber-500 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Lightbulb className="h-3.5 w-3.5" />
                З трюком
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Queue Navigator Strip */}
      {queue.length > 0 && (
        <div className="thin-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
          {queue.map((t, idx) => {
            const d = drafts[t.id];
            const isActive = idx === currentIdx && !showSummary;
            let cls = 'border-slate-200 bg-white text-slate-700 hover:border-blue-300';
            if (isActive) cls = 'border-blue-700 bg-blue-700 text-white shadow-xs';
            else if (d?.checked && d.grade?.correct) cls = 'border-emerald-300 bg-emerald-50 text-emerald-800';
            else if (d?.checked && !d.grade?.correct) cls = 'border-red-300 bg-red-50 text-red-700';

            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setShowSummary(false);
                  setCurrentIdx(idx);
                }}
                className={`flex h-8 min-w-8 shrink-0 items-center justify-center rounded-lg border px-1.5 text-xs font-semibold tabular-nums transition cursor-pointer ${cls}`}
                title={`${t.testLabel} · №${t.qNum}: ${t.tpl}`}
              >
                {mode === 'variant' ? t.qNum : idx + 1}
              </button>
            );
          })}
        </div>
      )}

      {/* Session Summary Card */}
      {showSummary ? (
        <div className="animate-reveal rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <Award className="h-6 w-6" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Сесію завершено</h2>
                <p className="text-sm text-slate-600">
                  {selectedTestMeta ? selectedTestMeta.testLabel : 'Тренувальна підбірка'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-center">
                <div className="text-[11px] font-semibold uppercase text-slate-500">Тестовий бал</div>
                <div className="text-xl font-bold text-slate-900 tabular-nums">
                  {sessionStats.score} / {sessionStats.maxScore}
                </div>
              </div>
              {sessionStats.nmtScore200 !== undefined && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-center">
                  <div className="text-[11px] font-semibold uppercase text-blue-700">Шкала НМТ</div>
                  <div className="text-xl font-bold text-blue-800 tabular-nums">
                    {sessionStats.nmtScore200}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Дано відповідей</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">{sessionStats.answered} / {queue.length}</div>
            </div>
            <div className="rounded-lg border border-emerald-100 bg-emerald-50/70 p-3">
              <div className="text-xs text-emerald-700">Повністю правильно</div>
              <div className="text-lg font-bold text-emerald-800 tabular-nums">{sessionStats.correct}</div>
            </div>
            <div className="rounded-lg border border-red-100 bg-red-50/70 p-3">
              <div className="text-xs text-red-700">Потребують розбору</div>
              <div className="text-lg font-bold text-red-800 tabular-nums">{Math.max(0, sessionStats.answered - sessionStats.correct)}</div>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Точність</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">
                {sessionStats.answered > 0 ? Math.round((sessionStats.correct / sessionStats.answered) * 100) : 0}%
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setShowSummary(false);
                setCurrentIdx(0);
              }}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Переглянути розв’язки
            </button>
            <button
              type="button"
              onClick={handleRestartVariant}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              {mode === 'variant' ? 'Пройти тест заново' : 'Пройти ще раз'}
            </button>
          </div>
        </div>
      ) : !currentTask ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-700">За обраними фільтрами задач не знайдено.</p>
          <button
            type="button"
            onClick={() => switchMode('smart')}
            className="mt-3 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
          >
            Скинути до розумного підбору
          </button>
        </div>
      ) : (
        /* Active Task Card */
        <div className="animate-reveal space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
            {/* Task Header Metadata */}
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
                    №{currentTask.qNum}
                  </span>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {currentTask.testLabel}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                      SECTION_STYLES[currentTask.sec].badge
                    }`}
                  >
                    {currentTask.sec}
                  </span>
                  {currentTask.hasDual && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                      <Layers className="h-3 w-3" />
                      Подвійна схема
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500">
                  Схема розв’язання: <span className="font-semibold text-slate-800">{currentTask.tpl}</span>
                  {' · '}
                  Сюжет: <span className="text-slate-700">{currentTask.dec}</span>
                </div>
                {devMode?.enabled && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                      ID: {currentTask.id}
                    </span>
                    {devMode.highlightAnswers && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-900">
                        DEV відп.:{' '}
                        {currentTask.ans ??
                          currentTask.matchAns?.join('-') ??
                          currentTask.numAns ??
                          currentTask.multiAns?.join('; ') ??
                          currentTask.openAns ??
                          '—'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {devMode?.enabled && devMode.onReportBug && (
                  <button
                    type="button"
                    onClick={() => devMode.onReportBug?.(currentTask.id, `${currentTask.testLabel} №${currentTask.qNum}`)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    <Bug className="h-3.5 w-3.5" />
                    Позначити баг у задачі
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setHintOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 transition hover:bg-blue-100 cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Підказка: як розв’язувати
                </button>
              </div>
            </div>

            {fallbackNotice && (
              <div className="mb-3 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-900">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
                <span>{fallbackNotice}</span>
              </div>
            )}

            {/* Condition Text or Official PDF Card */}
            <div className="space-y-4">
              {currentTask.condImg ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-2 sm:p-3">
                  <img
                    src={resolveNmtAssetUrl(currentTask.condImg, assetBaseUrl)}
                    alt={`${currentTask.testLabel} №${currentTask.qNum}`}
                    className="mx-auto block h-auto max-w-full rounded-md"
                  />
                </div>
              ) : (
                <div className="text-[15px] leading-relaxed text-slate-900 sm:text-base">
                  <MathText text={currentTask.q} />
                </div>
              )}

              {/* Condition / Dual Diagram (explanation-only diagrams are rendered inside DistilledExplanation) */}
              {!currentTask.condImg && currentTask.imgs && currentTask.imgs.length > 0 && (
                <DualDiagramCard
                  imgs={currentTask.imgs}
                  imgExps={currentTask.imgExps}
                  hasDual={currentTask.hasDual}
                  reconstructedImg={currentTask.reconstructedImg}
                  checked={!!(draft.checked || draft.openRevealed)}
                  variant={draft.checked || draft.openRevealed ? 'review' : 'condition'}
                  altPrefix={`${currentTask.testLabel} №${currentTask.qNum}`}
                  assetBaseUrl={assetBaseUrl}
                />
              )}

              {/* Interactive Answer Area */}
              {currentTask.kind === 'choice' && currentTask.condImg && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-600">Оберіть правильний варіант (А–Д):</div>
                  <div className="grid grid-cols-5 gap-2 sm:max-w-md">
                    {MATCH_COLS.map((letter) => {
                      const isPicked = draft.choice === letter;
                      const isCorrectOpt = draft.checked && currentTask.ans === letter;
                      const isWrongPicked = draft.checked && isPicked && currentTask.ans !== letter;
                      let cls = 'border-slate-300 bg-slate-50 text-slate-900 hover:border-blue-400 hover:bg-blue-50';
                      if (isCorrectOpt) cls = 'border-emerald-600 bg-emerald-600 text-white';
                      else if (isWrongPicked) cls = 'border-red-600 bg-red-600 text-white';
                      else if (isPicked) cls = 'border-blue-700 bg-blue-700 text-white';
                      else if (devMode?.enabled && devMode.highlightAnswers && currentTask.ans === letter)
                        cls = 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-400/60';

                      return (
                        <button
                          key={letter}
                          type="button"
                          disabled={draft.checked}
                          onClick={() => updateDraft(currentTask.id, { choice: letter })}
                          className={`flex h-11 items-center justify-center rounded-xl border text-sm font-bold transition cursor-pointer disabled:cursor-default ${cls}`}
                        >
                          {letter}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {currentTask.kind === 'choice' && !currentTask.condImg && (
                <div className={currentTask.optImgs?.length ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3' : 'grid grid-cols-1 gap-2'}>
                  {MATCH_COLS.slice(0, currentTask.opts?.length || currentTask.optImgs?.length || 5).map((letter, idx) => {
                    const isPicked = draft.choice === letter;
                    const isCorrectOpt = draft.checked && currentTask.ans === letter;
                    const isWrongPicked = draft.checked && isPicked && currentTask.ans !== letter;
                    let cls = 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/40';
                    if (isCorrectOpt) cls = 'border-emerald-500 bg-emerald-50 text-emerald-950';
                    else if (isWrongPicked) cls = 'border-red-400 bg-red-50 text-red-950';
                    else if (isPicked) cls = 'border-blue-700 bg-blue-50 ring-1 ring-blue-700';
                    else if (devMode?.enabled && devMode.highlightAnswers && currentTask.ans === letter)
                      cls = 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-400/60';

                    const optImg = currentTask.optImgs?.[idx];
                    const optLabel = currentTask.opts?.[idx] ?? '';

                    return (
                      <button
                        key={letter}
                        type="button"
                        disabled={draft.checked}
                        onClick={() => updateDraft(currentTask.id, { choice: letter })}
                        className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition cursor-pointer disabled:cursor-default ${cls}`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                            isCorrectOpt
                              ? 'bg-emerald-600 text-white'
                              : isWrongPicked
                                ? 'bg-red-600 text-white'
                                : isPicked
                                  ? 'bg-blue-700 text-white'
                                  : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {letter}
                        </span>
                        <div className="min-w-0 flex-1">
                          {optImg ? (
                            <img
                              src={resolveNmtAssetUrl(optImg, assetBaseUrl)}
                              alt={`Варіант ${letter}`}
                              className="mx-auto max-h-[150px] w-auto object-contain"
                            />
                          ) : (
                            <MathText text={optLabel} />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {currentTask.kind === 'match' && (
                <div className="space-y-4">
                  {!currentTask.condImg && (
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Умова (1–{Math.max(currentTask.matchRows?.length ?? 0, currentTask.matchRowImgs?.length ?? 0) || 3})
                        </div>
                        {(currentTask.matchRows ?? currentTask.matchRowImgs ?? []).map((_, ri) => {
                          const rowImg = currentTask.matchRowImgs?.[ri];
                          const rowText = currentTask.matchRows?.[ri] ?? '';
                          return (
                            <div key={ri} className="flex items-start gap-2 text-sm text-slate-800">
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-900 text-[11px] font-bold text-white">
                                {ri + 1}
                              </span>
                              <div className="min-w-0 flex-1 leading-snug">
                                {rowImg ? (
                                  <div className="rounded-lg border border-slate-200 bg-white p-1.5">
                                    <img
                                      src={resolveNmtAssetUrl(rowImg, assetBaseUrl)}
                                      alt={`Умова ${ri + 1}`}
                                      className="mx-auto max-h-[160px] w-auto object-contain"
                                      loading="lazy"
                                    />
                                  </div>
                                ) : (
                                  <MathText text={rowText} />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Варіанти (А–Д)
                        </div>
                        {(currentTask.matchCols ?? currentTask.matchColImgs ?? []).map((_, ci) => {
                          const colImg = currentTask.matchColImgs?.[ci];
                          const colText = currentTask.matchCols?.[ci] ?? '';
                          return (
                            <div key={ci} className="flex items-start gap-2 text-sm text-slate-800">
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-blue-100 text-[11px] font-bold text-blue-900">
                                {MATCH_COLS[ci]}
                              </span>
                              <div className="min-w-0 flex-1 leading-snug">
                                {colImg ? (
                                  <div className="rounded-lg border border-slate-200 bg-white p-1.5">
                                    <img
                                      src={resolveNmtAssetUrl(colImg, assetBaseUrl)}
                                      alt={`Варіант ${MATCH_COLS[ci]}`}
                                      className="mx-auto max-h-[160px] w-auto object-contain"
                                      loading="lazy"
                                    />
                                  </div>
                                ) : (
                                  <MathText text={colText} />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Interactive Match Matrix (touch-safe min 36x36px buttons) */}
                  <div className="thin-scroll overflow-x-auto rounded-xl border border-slate-200 bg-white p-2.5">
                    <div className="mb-1.5 text-xs font-semibold text-slate-600">
                      Установіть відповідність (1–{currentTask.matchRows?.length ?? currentTask.matchAns?.length ?? 3} × А–Д):
                    </div>
                    <table className="w-full min-w-[260px] border-collapse">
                      <thead>
                        <tr>
                          <th className="w-10 p-1 text-left text-xs font-semibold text-slate-500">#</th>
                          {MATCH_COLS.map((c) => (
                            <th key={c} className="p-1 text-center text-xs font-bold text-slate-700">
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(currentTask.matchRows ?? Array(currentTask.matchAns?.length ?? 3).fill('')).map((_, ri) => {
                          const selectedCol = draft.match?.[ri] ?? null;
                          const expectedCol = currentTask.matchAns?.[ri];
                          return (
                            <tr key={ri} className="border-t border-slate-100">
                              <td className="p-1.5 text-sm font-bold text-slate-900">{ri + 1}</td>
                              {MATCH_COLS.map((colKey) => {
                                const isSel = selectedCol === colKey;
                                const isCorrectCell = draft.checked && expectedCol === colKey;
                                const isWrongSel = draft.checked && isSel && expectedCol !== colKey;
                                let btnCls = 'border-slate-300 bg-slate-50 text-slate-600 hover:border-blue-400';
                                if (isCorrectCell) btnCls = 'border-emerald-600 bg-emerald-600 text-white';
                                else if (isWrongSel) btnCls = 'border-red-500 bg-red-500 text-white';
                                else if (isSel) btnCls = 'border-blue-700 bg-blue-700 text-white';
                                else if (devMode?.enabled && devMode.highlightAnswers && expectedCol === colKey)
                                  btnCls = 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-400/60';

                                return (
                                  <td key={colKey} className="p-1 text-center">
                                    <button
                                      type="button"
                                      disabled={draft.checked}
                                      aria-label={`Рядок ${ri + 1}, варіант ${colKey}`}
                                      onClick={() => {
                                        const len = currentTask.matchRows?.length ?? currentTask.matchAns?.length ?? 3;
                                        const next = [...(draft.match ?? Array(len).fill(null))];
                                        next[ri] = next[ri] === colKey ? null : colKey;
                                        updateDraft(currentTask.id, { match: next });
                                      }}
                                      className={`mx-auto inline-flex h-9 w-9 min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border text-xs font-bold transition cursor-pointer disabled:cursor-default ${btnCls}`}
                                    >
                                      {isSel || isCorrectCell ? colKey : '×'}
                                    </button>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {currentTask.kind === 'numeric' && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label htmlFor="numeric-answer" className="text-xs font-semibold text-slate-700 sm:text-sm">
                    Ваша відповідь (кома або крапка):
                  </label>
                  <input
                    id="numeric-answer"
                    type="text"
                    inputMode="decimal"
                    disabled={draft.checked}
                    value={draft.numeric ?? ''}
                    onChange={(e) => updateDraft(currentTask.id, { numeric: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && canCheck(currentTask, draft)) {
                        handleCheckAnswer();
                      }
                    }}
                    placeholder="напр. 4,8 або -2.5"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-50 sm:w-56"
                  />
                </div>
              )}

              {currentTask.kind === 'multi_numeric' && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {(currentTask.multiAns ?? ['', '']).map((_, mi) => (
                    <label key={mi} className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
                      Частина {mi + 1}
                      <input
                        type="text"
                        inputMode="decimal"
                        disabled={draft.checked}
                        value={draft.multiNumeric?.[mi] ?? ''}
                        onChange={(e) => {
                          const next = [...(draft.multiNumeric ?? [])];
                          next[mi] = e.target.value;
                          updateDraft(currentTask.id, { multiNumeric: next });
                        }}
                        placeholder="напр. 12,5"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                      />
                    </label>
                  ))}
                </div>
              )}

              {currentTask.kind === 'open' && (
                <div className="space-y-3">
                  <div
                    role="alert"
                    className="flex flex-col gap-2.5 rounded-xl border border-red-300 bg-red-50 px-3.5 py-3 text-xs text-red-950 sm:flex-row sm:items-start sm:justify-between sm:text-sm"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                      <div className="space-y-1">
                        <div className="font-bold text-red-900">
                          Завдання з відкритою відповіддю — можна пропустити
                        </div>
                        <p className="leading-relaxed text-red-800">
                          Це відкрите запитання зі старішого формату тесту — воно{' '}
                          <strong className="font-semibold text-red-950">
                            не оцінюється в поточному форматі НМТ
                          </strong>
                          . Можеш сміливо пропустити його або потренуватися розв’язувати для себе.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (currentIdx < queue.length - 1) {
                          setCurrentIdx((i) => Math.min(queue.length - 1, i + 1));
                        } else {
                          handleFinishSession();
                        }
                      }}
                      className="self-start shrink-0 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 transition hover:bg-red-100 cursor-pointer"
                    >
                      {currentIdx < queue.length - 1 ? 'Пропустити' : 'Завершити'}
                    </button>
                  </div>
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
                    Чернетка розв’язання (необов’язково) — завдання з розгорнутою відповіддю (макс.{' '}
                    {getTaskMaxScore(currentTask)} б.):
                    <textarea
                      rows={3}
                      disabled={draft.checked}
                      value={draft.openText ?? ''}
                      onChange={(e) => updateDraft(currentTask.id, { openText: e.target.value })}
                      placeholder="Занотуйте ключові кроки або відповідь перед звіркою з офіційним розв’язком…"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                    />
                  </label>
                  {!draft.checked && !draft.openRevealed && (
                    <button
                      type="button"
                      onClick={() => updateDraft(currentTask.id, { openRevealed: true })}
                      className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer sm:text-sm"
                    >
                      Показати еталонний розв’язок і оцінити себе
                    </button>
                  )}
                  {!draft.checked && draft.openRevealed && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-700">
                        Оцініть свій розв’язок (порівняйте з офіційним нижче):
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenSelfGrade(getTaskMaxScore(currentTask))}
                          className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                        >
                          Повністю ({getTaskMaxScore(currentTask)} б.)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenSelfGrade(Math.ceil(getTaskMaxScore(currentTask) / 2))}
                          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                        >
                          Частково ({Math.ceil(getTaskMaxScore(currentTask) / 2)} б.)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenSelfGrade(0)}
                          className="rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-900 hover:bg-red-100 cursor-pointer"
                        >
                          Потребує розбору (0 б.)
                        </button>
                      </div>
                    </div>
                  )}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  {currentTask.kind === 'open' ? (
                    draft.checked && (
                      <div
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold ${
                          draft.grade?.correct
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-amber-300 bg-amber-50 text-amber-900'
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          {draft.grade?.detail} ({draft.grade?.score}/{draft.grade?.maxScore} б.)
                        </span>
                      </div>
                    )
                  ) : !draft.checked ? (
                    <button
                      type="button"
                      disabled={!canCheck(currentTask, draft)}
                      onClick={handleCheckAnswer}
                      className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Перевірити відповідь
                    </button>
                  ) : (
                    <div
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold ${
                        draft.grade?.correct
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-red-300 bg-red-50 text-red-800'
                      }`}
                    >
                      {draft.grade?.correct ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-600" />
                      )}
                      <span>
                        {draft.grade?.detail} ({draft.grade?.score}/{draft.grade?.maxScore} б.)
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIdx === 0}
                    onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Назад
                  </button>
                  {currentIdx < queue.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setCurrentIdx((i) => Math.min(queue.length - 1, i + 1))}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Далі
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleFinishSession}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      <Award className="h-4 w-4" />
                      Завершити
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Distilled 3-Step Explanation (shown after check or open reveal) */}
          {(draft.checked || draft.openRevealed) && (
            <DistilledExplanation task={currentTask} assetBaseUrl={assetBaseUrl} />
          )}
        </div>
      )}

      {/* Theory Hint Overlay Modal (never resets trainer state) */}
      <TheoryHintModal
        task={hintOpen ? currentTask : null}
        templateStats={currentTask ? templateStats[currentTask.tpl] : undefined}
        onClose={() => setHintOpen(false)}
      />
    </div>
  );
};
