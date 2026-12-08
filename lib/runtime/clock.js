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

/**
 * NTP-style clock sync against a millisecond time endpoint (`GET /api/time` -> `{ serverMs }`).
 *
 * Takes `samples` sequential uncached requests. Each is timed on the monotonic clock (`mono`) and stamped
 * with the wall clock at send (`w0`); assuming the server stamped the middle of the round trip,
 * offset = serverMs - (w0 + rtt / 2). The first sample is discarded (connection set-up, cold start) and the
 * sample with the smallest round trip wins, since its error bound (rtt / 2) is smallest. Failed or
 * malformed samples are skipped. Positive offset: the server is ahead of the device.
 *
 * Never throws. Returns `{ offsetMs, rttMs, method: 'time-endpoint' }`, or null when no sample after the
 * first is valid.
 *
 * @param {{ url?: string, samples?: number, fetchImpl?: typeof fetch, wall?: () => number, mono?: () => number }} [options]
 * @returns {Promise<{ offsetMs: number, rttMs: number, method: 'time-endpoint' } | null>}
 */
export async function syncClock({ url = '/api/time', samples = 8, fetchImpl = globalThis.fetch,
  wall = Date.now, mono = () => performance.now() } = {}) {
  let best = null;
  for (let i = 0; i < samples; i++) {
    try {
      const t0 = mono(), w0 = wall();
      const res = await fetchImpl(url, { cache: 'no-store' });
      const body = res?.ok === false ? null : await res.json();
      const rtt = mono() - t0;
      if (i === 0 || !Number.isFinite(body?.serverMs) || !Number.isFinite(rtt) || !Number.isFinite(w0) || rtt < 0) continue;
      if (!best || rtt < best.rttMs) best = { offsetMs: Math.round(body.serverMs - (w0 + rtt / 2)), rttMs: rtt, method: 'time-endpoint' };
    } catch (error) {
      if (error?.name === 'AbortError') break;
    }
  }
  return best && { ...best, rttMs: Math.round(best.rttMs) };
}
