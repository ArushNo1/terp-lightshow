import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Eraser, FlipHorizontal2, Pause, Play, Plus, Trash2 } from "lucide-react";
import { bridgedCells, framesOps, isLit, setCell, sharedGrid } from "./frames-model.js";

const MAX_FRAMES = 200;
const rowLabel = (r) => String.fromCharCode(65 + r);

// Paint editor for a `frames` step: a stage showing the shared layout grid, a frame strip and
// a small playback. Frames stay `params.frames` row strings, so the plan and payload are unchanged.
export default function FramesEditor({ step, session, disabled, onChange }) {
  const grid = useMemo(() => sharedGrid(session), [session]);
  const { frames, frameMs } = step.params;
  const [selected, setSelected] = useState(0);
  const [onion, setOnion] = useState(true);
  const [playing, setPlaying] = useState(false);
  const index = Math.min(selected, frames.length - 1);
  const frame = frames[index];
  const bridged = useMemo(() => bridgedCells(step, session).frames, [step, session]);
  const bridgedHere = bridged.get(index);
  const stepRef = useRef(step);
  stepRef.current = step;
  const stroke = useRef(null); // { lit, frames, index } while a pointer is down
  const gridRef = useRef(null);
  const multi = Object.keys(session.sections).length > 1;
  const cell = Math.max(12, Math.min(56, Math.floor(520 / Math.max(1, grid.cols))));

  const commit = (nextFrames) => onChange({ ...stepRef.current, params: { ...stepRef.current.params, frames: nextFrames } });
  const apply = ({ frames: next, index: to }) => {
    commit(next);
    setSelected(to);
  };

  useEffect(() => {
    if (!playing || disabled) return undefined;
    const timer = setInterval(() => setSelected((i) => (Math.min(i, frames.length - 1) + 1) % frames.length), Math.max(30, frameMs));
    return () => clearInterval(timer);
  }, [playing, disabled, frames.length, frameMs]);

  const paintCell = (r, c) => {
    const s = stroke.current;
    if (!s || !grid.owner(r, c) || isLit(s.frames[s.index], r, c) === s.lit) return;
    const next = [...s.frames];
    next[s.index] = setCell(next[s.index], r, c, s.lit);
    s.frames = next;
    commit(next);
  };
  const cellAt = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest?.("[data-r]");
    return el && gridRef.current?.contains(el) ? [+el.dataset.r, +el.dataset.c] : null;
  };
  const endStroke = () => {
    stroke.current = null;
    window.removeEventListener("pointerup", endStroke);
    window.removeEventListener("pointercancel", endStroke);
  };
  const onPointerDown = (e) => {
    if (disabled || e.button > 0) return;
    const at = cellAt(e.clientX, e.clientY);
    if (!at) return;
    e.preventDefault();
    setPlaying(false);
    stroke.current = { lit: !isLit(frame, ...at), frames: stepRef.current.params.frames, index };
    window.addEventListener("pointerup", endStroke);
    window.addEventListener("pointercancel", endStroke);
    paintCell(...at);
  };
  const onPointerMove = (e) => {
    if (!stroke.current) return;
    const at = cellAt(e.clientX, e.clientY);
    if (at) paintCell(...at);
  };
  useEffect(() => endStroke, []);
  // Keep the selected thumbnail in view by scrolling the strip sideways only, never the page.
  const stripRef = useRef(null);
  useEffect(() => {
    const strip = stripRef.current;
    const thumb = strip?.children[index];
    if (!thumb) return;
    if (thumb.offsetLeft < strip.scrollLeft) strip.scrollLeft = thumb.offsetLeft;
    else if (thumb.offsetLeft + thumb.offsetWidth > strip.scrollLeft + strip.clientWidth)
      strip.scrollLeft = thumb.offsetLeft + thumb.offsetWidth - strip.clientWidth;
  }, [index]);

  const onKeyDown = (e) => {
    if (e.target.closest?.("input, select, textarea")) return;
    const delta = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!delta) return;
    e.preventDefault();
    setSelected(Math.max(0, Math.min(frames.length - 1, index + delta)));
  };
  const op = (name, ...args) => () => {
    setPlaying(false);
    apply(framesOps[name](frames, index, ...args));
  };

  const previous = index > 0 ? frames[index - 1] : null;
  const labelOf = (r, c) => {
    const o = grid.owner(r, c);
    return `Row ${rowLabel(o.row)} seat ${o.col + 1}${multi ? `, section ${o.section}` : ""}`;
  };

  return (
    <div className="frames-editor" onKeyDown={onKeyDown}>
      <div className="frames-stage">
        <div className="frames-front">
          <span />
          Front of room
          <span />
        </div>
        <div className="frames-scroll">
          <div
            ref={gridRef}
            className={`frames-grid ${disabled ? "locked" : ""}`}
            role="group"
            aria-label={`Frame ${index + 1} of ${frames.length}, ${grid.rows} rows and ${grid.cols} columns`}
            style={{
              "--cell": `max(12px, min(${cell}px, calc((100vw - 120px) / ${grid.cols})))`,
              gridTemplateColumns: `repeat(${grid.cols}, var(--cell))`,
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
          >
            {Array.from({ length: grid.rows * grid.cols }, (_, i) => {
              const r = Math.floor(i / grid.cols);
              const c = i % grid.cols;
              const o = grid.owner(r, c);
              if (!o) return <span key={i} className="frames-gap" aria-hidden="true" />;
              const lit = isLit(frame, r, c);
              const ghost = onion && !lit && previous && isLit(previous, r, c);
              const isBridged = bridgedHere?.has(`${r},${c}`);
              return (
                <button
                  key={i}
                  type="button"
                  data-r={r}
                  data-c={c}
                  disabled={disabled}
                  aria-pressed={lit}
                  aria-label={`${labelOf(r, c)}, ${lit ? "lit" : "dark"}${isBridged ? ", stays lit in the preview" : ""}`}
                  className={`frames-cell ${lit ? "lit" : ""} ${ghost ? "ghost" : ""} ${isBridged ? "bridged" : ""}`}
                  onClick={(e) => {
                    // Keyboard activation only; pointer strokes are handled on pointerdown.
                    if (e.detail !== 0 || disabled) return;
                    stroke.current = { lit: !lit, frames: stepRef.current.params.frames, index };
                    paintCell(r, c);
                    stroke.current = null;
                  }}
                >
                  {multi && o.row === 0 && o.col === 0 && <i className="frames-tag">{o.section}</i>}
                </button>
              );
            })}
          </div>
        </div>
        <div className="frames-stage-bar">
          <label className="frames-toggle">
            <input type="checkbox" checked={onion} onChange={(e) => setOnion(e.target.checked)} />
            Show previous frame
          </label>
          <button type="button" className="frames-tool" onClick={() => setPlaying((p) => !p)} disabled={disabled || frames.length < 2}>
            {playing ? <Pause size={14} /> : <Play size={14} />}
            {playing ? "Stop" : "Play"}
          </button>
          <button type="button" className="frames-tool" onClick={op("clear", grid)}>
            <Eraser size={14} />
            Clear
          </button>
          <button type="button" className="frames-tool" onClick={op("invert", grid)}>
            <FlipHorizontal2 size={14} />
            Invert
          </button>
        </div>
        {bridgedHere?.size > 0 && (
          <p className="frames-note">Highlighted seats would blink faster than 3 times a second, so they stay lit instead.</p>
        )}
      </div>

      <div className="frames-strip-bar">
        <span className="frames-count">
          Frame {index + 1} of {frames.length}
        </span>
        <div className="button-row">
          <button type="button" className="icon-button" aria-label="Move frame left" disabled={index === 0} onClick={op("move", -1)}>
            <ChevronLeft size={16} />
          </button>
          <button type="button" className="icon-button" aria-label="Move frame right" disabled={index === frames.length - 1} onClick={op("move", 1)}>
            <ChevronRight size={16} />
          </button>
          <button type="button" className="icon-button" aria-label="Add blank frame after this one" disabled={frames.length >= MAX_FRAMES} onClick={op("add", grid)}>
            <Plus size={16} />
          </button>
          <button type="button" className="icon-button" aria-label="Duplicate frame" disabled={frames.length >= MAX_FRAMES} onClick={op("duplicate")}>
            <Copy size={16} />
          </button>
          <button type="button" className="icon-button" aria-label="Delete frame" disabled={frames.length <= 1} onClick={op("remove")}>
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <div className="frames-strip" role="listbox" aria-label="Frames" ref={stripRef}>
        {frames.map((f, i) => (
          <button
            key={i}
            type="button"
            role="option"
            aria-selected={i === index}
            aria-label={`Frame ${i + 1}${bridged.has(i) ? ", has seats that stay lit in the preview" : ""}`}
            className={`frames-thumb ${i === index ? "current" : ""}`}
            onClick={() => {
              setPlaying(false);
              setSelected(i);
            }}
          >
            <span className="frames-mini" style={{ gridTemplateColumns: `repeat(${grid.cols}, 1fr)`, aspectRatio: `${grid.cols} / ${grid.rows}` }}>
              {Array.from({ length: grid.rows * grid.cols }, (_, k) => {
                const r = Math.floor(k / grid.cols);
                const c = k % grid.cols;
                return <i key={k} className={!grid.owner(r, c) ? "gap" : isLit(f, r, c) ? "lit" : ""} />;
              })}
            </span>
            <span className="frames-thumb-n">{i + 1}</span>
            {bridged.has(i) && <span className="frames-thumb-mark" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}
