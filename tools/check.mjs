import { chromium } from 'playwright';
const URL = process.argv[2] || 'http://localhost:8090/';
const shots = process.argv[3];
const b = await chromium.launch({ channel: 'chrome', headless: true });
const errs = [];
async function page(w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } , deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(w + ' pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(w + ' console: ' + m.text()); });
  return p;
}
const ov = (p) => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
for (const [w, h] of [[1280, 720], [390, 844]]) {
  const p = await page(w, h);
  await p.goto(URL);
  await p.waitForSelector('#feed .card', { timeout: 120000 });
  const out = { w, cards: await p.locator('#feed .card').count(), first: (await p.locator('#feed .card').first().innerText()).replace(/\s+/g, ' '), status: await p.locator('#status').innerText(), overflow: await ov(p) };
  if (shots && w === 1280) await p.screenshot({ path: shots + '/screenshot-1-feed.png' });
  if (shots && w === 390) await p.screenshot({ path: shots + '/screenshot-mobile-feed.png' });
  await p.click('.pills a:nth-child(2)'); await p.waitForTimeout(500); await p.waitForSelector('#feed .card', { timeout: 120000 }); out.movers = await p.locator('#feed .card').count();
  await p.fill('#q', 'bonk'); await p.waitForSelector('#results a.res', { timeout: 60000 }); out.search = (await p.locator('#results').innerText()).slice(0, 120).replace(/\s+/g, ' ');
  await p.click('#results a.res >> nth=0'); await p.waitForSelector('#coin .verdict', { timeout: 120000 }); await p.waitForTimeout(500);
  out.coin = (await p.locator('#coin').innerText()).slice(0, 700).replace(/\s+/g, ' '); out.coinOverflow = await ov(p);
  if (shots && w === 1280) await p.screenshot({ path: shots + '/screenshot-2-coin.png', fullPage: false });
  if (shots && w === 390) await p.screenshot({ path: shots + '/screenshot-mobile-coin.png' });
  await p.click('.verdict .star'); await p.click('.amts button[data-amt="500"]'); out.whatif = (await p.locator('.whatif .wi').innerText()).replace(/\s+/g, ' ');
  if (shots && w === 1280) { await p.locator('.whatif').scrollIntoViewIfNeeded(); await p.screenshot({ path: shots + '/screenshot-3-whatif.png' }); }
  await p.click('.tabs a[data-v="watch"]'); await p.waitForSelector('#wl .card', { timeout: 60000 }); out.watch = (await p.locator('#wl').innerText()).slice(0, 160).replace(/\s+/g, ' ');
  await p.click('.tabs a[data-v="wallet"]'); await p.click('#ex'); await p.waitForSelector('#wout .sheet, #wout .err', { timeout: 150000 });
  out.wallet = (await p.locator('#wout').innerText()).slice(0, 600).replace(/\s+/g, ' '); out.walletOverflow = await ov(p);
  if (shots && w === 1280) await p.screenshot({ path: shots + '/screenshot-4-wallet.png' });
  if (shots && w === 390) await p.screenshot({ path: shots + '/screenshot-mobile-wallet.png' });
  console.log(JSON.stringify(out, null, 1));
  await p.context().close();
}
console.log('ERRORS', errs.length, JSON.stringify(errs.slice(0, 12)));
await b.close();
