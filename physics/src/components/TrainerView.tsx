import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Bug,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  Eye,
  Flame,
  HardDrive,
  Image as ImageIcon,
  Layers,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  X,
  XCircle,
} from 'lucide-react';
import { SECTION_MAP, SECTIONS } from '../lib/database';
import { resolveDiagramUrl, type NmtStorageAdapter } from '../lib/embed';
import {
  ALL_ARCHIVE_TASKS,
  ARCHIVE_BY_TEST,
  ARCHIVE_WITH_DUAL_IMAGES,
  ARCHIVE_WITH_IMAGES,
} from '../lib/archiveLoader';
import {
  DEFAULT_STORAGE_PREFIX,
  findFirstUnansweredOfficialTask,
  getOfficialAnswersStorageKey,
  loadOfficialAnswersLocal,
  loadOfficialAnswersWithAdapter,
  saveOfficialAnswersWithAdapter,
} from '../lib/storage';
import { PROCESS_NOTES } from '../data/processNotes';
import {
  computeTrainerSummary,
  evaluateTrainerAnswer,
  getTemplateAccuracy,
  parseExplanationParts,
  selectTrainerQueue,
} from '../lib/trainer';
import type {
  ArchiveTask,
  ArchiveTaskKind,
  ExamTest,
  OfficialSavedAnswer,
  PhysicsTemplate,
  SectionId,
  TrainerFocusMode,
  TrainerProgress,
  TrainerTask,
} from '../types/physics';
import { AlgebraicBridgeList } from './AlgebraicBridgeList';
import { MathText } from './MathText';
import { OfficialTaskCard } from './OfficialTaskCard';

const OPTION_LETTERS = ['А', 'Б', 'В', 'Г'] as const;

type DiagramSubMode = 'official_dual' | 'official_all';

const ARCHIVE_BY_TEST_QNUM = new Map<string, ArchiveTask>(
  ALL_ARCHIVE_TASKS.map((t) => [`${t.testId}:${t.qNum}`, t]),
);

interface TrainerViewProps {
  tasks: TrainerTask[];
  templates: PhysicsTemplate[];
  tests: ExamTest[];
  completedTestIds: Set<string>;
  coveredTemplateIds: Set<string>;
  learnedTemplateIds: Set<string>;
  progress: TrainerProgress;
  telegramCloudActive: boolean;
  storage?: NmtStorageAdapter;
  storageKeyPrefix?: string;
  storageLabel?: string;
  officialAnswers?: Record<string, OfficialSavedAnswer>;
  onUpdateOfficialAnswers?: Dispatch<SetStateAction<Record<string, OfficialSavedAnswer>>>;
  officialHydrated?: boolean;
  diagramsBasePath?: string;
  focusTemplateId: string | null;
  focusTestId: string | null;
  focusVariantTarget?: { testId: string; qNum?: number; templateId?: string } | null;
  onClearFocusTemplate: () => void;
  onClearFocusTest: () => void;
  onUpdateProgress: (next: TrainerProgress) => void;
  onResetTrainer: () => void;
  onToggleLearned: (templateId: string) => void;
  onMarkTestCompleted: (testId: string) => void;
  onOpenTemplate: (templateId: string) => void;
  devMode?: {
    enabled: boolean;
    highlightAnswers: boolean;
    onReportBug?: (taskId: string, label?: string) => void;
  };
}

