// A conversation on the visitor's AI, as signals: the turns as they stream, the tools each one called, and the call
// that waits for the visitor's approval. It keeps the transcript the model reads. An answer that breaks off stays in it
// once a tool ran: a model that is not told what it did would do it again.

import { computed, DestroyRef, inject, signal } from '@angular/core';
import type { Signal } from '@angular/core';
import {
  appendAnswer, approvalPolicyOf, createApprovalMemory, createChatGuard, finalAnswer, isToolError, runConversation,
  toolError,
} from '@tensorpass/aiconnect';
import type {
  ApprovalAnswer, ApprovalRequest, ApprovalSetting, ChatMessage, GuardPolicy, ProviderSession, ToolCall, ToolSource,
} from '@tensorpass/aiconnect';
import { DECLINED } from '@tensorpass/aiconnect/approval';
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

// A turn in the order it happened: its text, with each call where the model made it.
export type ChatPart = { readonly type: 'text'; readonly text: string } | { readonly type: 'tool'; readonly tool: ToolActivity };

export function partsOf({ answer, tools }: ChatTurn): ChatPart[] {
  const text = (from?: number, to?: number): ChatPart[] => {
    const words = answer.slice(from, to).trim();
    return words ? [{ type: 'text', text: words }] : [];
  };
  return [
    ...text(0, tools[0]?.at),
    ...tools.flatMap((tool, index): ChatPart[] => [{ type: 'tool', tool }, ...text(tool.at, tools[index + 1]?.at)]),
  ];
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
  // As in the SDK's `runConversation`: 6 steps an answer and 8 calls a step unless set, and no images from tools.
  maxSteps?: number;
  maxToolCalls?: number;
  toolImages?: boolean;
  // What checks a call in the Auto mode, in place of the visitor's own AI.
  classifier?: ProviderSession;
  // Answers in place of the visitor's account while it gives a session: a scripted example, or a test.
  session?: () => ProviderSession | undefined;
  // A conversation to go on with, as `save` gave it.
  saved?: SavedChat;
}

// A conversation as plain data, which survives `JSON.stringify`. An answer that was still running is in it as stopped,
// with what it had done, so `retry` goes on from there.
export interface SavedChat {
  readonly turns: readonly ChatTurn[];
  readonly messages: readonly ChatMessage[];
  readonly unfinished?: OpenExchange;
}

export interface AiChat {
  readonly turns: Signal<readonly ChatTurn[]>;
  readonly busy: Signal<boolean>;
  readonly pending: Signal<PendingApproval | null>;
  // False when nothing answers the page, when an answer still runs, or for an empty question.
  ask(question: string): boolean;
  stop(): void;
  // Goes on with a failed or stopped last turn, in its place. The calls that ran are kept and not made again.
  retry(): void;
  clear(): void;
  save(): SavedChat;
}

// A question that has no whole answer yet: its messages so far, the question first, and how much of the turn's text they
// hold. The text after that belongs to the step that broke off, and is written again.
export interface OpenExchange {
  readonly messages: readonly ChatMessage[];
  readonly at: number;
}

const OUTCOME_UNKNOWN = toolError('This action was interrupted. Its outcome is unknown; check before doing it again.');
const RUNNING_STATUSES: readonly ToolStatus[] = ['running', 'waiting'];

// The exchange with a result for its last call, which a provider asks for: the call may have acted.
function closed(exchange: OpenExchange): OpenExchange {
  const last = exchange.messages.at(-1);
  if (last?.role !== 'assistant' || !last.toolCalls) {
    return exchange;
  }
  const [{ id: toolCallId, name }] = last.toolCalls;
  return { ...exchange, messages: [...exchange.messages, { role: 'tool', toolCallId, name, content: OUTCOME_UNKNOWN }] };
}

const ended = (turn: ChatTurn, status: TurnStatus, failure?: unknown): ChatTurn => ({
  ...turn,
  status,
  failure,
  tools: turn.tools.map((tool) => {
    if (!RUNNING_STATUSES.includes(tool.status)) {
      return tool;
    }
    return { ...tool, status: tool.status === 'waiting' ? 'expired' as const : 'unsettled' as const };
  }),
});

