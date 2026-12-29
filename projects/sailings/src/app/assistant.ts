// The site's assistant: its instructions, the policy of its tools, and the question that waits for a connection.

import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { AiConnection, injectAiChat } from 'ngx-aiconnect';
import type { SavedChat } from 'ngx-aiconnect';
import { Example } from './example';
import { Language } from './language';
import { Sailings } from './sailings';

// The conversation lasts as long as the tab, through a reload.
const KEY = 'shiraa:chat';

function savedChat(): SavedChat | undefined {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') ?? undefined;
  } catch {
    return undefined;
  }
}

@Injectable({ providedIn: 'root' })
export class Assistant {
  private readonly language = inject(Language);
  private readonly sailings = inject(Sailings);
  private readonly connection = inject(AiConnection);
  // Asked before anything could answer. It goes out once the visitor connects, so they never type it twice.
  readonly waiting = signal('');
  private readonly script = inject(Example);
  // Whether the script answers in place of an AI. The page says so for as long as it does.
  readonly example = signal(false);

  readonly chat = injectAiChat({
    system: () => this.instructions(),
    tools: this.sailings.tools,
    // Both change the visitor's bookings, so each call shows its card, with no way to approve them all at once.
    approval: { rules: [{ tool: 'book_sailing', effect: 'ask' }, { tool: 'cancel_booking', effect: 'ask' }] },
    guard: { scope: 'the felucca sailings of Shiraa in Aswan and the visitor\'s bookings' },
    saved: savedChat(),
    session: () => (this.example() ? this.script.session : undefined),
    onToolResult: ({ name }, result) => {
      this.sailings.follow(name, result);
      this.script.follow(name, result);
    },
  });

  constructor() {
    addEventListener('pagehide', () => {
      try {
        if (this.example()) {
          sessionStorage.removeItem(KEY);
        } else {
          sessionStorage.setItem(KEY, JSON.stringify(this.chat.save()));
        }
      } catch {
        // A browser that refuses its storage starts the chat again.
      }
    });
    effect(() => {
      if (this.connection.answering() && this.waiting() && !this.example()) {
        untracked(() => {
          const question = this.waiting();
          this.waiting.set('');
          this.connection.carryQuestion('');
          this.chat.ask(question);
        });
      }
    });
    // The page turns to the day the visitor is asked to approve.
    effect(() => {
      const sailing = this.sailings.byId(this.chat.pending()?.request.call.arguments['sailing_id']);
      if (sailing) {
        untracked(() => this.sailings.show(sailing.date));
      }
    });
  }

  ask(question: string): void {
    const text = question.trim();
    if (text && this.example()) {
      this.startAgain();
    }
    if (text && !this.chat.ask(text) && !this.chat.busy()) {
      this.waiting.set(text);
      this.connection.carryQuestion(text);
    }
  }

  watchExample(): void {
    this.startAgain();
    this.script.begin();
    this.example.set(true);
    this.chat.ask(this.language.words().example.question);
  }

  startAgain(): void {
    this.example.set(false);
    this.waiting.set('');
    this.connection.carryQuestion('');
    this.sailings.found.set(new Set());
    this.chat.clear();
  }

  private instructions(): string {
    const language = this.language.code() === 'ar' ? 'Arabic' : 'English';
    return [
      'You help visitors of Shiraa, which sails three wooden feluccas from Aswan, Egypt.',
      `Today is ${this.sailings.today()} in Aswan. The visitor has the page open on ${this.sailings.day()}.`,
      'Search the timetable before you name a sailing, a time, a price or a number of seats, and never guess one.',
      'The page highlights what your search returned, so filter the search and suggest one or two sailings, not a list.',
      'Ask how many seats to book when the visitor did not say.',
      `Write two or three short sentences in the language of the visitor's question, or in ${language} when unsure.`,
      'Write plain text with no headings, tables or links. Never show a sailing id.',
    ].join(' ');
  }
}
