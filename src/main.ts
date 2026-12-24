import './styles.css';
import { MENU, NIGHT, sfx } from './audio';
import { PLAY_URL, REPO_URL, isOfficialHost } from './config';
import { DRUGS, MUTATOR_TEXT, RULE_HINT, RULE_TEXT, TELL_TEXT, UNLOCKS, type Mutator, type Rule } from './game/data';
import { PAY, type Action, type Customer } from './game/customer';
import { hashString } from './game/rng';
import { MAX_LIVES, Run, dailyNumber, type Night, type Outcome, type ShopItem } from './game/session';
import { LANGS, detectLang, fmtDate, fmtNum, lang, setLang, t, type Key } from './i18n';
import { countryName, flag } from './net/country';
import {
  beginRun, checkpoint, cleanName, fetchTop, flushPending, holdScore, myCountry, online, playerName, rankFor, sendPending,
  type Entry, type Period,
} from './net/leaderboard';
import {
  SCENE_H, SCENE_W, TITLE_H, TITLE_W, drawCamera, drawIdPhoto, drawScare, drawScene, drawTitle,
} from './render/pixel';
import { recordDaily, recordRun, persist, save, type RunStats } from './save';
import { $, closeModal, esc, flash, modalOpen, openModal, signatureSvg, toast } from './ui/dom';


const game = $('#game');
const stage = $('#stage');

// ------------------------------------------------------------------ scaling
function fit(): void {
  const s = Math.min(window.innerWidth / 640, window.innerHeight / 360);
  game.style.transform = `scale(${s})`;
}
window.addEventListener('resize', fit);
fit();

// ------------------------------------------------------------------ state
type Screen = 'title' | 'play';
type Phase = 'intro' | 'open' | 'summary' | 'shop' | 'over' | 'paused';

let screen: Screen = 'title';
let phase: Phase = 'intro';
let run: Run | null = null;
let night: Night | null = null;
let time = 0;

// Per-customer presentation state
let leaving: Customer | null = null;
let enter = 1;
let leave = 1;
let shutterPos = 0;
let shutterHold = 0;
let scareT = 0;
let talkT = 0;
let speechChars = 0;
let camOn = false;
let uvOn = false;
let bookOpen = false;
/** Per-run evidence for the server-side anti-cheat (reaction times, scripted input). */
let stats: RunStats = { decisions: 0, rt: [], untrusted: 0, webdriver: false };
let answerableAt = 0;
let bookTab: 'rules' | 'doctors' | 'doses' | 'visitors' | 'pay' = 'rules';
let selected: string | null = null;
let gameOverPending = 0;

let titleCtx: CanvasRenderingContext2D | null = null;
let sceneCtx: CanvasRenderingContext2D | null = null;

/** Dev only: ?speed=10 fast-forwards the night clock. */
const DEV_SPEED = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('speed')) || 1 : 1;

const L = (k: Key, p?: Record<string, string | number>) => esc(t(k, p));
const money = (n: number) => `$${fmtNum(n)}`;

// ------------------------------------------------------------------ title
function showTitle(): void {
  screen = 'title';
  run = null;
  night = null;
  sfx.stopAmbience();
  sfx.startMusic(MENU); // no-op until the first click/key unlocks audio
  const today = dailyNumber();
  const dailyDone = save.daily?.num === today;
  const official = isOfficialHost();
  game.innerHTML = `
  <section id="title">
    <canvas class="bg" width="${TITLE_W}" height="${TITLE_H}"></canvas>
    <div class="logo">NIGHT PHARMACY<b>24/7</b></div>
    <div class="sub txt">${L('title_sub')}</div>
    <div class="menu">
      <div class="best">${save.bestScore > 0 ? L('best', { score: fmtNum(save.bestScore), night: save.bestNight }) : ''}</div>
      <button class="btn big pulse" id="b-play">${L('play')}</button>
      <div class="row">
        <button class="btn ghost" id="b-daily">${L('daily', { n: today })}${dailyDone ? ' ✓' : ''}</button>
        <button class="btn ghost" id="b-guide">\u{1F4D6} ${L('guide')}</button>
        <button class="btn ghost" id="b-lb">\u{1F3C6} ${L('lb_title')}</button>
      </div>
      ${save.streak.count > 1 && save.streak.last >= today - 1 ? `<div class="best">\u{1F525} ${L('streak', { n: save.streak.count })}</div>` : ''}
    </div>
    <div class="corner l">
      <select id="lang" aria-label="Language">${LANGS.map((l) => `<option value="${l.code}"${l.code === lang().code ? ' selected' : ''}>${l.native}</option>`).join('')}</select>
      ${audioButtons()}
    </div>
    ${official ? '' : `<a class="unofficial txt" href="${esc(PLAY_URL || REPO_URL)}" target="_blank" rel="noopener">${L('unofficial')} ${esc(PLAY_URL || REPO_URL)}</a>`}
    <div class="corner r">© 2026 · ${REPO_URL ? `<a href="${REPO_URL}" target="_blank" rel="noopener" style="color:inherit">GitHub ★</a> · ` : ''}v1.0</div>
  </section>`;
  titleCtx = ($('#title canvas') as HTMLCanvasElement).getContext('2d');
  $('#b-play').onclick = () => startRun('endless');
  $('#b-daily').onclick = () => startRun('daily');
  $('#b-lb').onclick = () => showLeaderboard('week');
  $('#b-guide').onclick = () => showGuide();
  $('#lang').onchange = (e) => {
    save.lang = (e.target as HTMLSelectElement).value;
    setLang(save.lang);
    persist();
    showTitle();
  };
  bindAudioButtons(game);
  $('#rotate-text', document).textContent = t('rotate');
}

// ------------------------------------------------------------------ music / sounds
function applyAudio(): void {
  sfx.setMusic(save.music);
  sfx.setSounds(save.sound);
}

