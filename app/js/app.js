// CoinBuddy: hash-routed views (feed, coin card, watchlist + what-if, wallet check).
import { watchSources, prefs } from './net.js';
import * as G from './gecko.js';
import * as P from './plain.js';
import { spark, bulb, meter } from './draw.js';
import { lookup, classify, connectBrowserWallet, EXAMPLE } from './wallet.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view');
const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? s + 's ago' : Math.round(s / 60) + 'm ago'; };
const img = (t) => t.image ? '<img class="av" src="' + esc(t.image) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<span class="av ph">' + esc((t.symbol || '?').slice(0, 2)) + '</span>';
const chip = (v) => '<span class="chg ' + (v == null ? '' : v >= 0 ? 'up' : 'down') + '">' + P.pct(v) + '</span>';
const originTag = (r) => '<span class="origin ' + r.origin + '">' + (r.origin === 'live' ? 'Live' : r.origin === 'cache' ? 'Saved ' + ago(r.at) : 'Offline copy ' + ago(r.at)) + '</span>';

// ---- source status pills
watchSources((s) => {
  $('#status').innerHTML = Object.entries(s).filter(([k, v]) => v.state !== 'idle' || k !== 'rpc').map(([k, v]) =>
    '<span class="pill ' + v.state + '" title="' + esc(v.name + (v.note ? ': ' + v.note : '')) + '"><i></i>' + (k === 'gt' ? 'On-chain' : k === 'cg' ? 'CoinGecko' : 'Solana') + ' · ' + ({ idle: 'ready', loading: 'loading', live: 'live', cached: 'saved', retry: 'retrying', stale: 'offline copy', error: 'error' }[v.state]) + '</span>').join('');
});

// ---- watchlist
const WL = { all: () => prefs.read('watch', []), has: (m) => WL.all().some((x) => x.mint === m),
  toggle(t) { const l = WL.all(); const i = l.findIndex((x) => x.mint === t.mint); if (i >= 0) l.splice(i, 1); else l.unshift({ mint: t.mint, symbol: t.symbol, name: t.name, image: t.image }); prefs.write('watch', l.slice(0, 30)); return i < 0; } };
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-star]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const t = JSON.parse(b.dataset.star); const on = WL.toggle(t);
  document.querySelectorAll('[data-star]').forEach((x) => { if (JSON.parse(x.dataset.star).mint === t.mint) { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); } });
  toast(on ? 'Saved ' + t.symbol + ' to your watchlist' : 'Removed ' + t.symbol);
});
const star = (t) => { const on = WL.has(t.mint); return '<button class="star ' + (on ? 'on' : '') + '" aria-pressed="' + on + '" aria-label="Save to watchlist" data-star="' + esc(JSON.stringify({ mint: t.mint, symbol: t.symbol, name: t.name, image: t.image })) + '">★</button>'; };
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200); }

