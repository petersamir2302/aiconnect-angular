// The page's language: its words, its direction, and how it writes dates, times and prices.

import { computed, effect, Injectable, signal } from '@angular/core';
import { AR, EN } from './words';
import type { Plurals, Words } from './words';

export type LanguageCode = 'en' | 'ar';
export type Bilingual = Record<LanguageCode, string>;

const KEY = 'shiraa:language';
// Latin digits in both languages, so a time or a reference reads the same in the page, the chat and on the ticket.
const LOCALES: Record<LanguageCode, string> = { en: 'en-GB', ar: 'ar-EG-u-nu-latn' };

function firstLanguage(): LanguageCode {
  const kept = localStorage.getItem(KEY);
  return kept === 'ar' || kept === 'en' ? kept : navigator.language.startsWith('ar') ? 'ar' : 'en';
}

@Injectable({ providedIn: 'root' })
export class Language {
  readonly code = signal<LanguageCode>(firstLanguage());
  readonly words = computed<Words>(() => (this.code() === 'ar' ? AR : EN));
  private readonly locale = computed(() => LOCALES[this.code()]);
  private readonly prices = computed(() => new Intl.NumberFormat(this.locale(), {
    style: 'currency', currency: 'EGP', maximumFractionDigits: 0,
  }));

  constructor() {
    effect(() => {
      const code = this.code();
      document.documentElement.lang = code;
      document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
      document.title = this.words().title;
      localStorage.setItem(KEY, code);
    });
  }

  switch(): void {
    this.code.update((code) => (code === 'ar' ? 'en' : 'ar'));
  }

  text(words: Bilingual): string {
    return words[this.code()];
  }

  price(egp: number): string {
    return this.prices().format(egp);
  }

  // A calendar date is the same day everywhere, so it is read and written in UTC.
  date(date: string, parts: Intl.DateTimeFormatOptions): string {
    return new Intl.DateTimeFormat(this.locale(), { ...parts, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  }

  time(time: string): string {
    return new Intl.DateTimeFormat(this.locale(), { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' })
      .format(new Date(`2026-01-01T${time}:00Z`));
  }

  seats(count: number): string {
    return this.count(count, this.words().seats);
  }

  // A whole phrase for each plural, since in Arabic the adjective changes with the number too.
  count(count: number, plurals: Plurals): string {
    const rule = new Intl.PluralRules(this.code()).select(count);
    return (plurals[rule] ?? plurals.other).replace('{n}', String(count));
  }
}
