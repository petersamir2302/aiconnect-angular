// The conversation with the visitor's own AI.

import { afterRenderEffect, Component, computed, ElementRef, inject, viewChild } from '@angular/core';
import { failureCodeOf, GuardStop } from '@tensorpass/aiconnect';
import { AiConnection, partsOf } from 'ngx-aiconnect';
import type { ToolActivity } from 'ngx-aiconnect';
import { ApprovalCard } from './approval-card';
import { Assistant } from './assistant';
import { ConnectStep } from './connect-step';
import { Language } from './language';

type Paragraph = { text: string; strong: boolean }[];

// The tools that change something say so once they are done. Looking something up needs no word.
const CHANGES = ['book_sailing', 'cancel_booking'];

// Models write bold words even when told not to. Everything else they write stays text, so no answer adds HTML.
function paragraphsOf(text: string): Paragraph[] {
  return text.split(/\n{2,}/).filter((paragraph) => paragraph.trim()).map((paragraph) => (
    paragraph.trim().split(/\*\*(.+?)\*\*/).map((piece, index) => ({ text: piece, strong: index % 2 === 1 }))
  ));
}

@Component({
  selector: 'app-chat',
  imports: [ApprovalCard, ConnectStep],
  template: `
    @let words = language.words();
    <header>
      <h2>{{ words.chatTitle }}</h2>
      @if (chat.turns().length || assistant.waiting()) {
        <button type="button" class="quiet" (click)="assistant.startAgain()">{{ words.newChat }}</button>
      }
    </header>
    <div class="talk" #talk tabindex="0" role="log" [attr.aria-label]="words.chatTitle" [attr.aria-busy]="chat.busy()">
      @if (!chat.turns().length && !assistant.waiting()) {
        <p class="intro">{{ words.chatIntro }}</p>
        <ul class="examples">
          @for (example of words.examples; track example) {
            <li><button type="button" (click)="assistant.ask(example)">{{ example }}</button></li>
          }
        </ul>
        @if (connection.state().status !== 'connected') {
          <div class="watch">
            @if (!connection.answering()) { <p>{{ words.needsAi }}</p> }
            <button type="button" class="quiet" (click)="assistant.watchExample()">{{ words.example.watch }}</button>
          </div>
        }
      }
      @for (turn of chat.turns(); track turn.id) {
        <p class="asked" dir="auto">{{ turn.question }}</p>
        @for (part of partsOf(turn); track $index) {
          @if (part.type === 'tool') {
            <p class="tool" [class]="part.tool.status">{{ words.toolNames[part.tool.call.name] }}@if (statusOf(part.tool); as status) {: {{ status }} }</p>
          } @else { @for (paragraph of paragraphsOf(part.text); track $index) {
            <p class="answer" dir="auto">
              @for (piece of paragraph; track $index) { @if (piece.strong) {<strong>{{ piece.text }}</strong>} @else {<ng-container>{{ piece.text }}</ng-container>} }
            </p>
          } }
        }
        @switch (turn.status) {
          @case ('answering') { @if (!turn.answer && !chat.pending()) { <p class="thinking">{{ words.thinking }}</p> } }
          @case ('stopped') { <p class="ended">{{ words.stopped }} <button type="button" class="quiet" (click)="chat.retry()">{{ words.tryAgain }}</button></p> }
          @case ('failed') { <p class="ended" role="alert">{{ failure(turn.failure) }} <button type="button" class="quiet" (click)="chat.retry()">{{ words.tryAgain }}</button></p> }
        }
      }
      @if (chat.pending(); as pending) { @for (one of [pending]; track one) { <app-approval-card [pending]="one" (answered)="cardGone()" /> } }
      @if (assistant.waiting(); as waiting) {
        <p class="asked" dir="auto">{{ waiting }}</p>
      }
      @if (needsConnection()) { <app-connect-step /> }
    </div>
    <form (submit)="submit($event)">
      <label class="hidden" for="question">{{ words.question }}</label>
      <input id="question" #question dir="auto" autocomplete="off" enterkeyhint="send" maxlength="500" [placeholder]="words.placeholder" />
      @if (chat.busy()) {
        <button type="button" (click)="chat.stop()">{{ words.stop }}</button>
      } @else {
        <button type="submit" class="primary">{{ words.send }}</button>
      }
    </form>
    @if (source(); as source) {
      <p class="source">{{ source }}
        @if (assistant.example()) { <button type="button" class="quiet" (click)="assistant.startAgain()">{{ words.example.end }}</button> }
        @else if (connection.state().status === 'connected') { <button type="button" class="quiet" (click)="connection.client.disconnect()">{{ words.disconnect }}</button> }
      </p>
    }
  `,
  styles: `
    :host { display: grid; grid-template-rows: auto 1fr auto auto; gap: .75rem; min-height: 0; }
    header, .source { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
    :is(header, .source) button { flex: none; }
    header { padding-inline-end: var(--close, 0); }
    h2, p { margin: 0; }
    h2 { font-size: 1.125rem; }
    .talk { display: flex; flex-direction: column; gap: .75rem; min-height: 0; margin: -.25rem; padding: .25rem;
      overflow-y: auto; overscroll-behavior: contain; }
    .intro, .thinking, .ended, .source, .tool { color: var(--muted); font-size: .8125rem; }
    .watch { padding-top: .75rem; border-top: 1px solid var(--line); color: var(--muted); font-size: .8125rem; }
    .watch button { margin-inline-start: -.5rem; text-align: start; }
    .examples { display: grid; gap: .5rem; margin: 0; padding: 0; list-style: none; }
    .examples button { width: 100%; text-align: start; font-weight: 400; }
    .declined, .failed, .unsettled { color: var(--ink); }
    .asked { align-self: flex-end; max-width: 85%; padding: .5rem .875rem; border-radius: 1rem; border-end-end-radius: .25rem;
      background: var(--river); color: var(--on-river); }
    .answer { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.65; }
    form { display: flex; gap: .5rem; }
    input { flex: 1; min-width: 0; }
  `,
})
export class Chat {
  protected readonly language = inject(Language);
  protected readonly assistant = inject(Assistant);
  protected readonly connection = inject(AiConnection);
  protected readonly chat = this.assistant.chat;
  protected readonly partsOf = partsOf;
  protected readonly paragraphsOf = paragraphsOf;
  private readonly talk = viewChild.required<ElementRef<HTMLElement>>('talk');
  private readonly question = viewChild.required<ElementRef<HTMLInputElement>>('question');

