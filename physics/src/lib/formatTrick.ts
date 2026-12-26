export interface BridgeLine {
  label?: string;
  content: string;
}

/**
 * Normalizes a bridge fragment for scannable display:
 * capitalizes leading multi-letter Cyrillic words without touching
 * single-letter physics variables (v, m, p, k, g, q, ...).
 */
function capitalizeLeadingWord(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (/^[а-яіїєґ][а-яіїєґ'-]{1,}/u.test(trimmed)) {
    return trimmed[0].toUpperCase() + trimmed.slice(1);
  }
  return trimmed;
}

/**
 * Splits a string on top-level `;` or `\n` delimiters while ignoring
 * delimiters inside LaTeX math ($...$, $$...$$, \(...\), \[...\]),
 * parentheses (...), square brackets [...], or braces {...}.
 */
function splitTopLevelBridgeParts(input: string): string[] {
  const parts: string[] = [];
  let buf = '';
  let inInlineDollar = false;
  let inDisplayDollar = false;
  let inLatexInline = false;
  let inLatexDisplay = false;
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;

  const flush = () => {
    const cleaned = buf.trim().replace(/^;+\s*/, '').replace(/\s*;+$/, '').trim();
    if (cleaned) parts.push(cleaned);
    buf = '';
  };

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const prev = i > 0 ? input[i - 1] : '';
    const next = i + 1 < input.length ? input[i + 1] : '';

    // Escaped character
    if (ch === '\\' && next === '$') {
      buf += '\\$';
      i += 1;
      continue;
    }

    // \( ... \) and \[ ... \]
    if (ch === '\\' && next === '(' && !inInlineDollar && !inDisplayDollar) {
      inLatexInline = true;
      buf += '\\(';
      i += 1;
      continue;
    }
    if (ch === '\\' && next === ')' && inLatexInline) {
      inLatexInline = false;
      buf += '\\)';
      i += 1;
      continue;
    }
    if (ch === '\\' && next === '[' && !inInlineDollar && !inDisplayDollar) {
      inLatexDisplay = true;
      buf += '\\[';
      i += 1;
      continue;
    }
    if (ch === '\\' && next === ']' && inLatexDisplay) {
      inLatexDisplay = false;
      buf += '\\]';
      i += 1;
      continue;
    }

    // $$ ... $$
    if (ch === '$' && next === '$' && !inInlineDollar && !inLatexInline && !inLatexDisplay) {
      inDisplayDollar = !inDisplayDollar;
      buf += '$$';
      i += 1;
      continue;
    }

    // $ ... $
    if (ch === '$' && prev !== '\\' && !inDisplayDollar && !inLatexInline && !inLatexDisplay) {
      inInlineDollar = !inInlineDollar;
      buf += ch;
      continue;
    }

    const inMath = inInlineDollar || inDisplayDollar || inLatexInline || inLatexDisplay;

    if (!inMath) {
      if (ch === '(') parenDepth += 1;
      else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
      else if (ch === '[') bracketDepth += 1;
      else if (ch === ']' && bracketDepth > 0) bracketDepth -= 1;
      else if (ch === '{') braceDepth += 1;
      else if (ch === '}' && braceDepth > 0) braceDepth -= 1;
    }

    const atTopLevel =
      !inMath && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0;

    if (atTopLevel && (ch === ';' || ch === '\n')) {
      flush();
      continue;
    }

    buf += ch;
  }

  flush();
  return parts;
}

/**
 * Extracts a short human-readable case label before the first top-level `:`,
 * e.g. "Атвуд: $a = ...$" -> { label: "Атвуд", content: "$a = ...$" }.
 * Leaves math expressions, ratios, and long prose untouched.
 */
function extractLabel(part: string): BridgeLine {
  let inMath = false;
  let parenDepth = 0;
  let colonIdx = -1;

  for (let i = 0; i < part.length; i++) {
    const ch = part[i];
    const prev = i > 0 ? part[i - 1] : '';
    if (ch === '$' && prev !== '\\') {
      inMath = !inMath;
      continue;
    }
    if (inMath) continue;
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if (ch === ':' && parenDepth === 0) {
      // Must be followed by whitespace (avoid ratios like 1:2)
      if (i + 1 < part.length && /\s/.test(part[i + 1])) {
        colonIdx = i;
        break;
      }
    }
  }

  if (colonIdx === -1) {
    return { content: capitalizeLeadingWord(part) };
  }

  const rawLabel = part.slice(0, colonIdx).trim();
  const rawBody = part.slice(colonIdx + 1).trim();

  if (!rawLabel || !rawBody) {
    return { content: capitalizeLeadingWord(part) };
  }

  // Only treat as a label if concise, has Cyrillic prose, and isn't a formula
  const looksLikeFormula =
    rawLabel.includes('$') ||
    rawLabel.includes('\\') ||
    rawLabel.includes('⇒') ||
    rawLabel.includes('→');

  // Allow "=" only inside parentheses, e.g. "Перетягування (S₁l₁ = S₂l₂)"
  const outsideParens = rawLabel.replace(/\([^)]*\)/g, '');
  const hasTopLevelEquals = outsideParens.includes('=');
  const cyrillicCount = (rawLabel.match(/[А-Яа-яІіЇїЄєҐґ]/g) ?? []).length;

  if (
    rawLabel.length > 42 ||
    looksLikeFormula ||
    hasTopLevelEquals ||
    cyrillicCount < 2
  ) {
    return { content: capitalizeLeadingWord(part) };
  }

  return {
    label: capitalizeLeadingWord(rawLabel),
    content: rawBody,
  };
}

/**
 * Parses an algebraic bridge / derivation string into clean vertical lines
 * suitable for step-by-step display without breaking LaTeX or parenthetical notes.
 */
export function splitBridgeLines(input: string): BridgeLine[] {
  if (!input || !input.trim()) return [];
  const rawParts = splitTopLevelBridgeParts(input);
  return rawParts.map(extractLabel);
}
