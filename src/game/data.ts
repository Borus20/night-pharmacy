import type { Key } from '../i18n/locales/en';
import { Rng } from './rng';

/** All drugs are fictional. */
export interface Drug {
  id: string;
  name: string;
  color: string; // box color
  cap: string; // cap / stripe color
  doses: number[]; // normal prescribed doses, mg
  max: number; // maximum allowed dose, mg
}

export const DRUGS: Drug[] = [
  { id: 'somnex', name: 'Somnex', color: '#5b7cfa', cap: '#e8ecff', doses: [10, 20, 25], max: 40 },
  { id: 'calmira', name: 'Calmira', color: '#f27ab8', cap: '#ffe3f1', doses: [5, 10], max: 15 },
  { id: 'dolorin', name: 'Dolorin', color: '#e24b4b', cap: '#ffd9d9', doses: [200, 250, 400], max: 600 },
  { id: 'pyretol', name: 'Pyretol', color: '#f2c94c', cap: '#fff6d6', doses: [250, 500], max: 750 },
  { id: 'vexadol', name: 'Vexadol', color: '#4cbf73', cap: '#dcf7e5', doses: [50, 75], max: 100 },
  { id: 'nocturin', name: 'Nocturin', color: '#9b5de5', cap: '#eee0ff', doses: [2, 4], max: 6 },
  { id: 'lumivax', name: 'Lumivax', color: '#2ec4d6', cap: '#d8f8fc', doses: [15, 30], max: 45 },
  { id: 'ferrocin', name: 'Ferrocin', color: '#f0883e', cap: '#ffe6d1', doses: [100, 150], max: 200 },
  // Look-alikes, added to the shelf on later nights.
  { id: 'somnax', name: 'Somnax', color: '#5b7cfa', cap: '#ffe3a3', doses: [5, 10], max: 20 },
  { id: 'calmora', name: 'Calmora', color: '#f27ab8', cap: '#c9f0ff', doses: [20, 40], max: 60 },
];

export const FIRST = [
  'Anna', 'Liam', 'Sofia', 'Noah', 'Mia', 'Omar', 'Yuki', 'Lucas', 'Elena', 'Mateo', 'Aiko', 'Ivan',
  'Chloe', 'Arjun', 'Leila', 'Felix', 'Nadia', 'Hugo', 'Mei', 'Diego', 'Sara', 'Jonas', 'Amara', 'Theo',
  'Rosa', 'Kenji', 'Ines', 'Viktor', 'Lina', 'Marco', 'Priya', 'Emil', 'Zoe', 'Rafael', 'Hana', 'Oscar',
];
export const LAST = [
  'Novak', 'Silva', 'Tanaka', 'Moreau', 'Kowalski', 'Rossi', 'Haddad', 'Fischer', 'Ortega', 'Petrov',
  'Kim', 'Larsen', 'Duarte', 'Ivanova', 'Bianchi', 'Sato', 'Weber', 'Nguyen', 'Costa', 'Lindqvist',
  'Morales', 'Okafor', 'Sharma', 'Becker', 'Romero', 'Park', 'Dubois', 'Horvat', 'Mendes', 'Yilmaz',
];

export type Rule = 'drug' | 'expiry' | 'id' | 'visitors' | 'registry' | 'uv' | 'dose';
export type MonsterType = 'hollow' | 'mimic' | 'starer' | 'grinner' | 'echo';
export type Mutator = 'moon' | 'blackout' | 'rush' | 'fog';

export const RULE_TEXT: Record<Rule, Key> = {
  drug: 'r_drug',
  expiry: 'r_expiry',
  id: 'r_id',
  visitors: 'r_visitors',
  registry: 'r_registry',
  uv: 'r_uv',
  dose: 'r_dose',
};
/** Where the player checks each rule: shown in the rulebook, the night intro and after a mistake. */
export const RULE_HINT: Record<Rule, Key> = {
  drug: 'h_drug',
  expiry: 'h_expiry',
  id: 'h_id',
  visitors: 'h_visitors',
  registry: 'h_registry',
  uv: 'h_uv',
  dose: 'h_dose',
};
export const TELL_TEXT: Record<MonsterType, Key> = {
  hollow: 't_hollow',
  mimic: 't_mimic',
  starer: 't_starer',
  grinner: 't_grinner',
  echo: 't_echo',
};
export const MUTATOR_TEXT: Record<Mutator, Key> = {
  moon: 'mut_moon',
  blackout: 'mut_blackout',
  rush: 'mut_rush',
  fog: 'mut_fog',
};

