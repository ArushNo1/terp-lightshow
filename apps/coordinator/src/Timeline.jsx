import { useMemo, useRef, useState } from "react";
import { snapOffset } from "./editor-model.js";
import { patternName, timelineTicks } from "./model.js";

// One hue per pattern, so a glance at the track tells the steps apart.
const hues = { rowByRow: 212, colByCol: 172, ripple: 268, snake: 32, strobe: 350, morse: 142, frames: 12 };
const MIN_AXIS_MS = 5000;

/**
 * The show as a track: one lane per step, each block spanning its start to its end. Drag a block
 * (or use Left/Right) to move it, click it to select the step, drag the ruler to scrub the preview.
 * `spans[i]` is step i's length in ms. Times stay integer ms; `onMove(index, offsetMs)` fires on drop.
 */
export default function Timeline({ steps, spans, totalMs, elapsed, selected, readOnly, onSelect, onMove, onScrub }) {
  const trackRef = useRef(null);
  const [drag, setDrag] = useState(null); // { index, offsetMs, startX, startOffset, moved }
  const offsetOf = (i) => (drag?.index === i ? drag.offsetMs : steps[i].offsetMs);
  const axisMs = Math.max(MIN_AXIS_MS, totalMs, ...steps.map((s, i) => offsetOf(i) + spans[i]));
  const ticks = useMemo(() => timelineTicks(axisMs), [axisMs]);
  const pct = (ms) => `${(ms / axisMs) * 100}%`;
  const msPerPx = () => axisMs / (trackRef.current?.getBoundingClientRect().width || 1);

  function startDrag(event, index) {
    onSelect(index, false);
    if (event.button > 0) return;
    if (readOnly) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ index, offsetMs: steps[index].offsetMs, startX: event.clientX, startOffset: steps[index].offsetMs, moved: false });
  }
  function moveDrag(event) {
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const moved = drag.moved || Math.abs(dx) > 3;
    setDrag({ ...drag, moved, offsetMs: moved ? snapOffset(drag.startOffset + dx * msPerPx(), event.altKey) : drag.startOffset });
  }
  function endDrag() {
    if (drag?.moved) {
      if (drag.offsetMs !== steps[drag.index].offsetMs) onMove(drag.index, drag.offsetMs);
    } else if (drag) onSelect(drag.index, true); // a plain click reveals the step's editor
    setDrag(null);
  }
  function key(event, index) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(index, true);
    }
    const dir = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!dir || readOnly) return;
    event.preventDefault();
    onMove(index, Math.max(0, steps[index].offsetMs + dir * (event.shiftKey ? 1000 : 100)));
  }

  const scrubTo = (event) => {
    const rect = trackRef.current.getBoundingClientRect();
    onScrub(Math.round(Math.min(totalMs, Math.max(0, ((event.clientX - rect.left) / rect.width) * axisMs))));
  };
  const scrubbing = useRef(false);

  return (
    <section className="panel timeline" aria-label="Show timeline">
      <div className="timeline-head">
        <h2>Timeline</h2>
        <p>{readOnly ? "Click the ruler to scrub the preview." : "Drag a step to change when it starts. Hold Alt for 10 ms steps."}</p>
      </div>
      <div className="timeline-scroll">
        <div className="timeline-inner" ref={trackRef}>
          <div
            className="timeline-ruler"
            role="slider"
            aria-label="Preview position"
            aria-valuemin={0}
            aria-valuemax={totalMs}
            aria-valuenow={Math.round(elapsed)}
            tabIndex={0}
            onPointerDown={(e) => {
              scrubbing.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              scrubTo(e);
            }}
            onPointerMove={(e) => scrubbing.current && scrubTo(e)}
            onPointerUp={() => (scrubbing.current = false)}
            onPointerCancel={() => (scrubbing.current = false)}
            onKeyDown={(e) => {
              const dir = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
              if (!dir) return;
              e.preventDefault();
              onScrub(Math.min(totalMs, Math.max(0, elapsed + dir * (e.shiftKey ? 1000 : 100))));
            }}
          >
            {ticks.map((t) => (
              <span key={t.ms} className="timeline-tick" style={{ left: pct(t.ms) }}>
                {t.label}
              </span>
            ))}
          </div>
          <div className="timeline-lanes">
            {ticks.map((t) => (
              <i key={t.ms} className="timeline-grid" style={{ left: pct(t.ms) }} />
            ))}
            {steps.map((step, i) => {
              const label = `${i + 1}. ${patternName(step.pattern)}`;
              const offset = offsetOf(i);
              return (
                <div className="timeline-lane" key={i}>
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`${label}, starts at ${(offset / 1000).toFixed(2)} seconds, lasts ${(spans[i] / 1000).toFixed(1)} seconds`}
                    className={`timeline-block ${selected === i ? "selected" : ""} ${drag?.index === i && drag.moved ? "dragging" : ""} ${readOnly ? "readonly" : ""}`}
                    style={{ left: pct(offset), width: pct(Math.max(spans[i], 0)), "--hue": hues[step.pattern] ?? 210 }}
                    onPointerDown={(e) => startDrag(e, i)}
                    onPointerMove={moveDrag}
                    onPointerUp={readOnly ? () => onSelect(i, true) : endDrag}
                    onPointerCancel={() => setDrag(null)}
                    onKeyDown={(e) => key(e, i)}
                  >
                    <strong>{i + 1}</strong>
                    <span>{patternName(step.pattern)}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="timeline-playhead" aria-hidden="true" style={{ left: pct(Math.min(elapsed, axisMs)) }} />
        </div>
      </div>
    </section>
  );
}
