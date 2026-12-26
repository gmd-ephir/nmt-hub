import React, { useEffect } from 'react';
import { BookOpen, X, Lightbulb, Sparkles, Tag } from 'lucide-react';
import { CompactTask, TemplateStats } from '../data/archiveTypes';
import { MathText } from './MathText';
import { SECTION_STYLES, hasHiddenTrick } from '../lib/uiHelpers';

interface TheoryHintModalProps {
  task: CompactTask | null;
  templateStats?: TemplateStats;
  onClose: () => void;
}

export const TheoryHintModal: React.FC<TheoryHintModalProps> = ({
  task,
  templateStats,
  onClose,
}) => {
  useEffect(() => {
    if (!task) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [task, onClose]);

  if (!task) return null;

  const secStyle = SECTION_STYLES[task.sec];
  const trick = hasHiddenTrick(task.trick);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Підказка: теорія шаблону"
      onClick={onClose}
    >
      <div
        className="animate-reveal max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <BookOpen className="h-4 w-4" />
            </span>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">
                Підказка · теорія шаблону
              </div>
              <h3 className="text-base font-bold text-slate-900 leading-snug">
                {task.tpl}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Закрити підказку"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${secStyle.badge}`}>
              {task.sec}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700">
              <Tag className="h-3 w-3" />
              {task.dec}
            </span>
            {templateStats && templateStats.attempts > 0 && (
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
                  templateStats.accuracy >= 75
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                Точність: {templateStats.accuracy}% ({templateStats.correct}/{templateStats.attempts})
              </span>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="mb-1 text-xs font-semibold text-slate-600">Тема офіційної програми НМТ</div>
            <p className="text-slate-800">{task.topic}</p>
          </div>

          <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-blue-800">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Універсальний алгоритм шаблону</span>
            </div>
            <div className="leading-relaxed text-slate-800">
              <MathText text={task.algo} />
            </div>
          </div>

          {trick && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <Lightbulb className="h-3.5 w-3.5 text-amber-700" />
                <span>Прихований трюк / місток (поза довідником)</span>
              </div>
              <div className="leading-relaxed text-amber-950">
                <MathText text={task.trick} />
              </div>
            </div>
          )}

          <p className="text-xs text-slate-500">
            Підказка відкривається поверх поточної задачі — ваш вибір та стан тренажера не скидаються.
          </p>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Повернутися до задачі
          </button>
        </div>
      </div>
    </div>
  );
};