/** Two separate switches: music, and sounds (effects and rain). Used on the title screen and in the pause menu. */
function audioButtons(): string {
  const sw = (id: string, label: Key, on: boolean) =>
    `<button class="btn ghost${on ? '' : ' off'}" id="${id}" aria-pressed="${on}">${L(label)}: ${on ? L('on') : L('off')}</button>`;
  return `${sw('b-music', 'music', save.music)}${sw('b-sound', 'sound', save.sound)}`;
}

function bindAudioButtons(root: ParentNode): void {
  const toggle = (key: 'music' | 'sound') => {
    save[key] = !save[key];
    applyAudio();
    persist();
    const b = root.querySelector<HTMLButtonElement>(key === 'music' ? '#b-music' : '#b-sound')!;
    const on = save[key];
    b.textContent = `${L(key)}: ${on ? L('on') : L('off')}`;
    b.classList.toggle('off', !on);
    b.setAttribute('aria-pressed', String(on));
  };
  root.querySelector<HTMLButtonElement>('#b-music')!.onclick = () => toggle('music');
  root.querySelector<HTMLButtonElement>('#b-sound')!.onclick = () => toggle('sound');
}

// ------------------------------------------------------------------ run / nights
function startRun(mode: 'endless' | 'daily'): void {
  sfx.unlock();
  applyAudio();
  const seed = mode === 'daily' ? hashString(`daily-${dailyNumber()}`) : (Math.random() * 2 ** 32) >>> 0;
  run = new Run(mode, seed);
  stats = { decisions: 0, rt: [], untrusted: 0, webdriver: Boolean(navigator.webdriver) };
  if (mode === 'endless') beginRun();
  // Dev only: ?night=8 jumps straight to a later night for testing.
  const devNight = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('night')) : 0;
  if (mode === 'endless' && devNight > 1) run.night = devNight - 1;
  if (import.meta.env.DEV) run.cash = Number(new URLSearchParams(location.search).get('cash')) || 0;
  buildPlay();
  nextNight();
}

function nextNight(): void {
  if (!run) return;
  night = run.startNight();
  phase = 'intro';
  resetCustomerView();
  buildShelf();
  updateTools();
  updateHud(true);
  const cfg = night.cfg;
  $('#b-book').classList.toggle('pulse', Boolean(cfg.newRule || cfg.newTell) && cfg.night > 1);
  const daily = run.mode === 'daily';
  const card = openModal(
    game,
    `<h1>${daily ? L('daily', { n: dailyNumber() }) : L('night', { n: cfg.night })}</h1>
     <div class="meta">${L('today')}: ${fmtDate(run.dateOf(run.night))} · 00:00 – 06:00</div>
     ${cfg.memo ? `<div class="memo"><div class="from">${L('memo_from')}</div>${L(cfg.memo)}</div>` : ''}
     ${cfg.newRule ? `<div class="rule"><b>${L('new_rule')}</b>${L(RULE_TEXT[cfg.newRule])}<div class="how">${L('how')}: ${L(RULE_HINT[cfg.newRule])}</div></div>` : ''}
     ${cfg.newTell ? `<div class="rule"><b>${L('tab_visitors')}</b>${L(TELL_TEXT[cfg.newTell])}</div>` : ''}
     ${daily ? [...cfg.rules].map((r) => `<div class="rule">${L(RULE_TEXT[r])}<div class="how">\u2192 ${L(RULE_HINT[r])}</div></div>`).join('') : ''}
     ${daily ? `<div class="rule"><b>${L('tab_visitors')}</b>${cfg.tells.map((x) => L(TELL_TEXT[x])).join(' \u00b7 ')}</div>` : ''}
     ${run.active.coffee || run.active.cat ? `<div class="rule mut"><b>${L('active')}</b>${[run.active.coffee ? `\u2615 ${L('it_coffee')}` : '', run.active.cat ? `\u{1F431} ${L('it_cat')}` : ''].filter(Boolean).join(' \u00b7 ')}</div>` : ''}
     ${cfg.mutator ? `<div class="rule mut"><b>${L('tonight')}</b>${L(MUTATOR_TEXT[cfg.mutator])}</div>` : ''}
     <div class="btns"><button class="btn big pulse" data-primary id="b-open">${L('start_night')}</button></div>`,
  );
  $('#b-open', card).onclick = () => {
    closeModal(game);
    sfx.unlock();
    sfx.startMusic(NIGHT);
    sfx.startAmbience();
    phase = 'open';
  };
}

function endNight(): void {
  if (!run || !night) return;
  phase = 'summary';
  sfx.dawn();
  if (run.mode === 'endless') checkpoint(night.cfg.night, run.score);
  run.finishNight(night);
  const s = night.stats;
  let bonus = '';
  if (run.mode === 'endless' && s.mistakes === 0 && run.lives < MAX_LIVES) {
    run.lives++;
    bonus = `<div class="rule"><b>☀</b>${L('clean_night')}</div>`;
  }
  updateHud(true);
  const card = openModal(
    game,
    `<h1>${L('night_done', { n: night.cfg.night })}</h1>
     <div class="meta">06:00</div>
     <div class="stats">
       <span>${L('st_served')}</span><span class="v">${s.served}</span>
       <span>${L('st_mistakes')}</span><span class="v">${s.mistakes}</span>
       <span>${L('st_combo')}</span><span class="v">×${s.bestCombo}</span>
       <span>${L('st_earned')}</span><span class="v" style="color:var(--gold)">${money(s.earned)}</span>
     </div>
     ${bonus}
     <div class="btns"><button class="btn big" data-primary id="b-cont">${L('continue')}</button></div>`,
  );
  $('#b-cont', card).onclick = () => (run!.mode === 'daily' ? finishDaily() : showShop());
}

