// The card of a call that waits for the visitor. It shows what will happen in the visitor's words, read from the
// timetable and not from the model, so a wrong sailing shows as the wrong sailing.

import { afterNextRender, Component, computed, ElementRef, inject, input, output, viewChild } from '@angular/core';
import type { PendingApproval } from 'ngx-aiconnect';
import { Language } from './language';
import { Sailings } from './sailings';

// A click meant for what was there before the card must not approve it.
const SETTLE_MS = 500;

@Component({
  selector: 'app-approval-card',
  template: `
    @let words = language.words();
    @let trip = details().sailing;
    <section role="group" aria-labelledby="approval" tabindex="-1" #card>
      <h3 id="approval">{{ details().cancels ? words.approveCancel : words.approveBook }}</h3>
      @if (trip) {
        <p><strong>{{ language.text(trip.route) }}</strong>, {{ language.date(trip.date, { weekday: 'long', day: 'numeric', month: 'long' }) }}, {{ language.time(trip.departs) }}</p>
        <p class="sum"><span>{{ language.seats(details().seats) }}</span><span>{{ words.total }} <b>{{ language.price(trip.priceEgp * details().seats) }}</b></span></p>
      } @else {
        <p>{{ words.unknownSailing }}</p>
      }
      <div class="row">
        <button type="button" class="primary" (click)="answer('approve')">{{ words.approve }}</button>
        <button type="button" (click)="answer('decline')">{{ words.decline }}</button>
      </div>
    </section>
  `,
  styles: `
    section { padding: 1rem; border: 2px solid var(--sun); border-radius: var(--round); background: var(--surface);
      outline: none; }
    h3, p { margin: 0; }
    h3 { font-size: 1rem; }
    p { margin-top: .375rem; font-size: .875rem; }
    .sum { display: flex; justify-content: space-between; gap: 1rem; padding-top: .5rem; border-top: 1px solid var(--line); }
    .row { display: flex; gap: .5rem; margin-top: .875rem; }
    .row button { flex: 1; }
  `,
})
export class ApprovalCard {
  readonly pending = input.required<PendingApproval>();
  readonly answered = output();
  protected readonly language = inject(Language);
  private readonly sailings = inject(Sailings);
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');
  private readonly shownAt = performance.now();

  protected readonly details = computed(() => {
    const { name, arguments: args } = this.pending().request.call;
    if (name === 'cancel_booking') {
      const booking = this.sailings.bookings().find(({ ref }) => ref === args['ref']);
      return { cancels: true, sailing: booking?.sailing, seats: booking?.seats ?? 0 };
    }
    return { cancels: false, sailing: this.sailings.byId(args['sailing_id']), seats: Number(args['seats']) };
  });

  constructor() {
    afterNextRender(() => this.card().nativeElement.focus());
  }

  protected answer(answer: 'approve' | 'decline'): void {
    if (performance.now() - this.shownAt >= SETTLE_MS) {
      this.pending().answer(answer);
      this.answered.emit();
    }
  }
}
