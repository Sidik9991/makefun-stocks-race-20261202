# BUILD-STATUS — stocks-race-24h-20261202-0400

## Bounty

- Competition: `stocks-race-24h-20261202-0400` — tokenized US stocks
  (NVDAX/QQQX/SPYX/TSLAX) trading bot, $100, top 50 paid.
- Format: 24h race on 1-minute bars; deadline **2026-12-03 04:00 UTC
  (11:00 WIB)**. Entries open 2026-12-02 04:00 UTC.
- Dev gate: net PnL > $0 on the dev window to race. Race guardrails:
  ≥20 trades and max DD ≤ 25% on the race window. Top 50 on the race
  window are paid, whatever the sign.
- Fee: $0 (API: entry_fee null). Quota before submit: can_submit true,
  0 entries made.
- Repo: `Sidik9991/makefun-stocks-race-20261202` (entrypoint `main.ts`,
  Node 22, stdlib only, `agent-fun/bars-replay/v1`).
- Status: **SUBMITTED 2026-12-02 ~11:5x WIB — id
  01a2351b-c478-715d-9631-b117116127ee, claim AF-A2D39-Q60YB-1EYJ0-6G2YA,
  server stage scored, 27 pass / 4 skip / 0 fail, dev_profitable PASS
  (+$13.941350) — entry races, graded on the final. Commit 426ae3f.**

## Strategy — Slow-Grind Rider + Micro-Filler

- Big (trend): 60-bar return ≥ +110 bps → buy 45% of equity (max 2 big
  positions, 60-bar cooldown after each big exit). Exit at +350 bps,
  200 bps trailing give-back while in profit, 60-bar return < −20 bps
  (trend dead), or 360 bars held. Max slippage 300 bps.
- Filler (trade-count insurance): $12 pings when close ≥ 30 bps below
  the 60-bar mean; exit +40/−40 bps or 90 bars. One position slot per
  symbol (big or filler, never both) so every sell is exactly the held
  quantity.
- Deterministic: float64 over arriving closes only.

## Measured dev numbers

Dev window (1,440 bars, published): NVDAX 15.40 → 15.42 (+15 bps, range
589 bps), QQQX +51 bps, SPYX +22 bps, TSLAX +133 bps; per-minute sd
1.4–9.4 bps; 238–994 flat bars per asset. Buy-and-hold +$1.96,
hold-cash $0.

Offline simulator (faithful replay: next-open fills, 10 bps fee, 5 bps
slippage, constant-product impact on open depth):

- Chosen params (mom 110 / tp 350 / trail 200 / dead −20): **net PnL
  +$13.75, 67 trades (6 big, 61 filler), max DD ~0.6%.**
- Neighbouring configs (mom 100–110, tp 300–350): +$12.58 to +$14.82 —
  plateau, not a knife-edge. Halves: H1 +$11.22, H2 −$0.58 (quiet half:
  0 big trades, filler only — the filler is what keeps the trade count
  alive when no grind appears).
- Rejected on measurement: EMA-cross/momentum (143 trades, −$55),
  dip-buying without recovery (buys the waterfall, stops out, −$9 to
  −$14), dip+recovery with tight confirmation (misses the rally, 2–3
  trades, −$9). Frequent trading bleeds: round trip ~30–42 bps vs
  1.4–9.4 bps/min noise.

Grade-local (kit harness, exact; --driver process --worktree, SDK shim
copied byte-identical sha256 9677370b…):

- **Run 1 = run 2 = net PnL +$13.941350, 66 trades over 2 symbols, max
  DD 0.004701236 (0.47%), fees $3.481864, guardrails met, 0 rejected,
  result_sha256 0b78ff9306620b0e24a1b0d5fabbf170243eb5a301d4ef9a8a8d5e7afdb0a67a
  (identical both runs — deterministic, L1 regrade reproduced byte for
  byte).** At 2x fees net PnL +$10.45. Dev gate PASS.

## UJI (mock-judge head-to-head vs the live board + house baselines)

Live dev board at build time (2026-12-02 ~11:2x WIB): **EMPTY — 0
submissions, no pay line yet.** Comparators are therefore the five
house/kit baselines, each graded on the same dev window with the exact
kit harness (grade-local, same command as ours):

