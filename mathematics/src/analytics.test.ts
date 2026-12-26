import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TASKS_DATA } from './data/allTasks';
import { PROGRAM_TOPICS } from './data/types';
import {
  ALL_SECTIONS,
  parseTestYear,
  getUniqueTests,
  getTemplateCatalog,
  getGreedyPlan,
  getProgramAudit,
  computeTrendsAnalytics,
  computeForecastModel,
  generatePredictedVariant,
} from './analytics';

describe('NMT Mathematics Analytics Engine', () => {
  it('loads complete 2007-2026 dataset with valid schema', () => {
    assert.equal(TASKS_DATA.length, 1627);
    const tests = getUniqueTests(TASKS_DATA);
    assert.equal(tests.length, 53);

    const seenPairs = new Set<string>();
    for (const t of TASKS_DATA) {
      assert.ok(parseTestYear(t.testId) >= 2007, `Invalid year in ${t.testId}`);
      assert.ok(t.qNum >= 1 && t.qNum <= 38, `Invalid qNum ${t.qNum}`);
      assert.ok(ALL_SECTIONS.includes(t.section), `Invalid section ${t.section}`);
      assert.ok(t.template_id.trim().length > 2);
      const key = `${t.testId}#${t.qNum}`;
      assert.ok(!seenPairs.has(key), `Duplicate task ${key}`);
      seenPairs.add(key);
    }
  });

  it('parses years accurately from testId strings', () => {
    assert.equal(parseTestYear('2018_main'), 2018);
    assert.equal(parseTestYear('2021_demo'), 2021);
    assert.equal(parseTestYear('2026_session2'), 2026);
    assert.equal(parseTestYear('unknown'), 0);
  });

  it('computes greedy plan until 100% saturation monotonically', () => {
    const planEmpty = getGreedyPlan(TASKS_DATA, []);
    assert.ok(planEmpty.totalUniqueTemplates >= 200);
    assert.equal(planEmpty.learnedCount, 0);
    assert.equal(planEmpty.remainingCount, planEmpty.totalUniqueTemplates);
    assert.ok(planEmpty.stepsToSaturation > 0);
    assert.ok(planEmpty.recommendedNext !== null);

    // Saturation check: last step reaches totalUniqueTemplates
    const lastStep = planEmpty.steps[planEmpty.steps.length - 1];
    assert.equal(lastStep.cumulativeLearned, planEmpty.totalUniqueTemplates);
    assert.equal(lastStep.cumulativePct, 100);

    // Monotonic non-increasing newCount per greedy step
    for (let i = 1; i < planEmpty.steps.length; i++) {
      assert.ok(
        planEmpty.steps[i - 1].newCount >= planEmpty.steps[i].newCount,
        'Greedy step newCount should be non-increasing'
      );
    }

    // Completing recommended first test reduces remaining count by exact newCount
    const firstId = planEmpty.recommendedNext!.testId;
    const planAfterOne = getGreedyPlan(TASKS_DATA, [firstId]);
    assert.equal(planAfterOne.learnedCount, planEmpty.recommendedNext!.newCount);
    assert.equal(
      planAfterOne.remainingCount,
      planEmpty.totalUniqueTemplates - planEmpty.recommendedNext!.newCount
    );

    // Completing all tests leaves 0 steps to saturation
    const allIds = getUniqueTests(TASKS_DATA).map((t) => t.testId);
    const planDone = getGreedyPlan(TASKS_DATA, allIds);
    assert.equal(planDone.remainingCount, 0);
    assert.equal(planDone.stepsToSaturation, 0);
    assert.equal(planDone.recommendedNext, null);
  });

  it('builds template catalog and tracks learned flags', () => {
    const catNone = getTemplateCatalog(TASKS_DATA, []);
    assert.ok(catNone.every((c) => !c.learned));
    const catOne = getTemplateCatalog(TASKS_DATA, ['2026_session1']);
    assert.ok(catOne.some((c) => c.learned));
    assert.ok(catOne.some((c) => c.hasTrick));
  });

  it('audits official program topics and identifies white spots', () => {
    const audit = getProgramAudit(TASKS_DATA, PROGRAM_TOPICS, []);
    assert.equal(audit.totalTopics, PROGRAM_TOPICS.length);
    assert.ok(audit.coveredTopics >= 20);
    assert.ok(audit.gapSubtopics >= 5, 'Should surface genuinely untested official subtopics');
    assert.equal(audit.coveredSubtopics + audit.gapSubtopics, audit.totalSubtopics);
  });

  it('computes dynamic year trends, insights, evolution, and 22-slot NMT matrix', () => {
    const trends = computeTrendsAnalytics(TASKS_DATA);
    assert.equal(trends.minYear, 2007);
    assert.equal(trends.maxYear, 2026);
    assert.deepEqual(
      trends.years,
      [
        2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016,
        2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026,
      ]
    );
    assert.equal(trends.modernNmtTestsCount, 11);

    // Dormancy insight
    assert.ok(trends.longestDormancy.gapYears >= 15);
    assert.ok(trends.longestDormancy.toYear > trends.longestDormancy.fromYear);

    // Masking king
    assert.ok(trends.maskingKing.uniqueDecorationsCount >= 15);
    assert.ok(trends.maskingKing.decorations.length === trends.maskingKing.uniqueDecorationsCount);

    // Archive ghosts
    assert.equal(trends.ghostStats.recentYears.length, 3);
    assert.ok(trends.ghostStats.totalGhostTasks > 0);
    assert.ok(trends.ghostStats.avgGhostsPerTest > 0);

    // Section evolution sums to ~100% per year
    assert.equal(trends.sectionEvolution.length, 20);
    for (const pt of trends.sectionEvolution) {
      const sum = Math.round((pt.algebraPct + pt.geometryPct) * 10) / 10;
      assert.ok(Math.abs(sum - 100) <= 0.2, `Year ${pt.year} pct sum=${sum}`);
    }

    // 22-slot NMT matrix
    assert.equal(trends.nmtMatrix.length, 22);
    assert.equal(trends.nmtMatrix[15].formatGroup, 'matching');
    assert.equal(trends.nmtMatrix[18].formatGroup, 'short');
    assert.equal(trends.nmtMatrix[21].isParameterSlot, true);
  });

  it('generates 22-slot NMT forecast model and deterministic seeded variants', () => {
    const model = computeForecastModel(TASKS_DATA);
    assert.equal(model.targetYear, 2027);
    assert.equal(model.slots.length, 22);
    for (const slot of model.slots) {
      assert.ok(slot.top3.length >= 1 && slot.top3.length <= 3);
      for (const cand of slot.top3) {
        assert.ok(cand.confidencePct > 0 && cand.confidencePct <= 100);
        assert.ok(cand.rationale.length > 5);
      }
    }

    const v1 = generatePredictedVariant(model, 42);
    const v2 = generatePredictedVariant(model, 42);
    const v3 = generatePredictedVariant(model, 1337);
    assert.equal(v1.slots.length, 22);
    assert.deepEqual(
      v1.slots.map((s) => s.selected.template_id),
      v2.slots.map((s) => s.selected.template_id)
    );
    const diffs = v1.slots.filter((s, idx) => s.selected.template_id !== v3.slots[idx].selected.template_id).length;
    assert.ok(diffs >= 1, 'Different seeds should produce distinct simulated variants');
    assert.ok(/параметр/i.test(v1.slots[21].selected.template_id), 'Slot 22 must be a parameter task');
  });
});
