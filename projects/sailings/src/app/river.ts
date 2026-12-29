// One day on the river. Each sailing is a sail set at its hour of the day, on its boat's line, as long as its trip.

import { Component, computed, inject } from '@angular/core';
import { Language } from './language';
import type { Sailing } from './model';
import { Sailings } from './sailings';

const FIRST_HOUR = 6;
const LAST_HOUR = 18.5;
const MINUTES = (LAST_HOUR - FIRST_HOUR) * 60;

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) - FIRST_HOUR * 60;

@Component({
  selector: 'app-river',
  template: `
    @let words = language.words();
    <div class="hours" aria-hidden="true">
      @for (hour of hours(); track hour.at) {
        <span [style.--at]="hour.at">{{ hour.label }}</span>
      }
    </div>
    <ol class="water">
      @for (sailing of sailings.ofDay(); track sailing.id) {
        <li [id]="sailing.id" [style.--start]="start(sailing)" [style.--length]="sailing.minutes / minutes"
          [style.--line]="lines().indexOf(sailing.boat.en) + 1">
          <button type="button" class="sail" [class.found]="sailings.found().has(sailing.id)"
            [class.full]="!sailing.seatsLeft" [attr.aria-expanded]="sailings.openId() === sailing.id"
            (click)="toggle(sailing)">
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M21 3 8 20h13z" /><path class="hull" d="M4 22h24c-2 4-5 6-8 6h-7c-4 0-7-2-9-6z" /></svg>
            <span class="time">{{ language.time(sailing.departs) }}</span>
            <strong>{{ language.text(sailing.route) }}</strong>
            <span class="left">
              @if (sailing.seatsLeft) { {{ language.seats(sailing.seatsLeft) }} {{ words.seatsLeft }} } @else { {{ words.full }} }
            </span>
            @if (sailings.found().has(sailing.id)) { <span class="flag">{{ words.found }}</span> }
          </button>
        </li>
      } @empty {
        <li class="empty">{{ words.noSailings }}</li>
      }
    </ol>
  `,
  styles: `
    :host { display: block; }
    .hours { position: relative; height: 1.75rem; margin-inline: 1rem; color: var(--muted); font-size: .75rem; }
    .hours span { position: absolute; inset-inline-start: calc(var(--at) * 100%); white-space: nowrap; }
    .water {
      display: grid; grid-template-rows: repeat(3, minmax(6.25rem, auto)); margin: 0; padding: 1rem; list-style: none;
      border-radius: var(--round); background:
        linear-gradient(to right, var(--dawn), transparent 14%, transparent 80%, var(--dusk)),
        repeating-linear-gradient(to bottom, transparent 0 calc(33.33% - 1px), var(--ripple) calc(33.33% - 1px) 33.33%),
        var(--water);
    }
    :host-context([dir=rtl]) .water { background:
        linear-gradient(to left, var(--dawn), transparent 14%, transparent 80%, var(--dusk)),
        repeating-linear-gradient(to bottom, transparent 0 calc(33.33% - 1px), var(--ripple) calc(33.33% - 1px) 33.33%),
        var(--water); }
    li { grid-column: 1; grid-row: var(--line); display: flex; align-items: center;
      margin-inline-start: calc(var(--start) * 100%); width: max(calc(var(--length) * 100%), 8.25rem); }
    .sail { position: relative; display: grid; grid-template-columns: auto 1fr; column-gap: .5rem; width: 100%;
      padding: .5rem .625rem; border: 1px solid transparent; border-radius: .625rem; background: var(--surface);
      color: var(--ink); text-align: start; line-height: 1.3; }
    .sail:hover { border-color: var(--river); }
    .sail[aria-expanded=true] { border-color: var(--river); box-shadow: 0 0 0 2px var(--river); }
    svg { grid-row: span 3; width: 1.5rem; margin-top: .125rem; fill: var(--river); }
    :host-context([dir=rtl]) svg { transform: scaleX(-1); }
    .hull { fill: var(--ink); }
    .time, .left { font-size: .75rem; color: var(--muted); }
    strong { font-size: .875rem; font-weight: 600; }
    .found { background: var(--sun); color: var(--on-sun); }
    .found .time, .found .left { color: inherit; }
    .found svg, .found .hull { fill: currentColor; }
    .full { background: color-mix(in srgb, var(--surface) 72%, transparent); }
    .full svg { opacity: .4; }
    .flag { position: absolute; inset-block-start: -.9375rem; inset-inline-end: .5rem; padding: 0 .5rem;
      border-radius: 1rem; background: var(--ink); color: var(--surface); font-size: .6875rem; line-height: 1.25rem; }
    .empty { grid-row: 1 / -1; width: auto; margin: auto; color: var(--on-water); text-align: center; }
    @container (max-width: 44rem) {
      .hours { display: none; }
      .water, :host-context([dir=rtl]) .water { grid-template-rows: none; gap: .625rem; padding: .75rem;
        background: linear-gradient(to bottom, var(--dawn), transparent 25%, transparent 75%, var(--dusk)), var(--water); }
      li { grid-row: auto; width: auto; margin: 0; }
      .empty { padding: 2rem 1rem; }
    }
  `,
})
export class River {
  protected readonly language = inject(Language);
  protected readonly sailings = inject(Sailings);
  protected readonly minutes = MINUTES;
  protected readonly lines = computed(() => [...new Set(this.sailings.week().map(({ boat }) => boat.en))].sort());
  protected readonly hours = computed(() => [6, 8, 10, 12, 14, 16].map((hour) => ({
    at: ((hour - FIRST_HOUR) * 60) / MINUTES, label: this.language.time(`${String(hour).padStart(2, '0')}:00`),
  })));

  protected start({ departs }: Sailing): number {
    return minutesOf(departs) / MINUTES;
  }

  protected toggle({ id }: Sailing): void {
    this.sailings.openId.update((open) => (open === id ? null : id));
  }
}
