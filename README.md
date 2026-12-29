# AI Connect in Angular

[![CI](https://github.com/petersamir2302/aiconnect-angular/actions/workflows/ci.yml/badge.svg)](https://github.com/petersamir2302/aiconnect-angular/actions/workflows/ci.yml)

[AI Connect](https://github.com/tensorpass/aiconnect) has examples for Next.js, Vue and Web Components. This is one for Angular, in two parts:

- **[`ngx-aiconnect`](projects/ngx-aiconnect)**, a small library that gives the SDK to an Angular app as signals.
- **Shiraa**, a made-up company that sails feluccas in Aswan. Its page shows the week on the river, and its chat works that same page: it lights up the sailings it found, and books one once you approve.

English and Arabic, light and dark, desktop and phone.

## Run it

You need Node.js 24.15 or later.

```bash
npm install
npm start
```

Open http://localhost:4200 in a browser with [AI Wallet](https://chromewebstore.google.com/detail/ai-wallet/gkmgamdkmlidbjfmheeghkcjdofdafge), or sign in with OpenRouter in the chat, and ask for "something quiet at sunset for two".

A visitor with no account gets TensorPass's free answers if the site has a [site key](https://github.com/tensorpass/aiconnect#the-site-key). To use yours, copy `.env.example` to `.env`, set `AI_CONNECT_SITE_KEY` and build. A site key only works on the site it was made for and on localhost.

| Command | What it does |
| --- | --- |
| `npm start` | The page on port 4200 and its MCP server on 4610 |
| `npm run build`, then `npm run serve` | The built site on one port, 4610 |
| `npm test` | Types, the library's tests and the server's tests |
| `npm run test:e2e` | The built page in Chrome, on a desktop and a phone screen |
| `npm run build:lib` | The library as a package, in `dist/ngx-aiconnect` |
| `npm run build:packed` | The built site on that package, which is what CI tests |

No test needs an AI account. The browser tests put a wallet with a scripted model in the page, and everything after it is real: the SDK, its approval gate and guards, and the MCP server.

## Decisions

**The page and the chat share four MCP tools.** Clicking a sail and booking it calls the same `book_sailing` as the model does, so the chat can do nothing the page cannot, and there is one place to get the rules right.

**The chat acts on the page.** A search result lights up on the river, and the page turns to the day you are asked to approve. The answer can then stay at two sentences.

**The approval card does not trust the model.** Its route, date and price come from the timetable, looked up by the id the model sent. If the model picks the wrong sailing, the card shows the wrong sailing. Booking and cancelling always ask, with no "always approve".

**Bookings live in a signed cookie.** The demo needs no database and no account, and works on functions that share no memory. A booking's reference comes from the call's idempotency key, so a request the browser sends twice makes one booking.

**An answer that breaks off keeps what it did.** If the model fails right after a booking, Try again goes on from the booking instead of asking the question again, so one trip is never booked twice.

**A visitor with no AI account can still see it work.** The chat offers a scripted example and says it is one. The script stands in for the model alone: the search, the approval card and the booking are real.

**The library draws nothing.** The SDK's Web Components already work in Angular for a ready made chat. What was missing is the case where the chat belongs to your own interface.

**The page runs under a strict security policy.** An account signed in on the page keeps its credential in the site's own storage, so no foreign script may run here. `vercel.json` allows the page itself, TensorPass, OpenRouter and the ports of the TensorPass app, and `npm run serve` sends the same headers, so the tests run under them.

## What it leaves out

- Seats are only taken for the visitor who booked them. Real stock needs a database.
- The conversation lasts as long as its tab, and moves to no other device. The bookings stay for two weeks.
- Attachments, dictation, the second factor and server rendering, which the SDK supports, are not in the library.
- `/api/mcp` has no rate limit. A real site should add one.

## Publish it

`vercel.json` serves the page and `api/mcp.ts` as a function. Set two environment variables there first: `BOOKING_SECRET`, a long random text, and `AI_CONNECT_SITE_KEY`, if you have one.

Apache License 2.0
