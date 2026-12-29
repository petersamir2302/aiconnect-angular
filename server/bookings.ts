// The visitor's own bookings, kept in a signed cookie. The demo then needs no account and no database, two visitors
// never see each other's bookings, and a server that restarts loses none. A real site keeps them in its database.

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export interface Booking {
  ref: string;
  sailingId: string;
  seats: number;
}

export const COOKIE = 'shiraa_bookings';
const MAX_AGE_SECONDS = 14 * 24 * 60 * 60;
// Without a secret a server signs with a random key of its own, which works for one server and not for many functions.
if (process.env['VERCEL'] && !process.env['BOOKING_SECRET']) {
  throw new Error('Set BOOKING_SECRET: each function would otherwise refuse the bookings another one signed');
}
const secret = process.env['BOOKING_SECRET'] || randomBytes(32).toString('hex');

const sign = (payload: string) => createHmac('sha256', secret).update(payload).digest('base64url');

function sameText(left: string, right: string): boolean {
  const [a, b] = [Buffer.from(left), Buffer.from(right)];
  return a.length === b.length && timingSafeEqual(a, b);
}

// A cookie that is missing, changed or signed with another key reads as no bookings.
export function readBookings(cookieHeader: string | undefined): Booking[] {
  const value = cookieHeader?.split(/;\s*/).find((pair) => pair.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [payload, signature] = value?.split('.') ?? [];
  if (!payload || !signature || !sameText(signature, sign(payload))) {
    return [];
  }
  return JSON.parse(Buffer.from(payload, 'base64url').toString()) as Booking[];
}

export function bookingsCookie(bookings: Booking[], secure: boolean): string {
  const payload = Buffer.from(JSON.stringify(bookings)).toString('base64url');
  return `${COOKIE}=${payload}.${sign(payload)}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE_SECONDS}`
    + (secure ? '; Secure' : '');
}

// The reference comes from the call's idempotency key. A browser may send one approved call twice, and both copies
// then make the same booking instead of two.
export function bookingRef(idempotencyKey: string): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = createHash('sha256').update(idempotencyKey).digest();
  return `SH-${Array.from(bytes.subarray(0, 5), (byte) => letters[byte % letters.length]).join('')}`;
}
