import { seatcode } from './payloadV2.js';

/**
 * The one place the phone, simulator and playback read a seat's events out of a payload.
 * `seat` is a seatcode string or `{ section, row, col }`. Returns the seat's ordered
 * `{ time, action }` events, or `[]` for a seat the payload does not mention (it stays OFF).
 * Throws only when `payload` is not a v2 show payload.
 */
export function getTimeline(payload, seat) {
  if (payload?.version !== 2 || !payload.seats || typeof payload.seats !== 'object') throw new Error('Payload must be version 2.');
  const code = typeof seat === 'string' ? seat : seatcode(seat?.section, seat?.row, seat?.col);
  return Object.hasOwn(payload.seats, code) ? payload.seats[code] : [];
}
