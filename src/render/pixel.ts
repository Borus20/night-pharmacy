import type { Customer, Look } from '../game/customer';

export const SCENE_W = 100;
export const SCENE_H = 75;

const SKIN = ['#f6d5b8', '#eec09a', '#d9a07a', '#b97a55', '#8d5a3b', '#5e3a26'];
const SKIN_SHADE = ['#e2b896', '#d6a47e', '#bf855f', '#9d6242', '#73462c', '#472a1a'];
const HAIR = ['#1c1410', '#4a2f1d', '#8a5a2b', '#d8b25a', '#b8b8b8', '#a0322a', '#33408a'];
const EYES = ['#2b1d12', '#3a6ea5', '#3d7a3d', '#6b4a2a'];
const SHIRT = ['#3d5a80', '#9b2c2c', '#2f6f4f', '#6b4f8a', '#c08a2e', '#3a3a3a', '#1f7a8c', '#8a8f98'];
const SHIRT_SHADE = ['#2c425e', '#701f1f', '#214f38', '#4c3863', '#8c6421', '#262626', '#165866', '#666a71'];

type Ctx = CanvasRenderingContext2D;

function px(ctx: Ctx, x: number, y: number, w: number, h: number, c: string): void {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

/** Cheap deterministic noise for rain, stars and static. */
function hash(n: number): number {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

export interface PersonOpts {
  blink?: boolean;
  grin?: boolean;
  talk?: boolean;
  starer?: boolean;
}

/** Draws a head-and-shoulders bust. (cx, top) = center of head, top of skull. */
export function drawPerson(ctx: Ctx, look: Look, cx: number, top: number, o: PersonOpts = {}): void {
  const skin = SKIN[look.skin];
  const shade = SKIN_SHADE[look.skin];
  const hair = HAIR[look.hair];
  const w = 16 + look.face * 2;
  const hw = w / 2;
  const L = Math.round(cx - hw);
  const R = L + w;

  // Long hair falls behind the shoulders.
  if (look.hairStyle === 2) px(ctx, L - 1, top + 2, w + 2, 26, hair);

  // Shirt / shoulders
  const sw = 40 + look.face * 2;
  const sl = Math.round(cx - sw / 2);
  px(ctx, sl + 3, top + 23, sw - 6, 1, SHIRT[look.shirt]);
  px(ctx, sl + 1, top + 24, sw - 2, 1, SHIRT[look.shirt]);
  px(ctx, sl, top + 25, sw, 40, SHIRT[look.shirt]);
  px(ctx, sl, top + 34, sw, 30, SHIRT_SHADE[look.shirt]);
  px(ctx, sl + 6, top + 30, 1, 30, SHIRT_SHADE[look.shirt]);
  px(ctx, sl + sw - 7, top + 30, 1, 30, SHIRT_SHADE[look.shirt]);
  // Collar + neck
  px(ctx, cx - 3, top + 18, 6, 7, shade);
  px(ctx, cx - 5, top + 23, 2, 3, '#e8e8e8');
  px(ctx, cx + 3, top + 23, 2, 3, '#e8e8e8');

  // Head with rounded corners
  px(ctx, L + 1, top, w - 2, 20, skin);
  px(ctx, L, top + 2, w, 15, skin);
  px(ctx, L + 2, top + 19, w - 4, 2, skin);
  px(ctx, L, top + 14, 1, 3, shade);
  px(ctx, R - 1, top + 14, 1, 3, shade);
  // Ears
  px(ctx, L - 1, top + 8, 1, 4, skin);
  px(ctx, R, top + 8, 1, 4, skin);
  if (look.acc === 3) px(ctx, R, top + 12, 1, 1, '#ffd34d');

  // Hair
  switch (look.hairStyle) {
    case 1: // short
      px(ctx, L, top - 1, w, 4, hair);
      px(ctx, L - 1, top + 1, 2, 6, hair);
      px(ctx, R - 1, top + 1, 2, 6, hair);
      break;
    case 2: // long
      px(ctx, L - 1, top - 1, w + 2, 5, hair);
      px(ctx, L - 1, top + 3, 3, 16, hair);
      px(ctx, R - 2, top + 3, 3, 16, hair);
      break;
    case 3: // spiky
      for (let i = 0; i < w; i += 3) px(ctx, L + i, top - 3 + (i % 2), 2, 3, hair);
      px(ctx, L, top - 1, w, 3, hair);
      break;
    case 4: // bun
      px(ctx, cx - 3, top - 5, 6, 4, hair);
      px(ctx, L, top - 1, w, 4, hair);
      px(ctx, L - 1, top + 1, 1, 5, hair);
      px(ctx, R, top + 1, 1, 5, hair);
      break;
    case 5: // side fringe
      px(ctx, L, top - 1, w, 3, hair);
      px(ctx, L, top + 2, Math.round(w * 0.6), 3, hair);
      px(ctx, L - 1, top, 2, 7, hair);
      break;
    default: // bald: a little shine
      px(ctx, L + 3, top + 1, 3, 1, '#ffffff33');
  }
  if (look.acc === 2) {
    // cap
    px(ctx, L - 1, top - 3, w + 2, 5, SHIRT_SHADE[(look.shirt + 3) % 8]);
    px(ctx, L - 1, top + 2, w + 6, 2, SHIRT[(look.shirt + 3) % 8]);
  }

  // Brows, eyes
  const ey = top + 9;
  const lx = Math.round(cx - 5);
  const rx = Math.round(cx + 2);
  px(ctx, lx, ey - 2, 3, 1, hair === HAIR[4] ? '#8a8a8a' : hair);
  px(ctx, rx, ey - 2, 3, 1, hair === HAIR[4] ? '#8a8a8a' : hair);
  if (o.blink) {
    px(ctx, lx, ey + 1, 3, 1, shade);
    px(ctx, rx, ey + 1, 3, 1, shade);
  } else {
    px(ctx, lx, ey, 3, 2, '#f4f4f4');
    px(ctx, rx, ey, 3, 2, '#f4f4f4');
    const pc = EYES[look.eyes];
    px(ctx, lx + 1, ey, 1, 2, o.starer ? '#000' : pc);
    px(ctx, rx + 1, ey, 1, 2, o.starer ? '#000' : pc);
  }
  if (look.acc === 1) {
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1;
    ctx.strokeRect(lx - 1.5, ey - 1.5, 5, 4);
    ctx.strokeRect(rx - 1.5, ey - 1.5, 5, 4);
    px(ctx, lx + 4, ey - 1, rx - lx - 4, 1, '#222');
  }
  // Nose
  px(ctx, cx - 0.5, top + 11, 1, 3, shade);
  px(ctx, cx - 1.5, top + 13, 1, 1, shade);

  // Beard
  if (look.beard) {
    px(ctx, L, top + 13, 2, 5, hair);
    px(ctx, R - 2, top + 13, 2, 5, hair);
    px(ctx, L + 1, top + 17, w - 2, 3, hair);
    px(ctx, L + 3, top + 19, w - 6, 2, hair);
  }

  // Mouth
  const my = top + 15;
  if (o.grin) {
    const gw = w - 4;
    const gl = Math.round(cx - gw / 2);
    px(ctx, gl, my - 1, gw, 3, '#3a0d0d');
    for (let i = 1; i < gw - 1; i += 2) {
      px(ctx, gl + i, my - 1, 1, 1, '#f2f2e6');
      px(ctx, gl + i, my + 1, 1, 1, '#f2f2e6');
    }
    px(ctx, gl - 1, my - 2, 1, 1, '#3a0d0d');
    px(ctx, gl + gw, my - 2, 1, 1, '#3a0d0d');
  } else if (o.talk) {
    px(ctx, cx - 2, my, 4, 2, '#5a1e1e');
  } else {
    px(ctx, cx - 2, my, 4, 1, '#8a3a3a');
  }
}

/** Small ID-card photo. */
export function drawIdPhoto(canvas: HTMLCanvasElement, look: Look): void {
  canvas.width = 30;
  canvas.height = 34;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  px(ctx, 0, 0, 30, 34, '#b9c7d6');
  px(ctx, 0, 26, 30, 8, '#a7b6c6');
  drawPerson(ctx, look, 15, 7, {});
}

export interface SceneState {
  t: number; // seconds
  customer: Customer | null;
  enter: number; // 0..1 walk-in progress
  leave: number; // 0..1 walk-out progress
  shutter: number; // 0..1 how far down
  talking: boolean;
  cat: boolean; // lucky cat bought for tonight
  coffee: boolean; // strong coffee bought for tonight
}

/** Waving lucky cat (maneki-neko) sitting on the counter. (ox, oy) = top-left. */
export function drawLuckyCat(ctx: Ctx, ox: number, oy: number, t: number): void {
  const wave = Math.round((Math.sin(t * 5) + 1) * 1.5); // paw bobs up and down
  const W = '#f4f1ea';
  const O = '#2a2430';
  // cushion
  px(ctx, ox - 1, oy + 15, 14, 3, '#b3262e');
  px(ctx, ox - 1, oy + 15, 14, 1, '#d9434b');
  // outline + body
  px(ctx, ox, oy + 6, 12, 10, O);
  px(ctx, ox + 1, oy + 7, 10, 8, W);
  // head
  px(ctx, ox, oy, 12, 8, O);
  px(ctx, ox + 1, oy + 1, 10, 6, W);
  // ears
  px(ctx, ox, oy - 2, 3, 3, O);
  px(ctx, ox + 9, oy - 2, 3, 3, O);
  px(ctx, ox + 1, oy - 1, 1, 2, '#f29bb0');
  px(ctx, ox + 10, oy - 1, 1, 2, '#f29bb0');
  // happy closed eyes, nose, whiskers
  px(ctx, ox + 2, oy + 3, 2, 1, O);
  px(ctx, ox + 8, oy + 3, 2, 1, O);
  px(ctx, ox + 5, oy + 4, 2, 1, '#e86a85');
  px(ctx, ox + 5, oy + 5, 2, 1, O);
  // collar + bell
  px(ctx, ox + 1, oy + 7, 10, 1, '#d9434b');
  px(ctx, ox + 5, oy + 8, 2, 2, '#ffd34d');
  // coin held in the other paw
  px(ctx, ox + 2, oy + 10, 4, 4, '#c99a1e');
  px(ctx, ox + 3, oy + 11, 2, 2, '#ffd34d');
  // raised waving paw
  px(ctx, ox + 11, oy + 1 + wave, 4, 6, O);
  px(ctx, ox + 12, oy + 2 + wave, 2, 4, W);
  px(ctx, ox + 12, oy + 2 + wave, 2, 1, '#f29bb0');
}

/** Cup of strong coffee with rising steam. (ox, oy) = top-left of the cup. */
export function drawCoffee(ctx: Ctx, ox: number, oy: number, t: number): void {
  px(ctx, ox - 1, oy + 7, 10, 1, '#cfcac0'); // saucer
  px(ctx, ox, oy, 8, 7, '#efeae0');
  px(ctx, ox, oy + 5, 8, 2, '#d6d0c4');
  px(ctx, ox + 1, oy, 6, 1, '#3b2317'); // coffee surface
  px(ctx, ox + 8, oy + 1, 2, 1, '#efeae0'); // handle
  px(ctx, ox + 9, oy + 2, 1, 2, '#efeae0');
  px(ctx, ox + 8, oy + 4, 2, 1, '#efeae0');
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.8 + i / 3) % 1;
    const sx = ox + 2 + i * 2 + Math.round(Math.sin((k + i) * 6) * 1);
    const sy = oy - 1 - Math.round(k * 9);
    ctx.fillStyle = `rgba(230,230,240,${0.55 * (1 - k)})`;
    ctx.fillRect(sx, sy, 1, 2);
  }
}

