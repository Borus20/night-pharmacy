/**
 * World leaderboard on top of Supabase's REST API (plain fetch, no SDK).
 * Configure with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY at build time; see README for the SQL.
 * Without them the game silently falls back to the local leaderboard.
 */
import { isOfficialHost } from '../config';
import { save } from '../save';

export interface Entry {
  name: string;
  score: number;
  night: number;
  mine?: boolean;
}

export type Period = 'week' | 'all';

const URL_ = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '');
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Copies of the game on unofficial hosts never talk to the world leaderboard. */
export const online = Boolean(URL_ && KEY) && isOfficialHost();

function headers(extra: Record<string, string> = {}): HeadersInit {
  return { apikey: KEY!, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...extra };
}

/** Monday 00:00 UTC of the current week: the weekly board resets then, so newcomers always have a shot. */
export function weekStart(d = new Date()): string {
  const day = (d.getUTCDay() + 6) % 7;
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
  return m.toISOString();
}

export async function submitScore(score: number, night: number): Promise<void> {
  if (!online || score <= 0) return;
  try {
    await fetch(`${URL_}/rest/v1/scores`, {
      method: 'POST',
      headers: headers({ Prefer: 'return=minimal' }),
      body: JSON.stringify({ name: cleanName(save.nick) || 'anon', score, night, client_id: save.clientId }),
    });
  } catch {
    /* offline: nothing to do */
  }
}

export async function fetchTop(period: Period, limit = 50): Promise<Entry[] | null> {
  if (!online) return null;
  try {
    const q = new URLSearchParams({ select: 'name,score,night,client_id', order: 'score.desc', limit: String(limit * 3) });
    if (period === 'week') q.append('created_at', `gte.${weekStart()}`);
    const r = await fetch(`${URL_}/rest/v1/scores?${q}`, { headers: headers() });
    if (!r.ok) return null;
    const rows = (await r.json()) as { name: string; score: number; night: number; client_id: string }[];
    // One line per player: their best score.
    const seen = new Set<string>();
    const out: Entry[] = [];
    for (const row of rows) {
      if (seen.has(row.client_id)) continue;
      seen.add(row.client_id);
      out.push({ name: row.name, score: row.score, night: row.night, mine: row.client_id === save.clientId });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return null;
  }
}

/** Where would this score land this week? (1-based; counts runs, so it is an approximation for big boards). */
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
