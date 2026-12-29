// The sailing the visitor picked on the river, with the seats to book. It books through the same tool as the
// assistant, and without a card: the visitor's own click is the approval.

import { afterRenderEffect, Component, computed, ElementRef, inject, input, linkedSignal, signal } from '@angular/core';
import { Language } from './language';
import type { RefusalCode, Sailing } from './model';
import { Refusal, Sailings } from './sailings';

@Component({
  selector: 'app-sailing-card',
  host: { role: 'region', tabindex: '-1', '[attr.aria-label]': 'language.text(sailing().route)' },
  template: `
    @let words = language.words();
    @let trip = sailing();
    <div class="about">
      <h3>{{ language.text(trip.route) }}</h3>
      <p>{{ language.text(trip.about) }}</p>
      <p class="facts">
        {{ language.time(trip.departs) }} – {{ language.time(returns()) }} · {{ words.onBoat }} {{ language.text(trip.boat) }}
        · {{ language.price(trip.priceEgp) }} {{ words.perSeat }}
      </p>
    </div>
    @if (trip.seatsLeft) {
      <div class="order">
        <div class="stepper" role="group" [attr.aria-label]="words.howMany">
          <button type="button" [attr.aria-label]="words.fewer" [disabled]="seats() <= 1" (click)="seats.set(seats() - 1)">−</button>
          <output>{{ language.seats(seats()) }}</output>
          <button type="button" [attr.aria-label]="words.more" [disabled]="seats() >= trip.seatsLeft" (click)="seats.set(seats() + 1)">+</button>
        </div>
        <button type="button" class="primary" [disabled]="working()" (click)="book()">
          {{ working() ? words.booking : words.book(language.price(trip.priceEgp * seats())) }}
        </button>
        <p class="note">{{ words.payOnBoard }}</p>
      </div>
    } @else {
      <p class="order">{{ words.full }}</p>
    }
    @if (failure(); as code) { <p role="alert" class="alert">{{ code === 'offline' ? words.failures.site_tools_failed : words.refusals[code] }}</p> }
    <button type="button" class="close" [attr.aria-label]="words.close" (click)="close()">×</button>
  `,
  styles: `
    :host { position: relative; display: grid; grid-template-columns: 1fr auto; gap: 1rem 2rem; padding: 1.25rem;
      padding-inline-end: 3.25rem; border: 1px solid var(--line); border-radius: var(--round); background: var(--surface); }
    h3, p { margin: 0; }
    h3 { font-size: 1.125rem; }
    .about p { margin-top: .375rem; max-width: 34rem; }
    .facts, .note { color: var(--muted); font-size: .8125rem; }
    .order { display: grid; gap: .5rem; align-content: start; }
    .stepper { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
    .stepper button { width: 2.25rem; padding: 0; font-size: 1.125rem; }
    .close { position: absolute; inset-block-start: .75rem; inset-inline-end: .75rem; width: 2rem; min-height: 2rem;
      padding: 0; border-color: transparent; background: none; font-size: 1.25rem; }
    .alert { grid-column: 1 / -1; }
    @container (max-width: 44rem) { :host { grid-template-columns: 1fr; } }
  `,
})
export class SailingCard {
  readonly sailing = input.required<Sailing>();
  protected readonly language = inject(Language);
  protected readonly sailings = inject(Sailings);
  private readonly id = computed(() => this.sailing().id);
  protected readonly working = signal(false);
  // Why the booking did not go through, until the visitor opens another sailing.
  protected readonly failure = linkedSignal<string, RefusalCode | 'offline' | null>({ source: this.id, computation: () => null });
  // Two seats when there are two, for each sailing the visitor opens.
  protected readonly seats = linkedSignal(() => Math.min(2, this.sailing().seatsLeft));
  protected readonly returns = computed(() => {
    const { departs, minutes } = this.sailing();
    return new Date(Date.parse(`2026-01-01T${departs}:00Z`) + minutes * 60_000).toISOString().slice(11, 16);
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // The card opens below the river, which on most screens is below the fold.
    afterRenderEffect(() => {
      this.id();
      const { nativeElement } = this.host;
      nativeElement.focus({ preventScroll: true });
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      nativeElement.scrollIntoView({ block: 'nearest', behavior: still ? 'instant' : 'smooth' });
    });
  }

  // The focus goes back to the sail it came from.
  protected close(): void {
    this.sailings.openId.set(null);
    document.getElementById(this.id())?.querySelector('button')?.focus();
  }

  protected async book(): Promise<void> {
    this.working.set(true);
    this.failure.set(null);
    try {
      await this.sailings.book(this.sailing().id, this.seats());
      this.sailings.openId.set(null);
    } catch (error) {
      console.error(error);
      this.failure.set(error instanceof Refusal ? error.code : 'offline');
    } finally {
      this.working.set(false);
    }
  }
}
