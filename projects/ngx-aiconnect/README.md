# ngx-aiconnect

[AI Connect](https://github.com/tensorpass/aiconnect) for Angular: the visitor's own AI account as signals. It covers the connection, a streaming conversation, tool calls and approval cards, and it draws nothing, so the interface is yours.

It needs Angular 22 and `@tensorpass/aiconnect` 0.1.30 or later.

```ts
// app.config.ts
export const appConfig: ApplicationConfig = {
  providers: [provideAiConnect({ siteKey: 'tpk_...' })],
};
```

```ts
@Component({
  selector: 'app-chat',
  template: `
    @for (turn of chat.turns(); track turn.id) {
      <p>{{ turn.question }}</p>
      <p>{{ turn.answer }}</p>
    }
    @if (chat.pending(); as card) {
      <p>Run {{ card.request.call.name }}?</p>
      <button (click)="card.answer('approve')">Approve</button>
      <button (click)="card.answer('decline')">Decline</button>
    }
    <input #question (keydown.enter)="chat.ask(question.value)" [disabled]="!connection.answering()" />
  `,
})
export class Chat {
  readonly connection = inject(AiConnection);
  readonly chat = injectAiChat({
    system: () => 'You help the visitors of this shop.',
    tools: new McpToolSource('/api/mcp', 'Shop'),
    approval: { rules: [{ tool: 'place_order', effect: 'ask' }] },
  });
}
```

| Export | What it is |
| --- | --- |
| `provideAiConnect(options)` | Provides the page's one `AiConnect` client, which `AI_CONNECT` injects. |
| `AiConnection` | `state`, the connection as a signal; `answering`, what a question goes out on, free answers included; and `client`, for `connect()`, `signIn()` and `disconnect()`. For a visitor without the wallet: `walletRoute`, how to get it on this device; `localAccess`, whether Android lets the page reach the app; `carryQuestion()`, which keeps a question on the way there; and `draft`, the question once it is back. |
| `injectAiChat(options)` | A conversation: the signals `turns`, `busy` and `pending`, and `ask`, `stop`, `retry`, `clear` and `save`. The options take the SDK's `maxSteps`, `maxToolCalls`, `toolImages` and `classifier` too, and `session`, which answers in place of the visitor's account, for a scripted example or a test. It stops its answer when the component or service that created it goes away. |
| `partsOf(turn)` | A turn in the order it happened, its text with each call where the model made it, for an interface that shows them so. |

`retry` goes on from where a failed or stopped answer broke off. The calls that ran stay in the conversation, so the model knows what it did and does not book, pay or send twice.

The SDK's question and answer guards are always on. Each turn's `tools` say what became of every call that ran or asked for approval, `unsettled` included: a call that was running when the visitor pressed Stop, and may have acted. A call your own `deny` rule refuses stays out of it, as the SDK keeps it from the page.

`save()` gives the conversation as plain data, and the `saved` option goes on with it, after a reload for example:

```ts
const kept = sessionStorage.getItem('chat');
readonly chat = injectAiChat({ system, tools, ...(kept && { saved: JSON.parse(kept) }) });
// on `pagehide`
sessionStorage.setItem('chat', JSON.stringify(this.chat.save()));
```