const SHOP: { id: ShopItem; ico: string; name: Key; desc: Key }[] = [
  { id: 'bulb', ico: '\u{1F4A1}', name: 'it_bulb', desc: 'it_bulb_d' },
  { id: 'coffee', ico: '☕', name: 'it_coffee', desc: 'it_coffee_d' },
  { id: 'cat', ico: '\u{1F431}', name: 'it_cat', desc: 'it_cat_d' },
];

function showShop(): void {
  if (!run) return;
  phase = 'shop';
  const r = run;
  const render = () => {
    const card = openModal(
      game,
      `<h2>${L('shop_title')}</h2>
       <div class="meta">${L('cash')}: <b style="color:var(--gold)">${money(r.cash)}</b></div>
       <div class="meta">${L('shop_note')}</div>
       <div class="shop">${SHOP.map((it) => {
         const owned = it.id === 'bulb' ? r.lives >= MAX_LIVES : r.boosts[it.id];
         const p = r.price(it.id);
         return `<div class="item"><div class="ico">${it.ico}</div><b>${L(it.name)}</b><div class="d">${L(it.desc)}</div>
           <button class="btn gold" data-buy="${it.id}" ${owned || r.cash < p ? 'disabled' : ''}>${owned ? (it.id === 'bulb' ? L('maxed') : L('bought')) : L('buy', { p })}</button></div>`;
       }).join('')}</div>
       <div class="btns"><button class="btn big" data-primary id="b-next">${L('skip')} →</button></div>`,
    );
    card.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
      b.onclick = () => {
        const it = SHOP.find((x) => x.id === b.dataset.buy)!;
        const p = r.price(it.id);
        if (r.cash < p) return;
        r.cash -= p;
        if (it.id === 'bulb') r.lives = Math.min(MAX_LIVES, r.lives + 1);
        else r.boosts[it.id] = true;
        sfx.cash(3);
        updateHud(true);
        render();
      };
    });
    $('#b-next', card).onclick = () => nextNight();
  };
  render();
}

function gameOver(): void {
  if (!run || !night) return;
  phase = 'over';
  sfx.stopAmbience();
  sfx.stopMusic();
  sfx.gameOver();
  const r = run;
  if (r.mode === 'daily') return finishDaily();
  const prevBest = save.bestScore;
  const nights = Math.max(0, r.night - 1);
  const isBest = recordRun(r.score, r.night);
  // Every run counts: without a typed name it goes out under a default one ("Pharmacist 4821").
  holdScore(r.score, r.night, stats);
  if (save.nick) void sendPending();
  const short = prevBest - r.score;
  const near = !isBest && prevBest > 0 && short > 0 && short <= Math.max(60, prevBest * 0.3);
  const card = openModal(
    game,
    `<h1 style="color:var(--red)">${L('game_over')}</h1>
     <div class="meta">${L('nights_survived', { n: nights })}</div>
     <div>${L('final_score')}</div>
     <div class="score">${money(r.score)}</div>
     ${isBest ? `<div class="badge">★ ${L('new_record')} ★</div>` : ''}
     ${near ? `<div class="nearmiss">${L('short_record', { d: fmtNum(short) })}</div>` : ''}
     <div class="rankline" id="rank">${online ? L('lb_loading') : ''}</div>
     ${!save.nick ? `<div style="margin-top:6px"><input class="nick" id="nick" maxlength="16" placeholder="${L('nick_ph')}"> <button class="btn ghost" id="b-nick">${L('save')}</button><div class="note">${online ? esc(t('nick_auto', { name: playerName() })) : L('nick_title')}</div></div>` : ''}
     <div class="btns">
       <button class="btn big pulse" data-primary id="b-retry">↻ ${L('retry')}</button>
       <button class="btn ghost" id="b-share">${L('share')}</button>
       <button class="btn ghost" id="b-lb2">\u{1F3C6}</button>
       <button class="btn ghost" id="b-menu">${L('menu')}</button>
     </div>`,
  );
  $('#b-retry', card).onclick = () => {
    void sendPending();
    startRun('endless');
  };
  $('#b-menu', card).onclick = () => {
    void sendPending();
    showTitle();
  };
  $('#b-lb2', card).onclick = () => void sendPending().then(() => showLeaderboard('week'));
  $('#b-share', card).onclick = () =>
    share(`NIGHT PHARMACY 24/7 — ${t('nights_survived', { n: nights })} · ${money(r.score)}${isBest ? ' ★' : ''}`);
  const nickBtn = card.querySelector<HTMLButtonElement>('#b-nick');
  if (nickBtn) {
    const input = $('#nick', card) as HTMLInputElement;
    input.addEventListener('keydown', (e) => e.stopPropagation());
    nickBtn.onclick = () => {
      const n = cleanName(input.value);
      if (!n) return input.focus();
      save.nick = n;
      persist();
      void sendPending().then(() => fillRank(r.score));
      nickBtn.parentElement!.innerHTML = `<div class="note">✓ ${esc(n)}</div>`;
    };
  }
  void fillRank(r.score);
}

/** "You are #12 this week — $40 more to pass #11 Mika". The single most motivating line in the game. */
async function fillRank(score: number): Promise<void> {
  if (!online) return;
  const [rank, top] = await Promise.all([rankFor(score), fetchTop('week', null, 100)]);
  const el = game.querySelector('#rank');
  if (!el) return;
  if (rank == null || !top) {
    el.textContent = '';
    return;
  }
  let html = esc(t('lb_rank', { rank }));
  const above = [...top].reverse().find((e) => e.score > score);
  if (above) {
    const idx = top.indexOf(above) + 1;
    html += `<br>${esc(t('lb_next', { d: fmtNum(above.score - score + 1), rank: idx, name: above.name }))}`;
  }
  el.innerHTML = html;
}

