import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  text?: string;
  className?: string;
}

type Segment =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'inlineMath'; value: string }
  | { type: 'displayMath'; value: string };

function tokenizeMathAndEmphasis(input: string): Segment[] {
  const tokens: Segment[] = [];
  let i = 0;
  let plain = '';

  const flushPlain = () => {
    if (plain) {
      tokens.push({ type: 'text', value: plain });
      plain = '';
    }
  };

  while (i < input.length) {
    // Display math: $$...$$
    if (input[i] === '$' && input[i + 1] === '$') {
      const end = input.indexOf('$$', i + 2);
      if (end !== -1) {
        flushPlain();
        tokens.push({ type: 'displayMath', value: input.slice(i + 2, end).trim() });
        i = end + 2;
        continue;
      }
    }

    // Inline math: $...$
    if (input[i] === '$' && (i === 0 || input[i - 1] !== '\\')) {
      let end = i + 1;
      let found = -1;
      while (end < input.length) {
        if (input[end] === '$' && input[end - 1] !== '\\') {
          found = end;
          break;
        }
        end++;
      }
      if (found !== -1 && found > i + 1) {
        flushPlain();
        tokens.push({ type: 'inlineMath', value: input.slice(i + 1, found).trim() });
        i = found + 1;
        continue;
      }
    }

    // Bold: **...**
    if (input[i] === '*' && input[i + 1] === '*') {
      const end = input.indexOf('**', i + 2);
      if (end !== -1 && end > i + 2) {
        flushPlain();
        tokens.push({ type: 'bold', value: input.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }

    // Italic: *...*
    if (input[i] === '*' && input[i + 1] !== '*') {
      const end = input.indexOf('*', i + 1);
      if (end !== -1 && end > i + 1 && input[end + 1] !== '*') {
        flushPlain();
        tokens.push({ type: 'italic', value: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    plain += input[i];
    i++;
  }

  flushPlain();
  return tokens;
}

function renderKatexSafe(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      trust: false,
      strict: false,
      output: 'html',
    });
  } catch {
    return '';
  }
}

export const MathText: React.FC<MathTextProps> = ({ text = '', className = '' }) => {
  const segments = useMemo(() => tokenizeMathAndEmphasis(text), [text]);

  if (!text) return null;

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          const lines = seg.value.split('\n');
          return (
            <React.Fragment key={idx}>
              {lines.map((line, li) => (
                <React.Fragment key={li}>
                  {li > 0 && <br />}
                  {line}
                </React.Fragment>
              ))}
            </React.Fragment>
          );
        }

        if (seg.type === 'bold') {
          return (
            <strong key={idx} className="font-semibold text-slate-900">
              <MathText text={seg.value} />
            </strong>
          );
        }

        if (seg.type === 'italic') {
          return (
            <em key={idx} className="italic">
              <MathText text={seg.value} />
            </em>
          );
        }

        if (seg.type === 'displayMath') {
          const html = renderKatexSafe(seg.value, true);
          return html ? (
            <span
              key={idx}
              className="math-display thin-scroll"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <code key={idx} className="block rounded bg-slate-100 px-2 py-1 text-xs">
              {seg.value}
            </code>
          );
        }

        const html = renderKatexSafe(seg.value, false);
        return html ? (
          <span
            key={idx}
            className="math-inline"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <code key={idx} className="rounded bg-slate-100 px-1 text-xs">
            {seg.value}
          </code>
        );
      })}
    </span>
  );
};
