import React from 'react';
import { RefreshCw, Sparkles, Clock, Lightbulb, Target } from 'lucide-react';
import { ForecastModel, PredictedVariant } from '../analytics';
import { SECTION_STYLES } from '../lib/uiHelpers';

interface ForecastViewProps {
  model: ForecastModel;
  variant: PredictedVariant;
  onRegenerate: () => void;
  onPracticeTemplate: (templateId: string) => void;
}

export const ForecastView: React.FC<ForecastViewProps> = ({
  model,
  variant,
  onRegenerate,
  onPracticeTemplate,
}) => {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-800">
              <Sparkles className="h-3.5 w-3.5" />
              Симулятор імовірного варіанту НМТ-{variant.targetYear}
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              Прогноз 22 позицій на базі історичних трендів (до {model.baseMaxYear} р.)
            </h2>
            <p className="text-xs text-slate-700">
              У згенерованому варіанті: <strong>{variant.coreCount}</strong> завдань зі стабільного ядра та{' '}
              <strong>{variant.comebackCount}</strong> кандидатів на архівний камбек (пауза ≥4 р.).
            </p>
          </div>

          <button
            type="button"
            onClick={onRegenerate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer sm:text-sm"
          >
            <RefreshCw className="h-4 w-4" />
            Згенерувати новий варіант прогнозу
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {variant.slots.map((slot) => {
          const isParam = slot.qNum === 22;
          const isMatch = slot.formatGroup === 'matching';
          const secStyle = SECTION_STYLES[slot.selected.section];
          const isComeback = model.baseMaxYear - slot.selected.lastYear >= 4;

          return (
            <div
              key={slot.qNum}
              className={`rounded-xl border bg-white p-3.5 space-y-2.5 ${
                isParam
                  ? 'border-amber-400 ring-1 ring-amber-200'
                  : isMatch
                    ? 'border-blue-200'
                    : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                      isParam ? 'bg-amber-600 text-white' : 'bg-slate-900 text-white'
                    }`}
                  >
                    №{slot.qNum}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">{slot.formatLabel}</span>
                </div>
                <span className={`rounded border px-1.5 py-0.5 text-[11px] font-medium ${secStyle.badge}`}>
                  {slot.selected.section}
                </span>
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onPracticeTemplate(slot.selected.template_id)}
                    className="text-left text-xs font-bold text-slate-900 hover:text-blue-700 cursor-pointer sm:text-sm"
                  >
                    {slot.selected.template_id}
                  </button>
                  <span className="shrink-0 rounded bg-blue-100 px-1.5 py-0.5 text-[11px] font-bold text-blue-900 tabular-nums">
                    {slot.selected.confidencePct}%
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-snug">{slot.selected.rationale}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                  <span className="inline-flex items-center gap-1 rounded bg-white border border-slate-200 px-1.5 py-0.5 text-slate-700">
                    <Target className="h-3 w-3 text-slate-500" />
                    Декорація: {slot.selectedDecoration}
                  </span>
                  {isComeback && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900">
                      <Clock className="h-3 w-3" />
                      Камбек із {slot.selected.lastYear} р.
                    </span>
                  )}
                  {slot.selected.hasTrick && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-amber-900">
                      <Lightbulb className="h-3 w-3" />
                      Трюк
                    </span>
                  )}
                </div>
              </div>

              {/* TOP-3 Candidates */}
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  ТОП-3 найімовірніших шаблони
                </div>
                {slot.top3.map((cand, ci) => (
                  <button
                    key={cand.template_id}
                    type="button"
                    onClick={() => onPracticeTemplate(cand.template_id)}
                    className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <span className="truncate">
                      <span className="font-semibold text-slate-500">{ci + 1}.</span> {cand.template_id}
                    </span>
                    <span className="shrink-0 font-semibold text-slate-900 tabular-nums">
                      {cand.confidencePct}%
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