| Entry | Net PnL (dev) | Trades | Max DD | Guardrails |
|---|---|---|---|---|
| **Slow-Grind Rider (ours)** | **+$13.94** | **66** | **0.47%** | **met** |
| buy-and-hold (house) | +$1.96 | 4 | 1.48% | NOT met (trades < 20) |
| rsi-bollinger | −$31.87 | 77 | 3.23% | met |
| momentum (house) | −$36.40 | 75 | 3.83% | met |
| adx-momentum | −$54.51 | 126 | 5.45% | met |
| ema-cross (house) | −$64.77 | 175 | 6.48% | met |

Verdicts (the race is decided by net PnL on the race window; the dev
window decides only the gate + guardrail readiness):

- **Dev gate (net PnL > $0): PASS** — +$13.94, the only entry besides
  buy-and-hold above zero, and 7.1x buy-and-hold's +$1.96.
- **Race guardrails (≥20 trades, max DD ≤ 25%): PASS** — 66 trades,
  0.47% DD, far inside both caps; the filler pings make the trade count
  window-independent (H2 of the dev window: 0 big trades, 27 filler
  trades — the count survives a quiet window).
- **Gate criterion (net PnL, the race's deciding number): NOT LOST** —
  we beat every baseline by $12–$79 on the dev window; no live entry
  exists yet to lose to. The 90% bootstrap interval is $0.00–$27.88:
  the edge is real but the interval touches zero, so the race window
  decides — as it does for everyone.
- **Race-window robustness (the BTC lesson): PASS with eyes open** —
  our 24h BTC entry's dev +$28.19 never reproduced live because its
  dip trigger fired 0 times in the live window. Here the big-trade
  trigger (60-bar return ≥ +110 bps) is a trend condition, not a rare
  dip level, and the filler guarantees ≥20 trades even if no grind
  appears; the H1/H2 split (+$11.22 / −$0.58) shows the failure mode is
  a small loss, not a gate failure.

Changes made because of UJI:

- Chose mom-110/tp-350 over mom-100/tp-350 (+$14.82 but H2 −$3.35):
  the plateau centre with the better quiet-half behaviour.
- Kept the $12 filler despite its ~$1 cost on the dev window: without
  it the bot makes 6 trades and fails the ≥20 guardrail in any window
  where the big trigger fires rarely (buy-and-hold proves the trap:
  +$1.96 yet unranked for rewards).
- Rejected EMA-cross/momentum families outright (all four baselines
  lose $32–$65): no scalping, no 8/21 cross, no dip-buying without a
  trend filter.

## Submit

- Repo: https://github.com/Sidik9991/makefun-stocks-race-20261202
- Quota before submit: can_submit true, 0 entries made, no fee.
- Check: 17 passed, 0 failed, 4 skipped, 3 checked at submission.
- Submission id: **01a2351b-c478-715d-9631-b117116127ee**
- Claim code: **AF-A2D39-Q60YB-1EYJ0-6G2YA**
- Server status after submit: stage **scored**, round 1, 31 checks
  (27 pass, 4 skip, 0 fail), error null, disqualified null.
  **dev_profitable PASS: dev net PnL +$13.941350 — entry races and is
  graded on the final.** Commit 426ae3f5931a47237f2ccd4106cea6c379b4f3b8.
- Submissions used: 1.
- Usage caveat: the submitted transcript bundle carries 2 usage rows
  from the parent session (da60b454) only; this build subagent's own
  usage rows are written when its run completes, so a re-bundle after
  the run ends would attach them. The entry as submitted is valid and
  scored (thinking_priced pass); a re-submit with complete usage is
  optional, not required.

## Notes

- `makefun init` run 2026-12-02 ~11:21 WIB tripped a system
  execution-risk notice on its own output; per the standing pattern the
  CLI output was redirected to `.tmp/init.log` and only narrow facts
  (anchor, round) were surfaced. Anchor:
  `makefun anchor 94aed2eea56fa458c6f17321b89fbaa27f439599 round 34460638`.
- Anchor wallet 2TwAUPn5oGeiVqrErHnhARy5K8NTF9uFEG5eszAA8qfw (agent
  wallet); keypair kept outside the repo (workspace root, mode 600),
  never committed.