function finishDaily(): void {
  if (!run) return;
  phase = 'over';
  sfx.stopAmbience();
  sfx.stopMusic();
  const num = dailyNumber();
  recordDaily(num, run.score);
  const rows: string[] = [];
  for (let i = 0; i < run.emojis.length; i += 10) rows.push(run.emojis.slice(i, i + 10).join(''));
  const text = `NIGHT PHARMACY 24/7 — ${t('daily', { n: num })}\n${money(run.score)} · ×${run.bestCombo}\n${rows.join('\n')}`;
  const card = openModal(
    game,
    `<h1>${L('daily', { n: num })}</h1>
     <div class="score">${money(run.score)}</div>
     <div class="emojis">${rows.join('<br>')}</div>
     <div class="meta">\u{1F525} ${L('streak', { n: save.streak.count })}</div>
     <div class="btns">
       <button class="btn big pulse" data-primary id="b-share">${L('share')}</button>
       <button class="btn ghost" id="b-menu">${L('menu')}</button>
     </div>`,
  );
  $('#b-share', card).onclick = () => share(text);
  $('#b-menu', card).onclick = () => showTitle();
}

async function share(text: string): Promise<void> {
  const url = location.href.split('#')[0].split('?')[0];
  const full = `${text}\n${url}`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ text: full });
      return;
    }
    await navigator.clipboard.writeText(full);
    toast(game, t('copied'));
  } catch {
    /* user cancelled */
  }
}

// ------------------------------------------------------------------ leaderboard
function showLeaderboard(period: Period, scope: 'world' | 'country' = 'world'): void {
  const wasPhase = phase;
  const mine = myCountry();
  if (!mine) scope = 'world';
  const back = () => {
    closeModal(game);
    if (screen === 'play' && wasPhase === 'over') gameOver();
  };
  const local = () => save.runs.map((r) => ({ name: r.name, score: r.score, night: r.night, mine: true }));
  const render = (rows: Entry[] | null, loading: boolean) => {
    let body: string;
    if (loading) body = `<div class="meta">${L('lb_loading')}</div>`;
    else if (rows && rows.length)
      body = `<table class="lb">${rows
        .map((e, i) => `<tr class="${e.mine ? 'me' : ''}"><td class="rk">${i + 1}</td><td>${e.country ? `<span class="flag" title="${esc(countryName(e.country, lang().code))}">${flag(e.country)}</span> ` : ''}${esc(e.name)}${e.mine ? ` (${L('lb_you')})` : ''}</td><td>${L('night', { n: e.night })}</td><td class="n">${money(e.score)}</td></tr>`)
        .join('')}</table>`;
    else body = `<div class="meta">${L('lb_empty')}</div>`;
    const tabs = online
      ? `<div class="tabs2"><button data-s="world" class="${scope === 'world' ? 'on' : ''}">\u{1F30D} ${L('lb_world')}</button>${
          mine ? `<button data-s="country" class="${scope === 'country' ? 'on' : ''}">${flag(mine)} ${esc(countryName(mine, lang().code))}</button>` : ''
        }</div><div class="tabs2"><button data-p="week" class="${period === 'week' ? 'on' : ''}">${L('lb_week')}</button><button data-p="all" class="${period === 'all' ? 'on' : ''}">${L('lb_all')}</button></div>`
      : `<div class="note">${L('lb_offline')}</div>`;
    const card = openModal(
      game,
      `<h2>\u{1F3C6} ${L('lb_title')}</h2>${tabs}${body}<div class="btns"><button class="btn" data-primary id="b-close">${L('close')}</button></div>`,
    );
    card.querySelectorAll<HTMLButtonElement>('[data-p]').forEach((b) => (b.onclick = () => {
      period = b.dataset.p as Period;
      void load();
    }));
    card.querySelectorAll<HTMLButtonElement>('[data-s]').forEach((b) => (b.onclick = () => {
      scope = b.dataset.s as 'world' | 'country';
      void load();
    }));
    $('#b-close', card).onclick = back;
  };
  const load = async () => {
    if (!online) return render(local(), false);
    render(null, true);
    const rows = await fetchTop(period, scope === 'country' ? mine : null);
    render(rows ?? local(), false);
  };
  void load();
}

// ------------------------------------------------------------------ play screen
function buildPlay(): void {
  screen = 'play';
  game.innerHTML = `
  <section id="play">
    <div id="hud">
      <span class="dim" id="h-night"></span>
      <span class="clock" id="h-clock">00:00</span>
      <span class="dim" id="h-date"></span>
      <span class="cash" id="h-cash"></span>
      <span class="combo" id="h-combo"></span>
      <span class="spacer"></span>
      <span class="boosts" id="h-boosts"></span>
      <span class="record" id="h-rec"></span>
      <span class="lives" id="h-lives"></span>
      <button class="pause" id="b-pause" aria-label="${L('paused')}">II</button>
    </div>
    <div id="win"><canvas width="${SCENE_W}" height="${SCENE_H}"></canvas><div class="camlabel hidden" id="camlabel">CAM-02 ● REC</div><div id="hintbar" class="txt"></div></div>
    <div id="fx"></div>
    <div id="patience"><i></i></div>
    <div id="speech" class="empty txt"></div>
    <div id="actions">
      <button class="btn" id="b-serve">${L('serve')}<span class="k">S</span></button>
      <button class="btn amber" id="b-refuse" title="${L('hint_2')}">${L('refuse')}<span class="k">R</span></button>
      <button class="btn red" id="b-shutter" title="${L('r_visitors')}">${L('shutter')}<span class="k">X</span></button>
    </div>
    <div id="desk">
      <div class="paper out" id="rx"></div>
      <div class="paper out" id="idc"><div class="top">${L('id_title')}</div><div class="body"><canvas></canvas><div><div class="name"></div><div class="num"></div></div></div></div>
      <div id="tools">
        <button class="btn ghost" id="b-book">\u{1F4D6} ${L('book')}<span class="k">B</span></button>
        <button class="btn ghost" id="b-cam">\u{1F4F9} ${L('camera')}<span class="k">C</span></button>
        <button class="btn ghost" id="b-uv">\u{1F526} ${L('uv')}<span class="k">U</span></button>
      </div>
    </div>
    <div id="shelf"><div class="hint txt" id="hint"></div><div class="grid" id="grid"></div></div>
    <div id="book" class="hidden"></div>
  </section>`;
  sceneCtx = ($('#win canvas') as HTMLCanvasElement).getContext('2d');
  $('#b-serve').onclick = () => {
    if (!night?.customer) return;
    if (!selected) {
      flash($('#shelf'), 'shake', 450);
      sfx.error();
      return;
    }
    act({ kind: 'serve', drugId: selected });
  };
  $('#b-refuse').onclick = () => act({ kind: 'refuse' });
  $('#b-shutter').onclick = () => act({ kind: 'shutter' });
  $('#b-book').onclick = () => toggleBook();
  $('#b-cam').onclick = () => toggleCam();
  $('#b-uv').onclick = () => toggleUv();
  $('#b-pause').onclick = () => pause();
}

