// What the page knows of the river: the week's sailings, the visitor's bookings, the day on screen and the sailings
// the assistant found. The page and the assistant change it through the same MCP tools.

import { computed, Injectable, signal } from '@angular/core';
import { isToolError, McpToolSource } from '@tensorpass/aiconnect';
import type { Booking, Sailing } from './model';

const READ = 'search_sailings';

@Injectable({ providedIn: 'root' })
export class Sailings {
  readonly tools = new McpToolSource('/api/mcp', 'Shiraa');
  readonly status = signal<'loading' | 'ready' | 'failed'>('loading');
  readonly week = signal<readonly Sailing[]>([]);
  readonly bookings = signal<readonly Booking[]>([]);
  readonly today = signal('');
  readonly day = signal('');
  readonly found = signal<ReadonlySet<string>>(new Set());
  readonly openId = signal<string | null>(null);

  readonly days = computed(() => {
    const first = this.today();
    return first ? Array.from({ length: 7 }, (_, index) => {
      const date = new Date(`${first}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + index);
      return date.toISOString().slice(0, 10);
    }) : [];
  });
  readonly ofDay = computed(() => this.week().filter(({ date }) => date === this.day()));
  readonly open = computed(() => this.byId(this.openId()));

  constructor() {
    void this.load();
  }

  byId(id: unknown): Sailing | undefined {
    return this.week().find((sailing) => sailing.id === id);
  }

  async load(): Promise<void> {
    try {
      const [{ today, sailings }, { bookings }] = await Promise.all([
        this.call<{ today: string; sailings: Sailing[] }>(READ), this.call<{ bookings: Booking[] }>('list_bookings'),
      ]);
      this.today.set(today);
      this.week.set(sailings);
      this.bookings.set(bookings);
      if (!this.days().includes(this.day())) {
        // Late in the evening today's boats have all left, so the page opens on the next day with one.
        this.day.set(sailings[0]?.date ?? today);
      }
      this.status.set('ready');
    } catch (error) {
      console.error(error);
      // A refresh that fails keeps the timetable already on screen.
      this.status.update((status) => (status === 'ready' ? status : 'failed'));
    }
  }

  retry(): void {
    this.status.set('loading');
    void this.load();
  }

  show(day: string): void {
    this.day.set(day);
    this.openId.set(null);
  }

  async book(sailingId: string, seats: number): Promise<void> {
    await this.change('book_sailing', { sailing_id: sailingId, seats });
  }

  async cancel(ref: string): Promise<void> {
    await this.change('cancel_booking', { ref });
  }

  // The page follows what the assistant did: it turns to the sailings a search found, and reads the week again after
  // a booking or a cancellation.
  follow(tool: string, result: string): void {
    if (isToolError(result)) {
      return;
    }
    if (tool === READ) {
      const { sailings } = JSON.parse(result) as { sailings: Sailing[] };
      // A search that gave the whole week found nothing in particular.
      const all = sailings.length === this.week().length;
      this.found.set(new Set(all ? [] : sailings.map(({ id }) => id)));
      if (!all && sailings[0] && !sailings.some(({ date }) => date === this.day())) {
        this.show(sailings[0].date);
      }
    } else if (tool !== 'list_bookings') {
      void this.load();
    }
  }

  private async change(tool: string, args: Record<string, unknown>): Promise<void> {
    try {
      await this.call(tool, args);
    } finally {
      // After a refusal too: the seats it was refused for are no longer what the page shows.
      await this.load();
    }
  }

  private async call<T>(tool: string, args: Record<string, unknown> = {}): Promise<T> {
    const result = await this.tools.callTool(tool, args);
    if (typeof result !== 'string' || isToolError(result)) {
      throw new Error(typeof result === 'string' ? result : `${tool} returned no text`);
    }
    return JSON.parse(result) as T;
  }
}
