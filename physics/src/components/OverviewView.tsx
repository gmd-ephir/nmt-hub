import {
  ArrowRight,
  CheckCircle2,
  Play,
  Sparkles,
} from 'lucide-react';
import { SECTIONS, TEMPLATE_MAP } from '../lib/database';
import type {
  GreedyRecommendation,
  SaturationForecast,
  SectionId,
} from '../types/physics';
import { SaturationChart } from './SaturationChart';

function pluralTests(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'тест';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'тести';
  return 'тестів';
}

interface OverviewViewProps {
  totalTests: number;
  completedTestsCount: number;
  totalTemplates: number;
  coveredCount: number;
  learnedCount: number;
  trickTotalCount: number;
  blindSpotCount: number;
  totalTopicsCount: number;
  recommendation: GreedyRecommendation | null;
  forecast: SaturationForecast;
  fullForecast: SaturationForecast;
  sectionStats: Record<
    SectionId,
    { total: number; covered: number; learned: number; trickCount: number }
  >;
  onMarkTestCompleted: (testId: string) => void;
  onStartVariant: (testId: string) => void;
  onOpenTemplate: (templateId: string) => void;
  onGoToTab: (tab: 'tracker' | 'templates' | 'program') => void;
}

export function OverviewView({
  totalTests,
  completedTestsCount,
  totalTemplates,
  coveredCount,
  learnedCount,
  trickTotalCount,
  blindSpotCount,
  totalTopicsCount,
  recommendation,
  forecast,
  fullForecast,
  sectionStats,
  onMarkTestCompleted,
  onStartVariant,
  onOpenTemplate,
  onGoToTab,
}: OverviewViewProps) {
  const coveragePct =
    totalTemplates > 0 ? Math.round((coveredCount / totalTemplates) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* 4 separate KPI cards (matches Mathematics AuditView / TrendsView) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Покрито шаблонів</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {coveredCount}/{totalTemplates}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {coveragePct}% бази · вивчено: {learnedCount}
          </div>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
          <div className="text-xs text-blue-800">До насичення</div>
          <div className="mt-1 text-2xl font-bold text-blue-900 tabular-nums">
            {forecast.alreadySaturated ? 0 : forecast.testsToSaturation}{' '}
            {pluralTests(forecast.alreadySaturated ? 0 : forecast.testsToSaturation)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            {forecast.alreadySaturated
              ? 'Насичення досягнуто'
              : `З нуля: ${fullForecast.testsToSaturation} ${pluralTests(fullForecast.testsToSaturation)}`}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="text-xs text-emerald-700">Пройдено тестів</div>
          <div className="mt-1 text-2xl font-bold text-emerald-800 tabular-nums">
            {completedTestsCount}/{totalTests}
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-700/80">
            11 НМТ · 34 ЗНО
          </div>
        </div>
        <button
          type="button"
          onClick={() => onGoToTab('program')}
          className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-left transition hover:border-amber-400 cursor-pointer"
        >
          <div className="text-xs text-amber-800">«Білі плями» · містки</div>
          <div className="mt-1 text-2xl font-bold text-amber-900 tabular-nums">
            {blindSpotCount} / {trickTotalCount}
          </div>
          <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900">
            з {totalTopicsCount} підтем · відкрити аудит
            <ArrowRight className="h-3 w-3" />
          </div>
        </button>
      </div>

      {/* 2:1 Hero row matching Mathematics TrackerView */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 lg:col-span-2 flex flex-col justify-between gap-3">
          {recommendation ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-800">
                    <Sparkles className="h-3.5 w-3.5" />
                    Greedy-рекомендація наступного тесту
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {recommendation.test.title}
                  </h2>
                  <p className="text-xs text-slate-700 sm:text-sm">
                    Дасть <strong className="text-blue-800">+{recommendation.newCount}</strong>{' '}
                    нових шаблонів (покриття після: <strong>{recommendation.projectedCoveragePct}%</strong>, у тесті {recommendation.test.totalQuestions} завд.).
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onStartVariant(recommendation.test.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Розв’язати
                  </button>
                  <button
                    type="button"
                    onClick={() => onMarkTestCompleted(recommendation.test.id)}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    Позначити ✓
                  </button>
                </div>
              </div>

              {recommendation.newCount > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {recommendation.newTemplateIds.slice(0, 6).map((tid) => {
                    const tpl = TEMPLATE_MAP[tid];
                    if (!tpl) return null;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => onOpenTemplate(tid)}
                        className="rounded border border-blue-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-400 hover:text-blue-700 cursor-pointer"
                      >
                        <span className="font-mono font-semibold mr-1">{tid}</span>
                        {tpl.title}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Усі {totalTemplates} шаблонів вже покрито!</span>
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <span>Усі {totalTests} тестів пройдено!</span>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Покриття по розділах</h3>
            <button
              type="button"
              onClick={() => onGoToTab('templates')}
              className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              Шаблони
            </button>
          </div>
          {SECTIONS.map((sec) => {
            const st = sectionStats[sec.id];
            const covPct = st.total ? Math.round((st.covered / st.total) * 100) : 0;
            return (
              <div key={sec.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 truncate">{sec.shortLabel}</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {st.covered}/{st.total} ({covPct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded bg-slate-100">
                  <div
                    className="h-full rounded bg-blue-700 transition-all"
                    style={{ width: `${covPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Saturation Curve */}
      <SaturationChart
        forecast={forecast}
        fullForecast={fullForecast}
        hasProgress={completedTestsCount > 0}
        onSelectTest={() => onGoToTab('tracker')}
      />
    </div>
  );
}
