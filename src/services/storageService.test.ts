import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ApiSqliteStorageAdapter,
  formatLogicalKey,
  parseStorageKey,
} from './storageService.ts';

test('parseStorageKey and formatLogicalKey isolate namespaces cleanly', () => {
  assert.deepEqual(parseStorageKey('math_state_v2'), { namespace: 'math', key: 'state_v2' });
  assert.deepEqual(parseStorageKey('math_variant_progress_v1'), {
    namespace: 'math',
    key: 'variant_progress_v1',
  });
  assert.deepEqual(parseStorageKey('physics_trainer_progress_v1'), {
    namespace: 'physics',
    key: 'trainer_progress_v1',
  });
  assert.deepEqual(parseStorageKey('nmt_math_lab_progress_v1'), {
    namespace: 'math',
    key: 'legacy_progress_v1',
  });
  assert.deepEqual(parseStorageKey('active_subject_v1'), {
    namespace: 'shared',
    key: 'active_subject_v1',
  });

  assert.equal(formatLogicalKey('math', 'state_v2'), 'math_state_v2');
  assert.equal(formatLogicalKey('math', 'variant_progress_v1'), 'math_variant_progress_v1');
  assert.equal(formatLogicalKey('math', 'legacy_progress_v1'), 'nmt_math_lab_progress_v1');
  assert.equal(formatLogicalKey('physics', 'official_answers_v1'), 'physics_official_answers_v1');
  assert.equal(formatLogicalKey('shared', 'active_subject_v1'), 'active_subject_v1');
});

test('ApiSqliteStorageAdapter deduplicates echo-writes and migrates legacy keys once', async () => {
  const requests: Array<{ url: string; method: string; body?: any }> = [];
  const legacyCloud = new Map<string, string>([
    ['nmt_hub_math_state_v2', '{"completedTestIds":["2024"]}'],
    ['nmt_hub_physics_trainer_progress_v1', '{"variantAnswers":{}}'],
  ]);

  const adapter = new ApiSqliteStorageAdapter({
    prefix: 'nmt_hub_',
    debounceMs: 10,
    getInitData: () => 'signed_init_data',
    readLegacyCloudItem: async (fullKey) => legacyCloud.get(fullKey) ?? null,
    readLegacyLocalItem: () => null,
    fetchImpl: async (url, init) => {
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({ url: String(url), method: init?.method || 'GET', body });
      if (String(url).endsWith('/api/storage') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });

  const hydrated = await adapter.getItem('math_state_v2');
  assert.equal(hydrated, '{"completedTestIds":["2024"]}');
  assert.equal(await adapter.getItem('physics_trainer_progress_v1'), '{"variantAnswers":{}}');

  const migrationCall = requests.find((r) => r.url.endsWith('/api/storage/batch'));
  assert.ok(migrationCall);
  assert.equal(migrationCall.body.onlyIfMissing, true);
  assert.ok(
    migrationCall.body.items.some(
      (i: any) => i.namespace === 'shared' && i.key === 'migrated_from_cloud_v1'
    )
  );

  // Echo-write of identical value must NOT trigger a network call
  const before = requests.length;
  await adapter.setItem('math_state_v2', '{"completedTestIds":["2024"]}');
  await adapter.flush();
  assert.equal(requests.length, before);

  // Real change triggers debounced batch write scoped to physics namespace
  await adapter.setItem('physics_trainer_progress_v1', '{"variantAnswers":{"1":"A"}}');
  await adapter.flush();
  assert.equal(requests.length, before + 1);
  assert.equal(requests.at(-1)?.body.items[0].namespace, 'physics');
  assert.equal(requests.at(-1)?.body.items[0].key, 'trainer_progress_v1');
});

test('ApiSqliteStorageAdapter works in SSR/Node without window', async () => {
  const adapter = new ApiSqliteStorageAdapter({
    getInitData: () => null,
    fetchImpl: async () => new Response('[]', { status: 200 }),
  });
  assert.equal(await adapter.getItem('math_state_v2'), null);
  await adapter.setItem('math_state_v2', '{"a":1}');
  assert.equal(await adapter.getItem('math_state_v2'), '{"a":1}');
  await adapter.removeItem('math_state_v2');
  assert.equal(await adapter.getItem('math_state_v2'), null);
});
