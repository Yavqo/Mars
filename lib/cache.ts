/**
 * A small in-memory cache for answers that are expensive to compute and fine to reuse for a minute: search results
 * and suggestions, which otherwise send every identical search to the database again.
 *
 * - Entries live for their own `ttlMs`; a ttl of 0 switches caching off and just runs `load`.
 * - The same key asked for while it is still being loaded shares one `load`, so a hot search that has just expired
 *   is computed once however many people ask at that moment.
 * - At most `max` entries are kept: expired ones go first, then the ones used longest ago.
 * - A load that throws is not cached, and the error reaches every caller.
 *
 * The cache lives in one server process, so several instances keep several caches. That costs a few repeated
 * loads, nothing more. Values are returned as loaded, so callers must not change them in place.
 */
type Entry = { at: number; ttl: number; v: unknown };

const g = globalThis as unknown as {
  __marsMemo?: Map<string, Entry>;
  __marsMemoLoading?: Map<string, Promise<unknown>>;
};

export async function memoize<T>(key: string, ttlMs: number, load: () => Promise<T>, max = 500): Promise<T> {
  if (!(ttlMs > 0)) return load();
  const memo = (g.__marsMemo ??= new Map());
  const now = Date.now();
  const hit = memo.get(key);
  if (hit && now - hit.at < hit.ttl) {
    // Re-insert so the Map's order is "least recently used first" when it is time to evict.
    memo.delete(key);
    memo.set(key, hit);
    return hit.v as T;
  }
  const loading = (g.__marsMemoLoading ??= new Map());
  const pending = loading.get(key);
  if (pending) return (await pending) as T;

  const p = load()
    .then((v) => {
      memo.set(key, { at: Date.now(), ttl: ttlMs, v });
      return v;
    })
    .finally(() => loading.delete(key));
  loading.set(key, p);
  await p;
  if (memo.size > max) {
    const at = Date.now();
    for (const [k, e] of memo) if (at - e.at >= e.ttl) memo.delete(k);
    for (const k of memo.keys()) {
      if (memo.size <= max) break;
      memo.delete(k);
    }
  }
  return memo.get(key)!.v as T;
}
