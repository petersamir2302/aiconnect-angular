// An AI Wallet with a scripted model, put in the page before its code as the extension does. The tests then use no AI
// account, and everything past the wallet is real: the SDK, its approval gate and guards, and the MCP server.

import type { Page } from '@playwright/test';

export async function installWallet(page: Page, { connected = true, failsAfterBooking = false } = {}): Promise<void> {
  await page.addInitScript(({ startsConnected, failsOnce }) => {
    type Message = { role: string; name?: string; content: string };
    const link = { connected: true, providerName: 'scripted demo AI', model: 'scripted' };
    const says = (content: string) => ({ message: { role: 'assistant', content }, finishReason: 'stop', model: 'scripted' });
    let count = 0;
    const calls = (name: string, args: object, content = '') => ({
      message: { role: 'assistant', content, toolCalls: [{ id: `call_${count++}`, name, arguments: args }] },
      finishReason: 'toolCalls', model: 'scripted',
    });
    const resultOf = (message: Message) => JSON.parse(message.content.slice(message.content.indexOf('{'), message.content.lastIndexOf('}') + 1));
    let last: { id: string } | undefined;
    let booked = '';
    let fails = failsOnce;

    function reply(messages: Message[]) {
      const message = messages.at(-1)!;
      if (message.role === 'user') {
        if (/sunset|الغروب/i.test(message.content)) {
          return calls('search_sailings', { part_of_day: 'sunset', seats: 2 });
        }
        if (/moon/i.test(message.content)) {
          return calls('book_sailing', { sailing_id: 'to-the-moon', seats: 2 });
        }
        if (/cancel/i.test(message.content)) {
          return calls('cancel_booking', { ref: booked });
        }
        if (/book|احجز/i.test(message.content)) {
          return calls('book_sailing', { sailing_id: last!.id, seats: 2 }, 'I will book two seats on it for you.');
        }
        return says('Ask me about a sailing.');
      }
      if (message.name === 'search_sailings') {
        last = resultOf(message).sailings[0];
        return says(document.documentElement.lang === 'ar'
          ? 'وجدت لك رحلة غروب فيها مقعدان. هل أحجزها؟' : 'There is a **sunset sail** with two seats. Shall I book it?');
      }
      if (message.name === 'book_sailing' && !/Tool error/.test(message.content)) {
        booked = resultOf(message).booked.ref;
      }
      if (message.name === 'cancel_booking') {
        return says('It is cancelled.');
      }
      if (fails) {
        fails = false;
        throw new Error('The account is offline');
      }
      return says(/declined/.test(message.content) ? 'All right, nothing is booked.' : 'Done, your seats are booked.');
    }

    (window as unknown as { aiwallet: unknown }).aiwallet = {
      isAIWallet: true,
      host: 'extension',
      onLink: () => () => undefined,
      async request(method: string, params: { messages: Message[] }, onEvent: (event: object) => void) {
        if (method !== 'chat') {
          return method === 'connect' || startsConnected ? link : { connected: false };
        }
        const answer = reply(params.messages);
        onEvent({ kind: 'start', providerName: 'scripted demo AI', model: 'scripted' });
        for (const word of answer.message.content.split(/(?<= )/)) {
          await new Promise((resolve) => setTimeout(resolve, 15));
          onEvent({ kind: 'text', delta: word });
        }
        return answer;
      },
    };
  }, { startsConnected: connected, failsOnce: failsAfterBooking });
}
