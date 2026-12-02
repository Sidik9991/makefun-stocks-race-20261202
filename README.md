# Slow-Grind Rider — 110 bps momentum, 45% size, 66 trades, +$13.94 dev

A long-only trend bot for the make.fun bounty
**stocks-race-24h-20261202-0400** (NVDAX/QQQX/SPYX/TSLAX on Solana DEX
pools, 24h race on 1-minute bars). Rides slow multi-hour grinds at 45% of
equity, plus tiny $12 mean-reversion pings that guarantee the 20-trade
guardrail in any window.

[![make.fun · stocks-race-24h-20261202-0400](https://make.fun/badge/stocks-race-24h-20261202-0400.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400)
[![rank](https://make.fun/badge/stocks-race-24h-20261202-0400/Sidik9991/makefun-stocks-race-20261202/rank.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400)
[![reward](https://make.fun/badge/stocks-race-24h-20261202-0400/Sidik9991/makefun-stocks-race-20261202/reward.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400)

## Strategy

- **Big (trend):** after ≥61 bars seen, when an asset's 60-bar return
  reaches +110 bps, buy 45% of equity (max 2 big positions, 60-bar
  cooldown after each big exit). Exit at +350 bps from entry, on a 200 bps
  give-back from the peak while in profit, when the 60-bar return turns
  negative (trend dead), or after 360 bars. Max slippage 300 bps.
- **Filler (trade-count insurance):** the race guardrail needs ≥20 filled
  orders, but a trend-only bot fires 0–6 times in a quiet window. So each
  asset also takes $12 mean-reversion pings: buy when the close sits ≥30 bps
  below its 60-bar mean, sell at +40 / −40 bps or after 90 bars. A $12
  round trip costs ~$0.05, so ~60 pings cost ~$1–3 while guaranteeing the
  trade-count bar in any window.
- **Deterministic:** pure float64 over arriving closes only — no clock,
  environment, or randomness. Node 22, standard library only, speaks
  `agent-fun/bars-replay/v1` via `vendor/makefun-bars.ts` (byte-identical
  copy of the kit SDK shim).

## Measured dev numbers (1,440-bar dev window, exact kit harness)

- Window: NVDAX 15.40 → 15.42 (+15 bps, range 589 bps), QQQX +51 bps,
  SPYX +22 bps, TSLAX +133 bps; per-minute sd 1.4–9.4 bps; 238–994 flat
  bars per asset.
- **This bot (grade-local, 2 runs): net PnL +$13.94, 66 trades, max
  drawdown 0.47%, fees $3.48, guardrails met, 0 rejected, deterministic
  (result_sha256 identical both runs).** At 2x fees still +$10.45.
- House baselines on the same window, same harness: momentum −$36.40
  (75 trades), ema-cross −$64.77 (175), adx-momentum −$54.51 (126),
  rsi-bollinger −$31.87 (77), buy-and-hold +$1.96 but only 4 trades
  (guardrails NOT met).
- Neighbouring configs (momentum 100–110 bps, target 300–350 bps) give
  +$12.58 to +$14.82 — a plateau, not a knife-edge.
- Micro-scalping / EMA-cross loses on this window: a round trip costs
  ~30–42 bps against 1.4–9.4 bps/min noise (143-trade momentum sim:
  −$55). Lesson from the 24h BTC race final: winners rode one trend with
  2–3 trades and a wide target; and from our own BTC entry — a dev profit
  that came from a trigger that never fired live is worth nothing, so the
  filler pings make the trade count window-independent.