// ---- feed
const FILTERS = [['trending', 'Trending Now'], ['movers', 'Biggest Movers'], ['fresh', 'Fresh Launches'], ['deep', 'Deeper Pools']];
async function feedView(kind = 'trending') {
  view.innerHTML = '<section class="hero"><h1>What is moving on Solana?</h1><p>Live coins in plain English. Tap one for a “before you buy” check.</p>' + searchBox() +
    '</section><nav class="pills" role="tablist">' + FILTERS.map(([k, l]) => '<a role="tab" href="#/feed/' + k + '" class="' + (k === kind ? 'on' : '') + '">' + l + '</a>').join('') + '</nav><div id="feed" class="cards"><p class="loading">Loading live coins…</p></div>';
  wireSearch();
  try {
    let list, r;
    if (kind === 'fresh') { r = await G.feeds.fresh(); list = G.pools(r.data); }
    else if (kind === 'trending') { r = await G.feeds.trending(); list = G.pools(r.data); }
    else { r = await G.feeds.topVolume(); const r2 = await G.feeds.trending().catch(() => null); list = G.pools(r.data).concat(r2 ? G.pools(r2.data) : []); }
    list = P.feedSort(kind, G.dedupe(list)).slice(0, 18);
    if (location.hash.split('/')[2] !== kind && !(kind === 'trending' && !location.hash.split('/')[2])) return;
    $('#feed').innerHTML = '<p class="meta">' + originTag(r) + ' ' + list.length + ' coins · tap a card for the full check</p>' + list.map(card).join('');
  } catch (e) { $('#feed').innerHTML = errorBox(e); }
}
function card(t) {
  const cash = P.cashOut(1000, t.liquidity);
  return '<a class="card" href="#/coin/' + t.mint + '"><div class="row">' + img(t) + '<div class="nm"><b>' + esc(t.symbol) + '</b><small>' + esc(t.name) + '</small></div>' + star(t) + '</div>' +
    '<div class="row mid"><div><div class="px">' + P.money(t.price) + '</div>' + chip(t.chg.h24) + '</div>' + spark(P.pathFromChanges(t.price, t.chg)) + '</div>' +
    '<p class="take">' + esc(P.takeaway(t)) + '</p><div class="row foot">' + bulb(cash.light, '$1K cash-out') + '<span class="tiny">' + P.age(t.created).label + ' · ' + esc(t.dex) + '</span></div></a>';
}
function errorBox(e) { return '<div class="err">Could not load live data right now (' + esc(e.message) + '). Nothing is shown instead of guessing. <button onclick="location.reload()">Try again</button></div>'; }

// ---- search
function searchBox(v = '') { return '<form id="sf" class="search" role="search"><input id="q" autocomplete="off" placeholder="Search a coin name, symbol or paste a mint address" value="' + esc(v) + '" aria-label="Search coins"><button>Check</button></form><div id="results"></div>'; }
function wireSearch() {
  const q = $('#q'), out = $('#results'); let h;
  const run = async () => {
    const s = q.value.trim(); if (s.length < 2) { out.innerHTML = ''; return; }
    if (P.isMint(s)) { out.innerHTML = '<a class="res" href="#/coin/' + s + '">Open mint ' + esc(s.slice(0, 6)) + '…' + esc(s.slice(-4)) + ' →</a>'; return; }
    out.innerHTML = '<p class="tiny">Searching…</p>';
    try { const r = await G.search(s); const list = G.dedupe(G.pools(r.data).sort((a, b) => (b.vol24 || 0) - (a.vol24 || 0))).slice(0, 6);
      if (q.value.trim() !== s) return;
      out.innerHTML = list.length ? list.map((t) => '<a class="res" href="#/coin/' + t.mint + '">' + img(t) + '<b>' + esc(t.symbol) + '</b><span>' + esc(t.name) + '</span><em>' + P.money(t.price) + '</em></a>').join('') : '<p class="tiny">No Solana coins found for “' + esc(s) + '”.</p>';
    } catch (e) { out.innerHTML = '<p class="tiny">Search failed: ' + esc(e.message) + '</p>'; }
  };
  q.addEventListener('input', () => { clearTimeout(h); h = setTimeout(run, 450); });
  $('#sf').addEventListener('submit', (e) => { e.preventDefault(); const s = q.value.trim(); if (P.isMint(s)) location.hash = '#/coin/' + s; else { clearTimeout(h); run().then(() => { const a = $('#results a'); if (a) location.hash = a.getAttribute('href'); }); } });
}

