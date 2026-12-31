// Checks the daily reading: list sizes, passage length and the date → pair rule.
//   node --experimental-strip-types scripts/life/test-readings.ts
import assert from 'node:assert/strict';

const file = new URL('../../src/lib/life/shared/readings.ts', import.meta.url).href;
const { DOGS, POWER, READINGS_START, readingFor } = (await import(file)) as typeof import('../../src/lib/life/shared/readings');

const words = (parts: string[]) => parts.join(' ').split(/\s+/).length;
const plus = (n: number) => new Date(Date.parse(`${READINGS_START}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

assert.equal(POWER.length, 48);
assert.equal(DOGS.length, 48);
for (const p of POWER) assert.ok(words([...p.body, p.tryIt]) <= 120, `${p.title}: ${words([...p.body, p.tryIt])} words`);
for (const d of DOGS) {
  assert.ok(words(d.body) <= 120, `${d.title}: ${words(d.body)} words`);
  assert.match(d.url, /^https:\/\//);
}
for (const list of [POWER, DOGS]) assert.equal(new Set(list.map((x) => x.title)).size, 48, 'titles are unique');
assert.equal(new Set(DOGS.map((d) => d.url)).size, 48, 'reports are unique');

assert.equal(readingFor(plus(-1)), null);
assert.equal(readingFor('not-a-date'), null);
assert.equal(readingFor(READINGS_START)?.law, 1);
assert.equal(readingFor(plus(47))?.law, 48);
assert.deepEqual(readingFor(plus(48)), readingFor(READINGS_START));
const round = Array.from({ length: 48 }, (_, i) => readingFor(plus(i))!);
assert.equal(new Set(round.map((r) => r.power.title)).size, 48);
assert.equal(new Set(round.map((r) => r.dog.title)).size, 48);
console.log('readings: all checks passed');
