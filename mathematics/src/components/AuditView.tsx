import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import { ProgramAuditSummary } from '../analytics';
import { MathSection } from '../data/types';
import { SECTION_STYLES } from '../lib/uiHelpers';

interface AuditViewProps {
  audit: ProgramAuditSummary;
  onPracticeSection: (section: MathSection) => void;
}

export const AuditView: React.FC<AuditViewProps> = ({ audit, onPracticeSection }) => {
  const [onlyGaps, setOnlyGaps] = useState(false);

  const visibleTopics = onlyGaps
    ? audit.topics.filter((t) => t.status !== 'covered')
    : audit.topics;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Теми програми НМТ</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {audit.coveredTopics}/{audit.totalTopics}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="text-xs text-emerald-700">Закриті підтеми</div>
          <div className="mt-1 text-2xl font-bold text-emerald-800 tabular-nums">
            {audit.coveredSubtopics}/{audit.totalSubtopics}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="text-xs text-amber-800">Прогалини (ризик втрати балів)</div>
          <div className="mt-1 text-2xl font-bold text-amber-900 tabular-nums">
            {audit.gapSubtopics}
          </div>
        </div>
        <div className="flex flex-col justify-center rounded-xl border border-slate-200 bg-white p-4">
          <button
            type="button"
            onClick={() => setOnlyGaps((v) => !v)}
            className={`w-full rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
              onlyGaps
                ? 'border-amber-500 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {onlyGaps ? 'Показати всі теми' : 'Лише теми з прогалинами'}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {visibleTopics.map((topic) => {
          const secStyle = SECTION_STYLES[topic.section];
          return (
            <div
              key={`${topic.section}-${topic.topic}`}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${secStyle.badge}`}>
                      {topic.section}
                    </span>
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                      {topic.uniqueTemplates} шабл. · {topic.taskCount} задач
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{topic.topic}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onPracticeSection(topic.section)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
                >
                  Тренувати розділ
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <ul className="space-y-1.5">
                {topic.subtopics.map((sub) => {
                  const isGap = sub.status === 'gap';
                  return (
                    <li
                      key={sub.subtopic}
                      className={`flex flex-wrap items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        isGap
                          ? 'border-amber-200 bg-amber-50/70 text-amber-950'
                          : 'border-slate-100 bg-slate-50/70 text-slate-800'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2">
                        {isGap ? (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                        ) : (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        )}
                        <span className="leading-snug">{sub.subtopic}</span>
                      </div>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                          isGap ? 'bg-amber-200/70 text-amber-950' : 'bg-white text-slate-600 border border-slate-200'
                        }`}
                      >
                        {isGap ? 'Прогалина' : `${sub.taskCount} завд. · ${sub.templateCount} схем`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
};
