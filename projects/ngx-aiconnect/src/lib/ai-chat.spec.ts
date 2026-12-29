// The conversation with a scripted model: what the page shows as it streams, what the next question tells the model,
// and that a call behind a rule runs only on the visitor's Approve.

import { createEnvironmentInjector, EnvironmentInjector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { AiConnect, ChatRequest, ChatResponse, ConnectionState, ToolSource } from '@tensorpass/aiconnect';
import { injectAiChat, partsOf } from './ai-chat';
import type { AiChatOptions } from './ai-chat';
import { AiConnection } from './ai-connection';
import { AI_CONNECT } from './provide-ai-connect';

type Reply = (request: ChatRequest) => ChatResponse | Promise<ChatResponse>;

const says = (content: string): Reply => ({ onText }) => {
  onText?.(content);
  return { message: { role: 'assistant', content }, finishReason: 'stop', model: 'scripted' };
};
const calls = (name: string, content = ''): Reply => ({ onText }) => {
  if (content) {
    onText?.(content);
  }
  const toolCalls = [{ id: `call_${name}`, name, arguments: { seats: 2 } }];
  return { message: { role: 'assistant', content, toolCalls }, finishReason: 'toolCalls', model: 'scripted' };
};
const streamsUntilStopped = (piece: string): Reply => ({ onText, signal: stopped }) => {
  onText?.(piece);
  return new Promise((_, reject) => stopped?.addEventListener('abort', () => reject(stopped.reason)));
};

function open(replies: Reply[], options: Partial<AiChatOptions> = {}, state?: ConnectionState) {
  const asked: ChatRequest['messages'][] = [];
  const session = {
    providerId: 'scripted', model: 'scripted',
    chat: async (request: ChatRequest) => {
      asked.push(request.messages);
      return replies.shift()!(request);
    },
  };
  let listener: (next: ConnectionState) => void = () => undefined;
  const client = {
    state: state ?? { status: 'connected', providerName: 'Scripted', session },
    subscribe: (next: typeof listener) => {
      listener = next;
      return () => undefined;
    },
    localAccess: 'unknown',
    onLocalAccessChange: () => () => undefined,
    onCarriedQuestion: () => () => undefined,
  };
  TestBed.configureTestingModule({ providers: [{ provide: AI_CONNECT, useValue: client as unknown as AiConnect }] });
  const callTool = vi.fn(async (_name: string, _args: Record<string, unknown>) => '{"ok":true}');
  const tools: ToolSource = {
    listTools: async () => ['book', 'look'].map((name) => ({
      name, description: name, inputSchema: { type: 'object' }, annotations: { readOnlyHint: name === 'look' },
    })),
    callTool,
  };
  const scope = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
  const chat = runInInjectionContext(scope, () => injectAiChat({ system: () => 'You help.', tools, ...options }));
  const settled = () => vi.waitFor(() => expect(chat.busy()).toBe(false));
  return { chat, asked, callTool, scope, settled, connect: (next: ConnectionState) => listener(next), session };
}

const roles = (messages: ChatRequest['messages']) => messages.map(({ role }) => role);

describe('injectAiChat', () => {
  it('shows an answer around a tool call and tells the next question the whole exchange', async () => {
    const seen = vi.fn();
    const { chat, asked, settled } = open([calls('look', 'Let me look.'), says('At four.'), says('Yes.')], {
      onToolResult: seen,
    });
    expect(chat.ask(' When? ')).toBe(true);
    expect(chat.busy()).toBe(true);
    await settled();
    expect(chat.turns()[0]).toMatchObject({ question: 'When?', answer: 'Let me look.\n\nAt four.', status: 'done' });
    expect(chat.turns()[0].tools).toMatchObject([{ status: 'done', at: 'Let me look.'.length }]);
    expect(partsOf(chat.turns()[0])).toMatchObject([
      { type: 'text', text: 'Let me look.' }, { type: 'tool', tool: { status: 'done' } }, { type: 'text', text: 'At four.' },
    ]);
    expect(seen).toHaveBeenCalledOnce();
    chat.ask('Sure?');
    await settled();
    expect(roles(asked[2])).toEqual(['system', 'user', 'assistant', 'tool', 'assistant', 'user']);
  });

  it('reads the instructions again at each question', async () => {
    const language = signal('English');
    const { chat, asked, settled } = open([says('Hello'), says('أهلًا')], { system: () => `Write ${language()}.` });
    chat.ask('Hi');
    await settled();
    language.set('Arabic');
    chat.ask('Hi');
    await settled();
    expect(asked.map(([system]) => String(system.content).includes('Write Arabic.'))).toEqual([false, true]);
  });

  it('runs a call behind a rule only once the visitor approves it', async () => {
    const { chat, callTool, settled } = open([calls('book'), says('Booked.')], {
      approval: { rules: [{ tool: 'book', effect: 'ask' }] },
    });
    chat.ask('Book two');
    await vi.waitFor(() => expect(chat.pending()).not.toBeNull());
    expect(chat.turns()[0].tools[0].status).toBe('waiting');
    expect(callTool).not.toHaveBeenCalled();
    const card = chat.pending()!;
    card.answer('approve');
    card.answer('decline');
    await settled();
    expect(callTool).toHaveBeenCalledOnce();
    expect(callTool.mock.calls[0].slice(0, 2)).toEqual(['book', { seats: 2 }]);
    expect(chat.pending()).toBeNull();
    expect(chat.turns()[0].tools).toHaveLength(1);
    expect(chat.turns()[0].tools[0].status).toBe('done');
  });

  it('never runs a call the visitor declines', async () => {
    const { chat, callTool, settled } = open([calls('book'), says('All right.')], { approval: 'ask' });
    chat.ask('Book two');
    await vi.waitFor(() => expect(chat.pending()).not.toBeNull());
    chat.pending()!.answer('decline');
    await settled();
    expect(callTool).not.toHaveBeenCalled();
    expect(chat.turns()[0]).toMatchObject({ answer: 'All right.', tools: [{ status: 'declined' }] });
  });

  it('takes the card away and runs nothing when the visitor stops', async () => {
    const { chat, callTool, settled } = open([calls('book')], { approval: 'ask' });
    chat.ask('Book two');
    await vi.waitFor(() => expect(chat.pending()).not.toBeNull());
    chat.stop();
    await settled();
    expect(chat.pending()).toBeNull();
    expect(callTool).not.toHaveBeenCalled();
    expect(chat.turns()[0]).toMatchObject({ status: 'stopped', tools: [{ status: 'expired' }] });
  });

  it('keeps the words of a stopped answer and leaves it out of the next question', async () => {
    const { chat, asked, settled } = open([streamsUntilStopped('At fo'), says('At five.')]);
    chat.ask('When?');
    await vi.waitFor(() => expect(chat.turns()[0].answer).toBe('At fo'));
    expect(chat.ask('Another')).toBe(false);
    chat.stop();
    await settled();
    expect(chat.turns()[0]).toMatchObject({ answer: 'At fo', status: 'stopped', failure: undefined });
    chat.retry();
    await settled();
    expect(chat.turns().map(({ question, answer }) => [question, answer])).toEqual([['When?', 'At five.']]);
    expect(roles(asked[1])).toEqual(['system', 'user']);
  });

  it('goes on from a call that ran when the answer after it fails, and never makes the call again', async () => {
    const { chat, asked, callTool, settled } = open([
      calls('book', 'Let me book.'), () => Promise.reject(new Error('Offline')), says('Booked.'),
    ]);
    chat.ask('Book two');
    await settled();
    expect(chat.turns()[0]).toMatchObject({ status: 'failed', tools: [{ status: 'done' }] });
    chat.retry();
    await settled();
    expect(callTool).toHaveBeenCalledOnce();
    expect(roles(asked[2])).toEqual(['system', 'user', 'assistant', 'tool']);
    expect(chat.turns()).toMatchObject([
      { answer: 'Let me book.\n\nBooked.', status: 'done', failure: undefined, tools: [{ status: 'done' }] },
    ]);
  });

  it('tells the next question what an answer that failed had done', async () => {
    const { chat, asked, settled } = open([calls('book'), () => Promise.reject(new Error('Offline')), says('One.')]);
    chat.ask('Book two');
    await settled();
    chat.ask('What did you book?');
    await settled();
    expect(roles(asked[2])).toEqual(['system', 'user', 'assistant', 'tool', 'user']);
  });

  it('tells the model that a call the visitor stopped may have acted', async () => {
    const { chat, asked, callTool, settled } = open([calls('book'), says('Let me check.')]);
    callTool.mockImplementation(() => new Promise(() => undefined));
    chat.ask('Book two');
    await vi.waitFor(() => expect(callTool).toHaveBeenCalled());
    chat.stop();
    await settled();
    chat.retry();
    await settled();
    expect(callTool).toHaveBeenCalledOnce();
    expect(String(asked[1].at(-1)!.content)).toContain('outcome is unknown');
  });

  it('gives a failed turn its failure', async () => {
    const failure = new Error('The plan is used up');
    const { chat, settled } = open([() => Promise.reject(failure)]);
    chat.ask('When?');
    await settled();
    expect(chat.turns()[0]).toMatchObject({ status: 'failed', failure });
  });

  it('marks a call whose outcome is unknown when the visitor stops while it runs', async () => {
    const { chat, callTool, settled } = open([calls('book')]);
    callTool.mockImplementation(() => new Promise(() => undefined));
    chat.ask('Book two');
    await vi.waitFor(() => expect(callTool).toHaveBeenCalled());
    chat.stop();
    await settled();
    expect(chat.turns()[0].tools[0].status).toBe('unsettled');
  });

  it('goes on with a conversation saved in the middle of an answer', async () => {
    const before = open([says('Hello'), calls('book'), streamsUntilStopped('Boo')]);
    before.chat.ask('Hi');
    await before.settled();
    before.chat.ask('Book two');
    await vi.waitFor(() => expect(before.chat.turns()[1].answer).toContain('Boo'));
    const saved = JSON.parse(JSON.stringify(before.chat.save()));
    before.scope.destroy();
    TestBed.resetTestingModule();
    const { chat, asked, callTool, settled } = open([says('Booked.'), says('Bye')], { saved });
    expect(chat.turns()).toMatchObject([{ answer: 'Hello', status: 'done' }, { status: 'stopped', tools: [{ status: 'done' }] }]);
    chat.retry();
    await settled();
    expect(callTool).not.toHaveBeenCalled();
    expect(roles(asked[0])).toEqual(['system', 'user', 'assistant', 'user', 'assistant', 'tool']);
    chat.ask('Thanks');
    await settled();
    expect(chat.turns().map(({ id, answer }) => [id, answer])).toEqual([[0, 'Hello'], [1, 'Booked.'], [2, 'Bye']]);
  });

  it('answers from the session the site gives, with no account connected', async () => {
    const session = { providerId: 'example', model: 'script', chat: async (request: ChatRequest) => says('Scripted')(request) };
    const { chat, asked, settled } = open([], { session: () => session }, { status: 'disconnected' });
    expect(chat.ask('Hi')).toBe(true);
    await settled();
    expect(chat.turns()[0]).toMatchObject({ answer: 'Scripted', status: 'done' });
    expect(asked).toEqual([]);
  });

  it('gives the model no more steps than the site allows', async () => {
    const { chat, asked, settled } = open([calls('look'), says('At four.')], { maxSteps: 2 });
    chat.ask('When?');
    await settled();
    expect(asked).toHaveLength(2);
    expect(chat.turns()[0].status).toBe('done');
  });

  it('stops its answer when its owner goes away', async () => {
    const { chat, scope, settled } = open([streamsUntilStopped('At fo')]);
    chat.ask('When?');
    await vi.waitFor(() => expect(chat.turns()[0].answer).toBe('At fo'));
    scope.destroy();
    await settled();
    expect(chat.turns()[0].status).toBe('stopped');
  });

  it('forgets a conversation that is cleared while it answers', async () => {
    const { chat, asked, settled } = open([streamsUntilStopped('At fo'), says('Hello')]);
    chat.ask('When?');
    await vi.waitFor(() => expect(chat.turns()[0].answer).toBe('At fo'));
    chat.clear();
    chat.ask('Hi');
    await settled();
    expect(chat.turns().map(({ answer }) => answer)).toEqual(['Hello']);
    expect(roles(asked[1])).toEqual(['system', 'user']);
  });

  it('asks nothing until something can answer', async () => {
    const { chat, connect, session, settled } = open([says('Hello')], {}, { status: 'disconnected' });
    expect(chat.ask('Hi')).toBe(false);
    connect({ status: 'connected', providerName: 'Scripted', session });
    expect(TestBed.inject(AiConnection).answering()?.providerName).toBe('Scripted');
    expect(chat.ask('Hi')).toBe(true);
    await settled();
  });
});
