# Submission pack: CoinBuddy

Track: Long Tail: Consumer Apps with CoinGecko Data (Superteam Earn)
Listing: https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data
Deadline: Wed 16 Dec 2026, 3:59 AM Dubai (UTC+4)

- Link to submission: https://coinbuddy-sol.netlify.app
- GitHub repo: https://github.com/navedahmed395-create/solana-coinbuddy-coingecko
- Demo video: demo.mp4 (kept out of git). Upload to YouTube as Unlisted and paste the link.

## Project name
CoinBuddy: Plain-English Solana Coin Guide & Wallet Health Check

## 1-line pitch
Heard about a Solana coin on X? CoinBuddy tells you in plain English, on your phone, whether it is new, whether you could actually cash out $100 or $1,000, what the risks are, and what your wallet really holds, all from live CoinGecko data.

## What role does CoinGecko play?
CoinGecko data drives every screen. The feed uses GeckoTerminal (CoinGecko on-chain) Solana trending_pools, top pools by 24h volume and new_pools to build the Trending Now, Biggest Movers, Fresh Launches and Deeper Pools filters, with sparklines and one-line takeaways generated from live price, % change, liquidity and pool age. Search uses on-chain pool search. The Before-You-Buy card combines tokens/{mint}/pools (price, liquidity, age, buys vs sells across every pool), tokens/{mint}/info (mint and freeze authority, top-10 holder share, honeypot flag), daily OHLCV (90-day chart and the recent high used in the What-If calculator) and CoinGecko's simple/token_price as an aggregate price cross-check. The watchlist and the wallet check price tokens with tokens/multi (30 per call) and SOL with simple/price. The app runs keyless with a token-bucket rate limiter, stale-while-revalidate caching, Retry-After-aware back-off and visible live/saved/retrying/offline-copy status pills, and CoinGecko is attributed on every view.

## How does your project use Solana?
Everything is Solana on-chain data: every coin, pool and price comes from Solana DEX pools (PumpSwap, Raydium, Orca, Meteora and more), and the safety checks read SPL mint state (mint and freeze authority) and holder concentration. The wallet health check reads any public Solana address straight from Solana RPC (getBalance plus getTokenAccountsByOwner for both the SPL Token and Token-2022 programs), prices each SPL holding with CoinGecko on-chain data, and flags dust, spam and thin long-tail coins in plain English. Users can also connect Phantom or Solflare read-only: CoinBuddy only reads the public key and never asks for a signature.

## Any feedback?
GeckoTerminal's Solana trending, new-pool, token-info and multi-token endpoints made it possible to build a jargon-free consumer app with no backend for market data. Two things would help consumer builders: a wallet-holdings endpoint for Solana addresses (so wallet apps do not need a separate RPC), and each pool's swap fee tier as an attribute so cash-out estimates can use the real fee instead of an assumed 0.3%.

## Anything else?
A completely separate project built from scratch in December 2026 for the Consumer Apps track (no shared code with other entries). Mobile-first and tested in headless Chromium at 1280x720 and 390x844. Zero dependencies, 13 unit tests (npm test), no API keys, and no made-up numbers: if a live call fails and nothing is cached, the app says so. A tiny read-only Netlify function relays only getBalance and getTokenAccountsByOwner to public Solana RPC, because public RPC refuses that call from browsers. All estimates (0.3% fee per swap, constant-product price slip, traffic-light thresholds) are printed in the app and README. Not financial advice.
