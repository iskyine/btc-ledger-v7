const STEP = 900_000;
const UNIT = 10n ** 12n;
const ASSETS = ['ETH', 'SOL', 'RAY'];
const HOLD = {action: 'hold'} as const;
type Candle = {asset: string; t: number; open: string; close: string};
type Order = {asset: string; time: number; action: 'buy'; spend: bigint} |
             {asset: string; time: number; action: 'sell'};

// All accounting uses pBTC and 10^-12 units. Only one asset or order at a time.
export class Rotation {
  readonly add: boolean;
  readonly weakExit: boolean;
  readonly history: Map<string, {time: number | null; closes: bigint[]}>;
  cash: bigint;
  quantity: bigint;
  cost: bigint;
  legs: number;
  asset: string | null;
  pending: Order | null;
  lastExit: number;
  lastBuy: number;
  filled: boolean;
  start: number | null;
  time: number | null;
  leader: string | null;

  constructor({add = false, weakExit = true} = {}) {
    this.add = add;
    this.weakExit = weakExit;
    this.history = new Map(ASSETS.map(asset => [asset, {time: null, closes: []}]));
    this.cash = UNIT;
    this.quantity = 0n;
    this.cost = 0n;
    this.legs = 0;
    this.asset = null;
    this.pending = null;
    this.lastExit = -Infinity;
    this.lastBuy = -Infinity;
    this.filled = false;
    this.start = null;
    this.time = null;
    this.leader = null;
  }

  rankPreviousStep(time: number) {
    let best = 1;
    let leader = null;
    for (const asset of ASSETS) {
      const {time: last, closes} = this.history.get(asset)!;
      if (last !== time - STEP || closes.length < 25) return null;
      const ratio = Number(closes.at(-1)) / Number(closes.at(-25));
      if (ratio > best) {
        best = ratio;
        leader = asset;
      }
    }
    return leader;
  }

  settle(asset: string, time: number, open: bigint) {
    const order = this.pending;
    if (!order) return;
    if (time > order.time + STEP) {
      this.pending = null; // The next bar for this asset was missing.
      return;
    }
    if (asset !== order.asset || time !== order.time + STEP) return;
    this.pending = null;
    if (order.action === 'buy') {
      const bought = (order.spend * 9970n / 10000n) * UNIT / open;
      if (!bought) return;
      this.cash -= order.spend;
      this.quantity += bought;
      this.cost += order.spend;
      this.asset = asset;
      this.lastBuy = time;
      this.legs++;
    } else {
      this.cash += (this.quantity * open / UNIT) * 9970n / 10000n;
      this.cost = 0n;
      this.quantity = 0n;
      this.legs = 0;
      this.asset = null;
      this.lastExit = time;
    }
    this.filled = true;
  }

  buy(asset: string, time: number, close: bigint) {
    const equity = this.cash + this.quantity * close / UNIT;
    const spend = equity * 20n / 100n;
    if (spend > this.cash) return HOLD;
    this.pending = {asset, time, action: 'buy', spend};
    return {action: 'buy', pct: 20};
  }

  decide(candle: Candle) {
    const {asset, t} = candle;
    const open = BigInt(candle.open);
    const close = BigInt(candle.close);
    this.start ??= t;
    if (this.time !== t) {
      this.leader = this.rankPreviousStep(t);
      this.time = t;
    }
    this.settle(asset, t, open);
    const series = this.history.get(asset)!;
    if (series.time !== t - STEP) series.closes.length = 0;
    series.time = t;
    const closes = series.closes;
    closes.push(close);
    if (closes.length > 26) closes.shift();
    const step = (t - this.start) / STEP;
    if (this.pending || (this.asset && this.asset !== asset)) return HOLD;

    if (this.asset) {
      const mark = this.quantity * close / UNIT;
      const target = mark * 9970n / 10000n >= this.cost * 102n / 100n;
      const weak = closes.length >= 26 && close < closes.at(-25)! &&
        closes.at(-2)! < closes.at(-26)! && t >= this.lastBuy + 4 * STEP;
      if (target || (this.weakExit && weak)) {
        this.pending = {asset, time: t, action: 'sell'};
        return {action: 'sell', pct: 100};
      }
      // A new completed UTC hourly close turns up after a flat or down hour.
      const turnsUp = t % (4 * STEP) === 0 && closes.length >= 9 &&
        close > closes.at(-5)! && closes.at(-5)! <= closes.at(-9)!;
      if (this.add && this.legs === 1 && t > this.lastBuy && step < 280 &&
          this.leader === asset && turnsUp && mark <= this.cash / 4n) {
        return this.buy(asset, t, close);
      }
      return HOLD;
    }

    if (t < this.lastExit + 2 * STEP || step >= 286) return HOLD;
    if (!this.filled && step >= 256 && (asset === 'ETH' || step >= 272)) {
      return this.buy(asset, t, close);
    }
    if (asset !== this.leader || closes.length < 25 || close <= closes.at(-2)!) return HOLD;
    const previous = closes.slice(-25, -1);
    const high = previous.reduce((a, b) => a > b ? a : b);
    return close * 1000n <= high * 988n ? this.buy(asset, t, close) : HOLD;
  }
}