function drawStreet(ctx: Ctx, w: number, h: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#05060d');
  g.addColorStop(1, '#141a33');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Distant buildings
  for (let i = 0; i < 9; i++) {
    const bw = 10 + Math.floor(hash(i) * 10);
    const bh = 20 + Math.floor(hash(i + 9) * 30);
    const bx = i * 12 - 4;
    px(ctx, bx, h - bh - 18, bw, bh + 18, '#0c1022');
    for (let y = h - bh - 15; y < h - 22; y += 4)
      for (let x = bx + 2; x < bx + bw - 2; x += 3)
        if (hash(x * 7 + y * 13 + i) > 0.72) px(ctx, x, y, 1, 2, hash(x + y) > 0.5 ? '#e8c76a' : '#5a6aa8');
  }
  // Street lamp glow
  const lg = ctx.createRadialGradient(84, 14, 1, 84, 14, 26);
  lg.addColorStop(0, 'rgba(255,210,140,0.35)');
  lg.addColorStop(1, 'rgba(255,210,140,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(56, 0, 44, 44);
  px(ctx, 83, 12, 3, 2, '#ffe6b0');
  px(ctx, 84, 14, 1, 40, '#1a1d2e');
}

function drawRain(ctx: Ctx, t: number, w: number, h: number, n = 40, alpha = 0.35): void {
  ctx.fillStyle = `rgba(160,180,255,${alpha})`;
  for (let i = 0; i < n; i++) {
    const speed = 55 + hash(i) * 40;
    const x = (hash(i + 100) * w + t * 12) % w;
    const y = (hash(i + 200) * h + t * speed) % h;
    ctx.fillRect(Math.floor(x), Math.floor(y), 1, 3);
  }
}

export function blinkingNow(c: Customer, t: number): boolean {
  if (c.monster === 'starer') return false;
  const period = 2.4 + c.blinkSeed * 2.2;
  return (t + c.blinkSeed * 10) % period < 0.14;
}

export function drawScene(ctx: Ctx, s: SceneState): void {
  const W = SCENE_W;
  const H = SCENE_H;
  drawStreet(ctx, W, H);
  drawRain(ctx, s.t, W, H);

  const c = s.customer;
  if (c && s.leave < 1) {
    const ease = (k: number) => 1 - (1 - k) * (1 - k);
    const dx = (1 - ease(s.enter)) * -70 + ease(s.leave) * 80;
    const bob = Math.round(Math.sin(s.t * 2.2) * 0.6);
    const talk = s.talking && Math.floor(s.t * 7) % 2 === 0;
    drawPerson(ctx, c.look, 50 + dx, 15 + bob, {
      blink: blinkingNow(c, s.t),
      grin: c.monster === 'grinner',
      talk,
      starer: c.monster === 'starer',
    });
  }

  // Glass: reflections + frame
  ctx.fillStyle = 'rgba(180,220,255,0.06)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(10 + i * 30, 0);
    ctx.lineTo(18 + i * 30, 0);
    ctx.lineTo(-2 + i * 30, 60);
    ctx.lineTo(-10 + i * 30, 60);
    ctx.fill();
  }
  // Sticker on the glass, mirrored (we see it from inside)
  px(ctx, 6, 6, 13, 9, 'rgba(60,200,120,0.55)');
  px(ctx, 11, 7, 3, 7, 'rgba(230,255,240,0.8)');
  px(ctx, 8, 9, 9, 3, 'rgba(230,255,240,0.8)');

  // Shutter
  if (s.shutter > 0) {
    const sh = Math.round(H * s.shutter);
    px(ctx, 0, 0, W, sh, '#6d737d');
    for (let y = sh % 4; y < sh; y += 4) px(ctx, 0, y, W, 1, '#4a4f57');
    px(ctx, 0, sh - 2, W, 2, '#2c2f35');
    px(ctx, 46, sh - 5, 8, 2, '#2c2f35');
  }

  // Counter
  px(ctx, 0, 62, W, 13, '#5a3d2b');
  px(ctx, 0, 62, W, 2, '#7a5640');
  px(ctx, 0, 70, W, 5, '#463022');
  // Pass-through slot
  px(ctx, 36, 60, 28, 3, '#2a1d14');
  if (s.cat) drawLuckyCat(ctx, 4, 52, s.t);
  if (s.coffee) drawCoffee(ctx, 86, 62, s.t);

  // Frame
  px(ctx, 0, 0, W, 2, '#22262e');
  px(ctx, 0, 0, 2, 62, '#22262e');
  px(ctx, W - 2, 0, 2, 62, '#22262e');
}

