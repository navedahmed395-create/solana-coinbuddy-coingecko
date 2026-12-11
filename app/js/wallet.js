// Read-only Solana wallet lookup: public RPC (balances) + CoinGecko on-chain prices. Never signs anything.
import { get, sources } from './net.js';
import { multiTokens, tokensMulti, cgSol, SOL_MINT } from './gecko.js';
// Same-origin read-only relay first (see netlify/functions/rpc.mjs), then public RPC directly.
const RPCS = ['/api/rpc', 'https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'];
const PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
// Public, well-known ecosystem address used for the one-tap example (not a personal wallet).
export const EXAMPLE = { label: 'Try a public example (Pump.fun fee wallet)', address: 'CebN5WGQ4jvEPvsVU4EoHEpgzq1VV7AbicfhtW4xC9iM' };

async function rpc(method, params) {
  let last;
  for (const url of RPCS) {
    try {
      const r = await get('rpc', url + '#' + method, 60000, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }, url);
      if (r.data.error) throw new Error(r.data.error.message);
      return r.data.result;
    } catch (e) { last = e; }
  }
  throw last || new Error('RPC unavailable');
}

export async function connectBrowserWallet() {
  const p = window.phantom?.solana || window.solflare || window.solana;
  if (!p) throw new Error('No Phantom or Solflare extension found in this browser. Paste an address instead.');
  const res = await p.connect(); // read-only: we only read the public key, we never request a signature
  const pk = res?.publicKey || p.publicKey; return pk.toString();
}

export async function lookup(owner, { maxPriced = 60 } = {}) {
  const [bal, ...tokenSets] = await Promise.all([
    rpc('getBalance', [owner, { commitment: 'confirmed' }]),
    ...PROGRAMS.map((pid, i) => rpc('getTokenAccountsByOwner', [owner, { programId: pid }, { encoding: 'jsonParsed', commitment: 'confirmed' }])
      .catch((e) => { if (i === 0) throw e; return { value: [], failed: true }; })), // Token-2022 list is optional
  ]);
  const byMint = new Map();
  for (const set of tokenSets) for (const acc of set.value || []) {
    const info = acc.account?.data?.parsed?.info; const amt = Number(info?.tokenAmount?.uiAmountString || 0);
    if (!info || !(amt > 0)) continue;
    byMint.set(info.mint, (byMint.get(info.mint) || 0) + amt);
  }
  const sol = (bal?.value || 0) / 1e9;
  const mints = [...byMint.keys()].slice(0, maxPriced);
  const priced = [];
  for (let i = 0; i < mints.length; i += 30) {
    const r = await multiTokens(mints.slice(i, i + 30)); priced.push(...tokensMulti(r.data));
  }
  const solPx = await cgSol();
  const solUsd = solPx.data?.solana?.usd ?? null;
  const pm = new Map(priced.map((t) => [t.mint, t]));
  const rows = [...byMint.entries()].map(([mint, amount]) => {
    const t = pm.get(mint); const value = t?.price != null ? amount * t.price : null;
    return { mint, amount, checked: mints.includes(mint), symbol: t?.symbol || mint.slice(0, 4) + '…', name: t?.name || 'Unknown token', image: t?.image, price: t?.price ?? null, liquidity: t?.liquidity ?? null, value };
  });
  return { owner, sol, solUsd, solChange: solPx.data?.solana?.usd_24h_change ?? null, rows, totalAccounts: byMint.size, unpricedSkipped: Math.max(0, byMint.size - mints.length), token2022Missing: !!tokenSets[1]?.failed };
}

export function classify(row) {
  if (row.price == null) return { level: 'warn', text: 'No live market found. It may be dust, spam, or untradeable.' };
  if (row.value != null && row.value < 1) return { level: 'warn', text: 'Dust: worth under $1.' };
  if (row.liquidity != null && row.liquidity < 25000) return { level: 'bad', text: 'Long-tail coin with a thin market (' + Math.round(row.liquidity).toLocaleString('en-US') + ' USD in pools). Could be hard to sell.' };
  if (row.value != null && row.liquidity != null && row.value > row.liquidity * 0.02) return { level: 'bad', text: 'Your stake is big next to its market: selling it all at once would move the price a lot.' };
  return { level: 'good', text: 'Liquid enough to sell everyday amounts.' };
}
