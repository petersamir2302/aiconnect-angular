// The scripted example, for a visitor with no AI account at hand. A script stands in for the model and for nothing
// else: the search, the approval card and the booking are the page's own.

import { inject, Injectable } from '@angular/core';
import type { ChatRequest, ChatResponse, ProviderSession, ToolCall } from '@tensorpass/aiconnect';
import { isToolError } from '@tensorpass/aiconnect';
import { Language } from './language';
import { Sailings } from './sailings';

const SEATS = 2;
const WORD_MS = 45;

@Injectable({ providedIn: 'root' })
export class Example {
  private readonly language = inject(Language);
  private readonly sailings = inject(Sailings);
  private calls = 0;
  private outcome: 'booked' | 'declined' | 'failed' = 'declined';

  readonly session: ProviderSession = {
    providerId: 'example', model: 'script', chat: (request) => this.answer(request),
  };

  begin(): void {
    this.outcome = 'declined';
  }

  // A call that the visitor declined never runs, so only one that ran changes the script's last words.
  follow(tool: string, result: string): void {
    if (tool === 'book_sailing') {
      this.outcome = isToolError(result) ? 'failed' : 'booked';
    }
  }

  private async answer({ messages, onText, signal }: ChatRequest): Promise<ChatResponse> {
    const { example } = this.language.words();
    const last = messages.at(-1)!;
    const say = async (content: string, call?: Omit<ToolCall, 'id'>): Promise<ChatResponse> => {
      for (const word of content.split(/(?<= )/)) {
        await new Promise((resolve) => setTimeout(resolve, WORD_MS));
        signal?.throwIfAborted();
        onText?.(word);
      }
      const toolCalls = call && [{ id: `example_${this.calls++}`, ...call }];
      return { message: { role: 'assistant', content, toolCalls }, finishReason: call ? 'toolCalls' : 'stop', model: 'script' };
    };
    if (last.role !== 'tool') {
      return say(example.looking, { name: 'search_sailings', arguments: { part_of_day: 'sunset', seats: SEATS } });
    }
    if (last.name === 'search_sailings') {
      const trip = this.sailings.week().find(({ id }) => this.sailings.found().has(id));
      if (!trip) {
        return say(example.nothing);
      }
      const day = this.language.date(trip.date, { weekday: 'long' });
      return say(example.offer(this.language.text(trip.route), day, this.language.time(trip.departs)),
        { name: 'book_sailing', arguments: { sailing_id: trip.id, seats: SEATS } });
    }
    return say(example[this.outcome]);
  }
}