// ---- coin card
async function coinData(mint) {
  const pr = await G.tokenPools(mint);
  const list = G.pools(pr.data).filter((p) => p.mint === mint);
  const all = G.pools({ ...pr.data, data: pr.data.data }).length ? list : [];
  if (!list.length) throw new Error('no live Solana pools found for this coin');
  const main = list.slice().sort((a, b) => (b.liquidity || 0) - (a.liquidity || 0))[0];
  const totalLiq = list.reduce((s, p) => s + (p.liquidity || 0), 0);
  const oldest = Math.min(...list.map((p) => p.created || Infinity));
  const [info, ohlc, cg] = await Promise.all([G.tokenInfo(mint).catch(() => null), G.dailyCandles(main.pool).catch(() => null), G.cgTokenPrice(mint).catch(() => null)]);
  const t = { ...main, created: Number.isFinite(oldest) ? oldest : main.created, poolCount: list.length, totalLiq, info: info?.data?.data?.attributes || null };
  const c = ohlc ? G.candles(ohlc.data) : [];
  const cgp = cg?.data?.[mint.toLowerCase()] || cg?.data?.[mint] || null;
  return { t, c, cgp, origin: pr, all };
}
async function coinView(mint) {
  view.innerHTML = '<a class="back" href="#/feed">← Back to feed</a><div id="coin"><p class="loading">Checking this coin with live CoinGecko data…</p></div>';
  try {
    const { t, c, cgp, origin } = await coinData(mint);
    if (!location.hash.includes(mint)) return;
    const c100 = P.cashOut(100, t.liquidity), c1k = P.cashOut(1000, t.liquidity);
    const checks = P.vibe(t), verdict = P.overall(checks, c1k), a = P.age(t.created);
    const high = c.length ? Math.max(...c.map((x) => x.c)) : null; // highest daily close (ignores one-off wicks)
    const closes = c.map((x) => x.c);
    window.__last = { t, c100, c1k, checks, verdict };
    $('#coin').innerHTML =
      '<section class="sheet verdict ' + verdict.light + '"><div class="row">' + img(t) + '<div class="nm"><h1>' + esc(t.symbol) + '</h1><small>' + esc(t.name) + '</small></div>' + star(t) + '</div>' +
      '<div class="bigpx">' + P.money(t.price) + ' ' + chip(t.chg.h24) + '<span class="tiny"> 24h</span></div>' +
      (cgp ? '<p class="tiny">CoinGecko aggregate price: ' + P.money(cgp.usd) + (cgp.usd_24h_change != null ? ' (' + P.pct(cgp.usd_24h_change) + ')' : '') + '</p>' : '') +
      '<div class="stamp">' + bulb(verdict.light, verdict.title) + '<p>' + verdict.say + '</p></div>' + originTag(origin) + '</section>' +
      '<section class="sheet"><h2>How old is it?</h2><p class="big">' + a.label + '</p><p>' + a.say + ' Trades in ' + t.poolCount + ' pool' + (t.poolCount > 1 ? 's' : '') + ' on Solana, ' + P.money(t.totalLiq) + ' in total.</p></section>' +
      '<section class="sheet"><h2>Can I cash out?</h2><p class="tiny">If you bought and sold straight back in its biggest pool (' + esc(t.dex) + ', ' + P.money(t.liquidity) + ').</p>' +
      [c100, c1k].map((x) => '<div class="cash ' + x.light + '">' + bulb(x.light, P.money(x.usd)) + '<p>' + esc(x.say) + '</p>' + meter(1 - x.loss) + '</div>').join('') + '</section>' +
      '<section class="sheet"><h2>Vibe &amp; risk check</h2><ul class="checks">' + checks.map((k) => '<li class="' + k.level + '">' + esc(k.text) + '</li>').join('') + '</ul>' +
      '<button id="copy" class="btn">Copy plain-English summary</button></section>' +
      (closes.length > 2 ? '<section class="sheet"><h2>Last ' + closes.length + ' days</h2><div class="chart">' + spark(closes, { w: 340, h: 110 }) + '</div><p class="tiny">Daily closes from CoinGecko on-chain OHLCV. Highest daily close (recent high): ' + P.money(high) + '.</p></section>' : '') +
      whatIfSection(t, high) +
      '<p class="tiny mintline">Mint ' + esc(t.mint) + '</p>';
    $('#copy').onclick = async () => { const s = P.summaryText(t, c100, c1k, checks, verdict, location.href); try { await navigator.clipboard.writeText(s); toast('Summary copied: paste it anywhere'); } catch { prompt('Copy this summary', s); } };
    wireWhatIf(t, high);
  } catch (e) { $('#coin').innerHTML = errorBox(e); }
}

