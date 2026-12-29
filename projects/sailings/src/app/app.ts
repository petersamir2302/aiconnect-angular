// The page: the week on the river, the visitor's bookings, and the assistant beside them.

import { afterRenderEffect, Component, ElementRef, inject, linkedSignal, viewChild } from '@angular/core';
import { AiConnection } from 'ngx-aiconnect';
import { Chat } from './chat';
import { Language } from './language';
import { River } from './river';
import { SailingCard } from './sailing-card';
import { Sailings } from './sailings';
import { Tickets } from './tickets';

@Component({
  selector: 'app-root',
  imports: [Chat, River, SailingCard, Tickets],
  host: { '(document:keydown.escape)': 'chatOpen.set(false)' },
  template: `
    @let words = language.words();
    <header class="top">
      <span class="brand"><img src="sail.svg" alt="" width="32" height="32" />{{ words.brand }}</span>
      <button type="button" class="quiet" [lang]="language.code() === 'ar' ? 'en' : 'ar'" (click)="language.switch()">{{ words.otherLanguage }}</button>
    </header>
    <div class="layout">
      <main>
        <h1>{{ words.heading }}</h1>
        <p class="intro">{{ words.intro }}</p>
        @switch (sailings.status()) {
          @case ('loading') { <p class="state" role="status">{{ words.loading }}</p> }
          @case ('failed') {
            <p class="state" role="alert">{{ words.loadFailed }} <button type="button" (click)="sailings.retry()">{{ words.tryAgain }}</button></p>
          }
          @case ('ready') {
            <div class="days" role="group" [attr.aria-label]="words.days">
              @for (day of sailings.days(); track day) {
                <button type="button" [attr.aria-pressed]="day === sailings.day()" [class.has-found]="foundOn(day)" (click)="sailings.show(day)">
                  <span>{{ $first ? words.today : language.date(day, { weekday: 'short' }) }}</span>
                  <b>{{ language.date(day, { day: 'numeric' }) }}</b>
                </button>
              }
            </div>
            <app-river />
            @if (sailings.open(); as sailing) { <app-sailing-card [sailing]="sailing" /> }
            <app-tickets />
          }
        }
        <p class="demo">{{ words.demo }}</p>
      </main>
      <aside id="chat" #panel tabindex="-1" [class.open]="chatOpen()">
        <button type="button" class="close" [attr.aria-label]="words.close" (click)="chatOpen.set(false)">×</button>
        <app-chat />
      </aside>
    </div>
    <button type="button" class="primary ask" #opener aria-controls="chat" [attr.aria-expanded]="chatOpen()" (click)="chatOpen.set(true)">{{ words.chatOpen }}</button>
  `,
  styles: `
    .top { display: flex; align-items: center; justify-content: space-between; padding: 1rem clamp(1rem, 3vw, 2.5rem); }
    .brand { display: flex; align-items: center; gap: .625rem; font-size: 1.25rem; font-weight: 700; }
    .layout { display: grid; grid-template-columns: minmax(0, 1fr) 24rem; align-items: start; gap: 2.5rem;
      max-width: 90rem; margin: 0 auto; padding: .5rem clamp(1rem, 3vw, 2.5rem) 2.5rem; }
    main { display: grid; gap: 1.25rem; container-type: inline-size; }
    h1 { margin: 0; font-size: clamp(1.75rem, 4vw, 2.75rem); line-height: 1.25; letter-spacing: -.01em; }
    :host-context([dir=rtl]) h1 { letter-spacing: 0; }
    .intro { max-width: 40rem; margin: -.5rem 0 .25rem; color: var(--muted); }
    .days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: .375rem; }
    .days button { position: relative; display: grid; justify-items: center; gap: 0; padding: .5rem .25rem; font-size: .75rem; font-weight: 400; }
    .days b { font-size: 1.125rem; }
    .days [aria-pressed=true] { border-color: var(--river); background: var(--river); color: var(--on-river); }
    .has-found::after { content: ''; position: absolute; inset-block-start: .375rem; inset-inline-end: .375rem; width: .5rem;
      height: .5rem; border-radius: 50%; background: var(--sun); }
    app-tickets { display: block; margin-top: 1rem; }
    .state { padding: 3rem 1rem; text-align: center; color: var(--muted); }
    .demo { margin: 1rem 0 0; color: var(--muted); font-size: .8125rem; }
    aside { outline: none; position: sticky; top: 1rem; display: grid; height: calc(100dvh - 2rem); max-height: 46rem; padding: 1.25rem;
      border: 1px solid var(--line); border-radius: var(--round); background: var(--panel); }
    .close, .ask { display: none; }
    @container (max-width: 44rem) {
      .days button { padding: .375rem 0 .75rem; font-size: .6875rem; }
      .has-found::after { inset-block: auto .25rem; inset-inline: calc(50% - .1875rem) auto; width: .375rem; height: .375rem; }
    }
    @media (max-width: 62rem) {
      .layout { grid-template-columns: minmax(0, 1fr); padding-bottom: 6rem; }
      aside { position: fixed; inset: 0; z-index: 2; height: auto; max-height: none; border: 0; border-radius: 0; padding-top: 3.5rem; }
      aside:not(.open) { display: none; }
      .close { position: absolute; inset-block-start: .75rem; inset-inline-end: .75rem; display: block; width: 2.5rem; padding: 0; font-size: 1.25rem; }
      .ask { position: fixed; inset-inline: 1rem; inset-block-end: 1rem; z-index: 1; display: block; box-shadow: 0 .25rem 1.25rem rgb(0 0 0 / .25); }
    }
  `,
})
export class App {
  protected readonly language = inject(Language);
  protected readonly sailings = inject(Sailings);
  private readonly connection = inject(AiConnection);
  // On a phone the chat covers the page, and opens from a button. Beside the page, it is always there.
  // It opens by itself for a question brought back from the way to the wallet.
  protected readonly chatOpen = linkedSignal(() => this.connection.draft() !== '');
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly opener = viewChild.required<ElementRef<HTMLElement>>('opener');
  private wasOpen = false;

  constructor() {
    // The focus goes into the chat as it opens, and back to its button as it closes.
    afterRenderEffect(() => {
      const open = this.chatOpen();
      if (open !== this.wasOpen) {
        this.wasOpen = open;
        (open ? this.panel() : this.opener()).nativeElement.focus();
      }
    });
  }

  protected foundOn(day: string): boolean {
    return this.sailings.week().some(({ id, date }) => date === day && this.sailings.found().has(id));
  }
}