export function TrainerView({
  tasks,
  templates,
  tests,
  completedTestIds,
  coveredTemplateIds,
  learnedTemplateIds,
  progress,
  telegramCloudActive,
  storage,
  storageKeyPrefix = DEFAULT_STORAGE_PREFIX,
  storageLabel,
  officialAnswers: externalOfficialAnswers,
  onUpdateOfficialAnswers,
  officialHydrated: externalOfficialHydrated,
  diagramsBasePath = '/',
  focusTemplateId,
  focusTestId,
  focusVariantTarget,
  onClearFocusTemplate,
  onClearFocusTest,
  onUpdateProgress,
  onResetTrainer,
  onToggleLearned,
  onMarkTestCompleted,
  onOpenTemplate,
  devMode,
}: TrainerViewProps) {
  const officialAnswersKey = getOfficialAnswersStorageKey(storageKeyPrefix);
  const initialTestId = focusVariantTarget?.testId ?? focusTestId;
  const [mode, setMode] = useState<TrainerFocusMode>(() =>
    initialTestId ? 'variant' : focusTemplateId ? 'template' : 'smart_gaps',
  );
  const [diagramSubMode, setDiagramSubMode] = useState<DiagramSubMode>('official_dual');
  const [section, setSection] = useState<'all' | SectionId>('all');
  const [officialYear, setOfficialYear] = useState<string>('all');
  const [officialKind, setOfficialKind] = useState<'all' | ArchiveTaskKind>('all');
  const [officialSearch, setOfficialSearch] = useState<string>('');
  const [targetTemplateId, setTargetTemplateId] = useState<string | null>(
    focusTemplateId,
  );
  const [selectedTestId, setSelectedTestId] = useState<string>(
    () => initialTestId ?? tests[0]?.id ?? '2026_1',
  );
  const [activeOfficialId, setActiveOfficialId] = useState<string | null>(null);
  const [pendingSlotTarget, setPendingSlotTarget] = useState<{
    testId: string;
    qNum?: number;
    templateId?: string;
  } | null>(() =>
    focusVariantTarget && (focusVariantTarget.qNum || focusVariantTarget.templateId)
      ? focusVariantTarget
      : null,
  );
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [lockedQueuePos, setLockedQueuePos] = useState<number | null>(null);
  const [lastAwarded, setLastAwarded] = useState<number>(0);
  const [hintTemplateId, setHintTemplateId] = useState<string | null>(null);
  const [showAnnotatedDiagram, setShowAnnotatedDiagram] = useState<boolean>(true);

  const [localOfficialAnswers, setLocalOfficialAnswers] = useState<
    Record<string, OfficialSavedAnswer>
  >(() => (externalOfficialAnswers || storage ? {} : loadOfficialAnswersLocal(officialAnswersKey)));
  const [localOfficialHydrated, setLocalOfficialHydrated] = useState<boolean>(
    () => Boolean(externalOfficialAnswers) || !storage,
  );
  const [completedVariantReview, setCompletedVariantReview] = useState<
    Record<string, Record<string, OfficialSavedAnswer>>
  >({});

  const officialAnswers = externalOfficialAnswers ?? localOfficialAnswers;
  const updateOfficialAnswers = onUpdateOfficialAnswers ?? setLocalOfficialAnswers;
  const effectiveOfficialHydrated =
    externalOfficialHydrated ?? (externalOfficialAnswers ? true : localOfficialHydrated);

  useEffect(() => {
    if (externalOfficialAnswers) return;
    if (!storage) {
      setLocalOfficialHydrated(true);
      return;
    }
    let cancelled = false;
    setLocalOfficialHydrated(false);
    loadOfficialAnswersWithAdapter(storage, storageKeyPrefix)
      .then((loaded) => {
        if (cancelled) return;
        setLocalOfficialAnswers(loaded);
        setLocalOfficialHydrated(true);
      })
      .catch(() => {
        if (!cancelled) setLocalOfficialHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [externalOfficialAnswers, storage, storageKeyPrefix]);

  useEffect(() => {
    if (externalOfficialAnswers || !localOfficialHydrated) return;
    if (storage) {
      void saveOfficialAnswersWithAdapter(storage, localOfficialAnswers, storageKeyPrefix);
      return;
    }
    try {
      window.localStorage.setItem(officialAnswersKey, JSON.stringify(localOfficialAnswers));
    } catch {
      // Ignore quota errors
    }
  }, [externalOfficialAnswers, localOfficialAnswers, storage, storageKeyPrefix, officialAnswersKey, localOfficialHydrated]);

  const templateById = useMemo(
    () => new Map(templates.map((t) => [t.id, t])),
    [templates],
  );
  const testById = useMemo(
    () => new Map(tests.map((t) => [t.id, t])),
    [tests],
  );
  const curatedByTestQnum = useMemo(() => {
    const map = new Map<string, TrainerTask>();
    for (const t of tasks) {
      if (t.testId && t.qNum) map.set(`${t.testId}:${t.qNum}`, t);
    }
    return map;
  }, [tasks]);

  const totalDiagramTasksCount = ARCHIVE_WITH_IMAGES.length;

  const isOfficialMode =
    mode === 'variant' || mode === 'official_all' || mode === 'diagrams';

  const years = useMemo(() => {
    const s = new Set(tests.map((t) => t.year));
    return Array.from(s).sort((a, b) => b - a);
  }, [tests]);

  const hintTemplate = useMemo(
    () =>
      hintTemplateId
        ? (templateById.get(hintTemplateId) ?? null)
        : null,
    [hintTemplateId, templateById],
  );

  useEffect(() => {
    if (!hintTemplateId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHintTemplateId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hintTemplateId]);

  useEffect(() => {
    setShowAnnotatedDiagram(true);
  }, [activeTaskId, activeOfficialId]);

  useEffect(() => {
    if (!focusTemplateId) return;
    setTargetTemplateId(focusTemplateId);
    setMode('template');
    setSection('all');
    setActiveTaskId(null);
    setSelectedOption(null);
    setLockedQueuePos(null);
    onClearFocusTemplate();
  }, [focusTemplateId, onClearFocusTemplate]);

  useEffect(() => {
    const incomingTestId = focusVariantTarget?.testId ?? focusTestId;
    if (!incomingTestId) return;
    setSelectedTestId(incomingTestId);
    setMode('variant');
    setActiveOfficialId(null);
    setPendingSlotTarget(
      focusVariantTarget && (focusVariantTarget.qNum || focusVariantTarget.templateId)
        ? focusVariantTarget
        : null,
    );
    setLastAwarded(0);
    onClearFocusTest();
  }, [focusTestId, focusVariantTarget, onClearFocusTest]);

  const nmtTests = useMemo(
    () => tests.filter((t) => t.examType === 'NMT'),
    [tests],
  );
  const znoTests = useMemo(
    () => tests.filter((t) => t.examType === 'ZNO'),
    [tests],
  );

  const selectedTestMeta = useMemo(
    () => tests.find((t) => t.id === selectedTestId) ?? tests[0] ?? null,
    [tests, selectedTestId],
  );

  const officialList = useMemo(() => {
    if (!isOfficialMode) return [];
    let base: ArchiveTask[];
    if (mode === 'variant') {
      base = ARCHIVE_BY_TEST.get(selectedTestMeta?.id ?? selectedTestId) ?? [];
    } else if (mode === 'diagrams') {
      base =
        diagramSubMode === 'official_dual'
          ? ARCHIVE_WITH_DUAL_IMAGES
          : ARCHIVE_WITH_IMAGES;
    } else {
      base = ALL_ARCHIVE_TASKS;
    }

    const q = officialSearch.trim().toLowerCase();
    const filtered = base.filter((t) => {
      if (mode !== 'variant') {
        if (officialYear !== 'all' && t.year !== Number(officialYear)) return false;
        const effectiveSec =
          (t.tplId ? templateById.get(t.tplId)?.section : undefined) ?? t.sec;
        if (section !== 'all' && effectiveSec !== section) return false;
        if (officialKind !== 'all' && t.kind !== officialKind) return false;
        if (q) {
          const hay = `${t.id} ${t.tplId ?? ''} ${t.q} ${t.exp ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
      }
      return true;
    });

    if (mode === 'variant') return filtered;
    return [...filtered].sort(
      (a, b) =>
        b.year - a.year || a.testId.localeCompare(b.testId) || a.qNum - b.qNum,
    );
  }, [
    isOfficialMode,
    mode,
    diagramSubMode,
    selectedTestMeta,
    selectedTestId,
    officialYear,
    section,
    officialKind,
    officialSearch,
    templateById,
  ]);

  useEffect(() => {
    if (mode !== 'variant' || officialList.length === 0 || !effectiveOfficialHydrated) return;
    const solvableTasks = officialList.filter((t) => t.kind !== 'info');
    const allSolvableSaved =
      solvableTasks.length > 0 &&
      solvableTasks.every((t) => Boolean(officialAnswers[t.id]));
    if (allSolvableSaved && !completedVariantReview[selectedTestId]) {
      const testTaskIds = new Set(officialList.map((t) => t.id));
      updateOfficialAnswers((prev) => {
        const next = { ...prev };
        for (const id of testTaskIds) delete next[id];
        return next;
      });
      setActiveOfficialId(officialList[0].id);
      return;
    }
    if (pendingSlotTarget && pendingSlotTarget.testId === selectedTestId) {
      const exact =
        (typeof pendingSlotTarget.qNum === 'number'
          ? officialList.find((t) => t.qNum === pendingSlotTarget.qNum)
          : undefined) ??
        (pendingSlotTarget.templateId
          ? officialList.find((t) => t.tplId === pendingSlotTarget.templateId)
          : undefined) ??
        officialList[0];
      setActiveOfficialId(exact.id);
      setPendingSlotTarget(null);
      return;
    }
    if (activeOfficialId && officialList.some((t) => t.id === activeOfficialId)) {
      return;
    }
    const firstUnanswered =
      findFirstUnansweredOfficialTask(officialList, officialAnswers) ?? officialList[0];
    setActiveOfficialId(firstUnanswered.id);
  }, [
    mode,
    officialList,
    effectiveOfficialHydrated,
    activeOfficialId,
    pendingSlotTarget,
    selectedTestId,
    officialAnswers,
    completedVariantReview,
    updateOfficialAnswers,
  ]);

  const getSavedOfficialAnswer = useCallback(
    (taskId: string): OfficialSavedAnswer | undefined =>
      officialAnswers[taskId] ??
      (mode === 'variant' ? completedVariantReview[selectedTestId]?.[taskId] : undefined),
    [officialAnswers, completedVariantReview, mode, selectedTestId],
  );

  const activeOfficialIdx = useMemo(() => {
    if (officialList.length === 0) return -1;
    if (!activeOfficialId) return 0;
    const idx = officialList.findIndex((t) => t.id === activeOfficialId);
    return idx >= 0 ? idx : 0;
  }, [officialList, activeOfficialId]);

  const activeOfficialTask =
    activeOfficialIdx >= 0 ? officialList[activeOfficialIdx] : null;
  const activeOfficialTemplate =
    activeOfficialTask?.tplId
      ? (templateById.get(activeOfficialTask.tplId) ?? null)
      : null;
  const activeOfficialTestMeta = activeOfficialTask
    ? (testById.get(activeOfficialTask.testId) ?? null)
    : null;

  const variantStats = useMemo(() => {
    if (mode !== 'variant') return null;
    const total = officialList.length;
    let answered = 0;
    let correct = 0;
    let withImg = 0;
    let withExpImg = 0;
    for (const t of officialList) {
      if (t.imgs?.length) withImg++;
      if (t.imgExps?.length) withExpImg++;
      const a = getSavedOfficialAnswer(t.id);
      if (a) {
        answered++;
        if (a.correct) correct++;
      }
    }
    return {
      total,
      answered,
      correct,
      withImg,
      withExpImg,
      accuracyPct: answered > 0 ? Math.round((correct / answered) * 100) : 0,
    };
  }, [mode, officialList, getSavedOfficialAnswer]);

  const isVariantFinished =
    mode === 'variant' &&
    Boolean(variantStats && variantStats.total > 0 && variantStats.answered >= variantStats.total);

  const handleRestartVariant = useCallback(() => {
    const testTaskIds = new Set(officialList.map((t) => t.id));
    updateOfficialAnswers((prev) => {
      const next = { ...prev };
      for (const id of testTaskIds) delete next[id];
      return next;
    });
    setCompletedVariantReview((prev) => {
      if (!prev[selectedTestId]) return prev;
      const next = { ...prev };
      delete next[selectedTestId];
      return next;
    });
    setActiveOfficialId(officialList[0]?.id ?? null);
    setLastAwarded(0);
  }, [officialList, selectedTestId, updateOfficialAnswers]);

  const handleSubmitOfficialAnswer = (answer: OfficialSavedAnswer) => {
    if (!activeOfficialTask) return;
    if (mode === 'variant' && selectedTestMeta) {
      const testId = selectedTestMeta.id;
      const solvableTasks = officialList.filter((t) => t.kind !== 'info');
      const nextTestMap: Record<string, OfficialSavedAnswer> = {};
      for (const t of officialList) {
        const existing = t.id === activeOfficialTask.id ? answer : getSavedOfficialAnswer(t.id);
        if (existing) nextTestMap[t.id] = existing;
      }
      const allSolvableAnswered =
        solvableTasks.length > 0 && solvableTasks.every((t) => Boolean(nextTestMap[t.id]));
      if (allSolvableAnswered) {
        setCompletedVariantReview((prev) => ({ ...prev, [testId]: nextTestMap }));
        const testTaskIds = new Set(officialList.map((t) => t.id));
        updateOfficialAnswers((prev) => {
          const next = { ...prev };
          for (const id of testTaskIds) delete next[id];
          return next;
        });
        if (!completedTestIds.has(testId)) {
          onMarkTestCompleted(testId);
        }
      } else {
        updateOfficialAnswers((prev) => ({
          ...prev,
          [activeOfficialTask.id]: answer,
        }));
      }
    } else {
      updateOfficialAnswers((prev) => ({
        ...prev,
        [activeOfficialTask.id]: answer,
      }));
    }

    // Sync score / streak / accuracy directly into shared TrainerProgress
    if (activeOfficialTask.kind !== 'info') {
      const nextStreak = answer.correct ? progress.streak + 1 : 0;
      const points = answer.correct ? 10 + Math.min(nextStreak, 5) * 2 : 0;
      const nextStats = { ...progress.templateStats };
      if (activeOfficialTask.tplId) {
        const prevTpl = nextStats[activeOfficialTask.tplId] ?? {
          attempts: 0,
          correct: 0,
          lastAnsweredAt: '',
        };
        nextStats[activeOfficialTask.tplId] = {
          attempts: prevTpl.attempts + 1,
          correct: prevTpl.correct + (answer.correct ? 1 : 0),
          lastAnsweredAt: new Date().toISOString(),
        };
      }
      const nextSolved =
        answer.correct && !progress.solvedTaskIds.includes(activeOfficialTask.id)
          ? [...progress.solvedTaskIds, activeOfficialTask.id]
          : progress.solvedTaskIds;
      setLastAwarded(points);
      onUpdateProgress({
        ...progress,
        score: progress.score + points,
        streak: nextStreak,
        bestStreak: Math.max(progress.bestStreak, nextStreak),
        totalAnswered: progress.totalAnswered + 1,
        totalCorrect: progress.totalCorrect + (answer.correct ? 1 : 0),
        solvedTaskIds: nextSolved,
        templateStats: nextStats,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const handleResetOfficialAnswer = () => {
    if (!activeOfficialTask) return;
    updateOfficialAnswers((prev) => {
      const next = { ...prev };
      delete next[activeOfficialTask.id];
      return next;
    });
    if (mode === 'variant' && completedVariantReview[selectedTestId]?.[activeOfficialTask.id]) {
      setCompletedVariantReview((prev) => {
        const cur = { ...(prev[selectedTestId] ?? {}) };
        delete cur[activeOfficialTask.id];
        return { ...prev, [selectedTestId]: cur };
      });
    }
  };

  const handleNavOfficial = (delta: number) => {
    if (officialList.length === 0) return;
    const nextIdx =
      (activeOfficialIdx + delta + officialList.length) % officialList.length;
    setActiveOfficialId(officialList[nextIdx].id);
    setLastAwarded(0);
  };

  const queue = useMemo(
    () =>
      isOfficialMode
        ? []
        : selectTrainerQueue(tasks, templates, {
            mode,
            section,
            targetTemplateId,
            learnedTemplateIds,
            coveredTemplateIds,
            progress,
          }),
    [
      isOfficialMode,
      tasks,
      templates,
      mode,
      section,
      targetTemplateId,
      learnedTemplateIds,
      coveredTemplateIds,
      progress,
    ],
  );

  const summary = useMemo(
    () => computeTrainerSummary(progress, templates, learnedTemplateIds),
    [progress, templates, learnedTemplateIds],
  );

  const currentItem = useMemo(() => {
    if (isOfficialMode || queue.length === 0) return null;
    if (activeTaskId) {
      const found = queue.find((item) => item.task.id === activeTaskId);
      if (found) return found;
    }
    return queue[0];
  }, [isOfficialMode, queue, activeTaskId]);

  const currentIdx = useMemo(() => {
    if (!currentItem) return 0;
    const idx = queue.findIndex((i) => i.task.id === currentItem.task.id);
    return idx >= 0 ? idx : 0;
  }, [queue, currentItem]);

  useEffect(() => {
    if (!isOfficialMode && currentItem && !activeTaskId) {
      setActiveTaskId(currentItem.task.id);
    }
  }, [isOfficialMode, currentItem, activeTaskId]);

  const activeTask = currentItem?.task ?? null;
  const activeTemplate = currentItem?.template ?? null;

  // Attach matching real official exam image for curated template drills when available
  const matchedOfficialForCurated = useMemo(() => {
    if (!activeTask?.testId || !activeTask?.qNum) return null;
    return ARCHIVE_BY_TEST_QNUM.get(`${activeTask.testId}:${activeTask.qNum}`) ?? null;
  }, [activeTask]);

  const curatedRawImg =
    activeTask?.img ?? matchedOfficialForCurated?.imgs?.[0] ?? null;
  const curatedExpImg =
    activeTask?.imgExp ?? matchedOfficialForCurated?.imgExps?.[0] ?? null;

  const handleSelectOption = (optionIndex: number) => {
    if (!currentItem || selectedOption !== null) return;
    setLockedQueuePos(currentIdx + 1);
    setSelectedOption(optionIndex);
    setActiveTaskId(currentItem.task.id);
    const result = evaluateTrainerAnswer(
      progress,
      currentItem.task,
      optionIndex,
    );
    setLastAwarded(result.pointsAwarded);
    onUpdateProgress(result.nextProgress);
  };

  const handleNextTask = () => {
    if (queue.length === 0) return;
    const currentId = currentItem?.task.id;
    const candidate = queue.find((item) => item.task.id !== currentId) ?? queue[0];
    setSelectedOption(null);
    setLockedQueuePos(null);
    setLastAwarded(0);
    setActiveTaskId(candidate.task.id);
  };

  const handleModeChange = (nextMode: TrainerFocusMode) => {
    setMode(nextMode);
    if (nextMode !== 'template') {
      setTargetTemplateId(null);
    }
    setSelectedOption(null);
    setLockedQueuePos(null);
    setLastAwarded(0);
    setActiveTaskId(null);
    setActiveOfficialId(null);
    setCompletedVariantReview({});
  };

  const handleDrillSpecificTemplate = (tplId: string) => {
    setTargetTemplateId(tplId);
    setMode('template');
    setSection('all');
    setSelectedOption(null);
    setLockedQueuePos(null);
    setLastAwarded(0);
    setActiveTaskId(null);
  };

  const parsedExp = activeTask ? parseExplanationParts(activeTask.exp) : null;

  const isAnswered = selectedOption !== null;
  const isCurrentCorrect =
    isAnswered && activeTask ? selectedOption === activeTask.ans : false;
  const isLearnedCurrent = activeTemplate
    ? learnedTemplateIds.has(activeTemplate.id)
    : false;
  const currentStat = activeTemplate
    ? progress.templateStats[activeTemplate.id]
    : undefined;
  const currentAccuracy = getTemplateAccuracy(currentStat);

  const isTestCompleted = selectedTestMeta
    ? completedTestIds.has(selectedTestMeta.id)
    : false;

  return (
    <div className="space-y-4">
      {/* Mode Switcher Bar (matches Mathematics TrainerView) */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap" role="tablist" aria-label="Режими тренажера">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'smart_gaps'}
              onClick={() => handleModeChange('smart_gaps')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer sm:text-sm whitespace-nowrap ${
                mode === 'smart_gaps'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Під твої прогалини
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'variant'}
              onClick={() => handleModeChange('variant')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer sm:text-sm whitespace-nowrap ${
                mode === 'variant'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Варіант НМТ (45)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'diagrams'}
              onClick={() => handleModeChange('diagrams')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer sm:text-sm whitespace-nowrap ${
                mode === 'diagrams'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              З малюнками ({totalDiagramTasksCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'low_accuracy'}
              onClick={() => handleModeChange('low_accuracy')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer sm:text-sm whitespace-nowrap ${
                mode === 'low_accuracy'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Слабкі теми
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'official_all'}
              onClick={() => handleModeChange('official_all')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer sm:text-sm whitespace-nowrap ${
                mode === 'official_all'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Усі офіційні ({ALL_ARCHIVE_TASKS.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'all'}
              onClick={() => handleModeChange('all')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer sm:text-sm whitespace-nowrap ${
                mode === 'all'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Тренувальні схеми ({tasks.length})
            </button>
            {mode === 'template' && targetTemplateId && (
              <button
                type="button"
                onClick={() => handleModeChange('smart_gaps')}
                className="inline-flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 whitespace-nowrap cursor-pointer sm:text-sm"
              >
                Шаблон {targetTemplateId} ×
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-medium tabular-nums">
              <Flame className="mr-1 inline h-3.5 w-3.5 text-amber-600" />
              {progress.score} б. · {progress.streak} поспіль
            </span>
            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 font-semibold text-emerald-800 tabular-nums">
              {progress.totalAnswered > 0 ? `${summary.overallAccuracy}%` : '—'} ({progress.totalCorrect}/{progress.totalAnswered})
            </span>
            <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-1 font-semibold text-blue-800 tabular-nums">
              {summary.practicedTemplatesCount}/{templates.length} шабл.
            </span>
            <span className="hidden xl:inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600">
              {storageLabel ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                  <span>{storageLabel}</span>
                </>
              ) : telegramCloudActive ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                  <span>Telegram Cloud</span>
                </>
              ) : (
                <>
                  <HardDrive className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  <span>Локально</span>
                </>
              )}
            </span>
            <button
              type="button"
              title={`Рекорд серії: ${progress.bestStreak} · Слабких: ${summary.weakTemplatesCount} · Нових: ${summary.unfamiliarTemplatesCount}`}
              onClick={() => {
                onResetTrainer();
                updateOfficialAnswers({});
                setCompletedVariantReview({});
                setSelectedOption(null);
                setLastAwarded(0);
                setActiveTaskId(null);
                setActiveOfficialId(null);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Скинути
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {!isOfficialMode && (
            <select
              aria-label="Фільтр за розділом фізики"
              value={section}
              onChange={(e) => {
                setSection(e.target.value as 'all' | SectionId);
                setSelectedOption(null);
                setActiveTaskId(null);
              }}
              className="w-full md:w-auto rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 sm:text-sm"
            >
              <option value="all">Усі розділи фізики</option>
              {SECTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortLabel}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Sub-filters for Official Variants, Official Images, and All 1,447 Official Tasks */}
        {mode === 'diagrams' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setDiagramSubMode('official_dual');
                setActiveOfficialId(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                diagramSubMode === 'official_dual'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Офіційні подвійні ({ARCHIVE_WITH_DUAL_IMAGES.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setDiagramSubMode('official_all');
                setActiveOfficialId(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                diagramSubMode === 'official_all'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Усі офіційні ({ARCHIVE_WITH_IMAGES.length})
            </button>
          </div>
        )}

        {isOfficialMode && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
            {mode === 'variant' ? (
              <select
                aria-label="Обрати варіант тесту"
                value={selectedTestMeta?.id ?? ''}
                onChange={(e) => {
                  const prevTestId = selectedTestId;
                  setSelectedTestId(e.target.value);
                  setActiveOfficialId(null);
                  setLastAwarded(0);
                  setCompletedVariantReview((prev) => {
                    if (!prev[prevTestId]) return prev;
                    const next = { ...prev };
                    delete next[prevTestId];
                    return next;
                  });
                }}
                className="flex-1 min-w-[240px] min-h-[40px] px-3 py-2 text-[13px] font-medium border border-[#E2E6EC] rounded-lg bg-white text-slate-800"
              >
                <optgroup label="НМТ (2023–2026)">
                  {nmtTests.map((t) => {
                    const list = ARCHIVE_BY_TEST.get(t.id) ?? [];
                    const ansCount = list.filter((q) => Boolean(officialAnswers[q.id])).length;
                    return (
                      <option key={t.id} value={t.id}>
                        {t.shortTitle} · {list.length} завд.
                        {ansCount > 0 ? ` (${ansCount} відп.)` : ''}
                        {completedTestIds.has(t.id) ? ' ✓' : ''}
                      </option>
                    );
                  })}
                </optgroup>
                <optgroup label="ЗНО (2007–2021)">
                  {znoTests.map((t) => {
                    const list = ARCHIVE_BY_TEST.get(t.id) ?? [];
                    const ansCount = list.filter((q) => Boolean(officialAnswers[q.id])).length;
                    return (
                      <option key={t.id} value={t.id}>
                        {t.shortTitle} · {list.length} завд.
                        {ansCount > 0 ? ` (${ansCount} відп.)` : ''}
                        {completedTestIds.has(t.id) ? ' ✓' : ''}
                      </option>
                    );
                  })}
                </optgroup>
              </select>
            ) : (
              <>
                <select
                  aria-label="Фільтр за роком"
                  value={officialYear}
                  onChange={(e) => {
                    setOfficialYear(e.target.value);
                    setActiveOfficialId(null);
                  }}
                  className="min-h-[40px] px-3 py-2 text-[13px] font-medium border border-[#E2E6EC] rounded-lg bg-white text-slate-700"
                >
                  <option value="all">Усі роки (2007–2026)</option>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y} рік
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Фільтр за розділом фізики"
                  value={section}
                  onChange={(e) => {
                    setSection(e.target.value as 'all' | SectionId);
                    setActiveOfficialId(null);
                  }}
                  className="min-h-[40px] px-3 py-2 text-[13px] font-medium border border-[#E2E6EC] rounded-lg bg-white text-slate-700"
                >
                  <option value="all">Усі розділи</option>
                  {SECTIONS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.shortLabel}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Тип завдання"
                  value={officialKind}
                  onChange={(e) => {
                    setOfficialKind(e.target.value as 'all' | ArchiveTaskKind);
                    setActiveOfficialId(null);
                  }}
                  className="min-h-[40px] px-3 py-2 text-[13px] font-medium border border-[#E2E6EC] rounded-lg bg-white text-slate-700"
                >
                  <option value="all">Усі типи</option>
                  <option value="choice">Вибір (А–Г/Д)</option>
                  <option value="match">Відповідність</option>
                  <option value="numeric">Число</option>
                  <option value="multi_numeric">2 числа</option>
                </select>
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={officialSearch}
                    onChange={(e) => {
                      setOfficialSearch(e.target.value);
                      setActiveOfficialId(null);
                    }}
                    placeholder="Пошук в умові, розборі або ID шаблону…"
                    className="w-full min-h-[40px] pl-9 pr-3 py-2 text-[13px] border border-[#E2E6EC] rounded-lg bg-white text-slate-800"
                  />
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Real Official Variant Progress & Numbered Question Stepper */}
      {mode === 'variant' && selectedTestMeta && variantStats && (
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base sm:text-[17px] font-bold text-slate-900">
                  {selectedTestMeta.title}
                </h2>
                {isTestCompleted && (
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <CheckCircle2 className="w-3 h-3" />
                    У Трекері ✓
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Реальні завдання: {variantStats.total} · Із малюнком умови:{' '}
                {variantStats.withImg} · Із розбором: {variantStats.withExpImg} ·
                Виконано:{' '}
                <strong className="text-slate-900">
                  {variantStats.answered}/{variantStats.total}
                </strong>{' '}
                (вірно:{' '}
                <strong className="text-emerald-700">
                  {variantStats.correct}
                </strong>
                {variantStats.answered > 0 && ` · ${variantStats.accuracyPct}%`})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isTestCompleted && (
                <button
                  type="button"
                  onClick={() => onMarkTestCompleted(selectedTestMeta.id)}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  Позначити пройденим у Трекері
                </button>
              )}
              {variantStats.answered > 0 && (
                <button
                  type="button"
                  onClick={handleRestartVariant}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E6EC] text-xs font-semibold text-slate-600 hover:text-red-700 hover:border-red-200 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Пройти тест заново
                </button>
              )}
            </div>
          </div>

          {isVariantFinished && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
              <span>
                Тест пройдено до кінця! Проміжний прогрес очищено — при повторному відкритті тест почнеться з 1-го завдання.
              </span>
              <button
                type="button"
                onClick={handleRestartVariant}
                className="shrink-0 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
              >
                Пройти тест заново
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {officialList.map((q) => {
              const saved = getSavedOfficialAnswer(q.id);
              const isCurrent = activeOfficialTask?.id === q.id;
              const hasImg = Boolean(q.imgs && q.imgs.length > 0);
              let cls =
                'bg-white border-[#E2E6EC] text-slate-700 hover:border-[#1D4ED8]';
              if (saved) {
                cls = saved.correct
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                  : 'bg-red-50 border-red-400 text-red-800';
              }
              if (isCurrent) {
                cls += ' ring-2 ring-[#1D4ED8] ring-offset-1 font-bold';
              }
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setActiveOfficialId(q.id)}
                  title={`№${q.qNum}${hasImg ? ' · є малюнок' : ''}${q.tplId ? ` · ${q.tplId}` : ''}`}
                  className={`relative min-w-[38px] min-h-[38px] px-2 rounded-lg border font-mono-tabular text-xs transition-all ${cls}`}
                >
                  {q.qNum}
                  {hasImg && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8] absolute top-1 right-1" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="text-[11px] text-slate-400">
            Синя крапка у кутку номера позначає завдання з офіційним малюнком чи графіком.
          </div>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Problem Stage */}
        {isOfficialMode ? (
          <div className="lg:col-span-8">
            {mode === 'variant' && !effectiveOfficialHydrated ? (
              <div className="bg-white border border-[#E2E6EC] rounded-xl p-10 text-center text-sm text-slate-500">
                Завантаження прогресу тесту…
              </div>
            ) : activeOfficialTask ? (
              <OfficialTaskCard
                task={activeOfficialTask}
                indexLabel={`${activeOfficialIdx + 1} / ${officialList.length}`}
                testMeta={activeOfficialTestMeta}
                template={activeOfficialTemplate}
                curatedTask={
                  curatedByTestQnum.get(
                    `${activeOfficialTask.testId}:${activeOfficialTask.qNum}`,
                  ) ?? null
                }
                saved={getSavedOfficialAnswer(activeOfficialTask.id)}
                isLearned={
                  activeOfficialTemplate
                    ? learnedTemplateIds.has(activeOfficialTemplate.id)
                    : false
                }
                diagramsBasePath={diagramsBasePath}
                onSubmitAnswer={handleSubmitOfficialAnswer}
                onResetAnswer={handleResetOfficialAnswer}
                onToggleLearned={onToggleLearned}
                onOpenHint={(tplId) => setHintTemplateId(tplId)}
                onPrev={() => handleNavOfficial(-1)}
                onNext={() => handleNavOfficial(1)}
                devMode={devMode}
              />
            ) : (
              <div className="bg-white border border-[#E2E6EC] rounded-xl p-10 text-center">
                <Award className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
                <div className="font-display font-bold text-slate-900">
                  За цим фільтром завдань не знайдено
                </div>
                <p className="text-sm text-slate-500 mt-1">
                  Змініть рік, розділ, тип або пошуковий запит.
                </p>
              </div>
            )}
          </div>
        ) : (
        <div className="lg:col-span-8 bg-white border border-[#E2E6EC] rounded-xl p-4 sm:p-6">
          {activeTask && activeTemplate ? (
            <>
              {/* Kicker metadata row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  <span className="font-mono-tabular font-bold text-[#1D4ED8]">
                    {activeTemplate.id}
                  </span>
                  <span>·</span>
                  <span>{SECTION_MAP[activeTemplate.section].shortLabel}</span>
                  <span>·</span>
                  <span className="tabular-nums">
                    {currentAccuracy !== null
                      ? `Точність: ${currentAccuracy}% (${currentStat?.correct}/${currentStat?.attempts})`
                      : 'Перша спроба'}
                  </span>
                  {isLearnedCurrent && (
                    <>
                      <span>·</span>
                      <span className="text-emerald-700 font-semibold">
                        Вивчено
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs text-slate-500">
                  {devMode?.enabled && (
                    <>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                        ID: {activeTask.id}
                      </span>
                      {devMode.highlightAnswers && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-900">
                          DEV: {OPTION_LETTERS[activeTask.ans]}
                        </span>
                      )}
                      {devMode.onReportBug && (
                        <button
                          type="button"
                          onClick={() => devMode.onReportBug?.(activeTask.id, activeTemplate.id)}
                          className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 font-sans text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                        >
                          <Bug className="h-3 w-3" />
                          Позначити баг у задачі
                        </button>
                      )}
                    </>
                  )}
                  <span>
                    Задача #{activeTask.id} ·{' '}
                    {isAnswered && lockedQueuePos !== null
                      ? lockedQueuePos
                      : currentIdx + 1}
                    /{queue.length}
                  </span>
                </div>
              </div>

              {/* Decoration / Template Title Context */}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-700">
                  {activeTemplate.title}
                </span>
              </div>

              {/* Question Text with safe LaTeX rendering */}
              <h2 className="mt-2.5 font-display text-[16.5px] sm:text-[18px] font-bold text-slate-900 leading-snug">
                <MathText text={activeTask.q} />
              </h2>

              {/* Clean Diagram (official exam image when linked) */}
              {curatedRawImg && (
                <figure className="mt-3 rounded-xl border border-[#E2E6EC] bg-white p-2 overflow-hidden">
                  <img
                    src={resolveDiagramUrl(curatedRawImg, diagramsBasePath)}
                    alt={`Рисунок до умови задачі ${activeTask.id}`}
                    className="max-h-[215px] sm:max-h-[245px] w-auto max-w-full mx-auto block object-contain"
                    loading="eager"
                  />
                  <figcaption className="mt-1.5 text-[11.5px] text-slate-400 text-center">
                    Чистий рисунок умови (як у зошиті НМТ, без підказок)
                  </figcaption>
                </figure>
              )}

              {/* Answer Options */}
              <div className="mt-5 space-y-2.5">
                {activeTask.opts.map((optText, idx) => {
                  const isChosen = selectedOption === idx;
                  const isRightOpt = activeTask.ans === idx;

                  let buttonClass =
                    'border-[#E2E6EC] bg-white hover:border-[#1D4ED8] hover:bg-blue-50/30 text-slate-900';
                  let letterClass =
                    'bg-slate-100 text-slate-700 border-slate-200';
                  if (!isAnswered && devMode?.enabled && devMode.highlightAnswers && isRightOpt) {
                    buttonClass = 'border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-400/60 text-emerald-950';
                  }

                  if (isAnswered) {
                    if (isRightOpt) {
                      buttonClass =
                        'border-emerald-500 bg-emerald-50/70 text-emerald-950';
                      letterClass =
                        'bg-emerald-600 text-white border-emerald-600';
                    } else if (isChosen && !isRightOpt) {
                      buttonClass =
                        'border-red-400 bg-red-50/70 text-red-950';
                      letterClass = 'bg-red-600 text-white border-red-600';
                    } else {
                      buttonClass =
                        'border-slate-200 bg-slate-50/50 text-slate-500';
                      letterClass =
                        'bg-slate-100 text-slate-400 border-slate-200';
                    }
                  }

                  return (
                    <button
                      key={`${activeTask.id}-${idx}`}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleSelectOption(idx)}
                      className={`w-full min-h-[48px] px-3.5 sm:px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${buttonClass}`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg border text-xs font-bold flex items-center justify-center shrink-0 ${letterClass}`}
                        >
                          {OPTION_LETTERS[idx]}
                        </span>
                        <span className="text-[14.5px] font-medium leading-snug min-w-0 break-words">
                          <MathText text={optText} />
                        </span>
                      </span>

                      {isAnswered && isRightOpt && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                          <span className="hidden sm:inline">Вірно</span>
                        </span>
                      )}
                      {isAnswered && isChosen && !isRightOpt && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700 shrink-0">
                          <XCircle className="w-4 h-4" />
                          <span className="hidden sm:inline">Помилка</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Instant Verification Feedback & 3-Step Structured Explanation */}
              {isAnswered && parsedExp && (
                <div className="mt-5 pt-5 border-t border-slate-200 space-y-4">
                  <div
                    className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
                      isCurrentCorrect
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-900'
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-2 text-sm font-bold min-w-0">
                      {isCurrentCorrect ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
                          <span>
                            Правильна відповідь!
                            {lastAwarded > 0 ? ` (+${lastAwarded} балів)` : ''}
                          </span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5 sm:mt-0" />
                          <span className="min-w-0 break-words">
                            Невірно. Правильно:{' '}
                            {OPTION_LETTERS[activeTask.ans]} (
                            <MathText text={activeTask.opts[activeTask.ans]} />)
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleLearned(activeTemplate.id)}
                      className={`min-h-[38px] text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors whitespace-nowrap ${
                        isLearnedCurrent
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-white border-slate-300 text-slate-800 hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                      }`}
                    >
                      {isLearnedCurrent
                        ? 'Вивчено ✓'
                        : 'Позначити вивченим'}
                    </button>
                  </div>

                  {/* Structured 3-Part Explanation + Annotated Diagram + Abstract Process Intuition */}
                  <div className="rounded-xl border border-[#E2E6EC] bg-slate-50/70 p-4 space-y-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Розбір за методикою НМТ
                    </div>

                    {curatedRawImg && curatedExpImg && (
                      <div className="rounded-xl border border-[#E2E6EC] bg-white p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            <Layers className="w-3.5 h-3.5 text-[#1D4ED8]" />
                            <span>
                              {showAnnotatedDiagram
                                ? 'Рисунок із домальовками та розбором'
                                : 'Чистий рисунок умови'}
                            </span>
                          </div>
                          <div className="inline-flex rounded-lg border border-[#E2E6EC] p-0.5 bg-slate-50 text-xs font-semibold">
                            <button
                              type="button"
                              onClick={() => setShowAnnotatedDiagram(false)}
                              className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                                !showAnnotatedDiagram
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              <Eye className="w-3 h-3" />
                              Чистий
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowAnnotatedDiagram(true)}
                              className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                                showAnnotatedDiagram
                                  ? 'bg-[#1D4ED8] text-white'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              <Layers className="w-3 h-3" />
                              З домальовками
                            </button>
                          </div>
                        </div>
                        <img
                          src={resolveDiagramUrl(
                            showAnnotatedDiagram
                              ? curatedExpImg
                              : curatedRawImg,
                            diagramsBasePath,
                          )}
                          alt={
                            showAnnotatedDiagram
                              ? `Рисунок із домальовками до задачі ${activeTask.id}`
                              : `Чистий рисунок до задачі ${activeTask.id}`
                          }
                          className="max-h-[280px] w-auto max-w-full mx-auto block rounded-lg object-contain"
                        />
                      </div>
                    )}

                    {PROCESS_NOTES[activeTemplate.id] && (
                      <div className="rounded-lg bg-blue-50/70 border border-blue-200/80 px-3.5 py-2.5">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                          <BookOpen className="w-3.5 h-3.5" />
                          Як це працює (суть процесу)
                        </div>
                        <p className="mt-1 text-[13.5px] text-slate-800 leading-relaxed">
                          <MathText text={PROCESS_NOTES[activeTemplate.id]} />
                        </p>
                      </div>
                    )}

                    {parsedExp.isStructured ? (
                      <div className="space-y-2.5 text-[13.5px]">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            1. Дано / Суть шаблону
                          </div>
                          <div className="mt-0.5 text-slate-800 leading-relaxed">
                            <MathText text={parsedExp.given} />
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-200/80">
                          <div className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                            {activeTemplate.mathTrick && (
                              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                            )}
                            2. Алгебраїчний місток / Трюк
                          </div>
                          <div className="mt-1">
                            <AlgebraicBridgeList text={parsedExp.trick} surface="card" />
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-200/80">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                            3. Кінцевий розрахунок
                          </div>
                          <div className="mt-0.5 text-[13.5px] text-slate-900 bg-white border border-[#E2E6EC] rounded-lg px-3 py-2.5 leading-relaxed overflow-x-auto">
                            <MathText text={parsedExp.calculation} />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[13.5px] text-slate-800 leading-relaxed">
                        <MathText text={activeTask.exp} />
                      </div>
                    )}
                  </div>

                  {/* Next & Template Card Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setHintTemplateId(activeTemplate.id)}
                      className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#E2E6EC] text-[13px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      Картка {activeTemplate.id}
                    </button>

                    <button
                      type="button"
                      onClick={handleNextTask}
                      className="min-h-[44px] inline-flex items-center gap-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors whitespace-nowrap ml-auto"
                    >
                      <span>Наступна задача</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {!isAnswered && (
                <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                  <button
                    type="button"
                    onClick={() => setHintTemplateId(activeTemplate.id)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-[#1D4ED8]"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Підказка: теорія шаблону {activeTemplate.id}
                  </button>
                  <button
                    type="button"
                    onClick={handleNextTask}
                    className="min-h-[36px] font-semibold text-slate-600 hover:text-slate-900"
                  >
                    Пропустити →
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center">
              <Award className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
              <div className="font-display font-bold text-slate-900">
                Задачі за цим фільтром відсутні
              </div>
              <p className="text-sm text-slate-500 mt-1">
                Змініть режим або оберіть інший тест, щоб продовжити тренування.
              </p>
            </div>
          )}
        </div>
        )}

        {/* Right Analytics & Weak-Template Sidebar */}
        <div className="lg:col-span-4 space-y-5">
          {isOfficialMode ? (
            <div className="bg-white border border-[#E2E6EC] rounded-xl p-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
                <ClipboardCheck className="w-4 h-4" />
                {mode === 'variant' ? 'Паспорт варіанта' : 'Офіційна база НМТ/ЗНО'}
              </div>
              <div className="mt-2.5 text-[13px] text-slate-600 leading-relaxed">
                {mode === 'variant'
                  ? `Усі ${officialList.length} реальних завдань тесту з офіційними рисунками умови та схемами розбору (2007–2026).`
                  : `Показано ${officialList.length} офіційних завдань (${ARCHIVE_WITH_IMAGES.length} із малюнком умови, ${ARCHIVE_WITH_DUAL_IMAGES.length} із подвійними схемами).`}
              </div>
              {activeOfficialTemplate?.mathTrick && (
                <div className="mt-3 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950">
                  <div className="font-bold text-amber-800 uppercase tracking-wider text-[10.5px]">
                    Фокус шаблону {activeOfficialTemplate.id}
                  </div>
                  <div className="mt-1">
                    <MathText text={activeOfficialTemplate.mathTrick.summary} />
                  </div>
                </div>
              )}
            </div>
          ) : (
            currentItem && (
              <div className="bg-white border border-[#E2E6EC] rounded-xl p-5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
                  <Target className="w-4 h-4" />
                  Чому обрано цей шаблон
                </div>
                <div className="mt-2.5 text-[13px] text-slate-600 leading-relaxed">
                  Алгоритм ранжує задачі так, щоб першими траплялися невивчені
                  шаблони, «білі плями» за тестами та теми з низькою точністю.
                </div>
                {currentItem.reasons.length > 0 ? (
                  <ul className="mt-3 space-y-1.5 text-[13px] text-slate-800">
                    {currentItem.reasons.map((r, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8] shrink-0" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-3 text-xs font-medium text-emerald-700">
                    Режим повторення закріпленого матеріалу.
                  </div>
                )}
              </div>
            )
          )}

          <div className="bg-white border border-[#E2E6EC] rounded-xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Слабкі місця ({summary.weakTemplatesCount})
              </div>
              <span className="text-xs text-slate-400">Точність &lt; 75%</span>
            </div>

            {summary.weakTemplates.length > 0 ? (
              <div className="mt-3 divide-y divide-slate-100">
                {summary.weakTemplates.slice(0, 6).map((item) => (
                  <button
                    key={item.template.id}
                    type="button"
                    onClick={() =>
                      handleDrillSpecificTemplate(item.template.id)
                    }
                    className="w-full py-2.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="font-mono-tabular text-xs font-bold text-slate-800">
                        {item.template.id}
                      </div>
                      <div className="text-xs text-slate-600 truncate">
                        {item.template.title}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-tabular text-xs font-bold text-red-700">
                        {item.accuracy}%
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {item.correct}/{item.attempts}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-slate-500 leading-relaxed">
                {progress.totalAnswered === 0
                  ? 'Почніть розв’язувати задачі — тут з’являться шаблони, де трапляються помилки.'
                  : 'Критичних провалів не виявлено: точність по всіх опрацьованих шаблонах ≥ 75%.'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Inline Template Theory Hint Modal (stays on Trainer tab!) */}
      {hintTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/45 backdrop-blur-[1px]"
          onClick={() => setHintTemplateId(null)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hint-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-white border border-[#E2E6EC] rounded-2xl shadow-xl"
          >
            <div className="sticky top-0 z-10 bg-white border-b border-[#E2E6EC] px-5 py-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono-tabular font-bold text-[#1D4ED8]">
                    {hintTemplate.id}
                  </span>
                  <span>·</span>
                  <span>{SECTION_MAP[hintTemplate.section].shortLabel}</span>
                  {hintTemplate.mathTrick && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                        <Sparkles className="w-3 h-3 text-amber-600" />
                        Алгебраїчний місток
                      </span>
                    </>
                  )}
                </div>
                <h3
                  id="hint-modal-title"
                  className="mt-1 font-display text-base sm:text-lg font-bold text-slate-900 leading-snug"
                >
                  {hintTemplate.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setHintTemplateId(null)}
                aria-label="Закрити підказку"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {PROCESS_NOTES[hintTemplate.id] && (
                <div className="rounded-xl bg-blue-50/75 border border-blue-200/80 px-4 py-3">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                    <BookOpen className="w-3.5 h-3.5" />
                    Суть фізичного процесу
                  </div>
                  <p className="mt-1 text-[13.5px] text-slate-800 leading-relaxed">
                    <MathText text={PROCESS_NOTES[hintTemplate.id]} />
                  </p>
                </div>
              )}

              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Формули з довідника НМТ
                </div>
                <div className="flex flex-wrap gap-2">
                  {hintTemplate.refFormulas.map((formula, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center px-3 py-1.5 rounded-lg bg-slate-50 border border-[#E2E6EC] text-[14px] text-slate-900"
                    >
                      <MathText text={formula} />
                    </span>
                  ))}
                </div>
              </div>

              {hintTemplate.mathTrick && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    Алгебраїчний місток (поза готовим довідником)
                  </div>
                  <div className="text-[13.5px] font-semibold text-amber-950">
                    <MathText text={hintTemplate.mathTrick.summary} />
                  </div>
                  <AlgebraicBridgeList text={hintTemplate.mathTrick.derivation} surface="inner" />
                </div>
              )}

              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Покроковий алгоритм розв’язання
                </div>
                <ol className="space-y-1.5 text-[13.5px] text-slate-800 list-decimal pl-5 leading-relaxed">
                  {hintTemplate.steps.map((step, i) => (
                    <li key={i}>
                      <MathText text={step} />
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="sticky bottom-0 bg-slate-50 border-t border-[#E2E6EC] px-5 py-3 flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const id = hintTemplate.id;
                  setHintTemplateId(null);
                  onOpenTemplate(id);
                }}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                Відкрити в базі шаблонів →
              </button>
              <button
                type="button"
                onClick={() => setHintTemplateId(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
              >
                Закрити (Esc)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
