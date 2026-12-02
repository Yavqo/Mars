const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadCache() {
  const source = fs.readFileSync(path.join(__dirname, '..', 'lib/cache.ts'), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  // A clock the tests move by hand, and a fresh global so each test starts with an empty cache.
  const clock = { now: 1_000_000 };
  class Clock extends Date { static now() { return clock.now; } }
  vm.runInNewContext(compiled, { module, exports: module.exports, Date: Clock, Map, Promise, Number, Error }, { filename: 'cache.ts' });
  return { ...module.exports, clock };
}

const tick = (ms) => new Promise((r) => setTimeout(r, ms));

test('a ttl of 0 runs the load every time', async () => {
  const { memoize } = loadCache();
  let n = 0;
  const load = async () => ++n;
  assert.equal(await memoize('k', 0, load), 1);
  assert.equal(await memoize('k', 0, load), 2);
});

test('the second ask for the same key is served from memory', async () => {
  const { memoize } = loadCache();
  let n = 0;
  const load = async () => ({ n: ++n });
  assert.deepEqual((await memoize('k', 1000, load)).n, 1);
  assert.deepEqual((await memoize('k', 1000, load)).n, 1);
  assert.deepEqual((await memoize('other', 1000, load)).n, 2, 'a different key is a different entry');
});

test('an entry is used again once its time is over', async () => {
  const { memoize, clock } = loadCache();
  let n = 0;
  const load = async () => ++n;
  await memoize('k', 1000, load);
  clock.now += 999;
  assert.equal(await memoize('k', 1000, load), 1);
  clock.now += 1;
  assert.equal(await memoize('k', 1000, load), 2);
});

test('asks that arrive while a load is running share that one load', async () => {
  const { memoize } = loadCache();
  let n = 0;
  const load = () => { n++; return new Promise((r) => setTimeout(() => r(n), 5)); };
  const all = await Promise.all([memoize('k', 1000, load), memoize('k', 1000, load), memoize('k', 1000, load)]);
  assert.deepEqual(all, [1, 1, 1]);
  assert.equal(n, 1);
  // The shared load is forgotten once it has finished, so a later miss starts a new one.
  await tick(0);
});

test('a load that fails is not kept, and the error reaches the caller', async () => {
  const { memoize } = loadCache();
  let fail = true;
  const load = async () => { if (fail) throw new Error('db down'); return 'ok'; };
  await assert.rejects(memoize('k', 1000, load), /db down/);
  fail = false;
  assert.equal(await memoize('k', 1000, load), 'ok');
});

test('no more than max entries are kept, the least recently used go first', async () => {
  const { memoize } = loadCache();
  let n = 0;
  const load = async () => ++n;
  await memoize('a', 1000, load, 2);
  await memoize('b', 1000, load, 2);
  await memoize('a', 1000, load, 2); // touched again, so b is now the oldest
  await memoize('c', 1000, load, 2); // over the limit of 2
  assert.equal(await memoize('a', 1000, load, 2), 1, 'a was used lately and is still there');
  assert.equal(await memoize('b', 1000, load, 2), 4, 'b was evicted and loaded again');
});

test('every caller is handed the same object, which is why callers copy what they change', async () => {
  const { memoize } = loadCache();
  const value = { list: [1] };
  const unused = async () => ({ list: [9] });
  await memoize('k', 1000, async () => value);
  assert.equal(await memoize('k', 1000, unused), value);
});
