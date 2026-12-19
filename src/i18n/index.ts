import { en, type Dict, type Key } from './locales/en';
import { es } from './locales/es';
import { pt } from './locales/pt';
import { fr } from './locales/fr';
import { de } from './locales/de';
import { it } from './locales/it';
import { ru } from './locales/ru';
import { tr } from './locales/tr';
import { zh } from './locales/zh';
import { ja } from './locales/ja';
import { ko } from './locales/ko';
import { hi } from './locales/hi';
import { id } from './locales/id';
import { ar } from './locales/ar';

export type { Key };

export interface Lang {
  code: string;
  native: string;
  bcp47: string; // for Intl date/number formatting
  rtl?: boolean;
  dict: Dict;
}

export const LANGS: Lang[] = [
  { code: 'en', native: 'English', bcp47: 'en-US', dict: en },
  { code: 'es', native: 'Español', bcp47: 'es-ES', dict: es },
  { code: 'pt', native: 'Português', bcp47: 'pt-BR', dict: pt },
  { code: 'fr', native: 'Français', bcp47: 'fr-FR', dict: fr },
  { code: 'de', native: 'Deutsch', bcp47: 'de-DE', dict: de },
  { code: 'it', native: 'Italiano', bcp47: 'it-IT', dict: it },
  { code: 'ru', native: 'Русский', bcp47: 'ru-RU', dict: ru },
  { code: 'tr', native: 'Türkçe', bcp47: 'tr-TR', dict: tr },
  { code: 'zh', native: '中文', bcp47: 'zh-CN', dict: zh },
  { code: 'ja', native: '日本語', bcp47: 'ja-JP', dict: ja },
  { code: 'ko', native: '한국어', bcp47: 'ko-KR', dict: ko },
  { code: 'hi', native: 'हिन्दी', bcp47: 'hi-IN', dict: hi },
  { code: 'id', native: 'Bahasa Indonesia', bcp47: 'id-ID', dict: id },
  { code: 'ar', native: 'العربية', bcp47: 'ar', rtl: true, dict: ar },
];

let current: Lang = LANGS[0];

export function detectLang(saved: string | null): string {
  if (saved && LANGS.some((l) => l.code === saved)) return saved;
  for (const nav of navigator.languages ?? [navigator.language]) {
    const code = nav.toLowerCase().split('-')[0];
    if (LANGS.some((l) => l.code === code)) return code;
  }
  return 'en';
}

export function setLang(code: string): void {
  current = LANGS.find((l) => l.code === code) ?? LANGS[0];
  document.documentElement.lang = current.code;
  document.documentElement.classList.toggle('rtl', Boolean(current.rtl));
}

export function lang(): Lang {
  return current;
}

/** Translate with {placeholders}. Falls back to English for any missing key. */
export function t(key: Key, params: Record<string, string | number> = {}): string {
  const s = current.dict[key] ?? en[key];
  return s.replace(/\{(\w+)\}/g, (_, k: string) => (k in params ? String(params[k]) : `{${k}}`));
}

export function fmtDate(d: Date): string {
  if (current.rtl) {
    // Latin digits, isolated left-to-right so "12/16/2026" doesn't get scrambled by the bidi algorithm.
    const s = new Intl.DateTimeFormat(`${current.bcp47}-u-nu-latn`, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
    return `⁦${s.replace(/[‎‏؜]/g, '')}⁩`;
  }
  return new Intl.DateTimeFormat(current.bcp47, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

export function fmtNum(n: number): string {
  return new Intl.NumberFormat(current.bcp47 === 'ar' ? 'en-US' : current.bcp47).format(n);
}
