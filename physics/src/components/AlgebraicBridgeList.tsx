import { splitBridgeLines } from '../lib/formatTrick';
import { MathText } from './MathText';

interface AlgebraicBridgeListProps {
  text: string;
  surface?: 'card' | 'inner';
  className?: string;
}

export function AlgebraicBridgeList({
  text,
  surface = 'card',
  className = '',
}: AlgebraicBridgeListProps) {
  const lines = splitBridgeLines(text);
  if (lines.length === 0) return null;

  const containerCls =
    surface === 'inner'
      ? 'bg-white/90 border border-amber-200/80 rounded-lg px-3 py-1.5'
      : 'bg-amber-50/45 border border-amber-200/75 rounded-lg px-3 py-1.5';

  const isMulti = lines.length > 1;

  return (
    <div
      className={`${containerCls} ${isMulti ? 'divide-y divide-amber-200/55' : ''} overflow-x-auto ${className}`}
    >
      {lines.map((line, idx) => (
        <div
          key={idx}
          className={`${isMulti ? 'py-1.5' : 'py-1'} text-[13px] sm:text-[13.5px] leading-relaxed text-slate-900 min-w-0`}
        >
          {line.label ? (
            <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2">
              <span className="inline-flex self-start items-center rounded bg-amber-100/90 border border-amber-200/90 px-1.5 py-0.5 text-[11.5px] font-semibold text-amber-950 leading-snug shrink-0">
                <MathText text={line.label} />
              </span>
              <div className="min-w-0 flex-1 font-medium text-slate-900 break-words">
                <MathText text={line.content} />
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2 min-w-0">
              {isMulti && (
                <span
                  aria-hidden="true"
                  className="mt-[9px] w-1.5 h-1.5 rounded-full bg-amber-500/85 shrink-0"
                />
              )}
              <div className="min-w-0 flex-1 font-medium text-slate-900 break-words">
                <MathText text={line.content} />
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
