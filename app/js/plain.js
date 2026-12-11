// Pure plain-English logic. No network, no DOM: everything here is unit-tested.
export const FEE = 0.003; // assumed swap fee per side (0.3%) when the pool's own fee is unknown

// Constant-product estimate: each side of the pool holds ~half of its USD liquidity.
export function impact(usd, liquidity) {
  if (!(liquidity > 0)) return 1;
  const R = liquidity / 2; return usd / (R + usd);
}
// Fraction of money lost buying $usd then selling it straight back.
export function roundTripLoss(usd, liquidity, fee = FEE) {
  if (!(liquidity > 0)) return 1;
  const keep = (1 - fee) * (1 - impact(usd, liquidity)) * (1 - fee) * (1 - impact(usd, liquidity));
  return 1 - keep;
}
export function light(loss) { return loss < 0.03 ? 'green' : loss < 0.1 ? 'amber' : 'red'; }
export function cashOut(usd, liquidity) {
  const loss = roundTripLoss(usd, liquidity); const l = light(loss);
  const back = usd * (1 - loss);
  const say = l === 'green' ? 'Easy. You would get about ' + money(back) + ' back if you bought and sold right away.'
    : l === 'amber' ? 'Doable, but it costs you. Round trip leaves about ' + money(back) + '.'
    : 'Hard. The pool is too small: buying and selling back leaves only about ' + money(back) + '.';
  return { usd, loss, light: l, back, say };
}

export function age(created, now = Date.now()) {
  if (!created) return { days: null, label: 'Unknown age', say: 'We could not see when its main pool started.' };
  const days = (now - created) / 86400000;
  const pretty = days < 1 ? Math.max(1, Math.round(days * 24)) + ' hours' : Math.round(days) + ' days';
  if (days < 2) return { days, label: 'Brand new', say: 'Brand new: its main pool launched ' + pretty + ' ago.' };
  if (days < 30) return { days, label: 'Young', say: 'Young: launched ' + pretty + ' ago.' };
  if (days < 180) return { days, label: 'Settling in', say: 'A few months old (' + pretty + ').' };
  return { days, label: 'Established', say: 'Established: trading for ' + (days > 730 ? (days / 365).toFixed(1) + ' years' : pretty) + '.' };
}

