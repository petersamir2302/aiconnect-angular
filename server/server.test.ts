// The MCP server over HTTP, as a browser with a cookie jar uses it.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer, get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { IDEMPOTENCY_KEY_META } from '@tensorpass/aiconnect/approval-token';
import { LOCAL_CONNECT_SOURCES } from '@tensorpass/aiconnect/local-connection';
import { handleMcp } from './mcp.js';
import { weekOfSailings } from './schedule.js';
import type { Sailing } from './schedule.js';
import { site } from './site.js';

const NOW = new Date('2026-12-29T07:00:00Z');
const server = createServer((request, response) => void handleMcp(request, response, NOW));
let address = '';

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, resolve));
  address = `http://localhost:${(server.address() as AddressInfo).port}/api/mcp`;
});
after(() => server.close());

function visitor(headers: Record<string, string> = {}) {
  let cookie = '';
  const post = (body: unknown, sent = cookie) => fetch(address, {
    method: 'POST',
    headers: {
      'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers,
      ...(sent && { cookie: sent }),
    },
    body: JSON.stringify(body),
  });
  return {
    post,
    tamper: (change: (cookie: string) => string) => {
      cookie = change(cookie);
    },
    // Several calls in one request, as the protocol allows.
    async send(calls: unknown[]) {
      cookie = (await post(calls)).headers.get('set-cookie')?.split(';')[0] ?? cookie;
    },
    async call(name: string, args: Record<string, unknown> = {}, key?: string) {
      const params = { name, arguments: args, ...(key && { _meta: { [IDEMPOTENCY_KEY_META]: key } }) };
      const response = await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params });
      cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      const { result } = await response.json() as { result: { isError?: boolean; content: { text: string }[] } };
      return { failed: result.isError === true, text: result.content[0].text };
    },
  };
}

const read = <T>({ text }: { text: string }) => JSON.parse(text) as T;
const free = weekOfSailings(NOW).find(({ seatsLeft }) => seatsLeft >= 4)!;

test('the week starts now in Aswan, and is the same on every server', () => {
  const week = weekOfSailings(NOW);
  assert.deepEqual(week, weekOfSailings(NOW));
  // 09:00 in Aswan: the 06:15 and the 09:00 have left.
  assert.ok(week.filter(({ date }) => date === '2026-12-29').every(({ departs }) => departs > '09:00'));
  assert.equal(new Set(week.map(({ date }) => date)).size, 7);
  assert.ok(week.every(({ seatsLeft, capacity }) => seatsLeft >= 0 && seatsLeft <= capacity));
});

test('a search keeps only what every filter allows', async () => {
  const filters = { part_of_day: 'sunset', seats: 2, max_price_egp: 600 };
  const { today, sailings } = read<{ today: string; sailings: Sailing[] }>(await visitor().call('search_sailings', filters));
  assert.equal(today, '2026-12-29');
  assert.ok(sailings.length > 0);
  assert.ok(sailings.every((one) => one.partOfDay === 'sunset' && one.seatsLeft >= 2 && one.priceEgp <= 600));
});

test('a booking takes its seats for the visitor who made it, and a cancellation gives them back', async () => {
  const guest = visitor();
  const { booked } = read<{ booked: { ref: string; totalEgp: number } }>(
    await guest.call('book_sailing', { sailing_id: free.id, seats: 2 }));
  assert.equal(booked.totalEgp, free.priceEgp * 2);
  const seatsLeft = async (who: typeof guest) => read<{ sailings: Sailing[] }>(await who.call('search_sailings'))
    .sailings.find(({ id }) => id === free.id)!.seatsLeft;
  assert.equal(await seatsLeft(guest), free.seatsLeft - 2);
  assert.deepEqual(read(await visitor().call('list_bookings')), { bookings: [] });
  await guest.call('cancel_booking', { ref: booked.ref });
  assert.equal(await seatsLeft(guest), free.seatsLeft);
});

