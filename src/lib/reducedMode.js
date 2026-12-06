/**
 * Reduced-flashing mode (#66, engine slice): map a toggle timeline to slow brightness keyframes.
 *
 * Input is the payload's alternating ON/OFF timeline (ms offsets from show start, same shape
 * `createPlayback` accepts) plus the show duration. Output is `[{ tMs, level }]`, level 0..1,
 * meant to be linearly interpolated between keyframes.
 *
 * Window rule: the show is cut into fixed windows of `windowMs = max(minFadeMs, ceil(1000 /
 * maxChangesPerSec))`, counted from show start. A window is lit when the pattern is ON for more
 * than half of it. Window i's level is placed at `i * windowMs`, so every rise or fall is a linear
 * ramp lasting at least one whole window, and runs of lit windows hold steady at level 1.
 *
 * Limit: consecutive keyframes are at least `windowMs` (>= 1000 ms) apart, so there is at most one
 * brightness change per second, below the 3 changes/sec safety cap. Options may only make this
 * stricter: `minFadeMs` below 1000 or `maxChangesPerSec` above 3 throws.
 *
 * The output starts at level 0 at t = 0, ends at level 0, keeps every keyframe at a multiple of
 * `windowMs` strictly before `durationMs` (no drift from the show clock), and is deterministic.
 */
export const MIN_FADE_MS = 1000;
export const MAX_CHANGES_PER_SEC = 3;

export function reduceTimeline(timeline, { durationMs, minFadeMs = MIN_FADE_MS,
  maxChangesPerSec = MAX_CHANGES_PER_SEC } = {}) {
  if (!Number.isInteger(durationMs) || durationMs <= 0) throw new Error('durationMs must be a positive integer.');
  if (!(minFadeMs >= MIN_FADE_MS) || !Number.isFinite(minFadeMs))
    throw new Error(`minFadeMs must be at least ${MIN_FADE_MS}.`);
  if (!(maxChangesPerSec > 0 && maxChangesPerSec <= MAX_CHANGES_PER_SEC))
    throw new Error(`maxChangesPerSec must be in (0, ${MAX_CHANGES_PER_SEC}].`);
  const times = [...timeline];
  if (times.length % 2 || times.some((t, i) => !Number.isInteger(t) || t < 0 || t >= durationMs ||
      (i > 0 && t <= times[i - 1])))
    throw new Error('Timeline must increase, end OFF, and fit the show duration.');

  const windowMs = Math.max(Math.ceil(minFadeMs), Math.ceil(1000 / maxChangesPerSec));
  const last = Math.floor((durationMs - 1) / windowMs); // last keyframe index, last * windowMs < durationMs
  if (last < 1) return [{ tMs: 0, level: 0 }];

  // ON time per window, from the ON intervals [times[2j], times[2j + 1]).
  const onMs = new Array(last + 1).fill(0);
  for (let j = 0; j < times.length; j += 2) {
    for (let w = Math.floor(times[j] / windowMs); w <= last && w * windowMs < times[j + 1]; w++) {
      const from = Math.max(times[j], w * windowMs), to = Math.min(times[j + 1], (w + 1) * windowMs);
      onMs[w] += to - from;
    }
  }
  const levels = onMs.map((on, w) => {
    const size = Math.min((w + 1) * windowMs, durationMs) - w * windowMs;
    return on * 2 > size ? 1 : 0;
  });
  levels[0] = 0; // start dark: the first lit window is reached by a full fade-in
  levels[last] = 0; // end dark inside the show

  // Keep both ends plus every point where the level changes on either side.
  const keyframes = [];
  for (let w = 0; w <= last; w++) {
    if (w === 0 || w === last || levels[w] !== levels[w - 1] || levels[w] !== levels[w + 1])
      keyframes.push({ tMs: w * windowMs, level: levels[w] });
  }
  return keyframes;
}
