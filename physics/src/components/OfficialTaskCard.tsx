import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Layers,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { SECTION_MAP } from '../lib/database';
import { resolveDiagramUrl } from '../lib/embed';
import { isNumericMatch } from '../lib/archiveLoader';
import { distillOfficialExplanation } from '../lib/distillExplanation';
import { PROCESS_NOTES } from '../data/processNotes';
import type {
  ArchiveTask,
  ExamTest,
  OfficialSavedAnswer,
  PhysicsTemplate,
  TrainerTask,
} from '../types/physics';
import { AlgebraicBridgeList } from './AlgebraicBridgeList';
import { MathText } from './MathText';

const OPTION_LETTERS_UK = ['А', 'Б', 'В', 'Г', 'Д'] as const;

export type { OfficialSavedAnswer } from '../types/physics';

interface OfficialTaskCardProps {
  task: ArchiveTask;
  indexLabel: string;
  testMeta: ExamTest | null;
  template: PhysicsTemplate | null;
  curatedTask?: TrainerTask | null;
  saved: OfficialSavedAnswer | undefined;
  isLearned: boolean;
  diagramsBasePath: string;
  onSubmitAnswer: (answer: OfficialSavedAnswer) => void;
  onResetAnswer: () => void;
  onToggleLearned: (templateId: string) => void;
  onOpenHint: (templateId: string) => void;
  onPrev: () => void;
  onNext: () => void;
  devMode?: {
    enabled: boolean;
    highlightAnswers: boolean;
    onReportBug?: (taskId: string, label?: string) => void;
  };
}

