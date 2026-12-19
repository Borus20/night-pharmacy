import type { Key } from '../i18n/locales/en';
import { FIRST, LAST, TELL_TEXT, type MonsterType, type NightConfig } from './data';
import { Rng } from './rng';

export interface Look {
  skin: number; // index into palette
  hair: number;
  hairStyle: number; // 0 bald .. 5
  eyes: number;
  shirt: number;
  acc: number; // 0 none, 1 glasses, 2 cap, 3 earring
  face: number; // 0 narrow, 1 normal, 2 wide
  beard: boolean;
}

export type Flaw = 'expired' | 'name' | 'doctor' | 'stamp' | 'dose';

export interface Prescription {
  drugId: string;
  drugName: string;
  dose: number;
  daysAgo: number;
  doctor: string;
  stampReal: boolean;
}

export interface Customer {
  monster: MonsterType | null;
  look: Look;
  idLook: Look;
  name: string;
  idName: string;
  rx: Prescription;
  flaw: Flaw | null;
  line: Key;
  patience: number;
  golden: boolean;
  blinkSeed: number;
}

export type Action =
  | { kind: 'serve'; drugId: string }
  | { kind: 'refuse' }
  | { kind: 'shutter' }
  | { kind: 'timeout' };

export interface Verdict {
  ok: boolean;
  strike: boolean;
  scare: boolean; // a visitor got through: jump scare
  msg: Key;
  hint: Key | null; // where the player should have looked (shown after a mistake)
  base: number; // base pay before combo/speed
  emoji: string; // for the daily share card
}

const HUMAN_LINES: Key[] = ['l_h1', 'l_h2', 'l_h3', 'l_h4', 'l_h5', 'l_h6', 'l_h7', 'l_h8'];
const ECHO_LINES: Key[] = ['l_e1', 'l_e2', 'l_e3', 'l_e4', 'l_e5'];

const SIMILAR: Record<string, string> = {
  a: 'o', o: 'a', e: 'i', i: 'e', u: 'o', n: 'm', m: 'n', k: 'c', c: 'k', s: 'z', z: 's',
  v: 'w', w: 'v', r: 'l', l: 'r', t: 'd', d: 't', y: 'i', h: 'n', b: 'd', g: 'q', f: 'v', p: 'b',
};

/** Change one letter for a similar-looking one: "Novak" -> "Nowak". */
export function nearMiss(word: string, rng: Rng): string {
  const idx: number[] = [];
  for (let i = 1; i < word.length; i++) if (SIMILAR[word[i].toLowerCase()]) idx.push(i);
  if (!idx.length) return word + 'e';
  const i = rng.pick(idx);
  return word.slice(0, i) + SIMILAR[word[i].toLowerCase()] + word.slice(i + 1);
}

function randomLook(rng: Rng): Look {
  return {
    skin: rng.int(0, 5),
    hair: rng.int(0, 6),
    hairStyle: rng.int(0, 5),
    eyes: rng.int(0, 3),
    shirt: rng.int(0, 7),
    acc: rng.chance(0.45) ? rng.int(1, 3) : 0,
    face: rng.int(0, 2),
    beard: rng.chance(0.2),
  };
}

/**
 * A visibly different ID photo for mimics: one clear, checkable difference.
 * Only changes that are actually visible at ID-photo size are allowed
 * (e.g. never "recolour the hair" of a bald person or of someone whose hair is under a cap).
 */
function alteredLook(look: Look, rng: Rng): Look {
  const l = { ...look };
  const options: (() => void)[] = [
    () => { l.beard = !l.beard; },
    () => { l.hairStyle = l.hairStyle === 0 ? rng.int(1, 5) : l.hairStyle === 2 ? 0 : 2; },
  ];
  if (l.acc !== 2) options.push(() => { l.acc = l.acc === 1 ? 0 : 1; });
  if (l.hairStyle !== 0 && l.acc !== 2) options.push(() => { l.hair = (l.hair + rng.int(2, 5)) % 7; });
  rng.pick(options)();
  return l;
}

export function makeRegistry(rng: Rng): string[] {
  const lasts = rng.shuffle([...LAST]).slice(0, 6);
  return lasts.map((l) => `Dr. ${String.fromCharCode(65 + rng.int(0, 25))}. ${l}`);
}

function fakeDoctor(registry: string[], cfg: NightConfig, rng: Rng): string {
  if (rng.chance(cfg.subtle)) {
    const real = rng.pick(registry);
    const [dr, init, last] = real.split(' ');
    const fake = `${dr} ${init} ${nearMiss(last, rng)}`;
    if (!registry.includes(fake)) return fake;
  }
  let d: string;
  do d = `Dr. ${String.fromCharCode(65 + rng.int(0, 25))}. ${rng.pick(LAST)}`;
  while (registry.includes(d));
  return d;
}