/** Lizard bust: what a disguised alien really is, seen only through the camera. Wears the customer's shirt. */
function drawLizard(ctx: Ctx, look: Look, cx: number, top: number, t: number): void {
  const sw = 40 + look.face * 2;
  const sl = Math.round(cx - sw / 2);
  px(ctx, sl + 1, top + 24, sw - 2, 1, SHIRT[look.shirt]);
  px(ctx, sl, top + 25, sw, 40, SHIRT[look.shirt]);
  px(ctx, sl, top + 34, sw, 30, SHIRT_SHADE[look.shirt]);
  const sk = '#4f9a2c';
  const dk = '#2f6a18';
  const lt = '#7cc84a';
  const belly = '#d4d87a';
  // Long neck with a pale throat
  px(ctx, cx - 6, top + 16, 12, 10, sk);
  px(ctx, cx - 3, top + 17, 6, 9, belly);
  // Crest of spikes along the skull
  for (let i = 0; i < 5; i++) {
    const x = cx - 8 + i * 4;
    const h = i === 2 ? 6 : i % 2 ? 4 : 3;
    px(ctx, x + 1, top - h + 1, 1, h, '#d9572e');
    px(ctx, x, top - 1, 3, 2, '#d9572e');
  }
  // Reptile head: wide flat skull tapering into a long snout
  px(ctx, cx - 12, top + 1, 24, 9, sk);
  px(ctx, cx - 10, top, 20, 1, sk);
  px(ctx, cx - 9, top + 10, 18, 4, sk);
  px(ctx, cx - 7, top + 14, 14, 4, sk);
  px(ctx, cx - 5, top + 18, 10, 2, sk);
  px(ctx, cx - 10, top + 1, 20, 2, lt);
  // Scales
  for (let y = top + 4; y < top + 17; y += 3)
    for (let x = cx - 9 + (((y - top) / 3) % 2) * 2; x < cx + 9; x += 4) px(ctx, x, y, 2, 1, dk);
  // Bulging eyes on the sides of the head, glowing yellow with slit pupils
  const closed = (t * 0.6) % 4 < 0.12;
  for (const ex of [cx - 15, cx + 10]) {
    px(ctx, ex, top + 3, 5, 6, sk);
    px(ctx, ex + 1, top + 4, 3, 4, closed ? dk : '#ffe14a');
    if (!closed) px(ctx, ex + 2, top + 4, 1, 4, '#111');
  }
  // Nostrils, a long jaw line and a forked tongue that flicks out
  px(ctx, cx - 3, top + 15, 1, 1, '#13240a');
  px(ctx, cx + 2, top + 15, 1, 1, '#13240a');
  px(ctx, cx - 8, top + 12, 1, 1, '#13240a');
  px(ctx, cx + 7, top + 12, 1, 1, '#13240a');
  px(ctx, cx - 7, top + 13, 14, 1, '#13240a');
  if (Math.sin(t * 3) > 0.85) {
    px(ctx, cx, top + 20, 1, 4, '#e0344f');
    px(ctx, cx - 1, top + 24, 1, 2, '#e0344f');
    px(ctx, cx + 1, top + 24, 1, 2, '#e0344f');
  }
}