  // After a question that could not go out, and once the free answers ran out under a finished conversation.
  protected readonly needsConnection = computed(() => !this.connection.answering() && !this.assistant.example()
    && (this.assistant.waiting() !== '' || (this.chat.turns().length > 0 && !this.chat.busy())));

  protected readonly source = computed(() => {
    const state = this.connection.state();
    const words = this.language.words();
    if (this.assistant.example()) {
      return words.example.source;
    }
    if (state.status === 'connected') {
      return words.answeredBy(state.providerName);
    }
    return state.status === 'noWallet' && state.free?.session ? words.freeLeft(state.free.left) : null;
  });

  constructor() {
    // A question brought back from the way to the wallet waits in its box for the visitor to send it.
    afterRenderEffect(() => {
      const draft = this.connection.draft();
      if (draft) {
        this.question().nativeElement.value = draft;
      }
    });
    afterRenderEffect(() => {
      this.chat.turns();
      this.chat.pending();
      this.needsConnection();
      const { nativeElement } = this.talk();
      nativeElement.scrollTop = nativeElement.scrollHeight;
    });
  }

  // The card takes its focused button with it once answered, and the focus stays in the conversation.
  protected cardGone(): void {
    this.talk().nativeElement.focus({ preventScroll: true });
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const { nativeElement } = this.question();
    // A question of the visitor's own does not wait for the example to end.
    if (nativeElement.value.trim() && (!this.chat.busy() || this.assistant.example())) {
      this.assistant.ask(nativeElement.value);
      nativeElement.value = '';
    }
  }

  protected statusOf({ status, call }: ToolActivity): string | undefined {
    const { toolStatus, toolDone } = this.language.words();
    return status === 'done' && CHANGES.includes(call.name) ? toolDone : toolStatus[status];
  }

  protected failure(error: unknown): string {
    const { failures, failed, guarded } = this.language.words();
    if (error instanceof GuardStop) {
      return guarded;
    }
    const code = failureCodeOf(error);
    return (code && failures[code]) ?? failed;
  }
}
