// The visitor's bookings, as the tickets they would show at the boat.

import { afterNextRender, afterRenderEffect, Component, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { Language } from './language';
import type { RefusalCode } from './model';
import { Refusal, Sailings } from './sailings';

@Component({
  selector: 'app-tickets',
  template: `
    @let words = language.words();
    <h2 id="tickets" #heading tabindex="-1">{{ words.tickets }}</h2>
    <ul aria-labelledby="tickets">
      @for (booking of sailings.bookings(); track booking.ref) {
        @let trip = booking.sailing;
        <li class="ticket" [id]="booking.ref" tabindex="-1">
          <div class="day">
            <b>{{ language.date(trip.date, { day: 'numeric' }) }}</b>
            {{ language.date(trip.date, { month: 'short' }) }}
          </div>
          <div class="trip">
            <strong>{{ language.text(trip.route) }}</strong>
            <span>{{ language.date(trip.date, { weekday: 'long' }) }}, {{ language.time(trip.departs) }}, {{ words.onBoat }} {{ language.text(trip.boat) }}</span>
            <span>{{ language.seats(booking.seats) }}, {{ language.price(booking.totalEgp) }} · <bdi class="ref">{{ booking.ref }}</bdi></span>
          </div>
          <div class="actions">
            @if (asking() === booking.ref) {
              <span>{{ words.cancelSure }}</span>
              <button type="button" class="danger" [disabled]="working()" (click)="cancel(booking.ref)">{{ words.cancelYes }}</button>
              <button type="button" class="keep" (click)="keep(booking.ref)">{{ words.cancelNo }}</button>
            } @else {
              <button type="button" class="quiet" (click)="ask(booking.ref)">{{ words.cancel }}</button>
            }
          </div>
        </li>
      } @empty {
        <li class="none">{{ words.noTickets }}</li>
      }
    </ul>
    <p class="hidden" role="status">{{ said() }}</p>
    @if (failure(); as code) { <p role="alert" class="alert">{{ code === 'offline' ? words.failures.site_tools_failed : words.refusals[code] }}</p> }
  `,
  styles: `
    h2 { margin: 0 0 .75rem; font-size: 1.125rem; }
    ul { display: grid; gap: .75rem; margin: 0; padding: 0; list-style: none; }
    .ticket { display: grid; grid-template-columns: 4.5rem 1fr auto; align-items: center; border: 1px solid var(--line);
      border-radius: var(--round); background: var(--surface); }
    .day { display: grid; align-self: stretch; align-content: center; justify-items: center; padding: .75rem .5rem;
      border-inline-end: 2px dashed var(--line); color: var(--muted); font-size: .8125rem; }
    .day b { color: var(--river); font-size: 1.5rem; line-height: 1.2; }
    .trip { display: grid; gap: .125rem; padding: .75rem 1rem; font-size: .8125rem; }
    .trip strong { font-size: .9375rem; }
    .trip span { color: var(--muted); }
    .ref { color: var(--ink); font-weight: 600; letter-spacing: .02em; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: .5rem;
      padding: .75rem 1rem; font-size: .8125rem; }
    .none { max-width: 38rem; color: var(--muted); }
    @container (max-width: 44rem) {
      .ticket { grid-template-columns: 4.5rem 1fr; }
      .day { grid-row: span 2; }
      .actions { justify-content: flex-start; padding-block-start: 0; }
    }
  `,
})
export class Tickets {
  protected readonly language = inject(Language);
  protected readonly sailings = inject(Sailings);
  protected readonly asking = signal<string | null>(null);
  protected readonly working = signal(false);
  protected readonly failure = signal<RefusalCode | 'offline' | null>(null);

  // For a screen reader, whose user does not see the ticket come or go.
  protected readonly said = signal('');
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly injector = inject(Injector);

  constructor() {
    afterRenderEffect(() => {
      const ref = this.sailings.justBooked();
      if (ref) {
        document.getElementById(ref)?.focus();
        this.said.set(this.language.words().booked(ref));
      }
    });
  }

  // Each of these buttons takes the place of the one before it, so the focus moves along. It goes to the choice that
  // changes nothing.
  protected ask(ref: string): void {
    this.asking.set(ref);
    this.focusIn(ref, '.keep');
  }

  protected keep(ref: string): void {
    this.asking.set(null);
    this.focusIn(ref, 'button');
  }

  private focusIn(ref: string, button: string): void {
    afterNextRender(() => document.getElementById(ref)?.querySelector<HTMLElement>(button)?.focus(), { injector: this.injector });
  }

  protected async cancel(ref: string): Promise<void> {
    this.working.set(true);
    this.failure.set(null);
    try {
      await this.sailings.cancel(ref);
      this.said.set(this.language.words().cancelled(ref));
      this.heading().nativeElement.focus();
    } catch (error) {
      console.error(error);
      this.failure.set(error instanceof Refusal ? error.code : 'offline');
    } finally {
      this.working.set(false);
      this.asking.set(null);
    }
  }
}