export function OfficialTaskCard({
  task,
  indexLabel,
  testMeta,
  template,
  curatedTask = null,
  saved,
  isLearned,
  diagramsBasePath,
  onSubmitAnswer,
  onResetAnswer,
  onToggleLearned,
  onOpenHint,
  onPrev,
  onNext,
  devMode,
}: OfficialTaskCardProps) {
  const [draftMatch, setDraftMatch] = useState<Record<string, string>>({});
  const [draftNum, setDraftNum] = useState('');
  const [draftMulti, setDraftMulti] = useState<string[]>(['', '']);
  const [showAnnotated, setShowAnnotated] = useState(true);
  const [showRawOfficial, setShowRawOfficial] = useState(false);

  useEffect(() => {
    setDraftMatch({});
    setDraftNum('');
    setDraftMulti(task.multiAns ? task.multiAns.map(() => '') : ['', '']);
    setShowAnnotated(true);
    setShowRawOfficial(false);
  }, [task.id, task.multiAns]);

  const structuredExp = distillOfficialExplanation(task, template, curatedTask);

  const hasRawImgs = Boolean(task.imgs && task.imgs.length > 0);
  const hasExpImgs = Boolean(task.imgExps && task.imgExps.length > 0);
  const isAnswered = Boolean(saved) || task.kind === 'info';
  const sectionMeta = SECTION_MAP[template?.section ?? task.sec];

  const handleChooseOption = (idx: number) => {
    if (saved) return;
    const correct = task.ans === idx;
    onSubmitAnswer({ kind: 'choice', choice: idx, correct });
  };

  const handleCheckMatch = () => {
    if (saved || !task.matchRows || !task.matchAns) return;
    let allOk = true;
    for (const row of task.matchRows) {
      if ((draftMatch[row.k] ?? '') !== (task.matchAns[row.k] ?? '')) {
        allOk = false;
      }
    }
    onSubmitAnswer({ kind: 'match', match: { ...draftMatch }, correct: allOk });
  };

  const handleCheckNumeric = () => {
    if (saved || !task.numAns) return;
    const correct = isNumericMatch(draftNum, task.numAns);
    onSubmitAnswer({ kind: 'numeric', num: draftNum.trim(), correct });
  };

  const handleCheckMulti = () => {
    if (saved || !task.multiAns) return;
    const correct = task.multiAns.every((exp, i) =>
      isNumericMatch(draftMulti[i] ?? '', exp),
    );
    onSubmitAnswer({
      kind: 'multi_numeric',
      multi: draftMulti.map((v) => v.trim()),
      correct,
    });
  };

  const handleReveal = () => {
    onSubmitAnswer({ kind: task.kind, correct: false });
  };

  return (
    <div className="bg-white border border-[#E2E6EC] rounded-xl p-4 sm:p-6 space-y-4">
      {/* Header Metadata */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-mono-tabular font-bold text-slate-900">
            {testMeta?.shortTitle ?? task.testId} · №{task.qNum}
          </span>
          <span>·</span>
          <span>{sectionMeta.shortLabel}</span>
          {template && (
            <>
              <span>·</span>
              <span className="font-mono-tabular font-bold text-[#1D4ED8]">
                {template.id}
              </span>
            </>
          )}
          {hasRawImgs && (
            <>
              <span>·</span>
              <span className="text-[#1D4ED8] font-semibold">Малюнок</span>
            </>
          )}
          {hasExpImgs && (
            <>
              <span>·</span>
              <span className="text-emerald-700 font-semibold">
                Схема розбору
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs text-slate-500">
          {devMode?.enabled && (
            <>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                ID: {task.id}
              </span>
              {devMode.highlightAnswers && (
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-900">
                  DEV:{' '}
                  {typeof task.ans === 'number'
                    ? OPTION_LETTERS_UK[task.ans]
                    : task.numAns ?? task.multiAns?.join('; ') ?? (task.matchAns ? JSON.stringify(task.matchAns) : '—')}
                </span>
              )}
              {devMode.onReportBug && (
                <button
                  type="button"
                  onClick={() => devMode.onReportBug?.(task.id, `${testMeta?.shortTitle ?? task.testId} №${task.qNum}`)}
                  className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 font-sans text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  <Bug className="h-3 w-3" />
                  Позначити баг у задачі
                </button>
              )}
            </>
          )}
          <span>{indexLabel}</span>
        </div>
      </div>

      {template && (
        <div className="text-xs font-semibold text-slate-600">
          {template.title}
        </div>
      )}

      {/* Question Text */}
      <div className="text-[15.5px] sm:text-[17px] font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
        <MathText text={task.q} />
      </div>

      {/* Clean Official Question Image(s) */}
      {hasRawImgs && (
        <div className="space-y-2.5">
          {task.imgs!.map((imgPath, i) => (
            <figure
              key={imgPath}
              className="rounded-xl border border-[#E2E6EC] bg-white p-2.5 sm:p-3 overflow-hidden"
            >
              <img
                src={resolveDiagramUrl(imgPath, diagramsBasePath)}
                alt={`Рисунок ${i + 1} до завдання ${task.id}`}
                className="max-h-[225px] sm:max-h-[255px] w-auto max-w-full mx-auto block object-contain"
                loading="eager"
              />
              <figcaption className="mt-1.5 text-[11px] text-slate-400 text-center">
                Офіційний рисунок умови ({testMeta?.shortTitle ?? task.year}, №
                {task.qNum})
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {/* CHOICE (tip = 1, including image options) */}
      {task.kind === 'choice' && task.opts && (
        <div
          className={`pt-1 ${
            task.optImgs?.some(Boolean)
              ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
              : 'space-y-2.5'
          }`}
        >
          {task.opts.map((optText, idx) => {
            const optImg = task.optImgs?.[idx] ?? null;
            const isChosen = saved?.choice === idx;
            const isRight = task.ans === idx;
            let cls =
              'border-[#E2E6EC] bg-white hover:border-[#1D4ED8] hover:bg-blue-50/30 text-slate-900';
            let letCls = 'bg-slate-100 text-slate-700 border-slate-200';
            if (!saved && devMode?.enabled && devMode.highlightAnswers && isRight) {
              cls = 'border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-400/60 text-emerald-950';
            }
            if (saved) {
              if (isRight) {
                cls = 'border-emerald-500 bg-emerald-50/70 text-emerald-950';
                letCls = 'bg-emerald-600 text-white border-emerald-600';
              } else if (isChosen && !isRight) {
                cls = 'border-red-400 bg-red-50/70 text-red-950';
                letCls = 'bg-red-600 text-white border-red-600';
              } else {
                cls = 'border-slate-200 bg-slate-50/50 text-slate-500';
                letCls = 'bg-slate-100 text-slate-400 border-slate-200';
              }
            }
            return (
              <button
                key={`${task.id}-${idx}`}
                type="button"
                disabled={Boolean(saved)}
                onClick={() => handleChooseOption(idx)}
                className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${cls}`}
              >
                <span className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className={`w-7 h-7 rounded-lg border text-xs font-bold flex items-center justify-center shrink-0 ${letCls}`}
                  >
                    {OPTION_LETTERS_UK[idx] ?? idx + 1}
                  </span>
                  <span className="min-w-0 flex-1 space-y-1.5">
                    {optText && (
                      <span className="block text-[14.5px] font-medium leading-snug break-words">
                        <MathText text={optText} />
                      </span>
                    )}
                    {optImg && (
                      <img
                        src={resolveDiagramUrl(optImg, diagramsBasePath)}
                        alt={`Варіант ${OPTION_LETTERS_UK[idx] ?? idx + 1}`}
                        className="max-h-[140px] w-auto max-w-full rounded border border-slate-100 bg-white p-1 block"
                      />
                    )}
                  </span>
                </span>

                {saved && isRight && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                )}
                {saved && isChosen && !isRight && (
                  <XCircle className="w-4 h-4 text-red-700 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* MATCH (tip = 4, 13, including image columns) */}
      {task.kind === 'match' && task.matchRows && task.matchCols && (
        <div className="space-y-4 pt-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Запитання
              </div>
              {task.matchRows.map((row) => (
                <div
                  key={row.k}
                  className="rounded-lg border border-[#E2E6EC] bg-slate-50/70 px-3 py-2 flex items-start gap-2.5 text-[13.5px]"
                >
                  <span className="w-6 h-6 rounded bg-white border border-slate-200 text-xs font-bold text-slate-800 flex items-center justify-center shrink-0">
                    {row.k}
                  </span>
                  <div className="min-w-0 space-y-1.5">
                    {row.t && <MathText text={row.t} />}
                    {row.img && (
                      <img
                        src={resolveDiagramUrl(row.img, diagramsBasePath)}
                        alt={`Запитання ${row.k}`}
                        className="max-h-[110px] w-auto max-w-full bg-white rounded border border-slate-100 p-1"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Варіанти
              </div>
              {task.matchCols.map((col, idx) => (
                <div
                  key={col.k}
                  className="rounded-lg border border-[#E2E6EC] bg-white px-3 py-2 flex items-start gap-2.5 text-[13.5px]"
                >
                  <span className="w-6 h-6 rounded bg-slate-100 border border-slate-200 text-xs font-bold text-slate-800 flex items-center justify-center shrink-0">
                    {OPTION_LETTERS_UK[idx] ?? col.k.toUpperCase()}
                  </span>
                  <div className="min-w-0 space-y-1.5">
                    {col.t && <MathText text={col.t} />}
                    {col.img && (
                      <img
                        src={resolveDiagramUrl(col.img, diagramsBasePath)}
                        alt={`Варіант ${OPTION_LETTERS_UK[idx] ?? col.k}`}
                        className="max-h-[110px] w-auto max-w-full bg-white rounded border border-slate-100 p-1"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full max-w-md border-collapse text-xs">
              <thead>
                <tr>
                  <th className="p-1.5 text-left text-slate-500 font-semibold">
                    Рядок
                  </th>
                  {task.matchCols.map((col, idx) => (
                    <th
                      key={col.k}
                      className="p-1.5 text-center font-bold text-slate-700"
                    >
                      {OPTION_LETTERS_UK[idx] ?? col.k.toUpperCase()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {task.matchRows.map((row) => {
                  const chosenKey = saved
                    ? (saved.match?.[row.k] ?? '')
                    : (draftMatch[row.k] ?? '');
                  const rightKey = task.matchAns?.[row.k] ?? '';
                  return (
                    <tr key={row.k} className="border-t border-slate-100">
                      <td className="p-1.5 font-bold text-slate-800">
                        {row.k}
                      </td>
                      {task.matchCols!.map((col) => {
                        const checked = chosenKey === col.k;
                        const isRightCell = Boolean(saved) && rightKey === col.k;
                        const isWrongCell =
                          Boolean(saved) && checked && rightKey !== col.k;
                        let cellCls =
                          'border-slate-200 bg-white text-slate-500 hover:border-[#1D4ED8]';
                        if (!saved && devMode?.enabled && devMode.highlightAnswers && rightKey === col.k) {
                          cellCls = 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-400/60';
                        }
                        if (checked && !saved) {
                          cellCls = 'border-[#1D4ED8] bg-[#1D4ED8] text-white';
                        } else if (isRightCell) {
                          cellCls = 'border-emerald-600 bg-emerald-600 text-white';
                        } else if (isWrongCell) {
                          cellCls = 'border-red-500 bg-red-500 text-white';
                        }
                        return (
                          <td key={col.k} className="p-1 text-center">
                            <button
                              type="button"
                              disabled={Boolean(saved)}
                              onClick={() =>
                                setDraftMatch((prev) => ({
                                  ...prev,
                                  [row.k]: col.k,
                                }))
                              }
                              aria-label={`Рядок ${row.k} → ${col.k}`}
                              className={`w-8 h-8 rounded-lg border text-xs font-bold transition-colors ${cellCls}`}
                            >
                              {checked || isRightCell ? '×' : ''}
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

          {!saved && (
            <button
              type="button"
              disabled={task.matchRows.some((r) => !draftMatch[r.k])}
              onClick={handleCheckMatch}
              className="min-h-[42px] px-5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-semibold transition-colors"
            >
              Перевірити відповідність
            </button>
          )}
        </div>
      )}

      {/* NUMERIC (tip = 8) */}
      {task.kind === 'numeric' && (
        <form
          className="flex flex-wrap items-center gap-2.5 pt-1"
          onSubmit={(e) => {
            e.preventDefault();
            handleCheckNumeric();
          }}
        >
          <input
            type="text"
            inputMode="decimal"
            disabled={Boolean(saved)}
            value={saved ? (saved.num ?? '') : draftNum}
            onChange={(e) => setDraftNum(e.target.value)}
            placeholder="Введіть числову відповідь…"
            className="min-h-[44px] w-60 max-w-full px-3.5 py-2 text-sm border border-[#E2E6EC] rounded-lg bg-white text-slate-900 font-mono-tabular"
          />
          {!saved && (
            <button
              type="submit"
              disabled={!draftNum.trim()}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-sm font-semibold text-white transition-colors"
            >
              Перевірити
            </button>
          )}
          {saved && task.numAns && (
            <span className="text-sm font-semibold text-slate-700">
              Еталон:{' '}
              <strong className="font-mono-tabular text-emerald-700">
                {task.numAns}
              </strong>
            </span>
          )}
        </form>
      )}

      {/* MULTI-NUMERIC (tip = 11) */}
      {task.kind === 'multi_numeric' && task.multiAns && (
        <form
          className="space-y-3 pt-1"
          onSubmit={(e) => {
            e.preventDefault();
            handleCheckMulti();
          }}
        >
          <div className="flex flex-wrap items-center gap-3">
            {task.multiAns.map((exp, idx) => (
              <label key={idx} className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <span>Частина {idx + 1}:</span>
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={Boolean(saved)}
                  value={saved ? (saved.multi?.[idx] ?? '') : (draftMulti[idx] ?? '')}
                  onChange={(e) =>
                    setDraftMulti((prev) => {
                      const next = [...prev];
                      next[idx] = e.target.value;
                      return next;
                    })
                  }
                  className="min-h-[40px] w-32 px-3 py-1.5 text-sm border border-[#E2E6EC] rounded-lg bg-white text-slate-900 font-mono-tabular"
                />
                {saved && (
                  <span className="font-mono-tabular text-emerald-700">
                    ({exp})
                  </span>
                )}
              </label>
            ))}
          </div>
          {!saved && (
            <button
              type="submit"
              disabled={draftMulti.some((v) => !v.trim())}
              className="min-h-[42px] px-5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-sm font-semibold text-white transition-colors"
            >
              Перевірити обидві відповіді
            </button>
          )}
        </form>
      )}

      {/* OPEN / INFO (open-ended ZNO tasks not scored in NMT) */}
      {task.kind === 'info' && (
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
                . Можеш сміливо пропустити його або переглянути розбір нижче для практики.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onNext}
            className="self-start shrink-0 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 transition-colors cursor-pointer"
          >
            Пропустити
          </button>
        </div>
      )}

      {/* Pre-answer Actions */}
      {!isAnswered && (
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-3">
            {template && (
              <button
                type="button"
                onClick={() => onOpenHint(template.id)}
                className="min-h-[36px] inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-[#1D4ED8]"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Підказка: теорія шаблону {template.id}
              </button>
            )}
            <button
              type="button"
              onClick={handleReveal}
              className="min-h-[36px] px-3 py-1.5 rounded-lg text-slate-500 hover:text-slate-800 font-semibold"
            >
              Показати розбір
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E2E6EC] text-slate-600 hover:bg-slate-50 font-semibold inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Назад
            </button>
            <button
              type="button"
              onClick={onNext}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E2E6EC] text-slate-600 hover:bg-slate-50 font-semibold inline-flex items-center gap-1"
            >
              Далі
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Explanation & Dual Official Images */}
      {isAnswered && (
        <div className="pt-4 border-t border-slate-200 space-y-4">
          {saved && task.kind !== 'info' && (
            <div
              className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm font-bold ${
                saved.correct
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {saved.correct ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    Правильно!
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-red-700" />
                    Подивіться розбір нижче
                  </>
                )}
              </span>

              <div className="flex flex-wrap items-center gap-2">
                {template && (
                  <button
                    type="button"
                    onClick={() => onToggleLearned(template.id)}
                    className={`min-h-[34px] text-xs font-semibold px-3 py-1 rounded-lg border transition-colors ${
                      isLearned
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-white border-slate-300 text-slate-800 hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                    }`}
                  >
                    {isLearned ? 'Вивчено ✓' : 'Позначити вивченим'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onResetAnswer}
                  className="min-h-[34px] text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                >
                  Спробувати знову
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[#E2E6EC] bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Розбір за методикою НМТ
              </div>
              {hasRawImgs && hasExpImgs && (
                <div className="inline-flex rounded-lg border border-[#E2E6EC] p-0.5 bg-white text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setShowAnnotated(false)}
                    className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 ${
                      !showAnnotated
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    Чистий
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAnnotated(true)}
                    className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 ${
                      showAnnotated
                        ? 'bg-[#1D4ED8] text-white'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    З домальовками
                  </button>
                </div>
              )}
            </div>

            {(hasExpImgs || hasRawImgs) && (
              <div className="rounded-xl border border-[#E2E6EC] bg-white p-3 space-y-2">
                {(showAnnotated && hasExpImgs
                  ? task.imgExps!
                  : hasRawImgs
                    ? task.imgs!
                    : task.imgExps!
                ).map((imgPath, i) => (
                  <img
                    key={`${showAnnotated}-${imgPath}`}
                    src={resolveDiagramUrl(imgPath, diagramsBasePath)}
                    alt={`Схема розбору ${i + 1}`}
                    className="max-h-[300px] w-auto max-w-full mx-auto block rounded-lg object-contain"
                  />
                ))}
              </div>
            )}

            {template && PROCESS_NOTES[template.id] && (
              <div className="rounded-lg bg-blue-50/70 border border-blue-200/80 px-3.5 py-2.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                  <BookOpen className="w-3.5 h-3.5" />
                  Як це працює (суть процесу)
                </div>
                <p className="mt-1 text-[13.5px] text-slate-800 leading-relaxed">
                  <MathText text={PROCESS_NOTES[template.id]} />
                </p>
              </div>
            )}

            <div className="space-y-2.5 text-[13.5px]">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  1. Дано / Суть шаблону
                </div>
                <div className="mt-0.5 text-slate-800 leading-relaxed">
                  <MathText text={structuredExp.given} />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80">
                <div className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                  {template?.mathTrick && (
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  )}
                  2. Алгебраїчний місток / Трюк
                </div>
                {structuredExp.trickSummary && (
                  <div className="mt-0.5 text-xs font-semibold text-amber-900">
                    <MathText text={structuredExp.trickSummary} />
                  </div>
                )}
                <div className="mt-1">
                  <AlgebraicBridgeList text={structuredExp.trickBody} surface="card" />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                  3. Кінцевий розрахунок
                </div>
                <div className="mt-0.5 text-[13.5px] text-slate-900 bg-white border border-[#E2E6EC] rounded-lg px-3 py-2.5 leading-relaxed whitespace-pre-line overflow-x-auto">
                  <MathText text={structuredExp.calculation} />
                </div>
              </div>
            </div>

            {structuredExp.rawCleaned && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowRawOfficial((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
                >
                  {showRawOfficial ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  {showRawOfficial
                    ? 'Сховати повний текст джерела'
                    : 'Повний текст офіційного пояснення'}
                </button>
                {showRawOfficial && (
                  <div className="mt-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[12.5px] text-slate-600 leading-relaxed whitespace-pre-line max-h-[260px] overflow-y-auto">
                    <MathText text={structuredExp.rawCleaned} />
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onPrev}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E6EC] text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" />
                Попереднє
              </button>
              {template && (
                <button
                  type="button"
                  onClick={() => onOpenHint(template.id)}
                  className="min-h-[42px] px-3.5 py-2 rounded-lg border border-[#E2E6EC] text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Картка {template.id}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onNext}
              className="min-h-[42px] inline-flex items-center gap-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold px-5 py-2 rounded-lg ml-auto"
            >
              Наступне завдання
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
