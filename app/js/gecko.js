// CoinGecko + GeckoTerminal (CoinGecko on-chain) endpoints used by CoinBuddy, normalised into plain objects.
import { get } from './net.js';
const GT = 'https://api.geckoterminal.com/api/v2';
const CG = 'https://api.coingecko.com/api/v3';
const SOL = '/networks/solana';
const H = { headers: { accept: 'application/json' } };
const num = (v) => (v == null || v === '' ? null : Number(v));
export const SOL_MINT = 'So11111111111111111111111111111111111111112';
const BORING = new Set([SOL_MINT, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);

export function pools(payload) {
  const inc = new Map((payload.included || []).map((x) => [x.type + ':' + x.id, x.attributes]));
  const list = Array.isArray(payload.data) ? payload.data : [];
  return list.map((p) => {
    const a = p.attributes, rel = p.relationships || {};
    const bid = rel.base_token?.data?.id, qid = rel.quote_token?.data?.id, did = rel.dex?.data?.id;
    const b = inc.get('token:' + bid) || {}, q = inc.get('token:' + qid) || {};
    const pc = a.price_change_percentage || {}, tx = a.transactions || {};
    return {
      pool: a.address, poolName: a.name, dex: inc.get('dex:' + did)?.name || did || '',
      mint: bid ? bid.replace(/^solana_/, '') : null, symbol: b.symbol || (a.name || '').split(' / ')[0], name: b.name || '', image: b.image_url && b.image_url !== 'missing.png' ? b.image_url : null,
      quoteMint: qid ? qid.replace(/^solana_/, '') : null, quoteSymbol: q.symbol || '',
      price: num(a.base_token_price_usd), liquidity: num(a.reserve_in_usd), fdv: num(a.fdv_usd), mcap: num(a.market_cap_usd),
      vol24: num(a.volume_usd?.h24), created: a.pool_created_at ? Date.parse(a.pool_created_at) : null,
      chg: { m5: num(pc.m5), h1: num(pc.h1), h6: num(pc.h6), h24: num(pc.h24) },
      buys24: tx.h24?.buys ?? null, sells24: tx.h24?.sells ?? null, buyers24: tx.h24?.buyers ?? null, sellers24: tx.h24?.sellers ?? null,
    };
  }).filter((x) => x.mint && !BORING.has(x.mint) && x.price);
}
export function dedupe(list) { const seen = new Set(); return list.filter((x) => (seen.has(x.mint) ? false : (seen.add(x.mint), true))); }

const inc = 'include=base_token,quote_token,dex';
export const feeds = {
  trending: () => get('gt', GT + SOL + '/trending_pools?' + inc + '&duration=24h', 120000, H),
  topVolume: () => get('gt', GT + SOL + '/pools?' + inc + '&sort=h24_volume_usd_desc', 120000, H),
  fresh: () => get('gt', GT + SOL + '/new_pools?' + inc, 90000, H),
};
export const search = (q) => get('gt', GT + '/search/pools?query=' + encodeURIComponent(q) + '&network=solana&' + inc, 300000, H);
export const tokenPools = (mint) => get('gt', GT + SOL + '/tokens/' + mint + '/pools?' + inc + '&page=1', 90000, H);
export const tokenInfo = (mint) => get('gt', GT + SOL + '/tokens/' + mint + '/info', 1800000, H);
export const dailyCandles = (pool) => get('gt', GT + SOL + '/pools/' + pool + '/ohlcv/day?aggregate=1&limit=90&currency=usd&token=base', 1800000, H);
export const multiTokens = (mints) => get('gt', GT + SOL + '/tokens/multi/' + mints.join(','), 90000, H);
export const cgTokenPrice = (mint) => get('cg', CG + '/simple/token_price/solana?contract_addresses=' + mint + '&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true', 90000, H);
export const cgSol = () => get('cg', CG + '/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true', 90000, H);

export function candles(payload) {
  const l = payload?.data?.attributes?.ohlcv_list || [];
  return l.map(([t, o, h, lo, c, v]) => ({ t: t * 1000, o, h, l: lo, c, v })).sort((a, b) => a.t - b.t);
}
export function tokensMulti(payload) {
  return (payload?.data || []).map((x) => { const a = x.attributes; return { mint: a.address, symbol: a.symbol, name: a.name, image: a.image_url && a.image_url !== 'missing.png' ? a.image_url : null, price: num(a.price_usd), liquidity: num(a.total_reserve_in_usd), vol24: num(a.volume_usd?.h24), cgId: a.coingecko_coin_id }; });
}
