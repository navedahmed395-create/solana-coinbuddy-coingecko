import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../app/js/plain.js';

test('impact grows with size and shrinks with liquidity', () => {
  assert.ok(P.impact(1000, 1e6) < P.impact(10000, 1e6));
  assert.ok(P.impact(1000, 1e7) < P.impact(1000, 1e6));
  assert.equal(P.impact(100, 0), 1);
});
test('cash-out traffic lights', () => {
  assert.equal(P.cashOut(100, 5e6).light, 'green');
  assert.equal(P.cashOut(1000, 40000).light, 'amber');
  assert.equal(P.cashOut(1000, 5000).light, 'red');
  const c = P.cashOut(1000, 5e6); assert.ok(c.back < 1000 && c.back > 990);
});
test('age labels', () => {
  const now = Date.UTC(2026, 11, 11);
  assert.equal(P.age(now - 3600e3 * 5, now).label, 'Brand new');
  assert.equal(P.age(now - 86400e3 * 10, now).label, 'Young');
  assert.equal(P.age(now - 86400e3 * 400, now).label, 'Established');
  assert.equal(P.age(null).label, 'Unknown age');
});
test('path from % changes ends at current price and starts at 24h-ago price', () => {
  const p = P.pathFromChanges(2, { h24: 100, h6: 0, h1: null, m5: 0 });
  assert.equal(p[0], 1); assert.equal(p.at(-1), 2); assert.equal(p.length, 4);
});
test('vibe flags thin pools, authorities and concentration', () => {
  const v = P.vibe({ buys24: 900, sells24: 100, chg: { h24: 80 }, liquidity: 9000, fdv: 5e6, info: { mint_authority: 'yes', freeze_authority: 'no', holders: { distribution_percentage: { top_10: '72' } } } });
  const text = v.map((x) => x.level + ':' + x.text).join('|');
  assert.match(text, /bad:Thin pool/); assert.match(text, /bad:The creator can still print/); assert.match(text, /bad:The top 10 wallets hold 72%/); assert.match(text, /good:More buying/);
  assert.equal(P.overall(v, P.cashOut(1000, 9000)).light, 'red');
});
test('healthy coin gets green', () => {
  const v = P.vibe({ buys24: 500, sells24: 480, chg: { h24: 2 }, liquidity: 8e6, fdv: 2e8, info: { mint_authority: 'no', freeze_authority: 'no', holders: { distribution_percentage: { top_10: '20' } } } });
  assert.equal(P.overall(v, P.cashOut(1000, 8e6)).light, 'green');
});
test('what-if includes fees and slip both ways', () => {
  const r = P.whatIf(100, 2, 1e7);
  assert.ok(r.net < 200 && r.net > 198);
  const thin = P.whatIf(500, 2, 20000);
  assert.ok(thin.net < 900);
  assert.ok(P.whatIf(100, 0.5, 1e7).change < -0.49);
});
test('takeaway is built from the numbers', () => {
  const now = Date.now();
  const s = P.takeaway({ created: now - 3600e3, chg: { h24: 42 }, liquidity: 3000 }, now);
  assert.match(s, /Brand-new coin, up 42% today; pool too thin for \$1,000\./);
});
test('money formatting', () => {
  assert.equal(P.money(1234567), '$1.23M'); assert.equal(P.money(12.5), '$12.50'); assert.equal(P.money(0.00001234), '$0.0000123'); assert.equal(P.money(null), '–');
});
test('mint detection', () => {
  assert.ok(P.isMint('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263')); assert.ok(!P.isMint('bonk')); assert.ok(!P.isMint('0OIl' + 'a'.repeat(40)));
});
test('feed sorting', () => {
  const L = [{ liquidity: 1e5, chg: { h24: 5 }, created: 1 }, { liquidity: 5e4, chg: { h24: -60 }, created: 3 }, { liquidity: 100, chg: { h24: 900 }, created: 2 }];
  assert.equal(P.feedSort('movers', L)[0].chg.h24, -60); assert.equal(P.feedSort('movers', L).length, 2);
  assert.equal(P.feedSort('deep', L)[0].liquidity, 1e5); assert.equal(P.feedSort('fresh', L)[0].created, 3);
});
