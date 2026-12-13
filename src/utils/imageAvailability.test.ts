import test from 'node:test';
import assert from 'node:assert/strict';
import { createAvailabilityProbe } from './imageAvailability';

test('a transient failure can be retried and a successful probe is shared', async () => {
  let calls = 0;
  const probe = createAvailabilityProbe((async () => {
    calls++;
    if (calls === 1) throw new Error('offline');
    return new Response(JSON.stringify({ enabled: true }), { status: 200 });
  }) as typeof fetch);
  assert.equal(await probe(), 'error');
  assert.equal(await probe(), 'available');
  assert.equal(await probe(), 'available');
  assert.equal(calls, 2);
});

test('a confirmed disabled environment remains disabled without repeated probes', async () => {
  let calls = 0;
  const probe = createAvailabilityProbe((async () => {
    calls++;
    return new Response(JSON.stringify({ enabled: false }), { status: 200 });
  }) as typeof fetch);
  assert.equal(await probe(), 'unavailable');
  assert.equal(await probe(), 'unavailable');
  assert.equal(calls, 1);
});
