// A conversation on the visitor's AI, as signals: the turns as they stream, the tools each one called, and the call
// that waits for the visitor's approval. It keeps the transcript the model reads, which holds whole exchanges only.

import { computed, DestroyRef, inject, signal } from '@angular/core';
import type { Signal } from '@angular/core';
import {
  appendAnswer, approvalPolicyOf, createApprovalMemory, createChatGuard, finalAnswer, isToolError, runConversation,
} from '@tensorpass/aiconnect';
import type {
  ApprovalAnswer, ApprovalRequest, ApprovalSetting, ChatMessage, GuardPolicy, ToolCall, ToolSource,
} from '@tensorpass/aiconnect';
import { AiConnection } from './ai-connection';

export type TurnStatus = 'answering' | 'done' | 'stopped' | 'failed';
// `unsettled` marks a call that was running when the turn ended: it may have acted, and nothing says whether it did.
export type ToolStatus = 'waiting' | 'running' | 'done' | 'failed' | 'declined' | 'expired' | 'blocked' | 'unsettled';

export interface ToolActivity {
  readonly call: ToolCall;
  readonly status: ToolStatus;
  // How much of the turn's answer came before the call, so an interface can show the call where it happened.
  readonly at: number;
  readonly result?: string;
}

export interface ChatTurn {
  readonly id: number;
  readonly question: string;
  readonly answer: string;
  readonly tools: readonly ToolActivity[];
  readonly status: TurnStatus;
  // What a failed turn failed with. `failureCodeOf` reads its code; its message is for developers.
  readonly failure?: unknown;
}

export interface PendingApproval {
  readonly request: ApprovalRequest;
  answer(answer: ApprovalAnswer): void;
}

export interface AiChatOptions {
  // Read at each question, so a signal such as the page's language may shape it.
  system: () => string;
  tools?: ToolSource;
  // Without a policy, every tool the model calls runs at once, as in the SDK.
  approval?: ApprovalSetting;
  guard?: GuardPolicy;
  onToolResult?: (call: ToolCall, result: string) => void;
}

export interface AiChat {
  readonly turns: Signal<readonly ChatTurn[]>;
  readonly busy: Signal<boolean>;
  readonly pending: Signal<PendingApproval | null>;
  // False when nothing answers the page, when an answer still runs, or for an empty question.
  ask(question: string): boolean;
  stop(): void;
  // Asks the question of a failed or stopped last turn again, in its place.
  retry(): void;
  clear(): void;
}

const RUNNING_STATUSES: readonly ToolStatus[] = ['running', 'waiting'];