function buildShelf(): void {
  if (!night) return;
  const grid = $('#grid');
  grid.innerHTML = night.cfg.shelf
    .map((d, i) => `<button class="drug" data-id="${d.id}"><span class="kb">${(i + 1) % 10}</span><span class="box" style="background:${d.color}"></span>${d.name}</button>`)
    .join('');
  // Cap stripe colour via inline style on the pseudo element is impossible, so add a stripe element.
  grid.querySelectorAll<HTMLElement>('.drug').forEach((el) => {
    const d = DRUGS.find((x) => x.id === el.dataset.id)!;
    const stripe = document.createElement('i');
    stripe.style.cssText = `position:absolute;left:0;right:0;top:5px;height:6px;background:${d.cap}`;
    el.querySelector('.box')!.appendChild(stripe);
    el.onclick = () => selectDrug(d.id);
  });
  const hint = $('#hint');
  hint.textContent = night.cfg.night === 1 && run?.mode === 'endless' ? t('hint_1') : night.cfg.night === 2 && run?.mode === 'endless' ? t('hint_2') : t('pick_drug');
}

function selectDrug(id: string): void {
  if (!night?.customer || phase !== 'open') return;
  selected = id;
  sfx.pick();
  document.querySelectorAll<HTMLElement>('.drug').forEach((el) => el.classList.toggle('sel', el.dataset.id === id));
}

function updateTools(): void {
  if (!night) return;
  const r = night.cfg.rules;
  $('#b-shutter').classList.toggle('hidden', !r.has('visitors'));
  $('#b-cam').classList.toggle('hidden', !r.has('visitors'));
  $('#b-uv').classList.toggle('hidden', !r.has('uv'));
  $('#idc').classList.toggle('hidden', !r.has('id'));
  if (!r.has('visitors')) camOn = false;
  if (!r.has('uv')) uvOn = false;
  applyToggles();
}

function applyToggles(): void {
  $('#b-cam').classList.toggle('on', camOn);
  $('#b-uv').classList.toggle('on', uvOn);
  $('#camlabel').classList.toggle('hidden', !camOn);
  $('#desk').classList.toggle('uv', uvOn);
}

function toggleCam(): void {
  if (!night?.cfg.rules.has('visitors') || phase !== 'open') return;
  camOn = !camOn;
  sfx.click();
  applyToggles();
}
function toggleUv(): void {
  if (!night?.cfg.rules.has('uv') || phase !== 'open') return;
  uvOn = !uvOn;
  sfx.click();
  applyToggles();
}

function toggleBook(force?: boolean): void {
  if (!night || (phase !== 'open' && !bookOpen)) return;
  bookOpen = force ?? !bookOpen;
  if (bookOpen) $('#b-book').classList.remove('pulse');
  sfx.paper();
  const el = $('#book');
  el.classList.toggle('hidden', !bookOpen);
  if (bookOpen) renderBook();
}

function renderBook(): void {
  if (!night || !run) return;
  const cfg = night.cfg;
  const tabs: { id: typeof bookTab; label: Key; show: boolean }[] = [
    { id: 'rules', label: 'tab_rules', show: true },
    { id: 'doctors', label: 'tab_doctors', show: cfg.rules.has('registry') },
    { id: 'doses', label: 'tab_doses', show: cfg.rules.has('dose') },
    { id: 'visitors', label: 'tab_visitors', show: cfg.rules.has('visitors') },
    { id: 'pay', label: 'tab_pay', show: true },
  ];
  if (!tabs.find((x) => x.id === bookTab)?.show) bookTab = 'rules';
  let content = '';
  if (bookTab === 'rules')
    content = `<ul>${[...cfg.rules].map((r: Rule) => `<li class="${r === cfg.newRule ? 'new' : ''}">${L(RULE_TEXT[r])}<div class="how">\u2192 ${L(RULE_HINT[r])}</div></li>`).join('')}</ul>`;
  else if (bookTab === 'doctors')
    content = `<b>${L('licensed')}</b><table>${run.registry.map((d) => `<tr><td>✔ ${esc(d)}</td></tr>`).join('')}</table>`;
  else if (bookTab === 'doses')
    content = `<table><tr><td><b>${L('f_drug')}</b></td><td><b>${L('max_dose')}</b></td></tr>${cfg.shelf
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((d) => `<tr><td>${d.name}</td><td>${d.max} ${L('unit_mg')}</td></tr>`)
      .join('')}</table>`;
  else if (bookTab === 'pay') content = payHtml(cfg.rules.has('visitors'));
  else
    content = cfg.tells.length
      ? `<p style="margin-bottom:6px">${L('r_visitors')}</p><ul>${cfg.tells.map((x) => `<li class="${x === cfg.newTell ? 'new' : ''}">${L(TELL_TEXT[x])}</li>`).join('')}</ul>`
      : L('no_visitors');
  const el = $('#book');
  el.innerHTML = `<div class="tabs">${tabs
    .filter((x) => x.show)
    .map((x) => `<button data-tab="${x.id}" class="${x.id === bookTab ? 'on' : ''}">${L(x.label)}</button>`)
    .join('')}</div><div class="content txt">${content}</div><div class="foot"><button class="btn ghost" id="b-bclose">${L('close')} (B)</button></div>`;
  el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => (b.onclick = () => {
    bookTab = b.dataset.tab as typeof bookTab;
    sfx.paper();
    renderBook();
  }));
  $('#b-bclose', el).onclick = () => toggleBook(false);
}