/**
 * Old security camera aimed at the counter. People look exactly like themselves, just washed out in
 * green with flicker and tracking glitches. A hollow alien shows its true face: a lizard.
 */
export function drawCamera(ctx: Ctx, t: number, c: Customer | null, staticOn: boolean): void {
  const W = SCENE_W;
  const H = SCENE_H;
  // Back wall of the pharmacy, from behind the customer
  px(ctx, 0, 0, W, H, '#2a3138');
  for (let x = 0; x < W; x += 12) px(ctx, x, 0, 1, 52, '#232a30');
  px(ctx, 0, 52, W, 3, '#3b444d');
  if (c && c.monster !== 'hollow') drawPerson(ctx, c.look, 50, 15, { starer: c.monster === 'starer', grin: c.monster === 'grinner' });
  px(ctx, 0, 60, W, 15, '#4a3a2c');
  px(ctx, 0, 60, W, 1, '#6b5644');

  // Turn the frame into green monochrome CCTV with rolling tracking glitches.
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const src = new Uint8ClampedArray(d);
  const roll = (t * 18) % H;
  for (let y = 0; y < H; y++) {
    const glitch = hash(y * 13 + Math.floor(t * 12)) > (staticOn ? 0.75 : 0.965);
    const shift = glitch ? Math.round((hash(y + t) - 0.5) * (staticOn ? 10 : 4)) : 0;
    const band = Math.abs(y - roll) < 3 ? 26 : 0;
    for (let x = 0; x < W; x++) {
      const sx = Math.min(W - 1, Math.max(0, x + shift));
      const i = (y * W + x) * 4;
      const j = (y * W + sx) * 4;
      let l = 0.3 * src[j] + 0.59 * src[j + 1] + 0.11 * src[j + 2];
      l = l * 0.85 + band + (hash(i + Math.floor(t * 24) * 7919) - 0.5) * (staticOn ? 120 : 26);
      if (y % 2 === 0) l *= 0.8;
      d[i] = l * 0.55;
      d[i + 1] = l * 1.05 + 8;
      d[i + 2] = l * 0.6;
    }
  }
  ctx.putImageData(img, 0, 0);
  // The lizard shows through in its own colours, jittering, so it can't be mistaken for a person.
  if (c && c.monster === 'hollow') {
    const jx = hash(Math.floor(t * 10)) > 0.85 ? 1 : 0;
    drawLizard(ctx, c.look, 50 + jx, 15, t);
    for (let y = 0; y < H; y += 2) px(ctx, 0, y, W, 1, 'rgba(0,0,0,0.18)');
  }
  // Vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 70);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.7)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  // REC dot
  if (Math.floor(t * 2) % 2 === 0) px(ctx, 4, 4, 3, 3, '#ff3b3b');
}