// Call it in an injection context. The conversation ends with the component or service that created it.
export function injectAiChat(options: AiChatOptions): AiChat {
  const connection = inject(AiConnection);
  const policy = options.approval === undefined ? undefined : approvalPolicyOf(options.approval);
  const turns = signal<readonly ChatTurn[]>([]);
  const pending = signal<PendingApproval | null>(null);
  const busy = computed(() => turns().at(-1)?.status === 'answering');
  let transcript: ChatMessage[] = [];
  let memory = createApprovalMemory();
  // This interface draws no link, image or HTML from an answer, so a foreign address is only text in it.
  const newGuard = () => createChatGuard(options.guard, { foreignAddresses: 'text' });
  let guard = newGuard();
  let running: AbortController | undefined;
  let nextId = 0;

  const change = (id: number, update: (turn: ChatTurn) => ChatTurn) => {
    turns.update((all) => all.map((turn) => (turn.id === id ? update(turn) : turn)));
  };

  // A call waits on its card before the loop announces that it runs, so both come here under the call's id.
  const track = (id: number, activity: Omit<ToolActivity, 'at'>) => change(id, (turn) => ({
    ...turn,
    tools: turn.tools.some(({ call }) => call.id === activity.call.id)
      ? turn.tools.map((known) => (known.call.id === activity.call.id ? { ...known, ...activity } : known))
      : [...turn.tools, { ...activity, at: turn.answer.length }],
  }));

  const settle = (id: number, status: TurnStatus, failure?: unknown) => change(id, (turn) => ({
    ...turn,
    status,
    failure,
    tools: turn.tools.map((tool) => {
      if (!RUNNING_STATUSES.includes(tool.status)) {
        return tool;
      }
      return { ...tool, status: tool.status === 'waiting' ? 'expired' as const : 'unsettled' as const };
    }),
  }));

  const card = (id: number, request: ApprovalRequest) => new Promise<ApprovalAnswer>((resolve) => {
    const waiting: PendingApproval = {
      request,
      answer: (answer) => {
        // A second click on a card that was answered finds another card, or none, in its place.
        if (pending() === waiting) {
          pending.set(null);
          resolve(answer);
        }
      },
    };
    track(id, { call: request.call, status: 'waiting' });
    pending.set(waiting);
  });

  async function run(id: number, question: string, signalOf: AbortController): Promise<void> {
    const { session } = connection.answering()!;
    const { signal: stopped } = signalOf;
    const asked: ChatMessage = { role: 'user', content: question };
    // Set by a tool call, so the text the model writes after it opens a paragraph of its own.
    let newStep = false;
    try {
      const added = await runConversation({
        session,
        guard,
        tools: options.tools,
        signal: stopped,
        messages: [{ role: 'system', content: options.system() }, ...transcript, asked],
        onText: (delta) => {
          const opens = newStep;
          newStep = false;
          change(id, (turn) => ({ ...turn, answer: appendAnswer(turn.answer, delta, opens) }));
        },
        onToolCall: (call) => {
          newStep = true;
          track(id, { call, status: 'running' });
        },
        onToolResult: (call, result) => {
          track(id, { call, result, status: isToolError(result) ? 'failed' : 'done' });
          options.onToolResult?.(call, result);
        },
        ...(policy && {
          approval: {
            policy,
            memory,
            ask: (request) => card(id, request),
            onUpdate: (call, { status }) => {
              pending.set(null);
              if (status === 'declined' || status === 'expired' || status === 'blocked') {
                newStep = true;
                track(id, { call, status });
              }
            },
          },
        }),
      });
      // A session may end a stopped answer with the text it had, in place of an error.
      stopped.throwIfAborted();
      transcript = [...transcript, asked, ...added];
      // An account that answers in one piece streams nothing.
      change(id, (turn) => ({ ...turn, answer: turn.answer || (finalAnswer(added)?.content ?? '') }));
      settle(id, 'done');
    } catch (failure) {
      settle(id, stopped.aborted ? 'stopped' : 'failed', stopped.aborted ? undefined : failure);
    } finally {
      // A conversation cleared meanwhile may already run another question.
      if (running === signalOf) {
        running = undefined;
        pending.set(null);
      }
    }
  }

  function ask(question: string): boolean {
    const text = question.trim();
    if (!text || running || !connection.answering()) {
      return false;
    }
    const id = nextId++;
    running = new AbortController();
    turns.update((all) => [...all, { id, question: text, answer: '', tools: [], status: 'answering' }]);
    void run(id, text, running);
    return true;
  }

  function stop(): void {
    running?.abort();
  }

  function retry(): void {
    const last = turns().at(-1);
    if (last && (last.status === 'failed' || last.status === 'stopped') && !running && connection.answering()) {
      turns.update((all) => all.slice(0, -1));
      ask(last.question);
    }
  }

  function clear(): void {
    stop();
    running = undefined;
    pending.set(null);
    turns.set([]);
    transcript = [];
    memory = createApprovalMemory();
    guard = newGuard();
  }

  // An answer left running would go on using the visitor's account after its chat left the page.
  inject(DestroyRef).onDestroy(stop);

  return { turns: turns.asReadonly(), pending: pending.asReadonly(), busy, ask, stop, retry, clear };
}