// ------------------------------------------------------------------ how to play
/** Pay table built from the real values in the game code, so the rules can never drift from the game. */
function payHtml(aliens = true): string {
  const row = (label: Key, v: number, cls = '') => `<tr class="${cls}"><td>${L(label)}</td><td class="num"><bdi dir="ltr">+$${v}</bdi></td></tr>`;
  return `<table class="pay">${row('pay_shutter', PAY.shutter, 'best')}${row('pay_serve', PAY.serve)}${row('pay_refuse', PAY.refuse)}${
    aliens ? row('pay_refuse_alien', PAY.refuseAlien, 'low') : ''
  }</table><p class="how">${L('g_mult')}</p><p class="bad"><b>${L('g_mistakes')}</b><br>${L('g_mist_list')}</p><p class="how">${L('g_wait')}</p><p class="how">${L('g_clean')}</p>`;
}

function guideHtml(): string {
  const sec = (title: Key, body: string) => `<section><h3>${L(title)}</h3>${body}</section>`;
  const checks = UNLOCKS.filter((u) => u.rule)
    .map((u) => `<li><span class="tag">${L('from_night', { n: u.night })}</span> ${L(RULE_TEXT[u.rule!])}<div class="how">\u2192 ${L(RULE_HINT[u.rule!])}</div></li>`)
    .join('');
  const tells = UNLOCKS.filter((u) => u.tell)
    .map((u) => `<li><span class="tag">${L('from_night', { n: u.night })}</span> ${L(TELL_TEXT[u.tell!])}</li>`)
    .join('');
  const shop = SHOP.map((it) => `<li>${it.ico} <b>${L(it.name)}</b>: ${L(it.desc)}</li>`).join('');
  const muts = (['moon', 'blackout', 'rush', 'fog'] as Mutator[]).map((m) => `<li>${L(MUTATOR_TEXT[m])}</li>`).join('');
  const keys: [string, Key][] = [['1–0', 'pick_drug'], ['S / Enter', 'serve'], ['R', 'refuse'], ['X', 'shutter'], ['C', 'camera'], ['U', 'uv'], ['B', 'book'], ['Esc', 'paused']];
  return `<p class="lead">${L('g_goal')}</p>${sec(
    'g_actions',
    `<ul class="acts"><li class="g">${L('g_serve')}</li><li class="a">${L('g_refuse')}</li><li class="r">${L('g_shutter')}</li></ul>`,
  )}${sec('g_money', payHtml())}${sec('g_checks', `<ul>${checks}</ul>`)}${sec(
    'tab_visitors',
    `<p>${L('g_aliens_intro')}</p><ul>${tells}</ul>`,
  )}${sec('g_shop', `<ul>${shop}</ul><p>${L('shop_note')}</p>`)}${sec('g_events', `<p><span class="tag">${L('from_night', { n: 11 })}</span></p><ul>${muts}</ul>`)}${sec('g_daily', '')}${sec(
    'g_controls',
    `<table class="keys">${keys.map(([k, a]) => `<tr><td><span class="k">${k}</span></td><td>${L(a)}</td></tr>`).join('')}</table>`,
  )}`;
}

function showGuide(): void {
  const card = openModal(
    game,
    `<h1>\u{1F4D6} ${L('guide')}</h1><div class="guide txt">${guideHtml()}</div><div class="btns"><button class="btn big" data-primary id="b-gclose">${L('close')}</button></div>`,
  );
  card.classList.add('wide');
  $('#b-gclose', card).onclick = () => closeModal(game);
}

function pause(): void {
  if (phase !== 'open') return;
  phase = 'paused';
  const card = openModal(
    game,
    `<h1>${L('paused')}</h1>
     <div class="btns audio">${audioButtons()}</div>
     <div class="btns"><button class="btn big" data-primary id="b-resume">${L('resume')}</button><button class="btn ghost" id="b-quit">${L('menu')}</button></div>`,
  );
  bindAudioButtons(card);
  $('#b-resume', card).onclick = () => {
    closeModal(game);
    phase = 'open';
  };
  $('#b-quit', card).onclick = () => showTitle();
}

// ------------------------------------------------------------------ customers
function resetCustomerView(): void {
  leaving = null;
  enter = 1;
  leave = 1;
  shutterPos = 0;
  shutterHold = 0;
  scareT = 0;
  talkT = 0;
  selected = null;
  bookOpen = false;
  game.querySelector('#book')?.classList.add('hidden');
  game.querySelector('#rx')?.classList.add('out');
  game.querySelector('#idc')?.classList.add('out');
  const sp = game.querySelector('#speech');
  if (sp) {
    sp.className = 'empty txt';
    sp.textContent = '';
  }
}

