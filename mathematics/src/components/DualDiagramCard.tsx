import React, { useState, useEffect } from 'react';
import { Layers, Maximize2, X, Eye } from 'lucide-react';
import { resolveNmtAssetUrl } from '../lib/hubExport';

interface DualDiagramCardProps {
  imgs?: string[];
  imgExps?: string[];
  hasDual?: boolean;
  reconstructedImg?: boolean;
  /** True after user checks answer or reveals solution — enables clean vs annotated toggle */
  checked: boolean;
  /** Height mode: 'condition' keeps prompt compact; 'review' allows slightly taller diagram */
  variant?: 'condition' | 'review';
  altPrefix?: string;
  assetBaseUrl?: string;
}

export const DualDiagramCard: React.FC<DualDiagramCardProps> = ({
  imgs = [],
  imgExps = [],
  hasDual = false,
  reconstructedImg = false,
  checked,
  variant = 'condition',
  altPrefix = 'Рисунок до задачі',
  assetBaseUrl,
}) => {
  const hasCondImgs = imgs.length > 0;
  const hasExpImgs = imgExps.length > 0;
  const canToggle = hasDual && hasCondImgs && hasExpImgs && checked;
  const [mode, setMode] = useState<'clean' | 'annotated'>('clean');
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);

  useEffect(() => {
    setMode(checked && hasExpImgs && (variant === 'review' || !hasCondImgs) ? 'annotated' : 'clean');
  }, [checked, hasExpImgs, hasCondImgs, variant, imgs.join('|')]);

  if (!checked && !hasCondImgs) return null;

  const activeList =
    mode === 'annotated' && hasExpImgs ? imgExps : hasCondImgs ? imgs : imgExps;

  if (activeList.length === 0) return null;

  const heightClass =
    variant === 'review'
      ? 'max-h-[300px]'
      : 'max-h-[225px] sm:max-h-[255px]';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Layers className="h-3.5 w-3.5 text-blue-700" />
          <span>
            {mode === 'annotated'
              ? hasCondImgs
                ? 'Рисунок із домальовками'
                : 'Рисунок із пояснення'
              : 'Умова · чистий рисунок'}
          </span>
        </div>

        {canToggle && (
          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs"
            role="group"
            aria-label="Перемикач рисунка"
          >
            <button
              type="button"
              onClick={() => setMode('clean')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                mode === 'clean'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Чистий
            </button>
            <button
              type="button"
              onClick={() => setMode('annotated')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                mode === 'annotated'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              З домальовками
            </button>
          </div>
        )}
        {!checked && hasDual && imgExps.length > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
            <Eye className="h-3 w-3" />
            Схема розв’язання відкриється після перевірки
          </span>
        )}
      </div>

      <div className="flex flex-col items-center gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
        {activeList.map((rawSrc, idx) => {
          const src = resolveNmtAssetUrl(rawSrc, assetBaseUrl);
          return (
            <button
              key={`${mode}-${rawSrc}-${idx}`}
              type="button"
              onClick={() => setZoomSrc(src)}
              className="group flex w-full max-w-[460px] flex-col items-center justify-center rounded-lg border border-slate-100 bg-slate-50/70 p-2 pb-1.5 transition hover:border-blue-300 cursor-zoom-in"
              title="Натисніть, щоб збільшити рисунок"
            >
              <img
                src={src}
                alt={`${altPrefix} (${mode === 'annotated' ? 'з домальовками' : 'чистий'})`}
                className={`w-auto max-w-full object-contain ${heightClass}`}
              />
              <span className="mt-1.5 inline-flex items-center gap-1 self-end rounded-md bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600 shadow-xs ring-1 ring-slate-200/70 transition group-hover:text-blue-700 group-hover:ring-blue-200">
                <Maximize2 className="h-3 w-3" />
                Збільшити
              </span>
            </button>
          );
        })}
      </div>

      {reconstructedImg && (
        <p className="mt-2 text-center text-[11px] text-slate-500">
          Векторна схема, реконструйована за точними числовими даними та поясненням PDF (оригінальні растрові зображення на zno.osvita.ua відсутні).
        </p>
      )}

      {zoomSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Збільшений рисунок"
          onClick={() => setZoomSrc(null)}
        >
          <div
            className="relative flex max-h-[90vh] max-w-[92vw] flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-4">
              <span className="text-xs font-medium text-slate-700">
                {mode === 'annotated' ? 'Схема з додатковими побудовами' : 'Схема до умови'}
              </span>
              <button
                type="button"
                onClick={() => setZoomSrc(null)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                aria-label="Закрити"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={zoomSrc}
              alt={altPrefix}
              className="max-h-[75vh] w-auto max-w-full rounded-lg bg-slate-50 object-contain p-2"
            />
          </div>
        </div>
      )}
    </div>
  );
};
