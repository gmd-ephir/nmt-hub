import React from 'react';
import { Lightbulb, ChevronDown, CheckCircle2, Compass, ListOrdered } from 'lucide-react';
import { CompactTask } from '../data/archiveTypes';
import { buildDistilledExplanation } from '../lib/trainer';
import { MathText } from './MathText';
import { hasHiddenTrick } from '../lib/uiHelpers';

interface DistilledExplanationProps {
  task: CompactTask;
  assetBaseUrl?: string;
}

export const DistilledExplanation: React.FC<DistilledExplanationProps> = ({
  task,
}) => {
  const parts = buildDistilledExplanation(task);
  const showTrick = hasHiddenTrick(task.trick);

  return (
    <div className="animate-reveal space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      {/* Method Intuition Headline */}
      <div className="flex items-start gap-2.5 rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2.5">
        <Compass className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-blue-800">
            Суть методу / математична інтуїція
          </div>
          <div className="mt-0.5 text-sm font-semibold text-slate-900 leading-snug">
            <MathText text={parts.method} />
          </div>
        </div>
      </div>

      {/* 3-Step Distilled Breakdown */}
      <div className="grid gap-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
          <div className="mb-1 text-xs font-semibold text-slate-700">
            1. Дано / Суть шаблону
          </div>
          <div className="text-sm leading-relaxed text-slate-800">
            <MathText text={parts.step1} />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <ListOrdered className="h-3.5 w-3.5 text-amber-700" />
            <span>2. Алгебраїчний / Геометричний місток</span>
          </div>
          {showTrick && (
            <div className="mb-2 flex items-start gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>
                <span className="font-semibold">Прихований прийом:</span>{' '}
                <MathText text={task.trick} />
              </span>
            </div>
          )}
          <ul className="space-y-1.5">
            {parts.bridgeLines.map((line, i) => (
              <li
                key={i}
                className="flex flex-wrap items-baseline gap-1.5 border-l-2 border-slate-300 pl-2.5 text-sm leading-relaxed text-slate-800"
              >
                {line.badge && (
                  <span className="inline-block shrink-0 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                    {line.badge}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <MathText text={line.text} />
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5">
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
            <span>3. Кінцевий розрахунок</span>
          </div>
          <div className="text-sm leading-relaxed text-slate-900">
            <MathText text={parts.step3} />
          </div>
        </div>
      </div>

      {/* Collapsed Full Official Explanation Spoiler */}
      {parts.origExp && (
        <details className="group rounded-lg border border-slate-200 bg-slate-50/50">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900">
            <span>Повний текст офіційного пояснення</span>
            <ChevronDown className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180" />
          </summary>
          <div className="border-t border-slate-200 px-3 py-2.5 text-sm leading-relaxed text-slate-700">
            <MathText text={parts.origExp} />
          </div>
        </details>
      )}
    </div>
  );
};
