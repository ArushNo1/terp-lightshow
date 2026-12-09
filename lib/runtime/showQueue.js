/**
 * The fan app's show queue: which published show comes next and what the phone should be doing.
 * Pure, so Node tests drive it with any clock. `shows` are schedule entries from
 * `GET /api/sessions/{id}/schedule` (`{ id, name, startUtc, endUtc, payloadUrl }`); `nowMs` is
 * corrected UTC (device clock plus the playback clock offset). See docs/DESIGN.md "Fan flow".
 */

/** Shows that have not ended, by start time. */
export function upcomingShows(shows, nowMs) {
  return shows
    .filter(show => Date.parse(show.endUtc) > nowMs)
    .sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc));
}

/** Keys (payloadUrl) of cached entries or players that the schedule no longer lists: unpublished or republished. */
export function staleKeys(keys, shows) {
  const live = new Set(shows.map(show => show.payloadUrl));
  return [...keys].filter(key => !live.has(key));
}

/** payloadUrls of upcoming shows that are neither stored nor already being fetched. */
export function missingPayloadUrls(shows, nowMs, stored, inFlight) {
  return upcomingShows(shows, nowMs).map(show => show.payloadUrl).filter(url => !stored[url] && !inFlight.has(url));
}

/**
 * Splits a schedule fetched with `?inline=1` into the schedule proper (shows without `payload`) and
 * the inlined payloads keyed by payloadUrl, ready to seed the payload store.
 */
export function splitInlinePayloads(schedule) {
  const payloads = {};
  const shows = schedule.shows.map(({ payload, ...show }) => {
    if (payload) payloads[show.payloadUrl] = payload;
    return show;
  });
  return { schedule: { ...schedule, shows }, payloads };
}

/**
 * `{ phase, show, msUntilStart, msUntilEnd }` for the next show, where phase is
 * `'waiting'` (before its start), `'playing'` (inside it) or `'idle'` (nothing scheduled).
 */
export function queueState(shows, nowMs) {
  const [show] = upcomingShows(shows, nowMs);
  if (!show) return { phase: 'idle', show: null, msUntilStart: null, msUntilEnd: null };
  const start = Date.parse(show.startUtc), end = Date.parse(show.endUtc);
  return { phase: nowMs < start ? 'waiting' : 'playing', show, msUntilStart: Math.max(0, start - nowMs), msUntilEnd: end - nowMs };
}

/** "1:05:09", "4:07" or "0:09" for a countdown. */
export function formatCountdown(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const hours = Math.floor(total / 3600), minutes = Math.floor(total / 60) % 60, seconds = total % 60;
  const pad = value => String(value).padStart(2, '0');
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}
