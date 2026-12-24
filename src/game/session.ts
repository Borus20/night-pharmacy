import { dailyConfig, nightConfig, type Boosts, type NightConfig } from './data';
import { judge, makeCustomer, makeRegistry, type Action, type Customer, type Verdict } from './customer';
import { Rng } from './rng';

export const MAX_LIVES = 3;
const GAP_SECONDS = 1.1; // pause between customers

export type Mode = 'endless' | 'daily';
export type ShopItem = 'bulb' | 'coffee' | 'cat';

/**
 * Shop prices are a share of what this player earns in a night, so they bite the same for a beginner
 * and for a pro, and one good night never pays for the rest of the run. Buying all three costs about
 * 80% of an average night (the last two). Earning less on purpose doesn't pay: every $1 not earned saves at most $0.80.
 */
export const SHOP_SHARE: Record<ShopItem, number> = { bulb: 0.42, cat: 0.24, coffee: 0.14 };

export interface NightStats {
  served: number;
  mistakes: number;
  earned: number;
  bestCombo: number;
}

export interface Outcome {
  verdict: Verdict;
  pay: number;
  golden: number;
  comboMul: number;
}

/** One whole run: endless nights until the lights go out, or a single daily night. */
export class Run {
  readonly rng: Rng;
  readonly registry: string[];
  readonly startDate: Date;
  night = 0;
  lives = MAX_LIVES;
  score = 0; // everything earned this run: the leaderboard number
  cash = 0; // spendable in the shop
  combo = 0;
  bestCombo = 0;
  boosts: Boosts = { coffee: false, cat: false }; // bought in the shop, for the next night
  active: Boosts = { coffee: false, cat: false }; // in effect during the current night
  emojis: string[] = [];
  /** Money earned in each finished night, for shop prices. */
  nightEarned: number[] = [];
  current: Night | null = null;

  constructor(readonly mode: Mode, readonly seed: number) {
    this.rng = new Rng(seed);
    this.registry = makeRegistry(this.rng);
    const d = new Date();
    this.startDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  get over(): boolean {
    return this.lives <= 0;
  }

  get comboMul(): number {
    return 1 + Math.min(3, Math.floor(this.combo / 3) * 0.5);
  }

  dateOf(night: number, daysAgo = 0): Date {
    const d = new Date(this.startDate);
    d.setDate(d.getDate() + night - 1 - daysAgo);
    return d;
  }

  /** Call when a night ends (06:00). */
  finishNight(night: Night): void {
    this.nightEarned.push(night.stats.earned);
  }

  /** A normal night for this player: the average of the last two, with a floor so a disastrous night doesn't make everything nearly free. */
  get nightValue(): number {
    const last = this.nightEarned.slice(-2);
    const avg = last.length ? last.reduce((a, b) => a + b, 0) / last.length : 0;
    return Math.max(60 + 20 * this.night, avg);
  }

  price(item: ShopItem): number {
    return Math.max(5, Math.round((this.nightValue * SHOP_SHARE[item]) / 5) * 5);
  }

  startNight(): Night {
    this.night++;
    const cfg = this.mode === 'daily' ? dailyConfig(this.rng) : nightConfig(this.night, this.rng, this.boosts);
    this.active = this.mode === 'daily' ? { coffee: false, cat: false } : this.boosts;
    this.boosts = { coffee: false, cat: false };
    this.current = new Night(this, cfg);
    return this.current;
  }

  resolve(night: Night, action: Action): Outcome {
    const c = night.customer!;
    const verdict = judge(c, action);
    let pay = 0;
    let golden = 0;
    const comboMul = this.comboMul;
    if (verdict.ok) {
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      night.stats.bestCombo = Math.max(night.stats.bestCombo, this.combo);
      const speed = 1 + 0.5 * Math.max(0, night.patienceLeft / c.patience);
      pay = Math.round(verdict.base * night.cfg.payMul * comboMul * speed);
      if (c.golden && action.kind === 'serve') golden = Math.round(pay * 3);
      night.stats.served++;
    } else {
      this.combo = 0;
      if (verdict.strike) {
        this.lives--;
        night.stats.mistakes++;
      }
    }
    const total = pay + golden;
    this.score += total;
    this.cash += total;
    night.stats.earned += total;
    this.emojis.push(verdict.emoji);
    night.endCustomer();
    return { verdict, pay, golden, comboMul };
  }
}

export class Night {
  readonly stats: NightStats = { served: 0, mistakes: 0, earned: 0, bestCombo: 0 };
  readonly hourSeconds: number;
  elapsed = 0;
  customer: Customer | null = null;
  patienceLeft = 0;
  private gap = 0.6;
  count = 0;

  constructor(readonly run: Run, readonly cfg: NightConfig) {
    this.hourSeconds = cfg.nightSeconds / 6;
  }

  /** 0..1 progress from 00:00 to 06:00. */
  get progress(): number {
    return Math.min(1, this.elapsed / this.cfg.nightSeconds);
  }

  get clock(): string {
    const minutes = Math.floor(this.progress * 360);
    const h = Math.floor(minutes / 60);
    const m = Math.floor((minutes % 60) / 10) * 10;
    return `0${h}:${m === 0 ? '00' : m}`;
  }

  get finished(): boolean {
    return this.progress >= 1 && !this.customer;
  }

  /** Advance time. Returns 'arrive' when a new customer walks up, 'timeout' when one runs out of patience. */
  tick(dt: number): 'arrive' | 'timeout' | null {
    this.elapsed += dt;
    if (this.customer) {
      this.patienceLeft -= dt;
      if (this.patienceLeft <= 0) return 'timeout';
      return null;
    }
    if (this.progress >= 1) return null;
    this.gap -= dt;
    if (this.gap <= 0) {
      this.customer = makeCustomer(this.cfg, this.run.registry, this.run.rng);
      this.patienceLeft = this.customer.patience;
      this.count++;
      return 'arrive';
    }
    return null;
  }

  endCustomer(): void {
    this.customer = null;
    this.gap = GAP_SECONDS;
  }
}

export function dailyNumber(d = new Date()): number {
  const epoch = Date.UTC(2026, 0, 1);
  const today = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.floor((today - epoch) / 86400000) + 1;
}
