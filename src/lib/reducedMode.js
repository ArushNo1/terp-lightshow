/**
 * Reduced-flashing mode (#66, engine slice): keep strobes as strobes, but never faster than the cap.
 *
 * Input and output are the payload's alternating ON/OFF toggle list (integer ms from show start,
 * the same shape `createPlayback` accepts and `scripts/validate-payload.mjs` checks). Flashing is
 * preserved and downsampled to the cap; it is never flattened to steady dark or steady lit.
 *
 * Rule: `minGapMs = ceil(1000 / maxFlashesPerSec)` (334 ms at 3/sec) is the minimum spacing between
 * ON times. Consecutive pulses whose ONs are less than `minGapMs` apart form a burst. A pulse that is
 * not in a burst passes through unchanged, so a slow input is returned exactly as given. A burst
 * becomes a square wave starting at its first ON: one pulse every `minGapMs`, each
 * `floor(minGapMs / 2)` ms ON, ending no later than the burst's final OFF (a burst shorter than one
 * pulse yields a single pulse clipped to that OFF). The wave is also clipped so its last ON is at
 * least `minGapMs` before the next group's first ON; passed-through pulses are never moved.
 *
 * Output is strictly increasing, even length (ends OFF), inside `[0, durationMs)`, has ON times at
 * least `minGapMs` apart (so any 1 s window holds at most 3 ONs), and is deterministic. Options are
 * one-way: `maxFlashesPerSec` above 3, at or below 0, or non-finite throws. The input is not mutated.
 */
export const MAX_FLASHES_PER_SEC = 3;

export function reduceTimeline(timeline, { durationMs, maxFlashesPerSec = MAX_FLASHES_PER_SEC } = {}) {
  if (!Number.isInteger(durationMs) || durationMs <= 0) throw new Error('durationMs must be a positive integer.');
  if (!Number.isFinite(maxFlashesPerSec) || maxFlashesPerSec <= 0 || maxFlashesPerSec > MAX_FLASHES_PER_SEC)
    throw new Error(`maxFlashesPerSec must be finite and in (0, ${MAX_FLASHES_PER_SEC}].`);
  const times = [...timeline];
  if (times.length % 2 || times.some((t, i) => !Number.isInteger(t) || t < 0 || t >= durationMs ||
      (i > 0 && t <= times[i - 1])))
    throw new Error('Timeline must increase, end OFF, and fit the show duration.');

  const minGapMs = Math.ceil(1000 / maxFlashesPerSec);
  const onMs = Math.floor(minGapMs / 2);

  // Group pulses [on, off] into runs whose consecutive ONs are under minGapMs apart.
  const groups = [];
  for (let j = 0; j < times.length; j += 2) {
    const pulse = [times[j], times[j + 1]];
    const group = groups.at(-1);
    if (group && pulse[0] - group.at(-1)[0] < minGapMs) group.push(pulse);
    else groups.push([pulse]);
  }

  const out = [];
  for (const [g, group] of groups.entries()) {
    if (group.length === 1) { out.push(...group[0]); continue; } // slow pulse: unchanged
    const start = group[0][0], end = group.at(-1)[1];
    // Last ON allowed so the next group's first ON stays minGapMs away; >= start by the grouping.
    const lastOn = g + 1 < groups.length ? groups[g + 1][0][0] - minGapMs : Infinity;
    out.push(start, Math.min(start + onMs, end)); // a burst always yields at least one pulse
    for (let on = start + minGapMs; on <= lastOn && on + onMs <= end; on += minGapMs) out.push(on, on + onMs);
  }
  return out;
}
