# CoinBuddy: plain-English Solana coin guide & wallet health check

**Live app:** https://coinbuddy-sol.netlify.app  
**Track:** Superteam Earn, *Long Tail: Consumer Apps with CoinGecko Data*

Someone on X or a friend says "buy this Solana coin". CoinBuddy gives a regular person a straight answer in plain English, on a phone, in about ten seconds:

- **Is it new or established?** (pool age: "Brand new, launched 9 hours ago")
- **Could I actually cash out $100 or $1,000?** (green / amber / red traffic light from real live pool liquidity)
- **What is the vibe and the risk?** (buy vs sell balance, wild-swing warning, thin pool, valuation vs liquidity, mint/freeze authority, top-10 holder share, honeypot flag)
- **What if I put in $50 / $100 / $500?** (−50%, +25%, 2× and back-to-recent-high, after fees and price slip)
- **What does my wallet really hold?** (read-only: SOL + SPL tokens priced live, dust/spam and hard-to-sell long-tail holdings flagged)

No trading jargon, no ten-tab dashboard, no sign-up, no API key, nothing to sign.

![Feed](docs/screenshot-1-feed.png)
![Coin card](docs/screenshot-2-coin.png)
![What if](docs/screenshot-3-whatif.png)
![Wallet check](docs/screenshot-4-wallet.png)

Mobile (390 px): [feed](docs/screenshot-mobile-feed.png) · [coin card](docs/screenshot-mobile-coin.png) · [wallet](docs/screenshot-mobile-wallet.png)

## Features

1. **"What's moving on Solana" feed.** Filter pills: *Trending Now*, *Biggest Movers*, *Fresh Launches*, *Deeper Pools*. Each card shows live price, 24h move, a hand-drawn SVG sparkline of the last 24h path (rebuilt from the live 24h / 6h / 1h / 5m % changes), a $1K cash-out light and a one-sentence takeaway generated only from the live numbers (e.g. "Brand-new coin, up 42% today; pool too thin for $1,000.").
2. **"Before you buy" coin card.** Search by name, symbol or paste a mint. The card gives an overall verdict (Looks healthy / Be careful / High risk), age, cash-out lights for $100 and $1,000, the vibe & risk checklist, a 90-day chart, the CoinGecko aggregate price as a cross-check, and **Copy plain-English summary** to paste into a group chat.
3. **Watchlist + What-if calculator.** Tap ★ to save coins (localStorage, this device only). The watchlist refreshes all saved coins in one call; each coin has the What-if calculator with a liquidity reality check.
4. **Read-only wallet health check.** Paste any public Solana address, connect Phantom/Solflare (public key only; CoinBuddy never asks for a signature), or tap the public example (the Pump.fun protocol fee wallet, a public protocol account). It shows the estimated total, SOL value, top holdings and plain-English flags: dust/spam with no market, thin long-tail coins, and stakes too big for their market.

## Setup / run locally

No build step, no dependencies, no key.

    git clone https://github.com/navedahmed395-create/solana-coinbuddy-coingecko
    cd solana-coinbuddy-coingecko
    cp .env.example .env     # optional, nothing is required
    npm start                # http://localhost:8090
    npm test                 # 13 unit tests (node --test)

Or open the app/ folder from any static host. Deploy: Netlify with publish dir app (see netlify.toml).

## How CoinGecko API is used

All market data is live from CoinGecko's public APIs. Nothing is hard-coded or simulated.

| What the user sees | Endpoint |
|---|---|
| Trending Now feed | GeckoTerminal /networks/solana/trending_pools |
| Biggest Movers, Deeper Pools | /networks/solana/pools?sort=h24_volume_usd_desc (+ trending), re-ranked client-side |
| Fresh Launches | /networks/solana/new_pools |
| Search | /search/pools?network=solana |
| Coin card: price, liquidity, age, buys/sells, % changes across every pool of the token | /networks/solana/tokens/{mint}/pools |
| Mint/freeze authority, top-10 holder share, honeypot flag | /networks/solana/tokens/{mint}/info |
| 90-day chart and "recent high" for the What-if | /networks/solana/pools/{pool}/ohlcv/day |
| CoinGecko aggregate price cross-check | CoinGecko /simple/token_price/solana |
| Watchlist refresh, wallet token prices | /networks/solana/tokens/multi/{mints} (30 per call) |
| SOL price in the wallet check | CoinGecko /simple/price?ids=solana |

**Being a good API citizen** (app/js/net.js): a token-bucket rate limiter per source, stale-while-revalidate caching in memory + localStorage with per-endpoint TTLs and LRU trimming, de-duplication of in-flight requests, exponential back-off on 429/5xx that honours Retry-After, and header pills that tell the user whether each source is *live*, *saved* (cached), *retrying* or showing an *offline copy*. If a call fails and nothing is cached, the UI says so; it never invents a number.

Attribution: "powered by CoinGecko API" and GeckoTerminal links in the footer of every view.

## How Solana is used

- Every coin, pool and price is Solana on-chain data (network solana: PumpSwap, Raydium, Orca, Meteora and other Solana DEX pools).
- Token safety reads Solana SPL mint state (mint authority, freeze authority) and holder distribution.
- The wallet check reads a Solana account directly from public Solana RPC (getBalance, getTokenAccountsByOwner for both the SPL Token and Token-2022 programs), then prices each SPL token with CoinGecko on-chain data.
- Browsers are refused by public Solana RPC for getTokenAccountsByOwner, so the app first calls a tiny same-origin relay (netlify/functions/rpc.mjs) that forwards only getBalance and getTokenAccountsByOwner to public mainnet RPC. No key, no write methods.
- Optional Phantom / Solflare connect uses the injected Solana wallet provider to read the public key only; no transaction or message is ever signed.

## Assumptions (shown in the app too)

- Cash-out and What-if use a constant-product estimate against the token's biggest live pool: each side holds about half the pool's USD liquidity, plus a 0.3% swap fee per side. Concentrated-liquidity pools can be deeper or shallower near the current price, so treat lights as a guide.
- Traffic lights: round-trip loss under 3% = green, under 10% = amber, otherwise red.
- Feed sparklines are 5 points rebuilt from live % changes (24h, 6h, 1h, 5m ago, now); the coin card chart uses real daily OHLCV candles.
- "Recent high" = highest daily close in the last 90 days of the main pool (closes, not wicks, so one-off spikes do not inflate it).
- Wallet check prices the first 60 token accounts to stay within free public API limits; the app says when a wallet holds more.
- Not financial advice.

## Project layout

    app/index.html        shell + bottom tab bar
    app/styles.css        warm, light, mobile-first styles
    app/js/net.js         rate limiter, cache, back-off, live/cached status
    app/js/gecko.js       CoinGecko + GeckoTerminal endpoints and normalisers
    app/js/plain.js       pure plain-English logic (cash-out, age, vibe, takeaway, what-if)
    app/js/draw.js        hand-rolled SVG sparkline, lights, meters
    app/js/wallet.js      read-only Solana RPC wallet lookup + holding classifier
    app/js/app.js         hash router and views
    netlify/functions/rpc.mjs  read-only Solana RPC relay (allow-listed read methods)
    test/                 node --test unit tests
    tools/serve.mjs       local static server; tools/check.mjs headless browser check

## Built during the hackathon

CoinBuddy is a new project written from scratch in December 2026 for this track. It shares no code with other entries.

## License

MIT