/** Full-window jump scare when an alien gets you: grey skin, huge black eyes. */
export function drawScare(ctx: Ctx, t: number): void {
  const W = SCENE_W;
  const H = SCENE_H;
  const shake = () => Math.round((hash(t * 999 + Math.random()) - 0.5) * 6);
  px(ctx, 0, 0, W, H, '#000');
  const ox = shake();
  const oy = shake();
  const skin = '#9fb39a';
  const shadow = '#74876f';
  // Big bulbous cranium tapering to a narrow chin
  px(ctx, 22 + ox, 2 + oy, 56, 8, skin);
  px(ctx, 14 + ox, 8 + oy, 72, 30, skin);
  px(ctx, 18 + ox, 38 + oy, 64, 12, skin);
  px(ctx, 26 + ox, 50 + oy, 48, 10, skin);
  px(ctx, 34 + ox, 60 + oy, 32, 8, skin);
  px(ctx, 42 + ox, 68 + oy, 16, 6, skin);
  px(ctx, 14 + ox, 30 + oy, 72, 4, shadow);
  // Huge slanted black eyes with a glint
  for (const [ex, dir] of [[20, 1], [56, -1]] as const) {
    px(ctx, ex + ox, 28 + oy, 24, 12, '#050505');
    px(ctx, ex + (dir > 0 ? 2 : 0) + ox, 24 + oy, 22, 6, '#050505');
    px(ctx, ex + (dir > 0 ? 6 : 2) + ox, 40 + oy, 16, 5, '#050505');
    px(ctx, ex + (dir > 0 ? 6 : 14) + ox, 27 + oy, 3, 2, '#e8fff0');
  }
  // Slit nose and a mouth that opens too wide
  px(ctx, 47 + ox, 50 + oy, 2, 2, '#3c4a39');
  px(ctx, 51 + ox, 50 + oy, 2, 2, '#3c4a39');
  const open = 3 + Math.round(Math.abs(Math.sin(t * 30)) * 4);
  px(ctx, 40 + ox, 58 + oy, 20, open, '#1a0505');
  // Green flash
  ctx.fillStyle = `rgba(60,255,120,${0.18 + 0.18 * Math.sin(t * 40)})`;
  ctx.fillRect(0, 0, W, H);
}

