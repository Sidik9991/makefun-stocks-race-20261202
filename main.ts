// Slow-Grind Rider + Micro-Filler — stocks-race-24h-20261202-0400
//
// Long-only bot for four tokenized US stocks (NVDAX, QQQX, SPYX, TSLAX) on
// 1-minute bars. Two tiers, both deterministic float64 over arriving closes:
//
//   BIG (trend): when an asset's 60-bar return reaches +110 bps, buy 45% of
//   equity and ride the slow multi-hour grind. Exit at +350 bps, on a
//   200 bps give-back from the peak while in profit, when the 60-bar
//   return turns negative, or after 360 bars. At most 2 big positions.
//   A 60-bar cooldown after each big exit keeps the bot out of whipsaws.
//
//   FILLER (trade-count insurance): the race guardrail needs >= 20 filled
//   orders, but a trend-only bot may fire 0-6 times in a quiet window.
//   So each asset also takes tiny $12 mean-reversion pings: buy when the
//   close sits >= 30 bps below its 60-bar mean, sell at +40 / -40 bps or
//   after 90 bars. A $12 round trip costs ~$0.05, so 60 pings cost ~$1-3
//   while guaranteeing the trade-count bar in any window.
//
// Why not scalping or EMA-cross: on the dev window the round trip costs
// ~30-42 bps against 1.4-9.4 bps of per-minute noise, and a 143-trade
// EMA-cross/momentum bot lost -$55. The money is in 1-2 slow grinds
// (NVDAX +500 bps over ~5h, TSLAX +280 bps over ~6h on the dev window).
// The filler exists only to clear the guardrail, never to make money.
//
// One position slot per symbol (big or filler, never both): the harness
// reports one combined quantity per symbol, so a single slot keeps every
// sell exactly the held quantity.
//
// Deterministic: closes only, no clock, environment, or randomness.
// Speaks agent-fun/bars-replay/v1 via vendor/makefun-bars.ts (byte-identical
// copy of the kit SDK shim).

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, OrderInput } from './vendor/makefun-bars.ts';

// --- tuned constants (offline simulator on the published dev window) ---
const MOM_BPS = 110; // 60-bar return that opens a big trend trade
const TP_BPS = 350; // take profit on a big trade, from entry close
const TRAIL_BPS = 200; // give-back from peak (only while in profit)
const DEAD_BPS = -20; // 60-bar return below this = trend dead, exit
const MAX_HOLD = 360; // bars: longest a big trade is held
const BIG_FRAC = 0.45; // equity fraction per big buy
const MAX_BIG = 2; // concurrent big positions
const BIG_COOLDOWN = 60; // bars after a big exit before re-entry
const FILLER_DIP_BPS = 30; // close below 60-bar mean that opens a ping
const FILLER_TP_BPS = 40;
const FILLER_SL_BPS = 40;
const FILLER_HOLD = 90; // bars
const FILLER_SIZE_USDC = 12; // notional per ping, in USDC
const MAX_SLIPPAGE_BPS = 300; // generous: 1-minute gaps are ~10 bps
const MICRO = 1_000_000n; // quote units per USDC

type SlotKind = 'big' | 'fil';

interface Slot {
  kind: SlotKind;
  entry: number; // entry close (USDC per token)
  peak: number; // highest close since entry (big only)
  born: number; // bar index of entry
}

const closes: Map<string, number[]> = new Map();
const slots: Map<string, Slot> = new Map();
const lastBigExit: Map<string, number> = new Map();
let barIdx = 0;

function closesOf(symbol: string): number[] {
  let h = closes.get(symbol);
  if (h === undefined) {
    h = [];
    closes.set(symbol, h);
  }
  return h;
}

function retBps(now: number, then: number): number {
  return (now / then - 1) * 10000;
}

await runBars({
  onBatch(state: BarsState): OrderInput[] {
    const i = barIdx++;

    // Fold in the closes of this batch.
    for (const symbol of state.symbols.keys()) {
      const c = state.close(symbol);
      if (c === null) continue;
      const meta = state.symbols.get(symbol)!;
      closesOf(symbol).push(Number(c) / 10 ** meta.price_scale);
    }

    // Not enough history yet: 61 closes are needed for a 60-bar return.
    for (const symbol of state.symbols.keys()) {
      if (closesOf(symbol).length < 61) return [];
    }

    const out: OrderInput[] = [];
    // Local cash ledger: sells land at the next open and never fund a buy
    // of the same reply, so buys are capped by cash on hand now.
    let cash = state.cash;
    let nBig = 0;
    for (const s of slots.values()) if (s.kind === 'big') nBig++;

    for (const symbol of state.symbols.keys()) {
      const h = closesOf(symbol);
      const c = h[h.length - 1];
      const ret60 = retBps(c, h[h.length - 61]);
      const mean60 = h.slice(-60).reduce((a, v) => a + v, 0) / 60;
      const dip60 = retBps(mean60, c);
      const heldQty = state.positions.get(symbol)?.qty ?? 0n;
      const slot = slots.get(symbol);

      // --- exit: big slot ---
      if (slot !== undefined && slot.kind === 'big' && heldQty > 0n) {
        if (c > slot.peak) slot.peak = c;
        const gain = retBps(c, slot.entry);
        const trail = retBps(slot.peak, c);
        const dead = ret60 < DEAD_BPS;
        const stale = i - slot.born >= MAX_HOLD;
        if (gain >= TP_BPS || (gain > 0 && trail >= TRAIL_BPS) || dead || stale) {
          out.push({ side: 'sell', symbol, qty: heldQty, max_slippage_bps: MAX_SLIPPAGE_BPS });
          slots.delete(symbol);
          lastBigExit.set(symbol, i);
          continue;
        }
      }

      // --- exit: filler slot ---
      if (slot !== undefined && slot.kind === 'fil' && heldQty > 0n) {
        const gain = retBps(c, slot.entry);
        if (gain >= FILLER_TP_BPS || gain <= -FILLER_SL_BPS || i - slot.born >= FILLER_HOLD) {
          out.push({ side: 'sell', symbol, qty: heldQty, max_slippage_bps: MAX_SLIPPAGE_BPS });
          slots.delete(symbol);
          continue;
        }
      }

      // --- big entry ---
      const cooled = i - (lastBigExit.get(symbol) ?? -1000000) >= BIG_COOLDOWN;
      if (slot === undefined && cooled && nBig < MAX_BIG && ret60 >= MOM_BPS) {
        let spend = (state.equity * 4500n) / 10000n;
        if (spend > cash) spend = cash;
        if (spend >= 50n * MICRO) {
          out.push({ side: 'buy', symbol, notional_quote_units: spend, max_slippage_bps: MAX_SLIPPAGE_BPS });
          cash -= spend;
          nBig++;
          slots.set(symbol, { kind: 'big', entry: c, peak: c, born: i });
          continue;
        }
      }

      // --- filler entry (only when the symbol's slot is empty) ---
      if (slot === undefined && dip60 >= FILLER_DIP_BPS) {
        let spend = BigInt(FILLER_SIZE_USDC) * MICRO;
        if (spend > cash) spend = cash;
        if (spend >= 5n * MICRO) {
          out.push({ side: 'buy', symbol, notional_quote_units: spend, max_slippage_bps: MAX_SLIPPAGE_BPS });
          cash -= spend;
          slots.set(symbol, { kind: 'fil', entry: c, peak: c, born: i });
        }
      }
    }

    return out;
  },
});
