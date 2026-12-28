import React, { useState } from 'react';
import { Clock, Theater, Ghost, BarChart3, Grid3X3 } from 'lucide-react';
import { TrendsAnalytics } from '../analytics';
import { SECTION_STYLES } from '../lib/uiHelpers';

interface TrendsViewProps {
  trends: TrendsAnalytics;
  onPracticeTemplate: (templateId: string) => void;
}

export const TrendsView: React.FC<TrendsViewProps> = ({ trends, onPracticeTemplate }) => {
  const [selectedSlot, setSelectedSlot] = useState<number>(22);
  const activeSlot = trends.nmtMatrix.find((s) => s.qNum === selectedSlot) ?? trends.nmtMatrix[0];

  return (
    <div className="space-y-4">
      {/* Header Range */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Динаміка тем по роках ({trends.minYear}–{trends.maxYear})
          </h2>
          <p className="text-xs text-slate-600">
            Аналіз {trends.totalTasks} реальних задач: бачиш, які теми стабільно дають бали, а які повертаються з минулих років.
          </p>
        </div>
        <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums">
          {trends.years.length} р. у базі
        </span>
      </div>

      {/* 3 Automatic Insight Cards */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
            <Clock className="h-4 w-4 text-amber-700" />
            Повернулась після довгої паузи
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {trends.longestDormancy.gapYears} років паузи
          </div>
          <div className="text-xs font-semibold text-slate-800 leading-snug">
            {trends.longestDormancy.template_id}
          </div>
          <div className="text-[11px] text-slate-600">
            {trends.longestDormancy.fromYear} → {trends.longestDormancy.toYear} ({trends.longestDormancy.toTestLabel}, №{trends.longestDormancy.toQNum})
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-900">
            <Theater className="h-4 w-4 text-blue-700" />
            Одна схема — десятки сюжетів
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {trends.maskingKing.uniqueDecorationsCount} декорацій
          </div>
          <div className="text-xs font-semibold text-slate-800 leading-snug">
            {trends.maskingKing.template_id}
          </div>
          <div className="text-[11px] text-slate-600 truncate">
            {trends.maskingKing.decorations.slice(0, 4).join(', ')}
          </div>
        </div>

        <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-900">
            <Ghost className="h-4 w-4 text-violet-700" />
            Задачі з архіву, що повертаються ({trends.ghostStats.recentYearsLabel})
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {trends.ghostStats.avgGhostsPerTest} / тест
          </div>
          <div className="text-xs text-slate-700">
            Усього <strong>{trends.ghostStats.totalGhostTasks}</strong> камбеків після паузи ≥{trends.ghostStats.thresholdGapYears} років у {trends.ghostStats.recentTestsCount} свіжих тестах.
          </div>
        </div>
      </div>

      {/* Evolution of Algebra vs Geometry by Year */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-blue-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Еволюція частки Алгебри та Геометрії по роках
            </h3>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />
              Алгебра і аналіз
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
              Геометрія
            </span>
          </div>
        </div>

        <div className="thin-scroll overflow-x-auto pb-2">
          <div className="flex min-w-[600px] items-end gap-1.5 pt-2">
            {trends.sectionEvolution.map((pt) => (
              <div
                key={pt.year}
                className="flex flex-1 flex-col items-center gap-1"
                title={`${pt.year} (${pt.formatLabel}): Алгебра ${pt.algebraPct}%, Геометрія ${pt.geometryPct}%`}
              >
                <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                  {Math.round(pt.algebraPct)}%
                </span>
                <div className="flex h-36 w-full max-w-[26px] flex-col overflow-hidden rounded-t-md border border-slate-200">
                  <div
                    className="w-full bg-emerald-600 transition-all"
                    style={{ height: `${pt.geometryPct}%` }}
                  />
                  <div
                    className="w-full bg-blue-600 transition-all"
                    style={{ height: `${pt.algebraPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-slate-800 tabular-nums">
                  {String(pt.year).slice(2)}
                </span>
                <span className="text-[9px] text-slate-500 tabular-nums">{pt.formatLabel.replace(' ', '')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive 22-Slot NMT Matrix */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Grid3X3 className="h-4 w-4 text-blue-700" />
            <h3 className="text-sm font-bold text-slate-900">Матриця структури НМТ (№1–22)</h3>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] text-slate-600">
            <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5">№1–15 Тест</span>
            <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-800">№16–18 Відповідність</span>
            <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-900">№19–22 Коротка / Параметр</span>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 md:grid-cols-11">
          {trends.nmtMatrix.map((slot) => {
            const isActive = slot.qNum === selectedSlot;
            let cls = 'border-slate-200 bg-white text-slate-800';
            if (slot.formatGroup === 'matching') cls = 'border-blue-200 bg-blue-50/70 text-blue-900';
            else if (slot.isParameterSlot) cls = 'border-amber-400 bg-amber-100/80 text-amber-950';
            else if (slot.formatGroup === 'short') cls = 'border-amber-200 bg-amber-50/60 text-amber-900';
            if (isActive) cls = 'border-slate-900 bg-slate-900 text-white shadow-xs';

            return (
              <button
                key={slot.qNum}
                type="button"
                onClick={() => setSelectedSlot(slot.qNum)}
                className={`rounded-lg border p-2 text-center transition cursor-pointer ${cls}`}
              >
                <div className="text-xs font-bold tabular-nums">№{slot.qNum}</div>
                <div className={`truncate text-[10px] ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                  {SECTION_STYLES[slot.dominantSection].shortLabel}
                </div>
              </button>
            );
          })}
        </div>

        {activeSlot && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-500">{activeSlot.formatLabel}</div>
                <h4 className="text-sm font-bold text-slate-900">
                  Позиція №{activeSlot.qNum} · домінує «{activeSlot.dominantSection}»
                </h4>
              </div>
              <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                {activeSlot.totalAtPos} задач у базі НМТ-22
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {activeSlot.topTemplates.map((tpl) => (
                <button
                  key={tpl.template_id}
                  type="button"
                  onClick={() => onPracticeTemplate(tpl.template_id)}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs transition hover:border-blue-400 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 leading-snug">{tpl.template_id}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{tpl.section}</div>
                  </div>
                  <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-bold text-blue-800 tabular-nums">
                    {tpl.pct}%
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