export const TITLE_W = 160;
export const TITLE_H = 90;

/** Title screen: the pharmacy at night, neon cross flickering in the rain. */
export function drawTitle(ctx: Ctx, t: number): void {
  const W = TITLE_W;
  const H = TITLE_H;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#03040a');
  g.addColorStop(1, '#10152b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 30; i++) px(ctx, hash(i) * W, hash(i + 50) * 30, 1, 1, hash(i + t * 0.0001) > 0.5 ? '#3a4270' : '#6a72a0');
  // Background towers
  for (let i = 0; i < 12; i++) {
    const bw = 12 + Math.floor(hash(i + 3) * 10);
    const bh = 25 + Math.floor(hash(i + 31) * 35);
    const bx = i * 14 - 6;
    px(ctx, bx, H - 18 - bh, bw, bh, '#0a0d1d');
    for (let y = H - 15 - bh; y < H - 22; y += 4)
      for (let x = bx + 2; x < bx + bw - 2; x += 3) if (hash(x * 5 + y * 11) > 0.8) px(ctx, x, y, 1, 2, '#3c4680');
  }
  // The pharmacy
  const bx = 88;
  const by = 34;
  px(ctx, bx, by, 64, 40, '#1d2233');
  px(ctx, bx - 2, by - 3, 68, 4, '#2a3048');
  // Window with warm light
  const flick = hash(Math.floor(t * 8)) > 0.97 ? 0.4 : 1;
  px(ctx, bx + 6, by + 12, 34, 22, `rgba(255,236,180,${0.85 * flick})`);
  px(ctx, bx + 6, by + 30, 34, 4, `rgba(200,170,120,${0.9 * flick})`);
  // Silhouette of the pharmacist inside
  px(ctx, bx + 24, by + 20, 6, 6, '#2b2a33');
  px(ctx, bx + 21, by + 26, 12, 6, '#2b2a33');
  // Door
  px(ctx, bx + 46, by + 14, 12, 26, '#11131c');
  px(ctx, bx + 47, by + 15, 10, 24, 'rgba(255,236,180,0.25)');
  // Neon cross
  const on = Math.floor(t * 1.3) % 7 !== 3 || hash(Math.floor(t * 20)) > 0.5;
  const neon = on ? '#3dff9a' : '#0f4d30';
  const cx = bx + 52;
  const cy = by - 14;
  if (on) {
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 16);
    glow.addColorStop(0, 'rgba(61,255,154,0.45)');
    glow.addColorStop(1, 'rgba(61,255,154,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 16, cy - 16, 32, 32);
  }
  px(ctx, cx - 2, cy - 7, 4, 14, neon);
  px(ctx, cx - 7, cy - 2, 14, 4, neon);
  px(ctx, cx, cy + 7, 1, by - cy - 7 - 3, '#22263a');
  // Street + puddle reflection
  px(ctx, 0, H - 16, W, 16, '#0b0e1a');
  px(ctx, 0, H - 16, W, 1, '#1f2540');
  ctx.fillStyle = `rgba(255,236,180,${0.12 * flick})`;
  ctx.fillRect(bx + 6, H - 14, 34, 6);
  if (on) {
    ctx.fillStyle = 'rgba(61,255,154,0.18)';
    ctx.fillRect(cx - 7, H - 12, 14, 3);
  }
  // A figure standing in the rain, watching. Sometimes.
  const watch = Math.floor(t / 9) % 3 === 2;
  if (watch) {
    px(ctx, 74, H - 30, 4, 4, "#05060a");
    px(ctx, 73, H - 26, 6, 10, "#05060a");
    if (Math.floor(t * 3) % 5 !== 0) {
      px(ctx, 75, H - 29, 1, 1, "#ffffff");
      px(ctx, 77, H - 29, 1, 1, "#ffffff");
    }
  }
  drawRain(ctx, t, W, H, 90, 0.3);
}
