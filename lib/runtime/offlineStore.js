/**
 * The fan app's persistent store (docs/DESIGN.md "Fan flow"): downloaded payloads in the Cache API and the
 * last schedule in localStorage, so a reload during an API outage still has the show. Pure and DOM-free:
 * `cacheStorage` (`globalThis.caches`) and `storage` (`localStorage`) are injected and may be undefined.
 * Every method degrades to "no persistence" when a backend is missing or throws (private mode, quota).
 */
import { splitInlinePayloads, upcomingShows } from './showQueue.js';

export const PAYLOAD_CACHE = 'terp-payloads';
export const scheduleKey = sessionId => `terp-schedule-${sessionId}`;

// Cache keys must be absolute URLs; a relative payloadUrl is resolved against a fixed origin when there is no `location`.
const cacheKey = url => new URL(url, globalThis.location?.href ?? 'http://localhost/').href;

export function createOfflineStore({ cacheStorage, storage, sessionId, now = Date.now }) {
  const openCache = async () => {
    try {
      return cacheStorage ? await cacheStorage.open(PAYLOAD_CACHE) : null;
    } catch {
      return null;
    }
  };

  async function getPayload(url) {
    try {
      const cache = await openCache();
      const hit = cache && (await cache.match(cacheKey(url)));
      return hit ? await hit.json() : null;
    } catch {
      return null;
    }
  }

  async function putPayload(url, payload) {
    try {
      const cache = await openCache();
      if (!cache) return false;
      await cache.put(cacheKey(url), new Response(JSON.stringify(payload), { headers: { 'Content-Type': 'application/json' } }));
      return true;
    } catch {
      return false;
    }
  }

  /** Deletes stored payloads of shows that ended or left the (fresh) schedule. Returns the deleted URLs. */
  async function prune(shows, nowMs) {
    const deleted = [];
    try {
      const cache = await openCache();
      if (!cache) return deleted;
      const keep = new Set(upcomingShows(shows, nowMs).map(show => cacheKey(show.payloadUrl)));
      for (const request of await cache.keys()) {
        if (keep.has(request.url)) continue;
        if (await cache.delete(request)) deleted.push(request.url);
      }
    } catch {
      /* Pruning is best effort. */
    }
    return deleted;
  }

  function saveSchedule(schedule) {
    try {
      if (!storage) return false;
      storage.setItem(scheduleKey(sessionId), JSON.stringify({ savedAt: now(), schedule }));
      return true;
    } catch {
      return false;
    }
  }

  function loadSavedSchedule() {
    try {
      const saved = JSON.parse(storage?.getItem(scheduleKey(sessionId)));
      return saved?.schedule && Array.isArray(saved.schedule.shows) ? { savedAt: saved.savedAt, schedule: saved.schedule } : null;
    } catch {
      return null;
    }
  }

  /**
   * `fetchSchedule()` resolves the schedule (with inline payloads when the server sends them). On success: saves
   * the schedule without payloads, stores the inlined payloads, and returns `{ schedule, payloads, offline: false }`.
   * On failure: the saved schedule as `{ schedule, payloads: {}, offline: true, savedAt }`, or the fetch error when none.
   */
  async function initialLoad(fetchSchedule) {
    let fetched;
    try {
      fetched = await fetchSchedule();
    } catch (error) {
      const saved = loadSavedSchedule();
      if (!saved) throw error;
      return { schedule: saved.schedule, payloads: {}, offline: true, savedAt: saved.savedAt };
    }
    const { schedule, payloads } = splitInlinePayloads(fetched);
    saveSchedule(schedule);
    // Not awaited: the join path should not wait on disk writes.
    for (const [url, payload] of Object.entries(payloads)) void putPayload(url, payload);
    return { schedule, payloads, offline: false };
  }

  return { getPayload, putPayload, prune, saveSchedule, loadSavedSchedule, initialLoad };
}