// ---- what if
function whatIfSection(t, high) {
  return '<section class="sheet whatif" data-mint="' + t.mint + '"><h2>What if?</h2><p class="tiny">If you put money in today. Includes a 0.3% swap fee each way and price slip in its biggest pool.</p>' +
    '<div class="amts">' + [50, 100, 500].map((v, i) => '<button data-amt="' + v + '" class="' + (i === 1 ? 'on' : '') + '">$' + v + '</button>').join('') + '<input class="amt" type="number" min="1" value="100" aria-label="Custom amount"></div><div class="wi"></div></section>';
}
function wireWhatIf(t, high, root = document) {
  const s = root.querySelector('.whatif[data-mint="' + t.mint + '"]'); if (!s) return;
  const input = s.querySelector('.amt');
  const draw = () => {
    const amt = Math.max(1, Number(input.value) || 100);
    const sc = [['Drops 50%', 0.5], ['Up 25%', 1.25], ['Doubles (2×)', 2]];
    if (high && t.price && high > t.price * 1.01) sc.push(['Back to recent high', high / t.price]);
    s.querySelector('.wi').innerHTML = sc.map(([l, m]) => { const r = P.whatIf(amt, m, t.liquidity); return '<div class="wirow ' + (r.change >= 0 ? 'up' : 'down') + '"><span>' + l + (l.includes('high') ? ' <small>(' + (m).toFixed(1) + '×)</small>' : '') + '</span><b>' + P.money(r.net) + '</b><small>fees &amp; slip ' + P.money(r.costs) + '</small></div>'; }).join('') +
      '<p class="tiny">' + (P.cashOut(amt, t.liquidity).light === 'green' ? 'Reality check: this pool is deep enough for ' + P.money(amt) + '.' : 'Reality check: for ' + P.money(amt) + ' this pool is thin, so fees and slip eat a real share.') + '</p>';
  };
  s.querySelectorAll('[data-amt]').forEach((b) => b.onclick = () => { s.querySelectorAll('[data-amt]').forEach((x) => x.classList.remove('on')); b.classList.add('on'); input.value = b.dataset.amt; draw(); });
  input.oninput = draw; draw();
}

// ---- watchlist
async function watchView() {
  const l = WL.all();
  view.innerHTML = '<section class="hero small"><h1>Your watchlist</h1><p>Saved on this device only. Prices refresh live.</p></section><div id="wl" class="cards">' + (l.length ? '<p class="loading">Refreshing prices…</p>' : '<div class="empty">No coins yet. Tap ★ on any coin to save it here.<br><a class="btn" href="#/feed">Browse the feed</a></div>') + '</div>';
  if (!l.length) return;
  try {
    const r = await G.multiTokens(l.map((x) => x.mint)); const m = new Map(G.tokensMulti(r.data).map((x) => [x.mint, x]));
    $('#wl').innerHTML = '<p class="meta">' + originTag(r) + ' ' + l.length + ' saved</p>' + l.map((x) => { const t = { ...x, ...(m.get(x.mint) || {}) };
      const cash = P.cashOut(1000, t.liquidity);
      return '<div class="card wl"><div class="row"><a class="row grow" href="#/coin/' + t.mint + '">' + img(t) + '<div class="nm"><b>' + esc(t.symbol) + '</b><small>' + esc(t.name) + '</small></div></a><div class="px">' + P.money(t.price) + '</div>' + star(t) + '</div>' +
        '<div class="row foot">' + bulb(cash.light, '$1K cash-out') + '<span class="tiny">' + P.money(t.liquidity) + ' in pools</span></div>' +
        '<details><summary>What if I put money in?</summary>' + whatIfSection(t, null) + '</details></div>'; }).join('');
    l.forEach((x) => { const t = { ...x, ...(m.get(x.mint) || {}) }; wireWhatIf(t, null, $('#wl')); });
  } catch (e) { $('#wl').innerHTML = errorBox(e); }
}