export function money(v) {
  if (v == null || !Number.isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
  if (a >= 1e4) return '$' + (v / 1e3).toFixed(1) + 'K';
  if (a >= 1) return '$' + v.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
  if (a === 0) return '$0';
  if (a >= 0.01) return '$' + v.toFixed(4);
  const s = v.toPrecision(3); return '$' + (s.includes('e') ? Number(s).toFixed(12).replace(/0+$/, '') : s);
}
export function pct(v, digits = 1) { return v == null || !Number.isFinite(v) ? '–' : (v > 0 ? '+' : '') + v.toFixed(digits) + '%'; }

// 5-point recent path rebuilt from the live % changes (24h, 6h, 1h, 5m ago, now).
export function pathFromChanges(price, chg) {
  const back = (p) => (p == null ? null : price / (1 + p / 100));
  return [back(chg.h24), back(chg.h6), back(chg.h1), back(chg.m5), price].filter((x) => x != null && Number.isFinite(x));
}

// Vibe & risk check: list of { level: good|warn|bad, text }
export function vibe(t) {
  const out = [];
  const b = t.buys24, s = t.sells24;
  if (b != null && s != null && b + s > 0) {
    const share = b / (b + s);
    if (b + s < 20) out.push({ level: 'bad', text: 'Almost nobody is trading it: only ' + (b + s) + ' trades in 24 hours. Treat the price as unreliable.' });
    else if (b + s < 50) out.push({ level: 'warn', text: 'Very quiet: only ' + (b + s) + ' trades in the last 24 hours.' });
    else if (share > 0.6) out.push({ level: 'good', text: 'More buying than selling today (' + Math.round(share * 100) + '% of ' + (b + s).toLocaleString('en-US') + ' trades were buys).' });
    else if (share < 0.4) out.push({ level: 'warn', text: 'People are mostly selling today (' + Math.round((1 - share) * 100) + '% of trades were sells).' });
    else out.push({ level: 'good', text: 'Buying and selling are fairly balanced today (' + Math.round(share * 100) + '% buys).' });
  }
  const c = t.chg?.h24;
  if (c != null) {
    if (Math.abs(c) >= 50) out.push({ level: 'bad', text: 'Wild swings: ' + pct(c, 0) + ' in 24 hours. Prices like this can drop just as fast.' });
    else if (Math.abs(c) >= 15) out.push({ level: 'warn', text: 'Big move today (' + pct(c, 0) + '). Expect bumpy prices.' });
    else out.push({ level: 'good', text: 'Calm-ish day: ' + pct(c) + ' in 24 hours.' });
  }
  if (t.liquidity != null) {
    if (t.liquidity < 25000) out.push({ level: 'bad', text: 'Thin pool: only ' + money(t.liquidity) + ' of money in its main pool. Selling can be hard.' });
    else if (t.liquidity < 250000) out.push({ level: 'warn', text: 'Smallish pool (' + money(t.liquidity) + '). Fine for small amounts.' });
    else out.push({ level: 'good', text: 'Deep pool (' + money(t.liquidity) + ') so everyday amounts trade cleanly.' });
  }
  const val = t.fdv ?? t.mcap;
  if (val && t.liquidity) {
    const r = val / t.liquidity;
    if (r > 100) out.push({ level: 'warn', text: 'Its valuation (' + money(val) + ') is ' + Math.round(r) + '× the money in its pools. The price can move a lot on small trades.' });
  }
  if (t.info) {
    const i = t.info;
    if (i.mint_authority === 'yes') out.push({ level: 'bad', text: 'The creator can still print more of this coin (mint authority is on).' });
    if (i.freeze_authority === 'yes') out.push({ level: 'bad', text: 'The creator can freeze wallets holding this coin (freeze authority is on).' });
    if (i.mint_authority === 'no' && i.freeze_authority === 'no') out.push({ level: 'good', text: 'Nobody can print more or freeze your coins (mint and freeze authority are off).' });
    const top = Number(i.holders?.distribution_percentage?.top_10);
    if (Number.isFinite(top)) {
      if (top > 50) out.push({ level: 'bad', text: 'The top 10 wallets hold ' + Math.round(top) + '% of the coin. A few people could crash the price.' });
      else if (top > 30) out.push({ level: 'warn', text: 'The top 10 wallets hold ' + Math.round(top) + '% of the supply.' });
      else out.push({ level: 'good', text: 'Ownership is spread out (top 10 wallets hold ' + Math.round(top) + '%).' });
    }
    if (i.is_honeypot === 'yes') out.push({ level: 'bad', text: 'Flagged as a honeypot: you may not be able to sell.' });
  }
  return out;
}
export function overall(checks, cash1000) {
  const bad = checks.filter((c) => c.level === 'bad').length, warn = checks.filter((c) => c.level === 'warn').length;
  if (bad >= 2 || cash1000?.light === 'red') return { light: 'red', title: 'High risk', say: 'Only money you are fine losing. Several red flags.' };
  if (bad === 1 || warn >= 2 || cash1000?.light === 'amber') return { light: 'amber', title: 'Be careful', say: 'Some warning signs. Start small if at all.' };
  return { light: 'green', title: 'Looks healthy', say: 'No big red flags in the live data. Prices can still fall.' };
}

// One-line takeaway for a feed card, built only from the live numbers.
export function takeaway(t, now = Date.now()) {
  const a = age(t.created, now), c = t.chg?.h24, cash = cashOut(1000, t.liquidity);
  const move = c == null ? '' : Math.abs(c) < 3 ? 'flat today' : (c > 0 ? 'up ' : 'down ') + Math.abs(c).toFixed(0) + '% today';
  const exit = cash.light === 'green' ? '$1,000 trades cleanly' : cash.light === 'amber' ? '$1,000 costs ~' + Math.round(cash.loss * 100) + '% to get in and out' : 'pool too thin for $1,000';
  const who = a.label === 'Brand new' ? 'Brand-new coin' : a.label === 'Young' ? 'Young coin' : a.label === 'Established' ? 'Established coin' : 'Coin';
  return who + (move ? ', ' + move : '') + '; ' + exit + '.';
}

// What-if calculator: value after buy fee+impact, price move, and sell fee+impact at the new size.
export function whatIf(amount, mult, liquidity, fee = FEE) {
  const afterBuy = amount * (1 - fee) * (1 - impact(amount, liquidity));
  const gross = afterBuy * mult;
  const net = gross * (1 - fee) * (1 - impact(gross, liquidity));
  return { amount, mult, gross, net, costs: amount * mult - net, change: net / amount - 1 };
}

export function feedSort(kind, list) {
  const L = list.slice();
  if (kind === 'movers') return L.filter((x) => (x.liquidity || 0) >= 20000 && x.chg.h24 != null).sort((a, b) => Math.abs(b.chg.h24) - Math.abs(a.chg.h24));
  if (kind === 'deep') return L.sort((a, b) => (b.liquidity || 0) - (a.liquidity || 0));
  if (kind === 'fresh') return L.sort((a, b) => (b.created || 0) - (a.created || 0));
  return L;
}
export const isMint = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test((s || '').trim());

export function summaryText(t, cash100, cash1000, checks, verdict, url) {
  return [
    t.symbol + ' (' + (t.name || 'Solana token') + '): ' + verdict.title.toUpperCase(),
    'Price ' + money(t.price) + ' (' + pct(t.chg?.h24) + ' 24h). ' + age(t.created).say,
    'Cash out $100: ' + cash100.light + ' (~' + money(cash100.back) + ' back). $1,000: ' + cash1000.light + ' (~' + money(cash1000.back) + ' back).',
    ...checks.map((c) => (c.level === 'good' ? '✅ ' : c.level === 'warn' ? '⚠️ ' : '🛑 ') + c.text),
    'Live data: CoinGecko API / GeckoTerminal. Not financial advice. ' + (url || ''),
  ].join('\n');
}