test('a visitor holds eight bookings at most', async () => {
  const guest = visitor();
  const roomy = weekOfSailings(NOW).filter(({ seatsLeft }) => seatsLeft > 0).slice(0, 9);
  for (const { id } of roomy.slice(0, 8)) {
    assert.ok(!(await guest.call('book_sailing', { sailing_id: id, seats: 1 })).failed);
  }
  const ninth = await guest.call('book_sailing', { sailing_id: roomy[8].id, seats: 1 });
  assert.ok(ninth.failed);
  assert.equal(read<{ code: string }>(ninth).code, 'booking_limit');
});

test('two copies of one call make one booking', async () => {
  const guest = visitor();
  const args = { sailing_id: free.id, seats: 1 };
  const first = await guest.call('book_sailing', args, 'same-key');
  assert.deepEqual(await guest.call('book_sailing', args, 'same-key'), first);
  assert.equal(read<{ bookings: unknown[] }>(await guest.call('list_bookings')).bookings.length, 1);
  await guest.call('book_sailing', args, 'another-key');
  assert.equal(read<{ bookings: unknown[] }>(await guest.call('list_bookings')).bookings.length, 2);
});

test('two calls in one request both keep what they did', async () => {
  const guest = visitor();
  const call = (id: number, name: string, args: object) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
  const args = { sailing_id: free.id, seats: 1 };
  await guest.send([call(1, 'book_sailing', args), call(2, 'book_sailing', args)]);
  const { bookings } = read<{ bookings: { ref: string }[] }>(await guest.call('list_bookings'));
  assert.equal(bookings.length, 2);
  await guest.send(bookings.map(({ ref }, id) => call(id, 'cancel_booking', { ref })));
  assert.deepEqual(read(await guest.call('list_bookings')), { bookings: [] });
});

test('an address that is no address gets an answer, and the server goes on', async (context) => {
  const pages = createServer(site);
  context.after(() => pages.close());
  await new Promise<void>((resolve) => pages.listen(0, resolve));
  const { port } = pages.address() as AddressInfo;
  const status = (path: string) => new Promise((resolve, reject) => {
    get({ port, path }, (response) => resolve(response.resume().statusCode)).on('error', reject);
  });
  assert.equal(await status('//'), 400);
  assert.equal(await status('/%'), 404);
  assert.equal(await status('/../package.json'), 404);
});

test('it refuses more seats than are left, an unknown sailing and an unknown booking', async () => {
  const guest = visitor();
  const codeOf = async (name: string, args: Record<string, unknown>) => {
    const refused = await guest.call(name, args);
    assert.ok(refused.failed);
    return read<{ code: string }>(refused).code;
  };
  await guest.call('book_sailing', { sailing_id: free.id, seats: 1 });
  assert.equal(await codeOf('book_sailing', { sailing_id: free.id, seats: free.seatsLeft }), 'seats_gone');
  assert.equal(await codeOf('book_sailing', { sailing_id: '2020-01-01-dawn', seats: 1 }), 'sailing_gone');
  assert.equal(await codeOf('cancel_booking', { ref: 'SH-AAAAA' }), 'booking_gone');
  assert.ok((await guest.call('book_sailing', { sailing_id: free.id, seats: 0 })).failed);
});

test('a cookie somebody changed reads as no bookings', async () => {
  const guest = visitor();
  await guest.call('book_sailing', { sailing_id: free.id, seats: 1 });
  const forged = Buffer.from(JSON.stringify([{ ref: 'SH-FREE1', sailingId: free.id, seats: 4 }])).toString('base64url');
  guest.tamper((cookie) => cookie.replace(/=[^.]+/, `=${forged}`));
  assert.deepEqual(read(await guest.call('list_bookings')), { bookings: [] });
});

test('the security policy lets the page reach each of the ports the TensorPass app may listen on', () => {
  const config = readFileSync(new URL('../vercel.json', import.meta.url), 'utf8');
  assert.deepEqual(config.match(/ws:[^ ;]+/g), LOCAL_CONNECT_SOURCES);
});

test('it answers no other site and no other method', async () => {
  const body = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
  assert.equal((await visitor({ origin: 'https://elsewhere.example' }).post(body)).status, 403);
  assert.equal((await visitor({ origin: new URL(address).origin }).post(body)).status, 200);
  assert.equal((await fetch(address)).status, 405);
});