// Call it in an injection context. The conversation ends with the component or service that created it.
export function injectAiChat(options: AiChatOptions): AiChat {
  const connection = inject(AiConnection);
  const policy = options.approval === undefined ? undefined : approvalPolicyOf(options.approval);
  const turns = signal<readonly ChatTurn[]>(options.saved?.turns ?? []);
  const pending = signal<PendingApproval | null>(null);
  const answering = () => options.session?.() ?? connection.answering()?.session;
  const busy = computed(() => turns().at(-1)?.status === 'answering');
  let transcript = options.saved?.messages ?? [];
  // The exchange of a question that runs, or whose answer broke off.
  let unfinished = options.saved?.unfinished;
  let memory = createApprovalMemory();
  // This interface draws no link, image or HTML from an answer, so a foreign address is only text in it.
  const newGuard = () => createChatGuard(options.guard, { foreignAddresses: 'text' });
  let guard = newGuard();
  let running: AbortController | undefined;
  let nextId = Math.max(-1, ...turns().map(({ id }) => id)) + 1;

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

  const settle = (id: number, status: TurnStatus, failure?: unknown) => change(id, (turn) => ended(turn, status, failure));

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

  async function run(id: number, start: OpenExchange, signalOf: AbortController): Promise<void> {
    const session = answering()!;
    const { signal: stopped } = signalOf;
    let made = start;
    const keep = (next: OpenExchange) => {
      made = next;
      // A conversation cleared meanwhile keeps nothing of this answer.
      if (running === signalOf) {
        unfinished = next;
      }
    };
    // Set by a tool call, so the text the model writes after it opens a paragraph of its own.
    let newStep = start.messages.length > 1;
    const answerOf = () => turns().find((turn) => turn.id === id)?.answer ?? '';
    const keepCall = (call: ToolCall) => {
      const answer = answerOf();
      const content = answer.slice(made.at).trim();
      keep({ messages: [...made.messages, { role: 'assistant', content, toolCalls: [call] }], at: answer.length });
    };
    const keepResult = ({ id: toolCallId, name }: ToolCall, content: string) => {
      keep({ ...made, messages: [...made.messages, { role: 'tool', toolCallId, name, content }] });
    };
    try {
      const added = await runConversation({
        session,
        guard,
        tools: options.tools,
        signal: stopped,
        maxSteps: options.maxSteps,
        maxToolCalls: options.maxToolCalls,
        toolImages: options.toolImages,
        messages: [{ role: 'system', content: options.system() }, ...transcript, ...start.messages],
        onText: (delta) => {
          const opens = newStep;
          newStep = false;
          change(id, (turn) => ({ ...turn, answer: appendAnswer(turn.answer, delta, opens) }));
        },
        onToolCall: (call) => {
          newStep = true;
          keepCall(call);
          track(id, { call, status: 'running' });
        },
        onToolResult: (call, result) => {
          keepResult(call, result);
          track(id, { call, result, status: isToolError(result) ? 'failed' : 'done' });
          options.onToolResult?.(call, result);
        },
        ...(policy && {
          approval: {
            policy,
            memory,
            classifier: options.classifier,
            ask: (request) => card(id, request),
            onUpdate: (call, { status }) => {
              pending.set(null);
              if (status === 'declined' || status === 'expired' || status === 'blocked') {
                newStep = true;
                track(id, { call, status });
              }
              if (status === 'declined') {
                keepCall(call);
                keepResult(call, DECLINED);
              }
            },
          },
        }),
      });
      // A session may end a stopped answer with the text it had, in place of an error.
      stopped.throwIfAborted();
      transcript = [...transcript, ...start.messages, ...added];
      unfinished = undefined;
      // An account that answers in one piece streams nothing.
      change(id, (turn) => ({ ...turn, answer: turn.answer || (finalAnswer(added)?.content ?? '') }));
      settle(id, 'done');
    } catch (failure) {
      keep(closed(made));
      settle(id, stopped.aborted ? 'stopped' : 'failed', stopped.aborted ? undefined : failure);
    } finally {
      // A conversation cleared meanwhile may already run another question.
      if (running === signalOf) {
        running = undefined;
        pending.set(null);
      }
    }
  }

  function begin(id: number, start: OpenExchange): void {
    unfinished = start;
    running = new AbortController();
    void run(id, start, running);
  }

  function ask(question: string): boolean {
    const text = question.trim();
    if (!text || running || !answering()) {
      return false;
    }
    // The next question follows on what an answer that broke off had done. One that did nothing leaves no trace.
    if (unfinished && unfinished.messages.length > 1) {
      transcript = [...transcript, ...unfinished.messages];
    }
    const id = nextId++;
    turns.update((all) => [...all, { id, question: text, answer: '', tools: [], status: 'answering' }]);
    begin(id, { messages: [{ role: 'user', content: text }], at: 0 });
    return true;
  }

  function stop(): void {
    running?.abort();
  }

  function retry(): void {
    const last = turns().at(-1);
    const start = unfinished;
    if (last && start && !running && answering()) {
      // A card nobody answered comes back as a new one.
      change(last.id, ({ id, question, answer, tools }) => ({
        id, question, answer: answer.slice(0, start.at), tools: tools.filter(({ status }) => status !== 'expired'),
        status: 'answering',
      }));
      begin(last.id, start);
    }
  }

  function clear(): void {
    stop();
    running = undefined;
    pending.set(null);
    turns.set([]);
    transcript = [];
    unfinished = undefined;
    memory = createApprovalMemory();
    guard = newGuard();
  }

  function save(): SavedChat {
    return {
      turns: turns().map((turn) => {
        const { failure: _, ...kept } = turn.status === 'answering' ? ended(turn, 'stopped') : turn;
        return kept;
      }),
      messages: transcript,
      ...(unfinished && { unfinished: closed(unfinished) }),
    };
  }

  // An answer left running would go on using the visitor's account after its chat left the page.
  inject(DestroyRef).onDestroy(stop);

  return { turns: turns.asReadonly(), pending: pending.asReadonly(), busy, ask, stop, retry, clear, save };
}
