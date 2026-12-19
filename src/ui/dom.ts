export function $(sel: string, root: ParentNode = document): HTMLElement {
  const el = root.querySelector<HTMLElement>(sel);
  if (!el) throw new Error(`Missing element ${sel}`);
  return el;
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

let toastTimer = 0;
export function toast(root: HTMLElement, text: string): void {
  let el = root.querySelector<HTMLElement>('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    root.appendChild(el);
  }
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el!.classList.remove('show'), 1600);
}

/** Opens a modal card. Buttons with data-primary are triggered by Enter. Returns the card element. */
export function openModal(root: HTMLElement, html: string): HTMLElement {
  closeModal(root);
  const m = document.createElement('div');
  m.id = 'modal';
  m.innerHTML = `<div class="card txt">${html}</div>`;
  root.appendChild(m);
  return m.firstElementChild as HTMLElement;
}

export function closeModal(root: HTMLElement): void {
  root.querySelector('#modal')?.remove();
}

export function modalOpen(root: HTMLElement): boolean {
  return Boolean(root.querySelector('#modal'));
}

export function flash(root: HTMLElement, cls: string, ms: number): void {
  root.classList.remove(cls);
  void root.offsetWidth; // restart the animation
  root.classList.add(cls);
  window.setTimeout(() => root.classList.remove(cls), ms);
}

/** Random scribble for a doctor's signature. */
export function signatureSvg(seed: number): string {
  let s = seed * 9301 + 49297;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  let d = `M2 ${14 + r() * 6}`;
  let x = 2;
  while (x < 64) {
    x += 4 + r() * 8;
    d += ` Q${x - 3} ${r() * 26} ${x} ${8 + r() * 12}`;
  }
  return `<svg class="sig" viewBox="0 0 70 26"><path d="${d}" fill="none" stroke="#1d2a6b" stroke-width="1.3" stroke-linecap="round"/></svg>`;
}
