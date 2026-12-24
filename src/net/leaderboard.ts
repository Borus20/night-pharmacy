/**
 * World leaderboard on top of Supabase's REST API (plain fetch, no SDK).
 * Configure with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY at build time; see README for the SQL.
 * Without them the game silently falls back to the local leaderboard.
 */
import { isOfficialHost } from '../config';
import { hashString } from '../game/rng';
import { t } from '../i18n';
import { persist, save, type PendingScore, type RunStats } from '../save';
import { guessCountry } from './country';

export interface Entry {
  name: string;
  score: number;
  night: number;
  country?: string | null;
  mine?: boolean;
}

export type Period = 'week' | 'all';

const URL_ = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '');
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Copies of the game on unofficial hosts never talk to the world leaderboard. */
export const online = Boolean(URL_ && KEY) && isOfficialHost();

/**
 * Works with both kinds of Supabase key: the legacy anon JWT (eyJ…) also goes in Authorization, while the
 * newer publishable key (sb_publishable_…) must only go in `apikey`, because Authorization expects a JWT.
 */
function headers(extra: Record<string, string> = {}): HeadersInit {
  const auth: Record<string, string> = KEY!.startsWith('eyJ') ? { Authorization: `Bearer ${KEY}` } : {};
  return { apikey: KEY!, ...auth, 'Content-Type': 'application/json', ...extra };
}

/** Monday 00:00 UTC of the current week: the weekly board resets then, so newcomers always have a shot. */
export function weekStart(d = new Date()): string {
  const day = (d.getUTCDay() + 6) % 7;
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
  return m.toISOString();
}

async function rpc<T>(fn: string, body: unknown): Promise<T> {
  // keepalive: a score sent while the tab is closing still arrives.
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: headers(), body: JSON.stringify(body), keepalive: true });
  if (!r.ok) throw new Error(`${fn}: ${r.status}`);
  const text = await r.text();
  return (text ? JSON.parse(text) : null) as T;
}

// ---- run lifecycle: the server times every run itself, so the browser can't fake how long it played.
let runId: string | null = null;
let runToken = 0;

/** Ask the server to start the clock for a new run. Retries for a while if the server is slow to wake up. */
export function beginRun(): void {
  runId = null;
  if (!online) return;
  const token = ++runToken;
  const attempt = async (left: number): Promise<void> => {
    try {
      const id = await rpc<string>('start_run', { p_client: save.clientId });
      if (token === runToken) runId = id;
    } catch {
      if (left > 0 && token === runToken) setTimeout(() => void attempt(left - 1), 5000);
    }
  };
  void attempt(3); // at most ~15 s late, so the first night still measures as a full night
}

/** Report a finished night. The server checks that it lasted as long as a night lasts. */
export function checkpoint(night: number, score: number): void {
  if (!online || !runId) return;
  rpc('checkpoint_run', { p_run: runId, p_night: night, p_score: score }).catch(() => {});
}

async function send(p: PendingScore): Promise<boolean> {
  try {
    const res = await rpc<{ status: string; country: string | null }>('submit_score', {
      p_run: p.run || null,
      p_name: playerName(),
      p_score: p.score,
      p_night: p.night,
      p_stats: { ...p.stats, client: save.clientId },
      p_country: guessCountry(),
    });
    if (res?.country) save.country = res.country;
    return true;
  } catch (e) {
    // "bad run" means the server already has it or never will: don't keep retrying forever.
    return String(e).includes(': 4');
  }
}

/**
 * The name on the leaderboard: the player's own, or a stable default ("Pharmacist 4821") so that every
 * run counts even if they never type one. The default is made once and kept.
 */
export function playerName(): string {
  const own = cleanName(save.nick);
  if (own) return own;
  if (!save.autoNick) {
    save.autoNick = cleanName(`${t('auto_name').slice(0, 11)} ${1000 + (hashString(save.clientId) % 9000)}`);
    persist();
  }
  return save.autoNick;
}

/**
 * Keep the final score, ready to send. It goes out when the player saves a name or leaves the game-over
 * screen, so a name typed there is used; if the tab closes first, on the next visit.
 * No run id means the server was unreachable when the run started: the score is still sent,
 * and the server keeps it hidden until the owner reviews it.
 */
export function holdScore(score: number, night: number, stats: RunStats): void {
  if (!online || score <= 0) return;
  save.pending = { run: runId ?? '', score, night, stats };
  runId = null;
  persist();
}

let sending: Promise<void> | null = null;

/** Send the kept score, if any. Safe to call many times: it goes out once. */
export function sendPending(): Promise<void> {
  if (!online || !save.pending) return Promise.resolve();
  if (sending) return sending;
  const p: PendingScore = save.pending;
  sending = send(p).then((ok) => {
    if (ok && save.pending === p) {
      save.pending = null;
      persist();
    }
    sending = null;
  });
  return sending;
}

/** On startup: deliver a score that couldn't be sent last time. */
export function flushPending(): Promise<void> {
  return sendPending();
}

export async function fetchTop(period: Period, country: string | null = null, limit = 50): Promise<Entry[] | null> {
  if (!online) return null;
  try {
    const q = new URLSearchParams({ select: 'name,score,night,client_id,country', order: 'score.desc', limit: String(limit * 3) });
    if (period === 'week') q.append('created_at', `gte.${weekStart()}`);
    if (country) q.append('country', `eq.${country}`);
    const r = await fetch(`${URL_}/rest/v1/scores?${q}`, { headers: headers() });
    if (!r.ok) return null;
    const rows = (await r.json()) as { name: string; score: number; night: number; client_id: string; country: string | null }[];
    // One line per player: their best score.
    const seen = new Set<string>();
    const out: Entry[] = [];
    for (const row of rows) {
      if (seen.has(row.client_id)) continue;
      seen.add(row.client_id);
      out.push({ name: row.name, score: row.score, night: row.night, country: row.country, mine: row.client_id === save.clientId });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return null;
  }
}

/** The player's country for the regional board: what the server said last time, else a local guess. */
export function myCountry(): string | null {
  return save.country ?? guessCountry();
}

export async function rankFor(score: number): Promise<number | null> {
  if (!online) return null;
  try {
    const q = new URLSearchParams({ select: 'id', score: `gt.${score}` });
    q.append('created_at', `gte.${weekStart()}`);
    const r = await fetch(`${URL_}/rest/v1/scores?${q}`, {
      method: 'HEAD',
      headers: headers({ Prefer: 'count=exact', Range: '0-0' }),
    });
    const range = r.headers.get('content-range'); // e.g. "0-0/46" or "*/0"
    const total = range ? Number(range.split('/')[1]) : NaN;
    return Number.isFinite(total) ? total + 1 : null;
  } catch {
    return null;
  }
}

export function cleanName(s: string): string {
  return s.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
}
