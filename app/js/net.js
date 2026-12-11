// Polite data layer: token-bucket rate limiter per host, stale-while-revalidate cache
// (memory + localStorage, LRU-trimmed), exponential back-off on 429/5xx honouring Retry-After.
// It never invents data: a failed call with no cached copy surfaces as an error to the UI.
const PREFIX = 'coinbuddy/v1/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Bucket {
  constructor(capacity, refillMs, now = () => Date.now()) {
    this.capacity = capacity; this.refillMs = refillMs; this.now = now;
    this.tokens = capacity; this.t = now(); this.q = Promise.resolve();
  }
  refill() { const n = this.now(); const add = (n - this.t) / this.refillMs; if (add > 0) { this.tokens = Math.min(this.capacity, this.tokens + add); this.t = n; } }
  delayFor() { this.refill(); return this.tokens >= 1 ? 0 : Math.ceil((1 - this.tokens) * this.refillMs); }
  take() { this.refill(); this.tokens -= 1; }
  acquire() {
    const p = this.q.then(async () => { let d; while ((d = this.delayFor()) > 0) await wait(d); this.take(); });
    this.q = p.catch(() => {}); return p;
  }
}

export const sources = {
  gt: { name: 'CoinGecko on-chain (GeckoTerminal)', bucket: new Bucket(4, 2300), state: 'idle', note: '', at: 0 },
  cg: { name: 'CoinGecko API', bucket: new Bucket(3, 3000), state: 'idle', note: '', at: 0 },
  rpc: { name: 'Solana RPC', bucket: new Bucket(4, 800), state: 'idle', note: '', at: 0 },
};
const subs = new Set();
export function watchSources(fn) { subs.add(fn); fn(sources); return () => subs.delete(fn); }
function mark(src, state, note = '', at) { const s = sources[src]; s.state = state; s.note = note; if (at) s.at = at; subs.forEach((f) => f(sources)); }

const mem = new Map();
function load(key) {
  if (mem.has(key)) return mem.get(key);
  try { const v = JSON.parse(localStorage.getItem(PREFIX + key)); if (v) mem.set(key, v); return v; } catch { return null; }
}
function save(key, data) {
  const v = { at: Date.now(), data }; mem.set(key, v);
  const s = JSON.stringify(v);
  for (let i = 0; i < 4; i++) { try { localStorage.setItem(PREFIX + key, s); return; } catch { trim(); } }
}
function trim() {
  const ks = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PREFIX + 'c:')) { let at = 0; try { at = JSON.parse(localStorage.getItem(k)).at; } catch {} ks.push([k, at]); } }
  ks.sort((a, b) => a[1] - b[1]).slice(0, Math.max(1, ks.length >> 2)).forEach(([k]) => localStorage.removeItem(k));
}

export function backoffMs(attempt, retryAfter) {
  const base = Math.min(30000, 2000 * 2 ** attempt);
  const ra = Number(retryAfter) * 1000;
  return Number.isFinite(ra) && ra > base ? ra : base;
}

async function fetchJSON(src, url, init) {
  for (let a = 0; a < 5; a++) {
    await sources[src].bucket.acquire();
    mark(src, 'loading', a ? 'retry ' + a : 'fetching');
    let res;
    try { res = await fetch(url, init); }
    catch { const ms = backoffMs(a); mark(src, 'retry', 'network hiccup, retrying in ' + Math.round(ms / 1000) + 's'); await wait(ms); continue; }
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) {
      const ms = backoffMs(a, res.headers.get('retry-after'));
      mark(src, 'retry', (res.status === 429 ? 'busy (429)' : 'HTTP ' + res.status) + ', retrying in ' + Math.round(ms / 1000) + 's');
      await wait(ms); continue;
    }
    const e = new Error('HTTP ' + res.status); e.status = res.status; throw e;
  }
  throw new Error('gave up after 5 tries');
}

const pending = new Map();
// get(src, url, ttl): returns { data, at, origin: 'live' | 'cache' | 'stale' }
export function get(src, url, ttl = 60000, init) {
  const key = 'c:' + url + (init?.body || '');
  const hit = load(key);
  if (hit && Date.now() - hit.at < ttl) { mark(src, 'cached', '', hit.at); return Promise.resolve({ data: hit.data, at: hit.at, origin: 'cache' }); }
  if (pending.has(key)) return pending.get(key);
  const p = fetchJSON(src, url, init)
    .then((data) => { save(key, data); const at = Date.now(); mark(src, 'live', '', at); return { data, at, origin: 'live' }; })
    .catch((e) => {
      if (hit && e.status !== 404 && e.status !== 400) { mark(src, 'stale', 'showing saved copy', hit.at); return { data: hit.data, at: hit.at, origin: 'stale' }; }
      mark(src, 'error', e.message); throw e;
    })
    .finally(() => pending.delete(key));
  pending.set(key, p); return p;
}

export const prefs = {
  read(k, d) { try { const v = localStorage.getItem(PREFIX + 'p:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  write(k, v) { try { localStorage.setItem(PREFIX + 'p:' + k, JSON.stringify(v)); } catch {} },
};
