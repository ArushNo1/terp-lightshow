/**
 * Estimate how far the local clock is from the server clock, in milliseconds.
 *
 * Optional check: playback works without it. It is meant to be called once at
 * load to spot phones whose clock is badly off, not on the show-time path.
 *
 * Sends one uncached HEAD request, reads the HTTP `Date` response header and
 * compares it to the midpoint of the request's round trip on `Date.now()`.
 * Precision is about 1 s: the `Date` header only has 1 s resolution, so the
 * server time is taken as the middle of that second (+500 ms), plus up to half
 * the round-trip time of error.
 *
 * Positive result: the server clock is ahead of the local clock, so
 * `Date.now() + offset` approximates server time.
 *
 * Never throws. Returns 0 if the request fails or throws, or if the `Date`
 * header is missing or unparseable.
 *
 * @param {string} [url] Any small static file on the same host.
 * @param {{ fetchImpl?: typeof fetch, now?: () => number }} [deps] Test seams.
 * @returns {Promise<number>}
 */
export async function getClockOffsetMs(
  url = 'shows/payloads/hosting-check.json',
  { fetchImpl = globalThis.fetch, now = Date.now } = {},
) {
  try {
    const sentAt = now();
    const res = await fetchImpl(url, { method: 'HEAD', cache: 'no-store' });
    const receivedAt = now();
    if (res?.ok === false) return 0;
    const serverMs = Date.parse(res?.headers?.get?.('date') ?? '');
    if (!Number.isFinite(serverMs) || !Number.isFinite(sentAt) || !Number.isFinite(receivedAt)) {
      return 0;
    }
    return Math.round(serverMs + 500 - (sentAt + receivedAt) / 2);
  } catch {
    return 0;
  }
}