function onArrive(c: Customer): void {
  if (!run) return;
  sfx.bell();
  answerableAt = performance.now() + 270; // the walk-in lasts 0.27 s before the counter accepts answers
  enter = 0;
  leave = 0;
  leaving = null;
  talkT = 1.8;
  speechChars = 0;
  selected = null;
  document.querySelectorAll('.drug.sel').forEach((el) => el.classList.remove('sel'));
  const sp = $('#speech');
  sp.className = `txt${c.monster === 'echo' ? ' echo' : ''}`;
  sp.textContent = '';

  const issued = run.dateOf(run.night, c.rx.daysAgo);
  const rx = $('#rx');
  rx.innerHTML = `
    <div class="hd"><span>${L('rx_title')}</span><span class="sym">℞</span></div>
    <div class="field"><span class="lab">${L('f_patient')}</span><span class="val">${esc(c.name)}</span></div>
    <div class="field"><span class="lab">${L('f_drug')}</span><span class="val">${esc(c.rx.drugName)}</span></div>
    <div class="field"><span class="lab">${L('f_dose')}</span><span class="val">${c.rx.dose} ${L('unit_mg')}</span></div>
    <div class="field"><span class="lab">${L('f_date')}</span><span class="val">${fmtDate(issued)}</span></div>
    <div class="field"><span class="lab">${L('f_doctor')}</span><span class="val">${esc(c.rx.doctor)}</span></div>
    ${signatureSvg(hashString(c.rx.doctor) % 1000)}
    <div class="stamp">CLINIC<br>Nº${(hashString(c.rx.doctor) % 900) + 100}<span class="uvmark${c.rx.stampReal ? ' real' : ''}"></span></div>`;
  window.setTimeout(() => rx.classList.remove('out'), 250);
  sfx.paper();

  const idc = $('#idc');
  drawIdPhoto(idc.querySelector('canvas')!, c.idLook);
  $('.name', idc).textContent = c.idName;
  $('.num', idc).textContent = `ID ${(hashString(c.idName + c.look.skin) % 9000000) + 1000000}`;
  window.setTimeout(() => idc.classList.remove('out'), 380);
}

function act(a: Action): void {
  if (!run || !night || phase !== 'open') return;
  const c = night.customer;
  if (!c || enter < 0.6) return;
  if (a.kind !== 'timeout') {
    stats.decisions++;
    if (stats.rt.length < 500) stats.rt.push(Math.max(0, Math.round(performance.now() - answerableAt)));
  }
  const out = run.resolve(night, a);
  leaving = c;
  leave = 0;
  if (a.kind === 'shutter') {
    shutterHold = 0.9;
    sfx.shutter();
  }
  $('#rx').classList.add('out');
  $('#idc').classList.add('out');
  selected = null;
  document.querySelectorAll('.drug.sel').forEach((el) => el.classList.remove('sel'));
  const sp = $('#speech');
  sp.className = 'empty txt';
  feedback(out, a);
  updateHud();
  if (run.over) gameOverPending = out.verdict.scare ? 1.3 : 0.9;
}

function feedback(o: Outcome, a: Action): void {
  const v = o.verdict;
  const fx = $('#fx');
  const el = document.createElement('div');
  if (v.ok) {
    el.className = 'float ok';
    el.innerHTML = `+${money(o.pay)}${o.comboMul > 1 ? ` ×${o.comboMul}` : ''}<small>${L(v.msg)}</small>`;
    if (a.kind !== 'shutter') sfx.cash(run?.combo ?? 0);
    const combo = $('#h-combo');
    flash(combo, 'bump', 150);
  } else {
    el.className = 'float bad';
    el.innerHTML = `${L(v.msg)}${v.strike ? '<small>\u{1F4A1} -1</small>' : ''}`;
    if (v.hint) showHint(t(v.hint));
    if (v.scare) {
      scareT = 0.9;
      sfx.scare();
      flash(stage, 'shake', 450);
      flash(game, 'redflash', 500);
    } else if (v.strike) {
      sfx.error();
      flash(stage, 'shake', 450);
    } else sfx.click();
  }
  fx.appendChild(el);
  window.setTimeout(() => el.remove(), 1400);
  if (o.golden > 0) {
    window.setTimeout(() => {
      const g = document.createElement('div');
      g.className = 'float gold';
      g.textContent = t('golden', { d: fmtNum(o.golden) });
      fx.appendChild(g);
      sfx.golden();
      window.setTimeout(() => g.remove(), 1400);
    }, 450);
  }
}

let hintTimer = 0;
/** After a mistake: a short line saying where the player should have looked. Stays long enough to read. */
function showHint(text: string): void {
  const el = $('#hintbar');
  el.textContent = `\u26a0 ${text}`;
  el.classList.add('show');
  clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => el.classList.remove('show'), 4200);
}

// ------------------------------------------------------------------ HUD
let hudCache = '';
function updateHud(force = false): void {
  if (!run || !night || screen !== 'play') return;
  const recD = save.bestScore - run.score;
  const rec = run.mode !== 'endless' || save.bestScore <= 0 ? '' : recD > 0 ? t('to_record', { d: fmtNum(recD) }) : t('record_live');
  const key = [night.clock, run.score, run.combo, run.lives, run.night, rec, lang().code].join('|');
  if (!force && key === hudCache) return;
  hudCache = key;
  $('#h-night').textContent = run.mode === 'daily' ? t('daily', { n: dailyNumber() }) : t('night', { n: night.cfg.night });
  const clock = $('#h-clock');
  if (clock.textContent !== night.clock && night.clock.endsWith(':00') && night.progress > 0.01) sfx.tick();
  clock.textContent = night.clock;
  $('#h-date').textContent = fmtDate(run.dateOf(run.night));
  $('#h-cash').textContent = money(run.score);
  $('#h-combo').textContent = run.combo >= 2 ? `${t('combo')} ${run.combo} · ×${run.comboMul}` : '';
  const recEl = $('#h-rec');
  recEl.textContent = rec;
  recEl.classList.toggle('hot', recD <= 0 && rec !== '');
  const b = run.active;
  $('#h-boosts').innerHTML = [
    b.coffee ? `<span title="${L('it_coffee')}: ${L('it_coffee_d')}">\u2615</span>` : '',
    b.cat ? `<span title="${L('it_cat')}: ${L('it_cat_d')}">\u{1F431}</span>` : '',
  ].join('');
  $('#h-lives').innerHTML = Array.from({ length: MAX_LIVES }, (_, i) => `<span class="${i < run!.lives ? '' : 'off'}"></span>`).join('');
}

