// Read-only Solana RPC relay for the wallet check. Public Solana RPC rejects some read calls
// (getTokenAccountsByOwner) coming straight from browsers, so this forwards ONLY an allow-list of
// read methods server-side. No keys, no signing, no write methods (sendTransaction is refused).
const UPSTREAMS = ['https://api.mainnet-beta.solana.com', 'https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'];
const ALLOWED = new Set(['getBalance', 'getTokenAccountsByOwner']);
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  let body; try { body = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
  if (!body || !ALLOWED.has(body.method) || !Array.isArray(body.params) || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(body.params[0]))) return json({ error: 'method not allowed' }, 400);
  const payload = JSON.stringify({ jsonrpc: '2.0', id: 1, method: body.method, params: body.params });
  let last = 'unavailable';
  for (const [i, u] of UPSTREAMS.entries()) {
    if (i) await new Promise((r) => setTimeout(r, 700));
    try {
      const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload });
      const data = await r.json();
      if (r.ok && !data.error) return json(data);
      last = data.error?.message || 'HTTP ' + r.status;
    } catch (e) { last = e.message; }
  }
  // 200 + JSON-RPC error so the browser falls through quickly instead of retrying a 5xx
  return json({ jsonrpc: '2.0', id: 1, error: { message: last } });
};
export const config = { path: '/api/rpc' };
