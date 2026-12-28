import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasMathActivity,
  hasMathActivityFromRaw,
  hasPhysicsActivity,
  hasPhysicsActivityFromRaw,
  hasVariantProgressEntries,
  parseHubTabHash,
  resolvePreferredSubject,
} from './introGate.ts';

test('empty or restarted progress keeps new user on intro tab', () => {
  assert.equal(hasMathActivityFromRaw(null, null), false);
  assert.equal(
    hasMathActivityFromRaw(
      JSON.stringify({ completedTestIds: [], attempts: {}, sessionHistory: [] }),
      JSON.stringify({ '2026_demo': { answers: {}, updatedAt: 1 } })
    ),
    false
  );
  assert.equal(
    hasPhysicsActivityFromRaw(
      JSON.stringify({ completedTestIds: [], learnedTemplateIds: [] }),
      JSON.stringify({ totalAnswered: 0, solvedTaskIds: [], variantAnswers: {} }),
      JSON.stringify({ '2026_1': {} })
    ),
    false
  );
  assert.equal(hasVariantProgressEntries('{bad json'), false);
});

test('detects activity after solving tasks or partial test answers', () => {
  assert.equal(
    hasMathActivityFromRaw(null, JSON.stringify({ '2026_demo': { answers: { t1: { ans: 'А' } } } })),
    true
  );
  assert.equal(
    hasMathActivity({ completedTestIds: [], attempts: { '2026_demo#1': {} }, sessionHistory: [] }, null),
    true
  );
  assert.equal(
    hasPhysicsActivityFromRaw(null, null, JSON.stringify({ '2026_1': { p1: 'Б' } })),
    true
  );
  assert.equal(
    hasPhysicsActivity(
      {
        summary: { completedTestsCount: 0, learnedTemplatesCount: 0, trainerAnsweredCount: 2 },
        trainer: { variantAnswers: {} },
      },
      null
    ),
    true
  );
});

test('parses hashes and resolves preferred subject', () => {
  assert.equal(parseHubTabHash('#intro'), 'intro');
  assert.equal(parseHubTabHash('#START'), 'intro');
  assert.equal(parseHubTabHash('#physics'), 'physics');
  assert.equal(parseHubTabHash(''), null);
  assert.equal(resolvePreferredSubject('physics', true, true), 'physics');
  assert.equal(resolvePreferredSubject(null, false, true), 'physics');
  assert.equal(resolvePreferredSubject(null, true, false), 'math');
});
