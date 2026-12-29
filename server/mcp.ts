// Shiraa's MCP server. The page and the visitor's model use the same four tools, so the chat can do nothing the page
// cannot. It is stateless over Streamable HTTP, with a new server for each POST, so it also runs as a function.

import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { IDEMPOTENCY_KEY_META } from '@tensorpass/aiconnect/approval-token';
import { z } from 'zod';
import { bookingRef, bookingsCookie, readBookings } from './bookings.js';
import type { Booking } from './bookings.js';
import { cairoClock, weekOfSailings } from './schedule.js';
import type { Sailing } from './schedule.js';

const MAX_BOOKINGS = 8;

export type RefusalCode = 'sailing_gone' | 'seats_gone' | 'booking_limit' | 'booking_gone';

const text = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] });
// The code is for the page, which says it in the visitor's language, and the message for the model.
const refuse = (code: RefusalCode, message: string) => ({ ...text({ code, message }), isError: true });

// The week as this visitor sees it: their own seats are taken too.
function weekFor(bookings: Booking[], now: Date): Sailing[] {
  return weekOfSailings(now).map((sailing) => {
    const own = bookings.filter(({ sailingId }) => sailingId === sailing.id).reduce((sum, { seats }) => sum + seats, 0);
    return { ...sailing, seatsLeft: Math.max(0, sailing.seatsLeft - own) };
  });
}

function withSailing(bookings: Booking[], now: Date) {
  const week = weekOfSailings(now);
  return bookings.flatMap(({ ref, seats, sailingId }) => {
    const sailing = week.find(({ id }) => id === sailingId);
    return sailing ? [{ ref, seats, totalEgp: seats * sailing.priceEgp, sailing }] : [];
  });
}

function sailingsServer(kept: Booking[], store: (bookings: Booking[]) => void, now: Date): McpServer {
  // One request may carry several calls, and each reads what the one before it left.
  let bookings = kept;
  const save = (next: Booking[]) => {
    bookings = next;
    store(next);
  };
  const server = new McpServer({ name: 'shiraa', version: '1.0.0' });

  server.registerTool('search_sailings', {
    title: 'Look at the sailings',
    description: 'Lists the felucca sailings of the next 7 days with their times, prices per seat and seats left. '
      + 'Every filter is optional. Times are local to Aswan.',
    inputSchema: {
      date: z.iso.date().optional().describe('One day, as YYYY-MM-DD.'),
      part_of_day: z.enum(['sunrise', 'morning', 'afternoon', 'sunset']).optional(),
      seats: z.int().min(1).max(10).optional().describe('Only sailings with at least this many seats left.'),
      max_price_egp: z.number().positive().optional().describe('The most one seat may cost, in Egyptian pounds.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ date, part_of_day: part, seats = 0, max_price_egp: maxPrice = Infinity }) => text({
    today: cairoClock(now).date,
    sailings: weekFor(bookings, now).filter((sailing) => (!date || sailing.date === date)
      && (!part || sailing.partOfDay === part) && sailing.seatsLeft >= seats && sailing.priceEgp <= maxPrice),
  }));

  server.registerTool('list_bookings', {
    title: 'Look at your bookings',
    description: 'Lists the visitor\'s own bookings with their references.',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, () => text({ bookings: withSailing(bookings, now) }));

  server.registerTool('book_sailing', {
    title: 'Book seats',
    description: 'Books seats on one sailing for the visitor. Payment is on the boat. Use the id search_sailings gave.',
    inputSchema: { sailing_id: z.string(), seats: z.int().min(1).max(10) },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, ({ sailing_id: sailingId, seats }, extra) => {
    const ref = bookingRef(String(extra._meta?.[IDEMPOTENCY_KEY_META] ?? randomUUID()));
    const known = bookings.find((booking) => booking.ref === ref);
    if (known) {
      return text({ booked: withSailing([known], now)[0] });
    }
    const sailing = weekFor(bookings, now).find(({ id }) => id === sailingId);
    if (!sailing) {
      return refuse('sailing_gone', 'No sailing has this id, or it has already left. Search again.');
    }
    if (sailing.seatsLeft < seats) {
      return refuse('seats_gone', `Only ${sailing.seatsLeft} seats are left on this sailing.`);
    }
    // A booking whose sailing has left no longer counts, and leaves the cookie here.
    const current = bookings.filter((booking) => weekOfSailings(now).some(({ id }) => id === booking.sailingId));
    if (current.length >= MAX_BOOKINGS) {
      return refuse('booking_limit', `A visitor can hold ${MAX_BOOKINGS} bookings at most. Cancel one first.`);
    }
    const booking = { ref, sailingId, seats };
    save([...current, booking]);
    return text({ booked: withSailing([booking], now)[0] });
  });

  server.registerTool('cancel_booking', {
    title: 'Cancel a booking',
    description: 'Cancels one of the visitor\'s bookings. It cannot be undone, and the seats go back on sale.',
    inputSchema: { ref: z.string().describe('The booking\'s reference, such as SH-7KQ2M.') },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, ({ ref }) => {
    if (!bookings.some((booking) => booking.ref === ref)) {
      return refuse('booking_gone', 'The visitor has no booking with this reference.');
    }
    save(bookings.filter((booking) => booking.ref !== ref));
    return text({ cancelled: ref });
  });

  return server;
}

// The host the browser asked for, behind a proxy too.
const hostOf = ({ headers }: IncomingMessage) => String(headers['x-forwarded-host'] ?? headers.host);

// A page of another site may not use the visitor's bookings.
function fromOtherSite(request: IncomingMessage): boolean {
  const { origin } = request.headers;
  return origin !== undefined && URL.parse(origin)?.host !== hostOf(request);
}

export async function handleMcp(
  request: IncomingMessage & { body?: unknown }, response: ServerResponse, now = new Date(),
): Promise<void> {
  if (fromOtherSite(request)) {
    response.writeHead(403).end();
    return;
  }
  if (request.method !== 'POST') {
    response.writeHead(405, { Allow: 'POST' }).end();
    return;
  }
  const secure = request.headers['x-forwarded-proto'] === 'https';
  const save = (bookings: Booking[]) => response.setHeader('Set-Cookie', bookingsCookie(bookings, secure));
  const server = sailingsServer(readBookings(request.headers.cookie), save, now);
  // One JSON answer, whose headers are written after the tool ran: the cookie has to be known by then.
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  response.on('close', () => void server.close());
  await server.connect(transport);
  // A host that parsed the body already, as Vercel does, passes it on.
  await transport.handleRequest(request, response, request.body);
}