// ---- wallet
function walletView(addr = '') {
  view.innerHTML = '<section class="hero small"><h1>Wallet health check</h1><p>Read-only. See what a Solana wallet holds, what it is worth, and which coins could be hard to sell. Nothing is signed, nothing leaves your browser except public lookups.</p>' +
    '<form id="wf" class="search"><input id="addr" placeholder="Paste a public Solana wallet address" value="' + esc(addr) + '" autocomplete="off" aria-label="Wallet address"><button>Check</button></form>' +
    '<div class="row gap"><button id="conn" class="btn ghost">Connect Phantom / Solflare (read-only)</button><button id="ex" class="btn ghost">' + esc(EXAMPLE.label) + '</button></div></section><div id="wout"></div>';
  $('#wf').onsubmit = (e) => { e.preventDefault(); const a = $('#addr').value.trim(); if (!P.isMint(a)) { toast('That does not look like a Solana address'); return; } location.hash = '#/wallet/' + a; };
  $('#ex').onclick = () => { location.hash = '#/wallet/' + EXAMPLE.address; };
  $('#conn').onclick = async () => { try { const a = await connectBrowserWallet(); location.hash = '#/wallet/' + a; } catch (e) { toast(e.message); } };
  if (addr) runWallet(addr);
}
async function runWallet(addr) {
  const out = $('#wout'); out.innerHTML = '<p class="loading">Reading balances from Solana and pricing them with CoinGecko…</p>';
  try {
    const w = await lookup(addr);
    if (!location.hash.includes(addr)) return;
    const priced = w.rows.filter((r) => r.value != null).sort((a, b) => b.value - a.value);
    const unpriced = w.rows.filter((r) => r.value == null && r.checked);
    const solV = w.solUsd != null ? w.sol * w.solUsd : 0;
    const total = solV + priced.reduce((s, r) => s + r.value, 0);
    const flagged = priced.filter((r) => classify(r).level === 'bad');
    const dust = priced.filter((r) => r.value < 1).length + unpriced.length;
    out.innerHTML = '<section class="sheet"><p class="tiny">' + esc(addr.slice(0, 6) + '…' + addr.slice(-6)) + '</p><div class="bigpx">' + P.money(total) + '</div><p>Estimated value of SOL plus ' + priced.length + ' priced tokens.</p>' +
      '<ul class="checks"><li class="good">' + w.sol.toLocaleString('en-US', { maximumFractionDigits: 3 }) + ' SOL ≈ ' + P.money(solV) + ' (CoinGecko price ' + P.money(w.solUsd) + ')</li>' +
      '<li class="' + (flagged.length ? 'bad' : 'good') + '">' + (flagged.length ? flagged.length + ' holding' + (flagged.length > 1 ? 's' : '') + ' could be hard to sell (thin long-tail markets).' : 'No hard-to-sell holdings among priced tokens.') + '</li>' +
      '<li class="' + (dust ? 'warn' : 'good') + '">' + dust + ' token' + (dust === 1 ? '' : 's') + ' we checked are dust or have no live market (often airdropped spam: do not interact with unknown tokens).</li>' +
      (w.token2022Missing ? '<li class="warn">Token-2022 balances could not be read right now; showing classic SPL tokens.</li>' : '') + (w.unpricedSkipped ? '<li class="warn">This wallet holds ' + w.totalAccounts + ' different tokens; we priced the first ' + (w.totalAccounts - w.unpricedSkipped) + ' to stay within free API limits.</li>' : '') + '</ul></section>' +
      '<section class="sheet"><h2>Top holdings</h2>' + priced.slice(0, 12).map((r) => { const k = classify(r); return '<a class="hold ' + k.level + '" href="#/coin/' + r.mint + '">' + img(r) + '<div class="nm"><b>' + esc(r.symbol) + '</b><small>' + r.amount.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' · ' + esc(k.text) + '</small></div><em>' + P.money(r.value) + '</em></a>'; }).join('') + '</section>';
  } catch (e) { out.innerHTML = errorBox(e); }
}

// ---- router
function route() {
  const [, v, arg] = location.hash.replace(/^#/, '').split('/');
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.v === (v === 'coin' ? 'feed' : v || 'feed')));
  window.scrollTo(0, 0);
  if (v === 'coin' && arg) return coinView(arg);
  if (v === 'watch') return watchView();
  if (v === 'wallet') return walletView(arg || '');
  return feedView(arg || 'trending');
}
addEventListener('hashchange', route); route();
