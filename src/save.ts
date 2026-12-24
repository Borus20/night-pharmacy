/** Everything persisted between visits lives in one localStorage record. */
export interface LocalRun {
  name: string;
  score: number;
  night: number;
  date: string;
}

export interface SaveData {
  lang: string | null;
  sound: boolean; // sound effects and rain
  music: boolean;
  bestScore: number;
  bestNight: number;
  runs: LocalRun[]; // local top 10
  nick: string;
  /** Name used on the leaderboard until the player types their own, e.g. "Pharmacist 4821". */
  autoNick?: string;
  clientId: string;
  daily: { num: number; score: number } | null;
  streak: { last: number; count: number };
  plays: number;
  /** Country the server put us in last time (two-letter code), for the "my country" board. */
  country?: string | null;
  /** A finished run that couldn't be sent (offline / server asleep); retried on the next visit. */
  pending?: PendingScore | null;
}

export interface PendingScore {
  run: string;
  score: number;
  night: number;
  stats: RunStats;
}

/** What the anti-cheat on the server looks at. */
export interface RunStats {
  decisions: number;
  rt: number[]; // reaction time per answer, ms
  untrusted: number; // clicks/keys sent by scripts, not by a person
  webdriver: boolean; // browser driven by automation
}

const KEY = 'night-pharmacy/v1';

function defaults(): SaveData {
  return {
    lang: null,
    sound: true,
    music: true,
    bestScore: 0,
    bestNight: 0,
    runs: [],
    nick: '',
    clientId: Math.random().toString(36).slice(2) + Date.now().toString(36),
    daily: null,
    streak: { last: 0, count: 0 },
    plays: 0,
  };
}

function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaults(), ...(JSON.parse(raw) as Partial<SaveData>) };
  } catch {
    /* private mode or corrupted: start fresh */
  }
  return defaults();
}

export const save: SaveData = load();

export function persist(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* storage full or blocked: the game still works, it just forgets */
  }
}

/** Records a finished endless run. Returns true if it is a new personal best. */
export function recordRun(score: number, night: number): boolean {
  const isBest = score > save.bestScore;
  if (isBest) save.bestScore = score;
  save.bestNight = Math.max(save.bestNight, night);
  save.runs.push({ name: save.nick || '—', score, night, date: new Date().toISOString().slice(0, 10) });
  save.runs.sort((a, b) => b.score - a.score);
  save.runs = save.runs.slice(0, 10);
  save.plays++;
  persist();
  return isBest;
}

/** Records a daily shift and updates the day streak. */
export function recordDaily(num: number, score: number): void {
  if (!save.daily || save.daily.num !== num || score > save.daily.score) save.daily = { num, score };
  if (save.streak.last === num - 1) save.streak = { last: num, count: save.streak.count + 1 };
  else if (save.streak.last !== num) save.streak = { last: num, count: 1 };
  persist();
}
