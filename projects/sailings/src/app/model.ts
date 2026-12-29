// What the MCP server's tools return.

import type { Bilingual } from './language';

export interface Sailing {
  id: string;
  date: string;
  departs: string;
  minutes: number;
  partOfDay: 'sunrise' | 'morning' | 'afternoon' | 'sunset';
  route: Bilingual;
  about: Bilingual;
  boat: Bilingual;
  capacity: number;
  seatsLeft: number;
  priceEgp: number;
}

// Why the server refused a booking or a cancellation.
export type RefusalCode = 'sailing_gone' | 'seats_gone' | 'booking_limit' | 'booking_gone';

export interface Booking {
  ref: string;
  seats: number;
  totalEgp: number;
  sailing: Sailing;
}
