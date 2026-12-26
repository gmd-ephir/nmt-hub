import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { splitBridgeLines } from './formatTrick';
import { hasBalancedMathDelimiters } from './math';

test('splitBridgeLines splits semicolon-separated examples into vertical lines with labels', () => {
  const input =
    'Назустріч: $v_{\\text{відн}} = v_{1} + v_{2}$; навздогін: |v₁ − v₂|; перпендикулярно: $\\sqrt{v_{1}^{2} + v_{2}^{2}}$';
  const lines = splitBridgeLines(input);
  assert.equal(lines.length, 3);
  assert.deepEqual(lines[0], {
    label: 'Назустріч',
    content: '$v_{\\text{відн}} = v_{1} + v_{2}$',
  });
  assert.deepEqual(lines[1], {
    label: 'Навздогін',
    content: '|v₁ − v₂|',
  });
  assert.deepEqual(lines[2], {
    label: 'Перпендикулярно',
    content: '$\\sqrt{v_{1}^{2} + v_{2}^{2}}$',
  });
});

test('splitBridgeLines does not split inside parentheses or math delimiters', () => {
  const parenInput =
    'За II постулатом СТВ швидкість світла у вакуумі інваріантна (не залежить від руху джерела; релятивістське додавання дає $\\frac{v_1 + c}{1 + v_1 c / c^2} = c$)';
  const lines = splitBridgeLines(parenInput);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].label, undefined);

  const mathSemiInput = 'Перший: $a = 1; b = 2$; другий: $c = 3$';
  const mathLines = splitBridgeLines(mathSemiInput);
  assert.equal(mathLines.length, 2);
  assert.equal(mathLines[0].content, '$a = 1; b = 2$');
  assert.equal(mathLines[1].label, 'Другий');
});

test('splitBridgeLines allows parenthetical condition inside label and ignores formula prefixes', () => {
  const input =
    'Шліфування діаметра: $R_{2}/R_{1} = (l_{2}/l_{1}) \\cdot (d_{1}/d_{2})^{2}$; перетягування (S₁l₁ = S₂l₂): $R_{2}/R_{1} = (l_{2}/l_{1})^{2}$';
  const lines = splitBridgeLines(input);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].label, 'Шліфування діаметра');
  assert.equal(lines[1].label, 'Перетягування (S₁l₁ = S₂l₂)');

  const formulaPrefix =
    '$P = UI$ і $I = \\frac{U}{R} \\Rightarrow P = \\frac{U^2}{R}$: при $U = \\text{const}$ менший опір дає більше тепла!';
  const formulaLines = splitBridgeLines(formulaPrefix);
  assert.equal(formulaLines.length, 1);
  assert.equal(formulaLines[0].label, undefined);
});

test('splitBridgeLines preserves balanced LaTeX delimiters across all database templates', () => {
  const dbPath = resolve(process.cwd(), 'src/data/database.json');
  const db = JSON.parse(readFileSync(dbPath, 'utf8')) as {
    templates: Array<{ id: string; mathTrick: { derivation: string } | null }>;
  };

  let multiLineCount = 0;
  for (const tpl of db.templates) {
    if (!tpl.mathTrick?.derivation) continue;
    if (!hasBalancedMathDelimiters(tpl.mathTrick.derivation)) continue;
    const lines = splitBridgeLines(tpl.mathTrick.derivation);
    assert.ok(lines.length >= 1, `${tpl.id} produced zero lines`);
    if (lines.length >= 2) multiLineCount += 1;
    for (const line of lines) {
      assert.ok(
        hasBalancedMathDelimiters(line.content),
        `${tpl.id} line has unbalanced math delimiters: ${line.content}`,
      );
    }
  }
  assert.ok(multiLineCount >= 50, `Expected >=50 multi-line bridges, got ${multiLineCount}`);
});