/** What unlocks on which night. After night 10 the game is endless and only gets harder. */
export const UNLOCKS: { night: number; rule?: Rule; tell?: MonsterType; memo: Key }[] = [
  { night: 1, rule: 'drug', memo: 'm_1' },
  { night: 2, rule: 'expiry', memo: 'm_2' },
  { night: 3, rule: 'id', memo: 'm_3' },
  { night: 4, rule: 'visitors', tell: 'hollow', memo: 'm_4' },
  { night: 5, rule: 'registry', memo: 'm_5' },
  { night: 6, rule: 'uv', tell: 'mimic', memo: 'm_6' },
  { night: 7, rule: 'dose', memo: 'm_7' },
  { night: 8, tell: 'starer', memo: 'm_starer' },
  { night: 9, tell: 'grinner', memo: 'm_grinner' },
  { night: 10, tell: 'echo', memo: 'm_echo' },
  { night: 11, memo: 'm_endless' },
];

export interface NightConfig {
  night: number;
  rules: Set<Rule>;
  tells: MonsterType[];
  newRule: Rule | null;
  newTell: MonsterType | null;
  memo: Key | null;
  shelf: Drug[];
  visitorChance: number;
  flawChance: number;
  patience: number; // seconds a customer waits
  nightSeconds: number; // real seconds from 00:00 to 06:00
  subtle: number; // 0..1 chance a forgery is a near-miss (one letter off)
  payMul: number;
  mutator: Mutator | null;
}

export interface Boosts {
  coffee: boolean;
  cat: boolean;
}

export function nightConfig(night: number, rng: Rng, boosts: Boosts): NightConfig {
  const rules = new Set<Rule>();
  const tells: MonsterType[] = [];
  let newRule: Rule | null = null;
  let newTell: MonsterType | null = null;
  let memo: Key | null = null;
  for (const u of UNLOCKS) {
    if (u.night > night) break;
    if (u.rule) rules.add(u.rule);
    if (u.tell) tells.push(u.tell);
    if (u.night === night) {
      newRule = u.rule ?? null;
      newTell = u.tell ?? null;
      memo = u.memo;
    }
  }

  const shelfSize = night >= 10 ? 10 : night >= 9 ? 9 : night >= 6 ? 8 : night >= 5 ? 7 : night >= 2 ? 6 : 5;
  const shelf = DRUGS.slice(0, shelfSize);
  rng.shuffle(shelf);

  let visitorChance = rules.has('visitors') ? Math.min(0.42, 0.16 + (night - 4) * 0.025) : 0;
  let patience = Math.max(11, 30 - (night - 1) * 1.4);
  let nightSeconds = 70 + Math.min(night, 12) * 4;
  let payMul = 1;

  let mutator: Mutator | null = null;
  if (night >= 11 && rng.chance(0.65)) mutator = rng.pick<Mutator>(['moon', 'blackout', 'rush', 'fog']);
  if (mutator === 'moon') visitorChance = Math.min(0.6, visitorChance * 1.8);
  if (mutator === 'rush') {
    nightSeconds *= 0.7;
    payMul *= 2;
  }
  if (mutator === 'fog') patience *= 0.7;

  if (boosts.coffee) patience *= 1.3;
  if (boosts.cat) payMul *= 1.3;

  return {
    night,
    rules,
    tells,
    newRule,
    newTell,
    memo,
    shelf,
    visitorChance,
    flawChance: night <= 1 ? 0 : Math.min(0.5, 0.3 + night * 0.015),
    patience,
    nightSeconds,
    subtle: night >= 8 ? Math.min(0.8, 0.25 + (night - 8) * 0.08) : 0,
    payMul,
    mutator,
  };
}

/** Daily shift: one long night with everything unlocked, same for every player on that date. */
export function dailyConfig(rng: Rng): NightConfig {
  const c = nightConfig(10, rng, { coffee: false, cat: false });
  c.memo = null;
  c.newRule = null;
  c.newTell = null;
  c.nightSeconds = 150;
  c.patience = 20;
  return c;
}