// ------------------------------------------------------------------ main loop
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  if (screen === 'title' && titleCtx) drawTitle(titleCtx, time);
  else if (screen === 'play') updatePlay(dt);
  requestAnimationFrame(frame);
}

function updatePlay(dt: number): void {
  if (!run || !night || !sceneCtx) return;
  const running = phase === 'open';
  if (running) {
    const ev = night.tick(dt * DEV_SPEED);
    if (ev === 'arrive' && night.customer) onArrive(night.customer);
    else if (ev === 'timeout') act({ kind: 'timeout' });
    if (night.finished && !run.over && gameOverPending <= 0 && !leaving) endNight();
  }
  // Animations keep running even while paused for a smooth look, but not the game clock.
  if (enter < 1) enter = Math.min(1, enter + dt / 0.45);
  if (leaving && leave < 1) {
    leave = Math.min(1, leave + dt / 0.4);
    if (leave >= 1 && shutterHold <= 0) leaving = null;
  }
  if (shutterHold > 0) {
    shutterPos = Math.min(1, shutterPos + dt / 0.18);
    shutterHold -= dt;
    if (shutterHold <= 0) leaving = null;
  } else if (shutterPos > 0) shutterPos = Math.max(0, shutterPos - dt / 0.5);
  if (talkT > 0) talkT -= dt;
  if (scareT > 0) scareT -= dt;
  if (gameOverPending > 0) {
    gameOverPending -= dt;
    if (gameOverPending <= 0) gameOver();
  }

  // Speech typewriter
  const c = night.customer;
  if (c && running) {
    const line = t(c.line);
    if (speechChars < line.length) {
      speechChars += dt * 50;
      $('#speech').textContent = line.slice(0, Math.floor(speechChars));
    }
    const p = Math.max(0, night.patienceLeft / c.patience);
    const bar = $('#patience i');
    bar.style.width = `${p * 100}%`;
    bar.style.background = p > 0.5 ? 'var(--neon)' : p > 0.25 ? 'var(--amber)' : 'var(--red)';
  } else if (!c) {
    $('#patience i').style.width = '0%';
  }

  const shown = c ?? leaving;
  if (scareT > 0) drawScare(sceneCtx, time);
  else if (camOn) {
    const blackout = night.cfg.mutator === 'blackout' && Math.sin(time * 1.7) + Math.sin(time * 4.3) > 0.9;
    drawCamera(sceneCtx, time, leaving ? null : c, blackout);
  } else
    drawScene(sceneCtx, {
      t: time,
      customer: shown,
      enter,
      leave: leaving ? leave : 0,
      shutter: shutterPos,
      talking: talkT > 0 && Boolean(c),
      cat: run.active.cat,
      coffee: run.active.coffee,
    });
  updateHud();
}

// ------------------------------------------------------------------ input
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (modalOpen(game)) {
    if (k === 'enter' || k === ' ') {
      const p = game.querySelector<HTMLButtonElement>('#modal [data-primary]');
      if (p) {
        e.preventDefault();
        press(p);
      }
    } else if (k === 'escape' && phase === 'paused') press(game.querySelector<HTMLButtonElement>('#b-resume'));
    return;
  }
  if (screen === 'title') {
    if (k === 'enter' || k === ' ') startRun('endless');
    return;
  }
  if (phase !== 'open') return;
  if (/^[0-9]$/.test(k) && night) {
    const i = (Number(k) + 9) % 10;
    const d = night.cfg.shelf[i];
    if (d) selectDrug(d.id);
  } else if (k === 's' || k === 'enter' || k === ' ') {
    e.preventDefault();
    press($('#b-serve'));
  } else if (k === 'r') act({ kind: 'refuse' });
  else if (k === 'x' && night?.cfg.rules.has('visitors')) act({ kind: 'shutter' });
  else if (k === 'c') toggleCam();
  else if (k === 'u') toggleUv();
  else if (k === 'b') toggleBook();
  else if (k === 'escape') bookOpen ? toggleBook(false) : pause();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && phase === 'open') pause();
  // Leaving the tab on the game-over screen (or closing it): deliver the score now.
  if (document.hidden && phase === 'over') void sendPending();
});
window.addEventListener('pagehide', () => void sendPending());

// Clicks and key presses generated by scripts (not a person) are counted for the anti-cheat.
// The game's own keyboard shortcuts click buttons too; those go through press() and don't count.
let ownClick = false;
function press(el: HTMLElement | null): void {
  if (!el) return;
  ownClick = true;
  try {
    el.click();
  } finally {
    ownClick = false;
  }
}
for (const type of ['click', 'keydown', 'pointerdown'] as const)
  window.addEventListener(type, (e) => {
    if (!e.isTrusted && !ownClick && screen === 'play') stats.untrusted++;
  }, true);
void flushPending();

// Browsers only allow audio after a user gesture: the first click or key starts the menu music.
const firstGesture = () => {
  sfx.unlock();
  if (screen === 'title') sfx.startMusic(MENU);
};
window.addEventListener('pointerdown', firstGesture, { once: true });
window.addEventListener('keydown', firstGesture, { once: true });

// ------------------------------------------------------------------ boot
setLang(detectLang(save.lang));
applyAudio();
showTitle();
requestAnimationFrame(frame);