export function makeCustomer(cfg: NightConfig, registry: string[], rng: Rng): Customer {
  const isMonster = cfg.tells.length > 0 && rng.chance(cfg.visitorChance);
  const monster: MonsterType | null = isMonster ? rng.pick(cfg.tells) : null;

  const look = randomLook(rng);
  const first = rng.pick(FIRST);
  const last = rng.pick(LAST);
  const name = `${first} ${last}`;
  const drug = rng.pick(cfg.shelf);

  const rx: Prescription = {
    drugId: drug.id,
    drugName: drug.name,
    dose: rng.pick(drug.doses),
    daysAgo: rng.int(0, 27),
    doctor: cfg.rules.has('registry') ? rng.pick(registry) : `Dr. ${String.fromCharCode(65 + rng.int(0, 25))}. ${rng.pick(LAST)}`,
    stampReal: true,
  };
  let idName = name;

  // Humans sometimes have exactly one problem with their papers. Visitors' papers are usually perfect: that is the trick.
  let flaw: Flaw | null = null;
  const flawChance = monster ? cfg.flawChance * 0.3 : cfg.flawChance;
  if (rng.chance(flawChance)) {
    const options: Flaw[] = [];
    if (cfg.rules.has('expiry')) options.push('expired');
    if (cfg.rules.has('id')) options.push('name');
    if (cfg.rules.has('registry')) options.push('doctor');
    if (cfg.rules.has('uv')) options.push('stamp');
    if (cfg.rules.has('dose')) options.push('dose');
    if (options.length) flaw = rng.pick(options);
  }
  const subtle = rng.chance(cfg.subtle);
  switch (flaw) {
    case 'expired':
      rx.daysAgo = subtle ? rng.int(32, 40) : rng.int(45, 320);
      break;
    case 'name':
      idName = subtle
        ? `${first} ${nearMiss(last, rng)}`
        : rng.chance(0.5)
          ? `${first} ${pickOther(LAST, last, rng)}`
          : `${pickOther(FIRST, first, rng)} ${last}`;
      break;
    case 'doctor':
      rx.doctor = fakeDoctor(registry, cfg, rng);
      break;
    case 'stamp':
      rx.stampReal = false;
      break;
    case 'dose': {
      const k = subtle ? 1.25 + rng.next() * 0.25 : 1.6 + rng.next() * 1.6;
      rx.dose = niceRound(drug.max * k);
      break;
    }
  }

  return {
    monster,
    look,
    idLook: monster === 'mimic' ? alteredLook(look, rng) : look,
    name,
    idName,
    rx,
    flaw,
    line: monster === 'echo' ? rng.pick(ECHO_LINES) : rng.pick(HUMAN_LINES),
    patience: cfg.patience * (0.9 + rng.next() * 0.2),
    golden: !monster && !flaw && rng.chance(0.06),
    blinkSeed: rng.next(),
  };
}

function pickOther<T>(arr: readonly T[], not: T, rng: Rng): T {
  let v: T;
  do v = rng.pick(arr);
  while (v === not);
  return v;
}

function niceRound(v: number): number {
  const step = v >= 200 ? 50 : v >= 50 ? 10 : v >= 10 ? 5 : 1;
  return Math.ceil(v / step) * step;
}

const FLAW_HINT: Record<Flaw, Key> = {
  expired: 'h_expiry',
  name: 'h_id',
  doctor: 'h_registry',
  stamp: 'h_uv',
  dose: 'h_dose',
};

const FLAW_MSG: Record<Flaw, Key> = {
  expired: 'e_expired',
  name: 'e_name',
  doctor: 'e_doctor',
  stamp: 'e_stamp',
  dose: 'e_dose',
};

/** Base pay for each correct answer, before night bonuses, combo and speed. The How-to-play screen reads these. */
export const PAY = { serve: 10, refuse: 8, shutter: 15, refuseAlien: 6 } as const;

export function judge(c: Customer, a: Action): Verdict {
  if (c.monster) {
    switch (a.kind) {
      case 'shutter': return { ok: true, strike: false, scare: false, msg: 'ok_shutter', hint: null, base: PAY.shutter, emoji: '\u{1F6E1}' };
      case 'refuse': return { ok: true, strike: false, scare: false, msg: 'ok_refuse_vis', hint: null, base: PAY.refuseAlien, emoji: '\u{1F6AB}' };
      case 'serve': return { ok: false, strike: true, scare: true, msg: 'e_served_visitor', hint: TELL_TEXT[c.monster], base: 0, emoji: '\u{1F480}' };
      case 'timeout': return { ok: false, strike: true, scare: true, msg: 'e_visitor_in', hint: TELL_TEXT[c.monster], base: 0, emoji: '\u{1F480}' };
    }
  }
  switch (a.kind) {
    case 'shutter': return { ok: false, strike: true, scare: false, msg: 'e_shutter_human', hint: 'h_human', base: 0, emoji: '❌' };
    case 'timeout': return { ok: false, strike: false, scare: false, msg: 'e_left', hint: null, base: 0, emoji: '⌛' };
    case 'refuse':
      return c.flaw
        ? { ok: true, strike: false, scare: false, msg: 'ok_refuse', hint: null, base: PAY.refuse, emoji: '\u{1F6AB}' }
        : { ok: false, strike: true, scare: false, msg: 'e_refused_valid', hint: 'h_valid', base: 0, emoji: '❌' };
    case 'serve':
      if (c.flaw) return { ok: false, strike: true, scare: false, msg: FLAW_MSG[c.flaw], hint: FLAW_HINT[c.flaw], base: 0, emoji: '❌' };
      if (a.drugId !== c.rx.drugId) return { ok: false, strike: true, scare: false, msg: 'e_wrong_drug', hint: 'h_drug', base: 0, emoji: '❌' };
      return { ok: true, strike: false, scare: false, msg: 'ok_serve', hint: null, base: PAY.serve, emoji: '✅' };
  }
}
