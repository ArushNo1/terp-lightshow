import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Copy,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  Move,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat,
  Trash2,
  Type,
  Undo2,
  X,
} from "lucide-react";
import { bridgedCells, framesOps, isLit, setCell, sharedGrid } from "./frames-model.js";
import {
  FONT_HELP,
  MAX_FRAMES,
  applyTo,
  canRedo,
  canUndo,
  createHistory,
  defaultSteps,
  flipH,
  flipV,
  motionFrames,
  push,
  redo,
  sameFrames,
  shift,
  textFrames,
  undo,
} from "./frames-tools.js";

const MAX_TEXT = 40;
const DIRECTIONS = [
  ["up", ArrowUp],
  ["left", ArrowLeft],
  ["down", ArrowDown],
  ["right", ArrowRight],
];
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
  const editorRef = useRef(null);
  // Undo history over the frames of this editor instance. Kept in a ref so a paint stroke can
  // change the step on every cell without touching it; `bump` re-renders the undo/redo buttons.
  const history = useRef(null);
  history.current ??= createHistory(frames);
  const [, bump] = useState(0);
  const [scope, setScope] = useState("one"); // "one" | "all": what shift, flip, invert and clear touch
  const [wrap, setWrap] = useState(false);
  const [panel, setPanel] = useState(null); // null | "text" | "move"
  const [text, setText] = useState("");
  const [textMode, setTextMode] = useState("scroll");
  const [direction, setDirection] = useState("right");
  const [stepsInput, setStepsInput] = useState(null); // null = the direction's default
  const gridRef = useRef(null);
  const multi = Object.keys(session.sections).length > 1;
  const cell = Math.max(12, Math.min(56, Math.floor(520 / Math.max(1, grid.cols))));

  const commit = (nextFrames) => onChange({ ...stepRef.current, params: { ...stepRef.current.params, frames: nextFrames } });
  const record = (nextFrames) => {
    history.current = push(history.current, nextFrames);
    bump((n) => n + 1);
  };
  // One history entry per action: the new frames are committed and recorded together.
  const apply = ({ frames: next, index: to }) => {
    record(next);
    commit(next);
    setSelected(to);
  };
  // Frames changed from outside (pattern switch, preset applied): history starts over from them.
  useEffect(() => {
    if (stroke.current || sameFrames(history.current.present, frames)) return;
    history.current = createHistory(frames);
    bump((n) => n + 1);
  }, [frames]);
  const stepHistory = (fn) => {
    const next = fn(history.current);
    if (next === history.current) return;
    history.current = next;
    setPlaying(false);
    commit(next.present);
    bump((n) => n + 1);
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
  // A whole stroke is one history entry, recorded when the pointer lifts with the frames it ended on.
  const strokeUp = useRef(null);
  strokeUp.current ??= () => {
    window.removeEventListener("pointerup", strokeUp.current);
    window.removeEventListener("pointercancel", strokeUp.current);
    const s = stroke.current;
    stroke.current = null;
    if (s) record(s.frames);
  };
  const endStroke = () => strokeUp.current();
  const onPointerDown = (e) => {
    if (disabled || e.button > 0) return;
    const at = cellAt(e.clientX, e.clientY);
    if (!at) return;
    e.preventDefault();
    editorRef.current?.focus({ preventScroll: true });
    setPlaying(false);
    stroke.current = { lit: !isLit(frame, ...at), frames: stepRef.current.params.frames, index };
    window.addEventListener("pointerup", strokeUp.current);
    window.addEventListener("pointercancel", strokeUp.current);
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
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if (mod && (key === "z" || key === "y")) {
      e.preventDefault();
      if (disabled) return;
      stepHistory(key === "y" || e.shiftKey ? redo : undo);
      return;
    }
    if (e.key === "Escape" && panel) {
      e.preventDefault();
      setPanel(null);
      return;
    }
    const delta = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!delta) return;
    e.preventDefault();
    setSelected(Math.max(0, Math.min(frames.length - 1, index + delta)));
  };
  const op = (name, ...args) => () => {
    setPlaying(false);
    apply(framesOps[name](frames, index, ...args));
  };
  // Clear and invert honour the "This frame / All frames" toggle; the rest of framesOps stay per frame.
  const scoped = (name) => () => {
    setPlaying(false);
    apply({ frames: applyTo(frames, index, scope, (f) => framesOps[name]([f], 0, grid).frames[0]), index });
  };
  const transform = (fn) => () => {
    setPlaying(false);
    apply({ frames: applyTo(frames, index, scope, (f) => fn(f)), index });
  };
  const insertAfter = (made) => {
    setPlaying(false);
    apply({ frames: frames.toSpliced(index + 1, 0, ...made), index: index + 1 });
    setPanel(null);
  };

  // Panel previews: how many frames an insert would add, or why it cannot.
  const steps = stepsInput ?? defaultSteps(direction, grid);
  const generated = useMemo(() => {
    try {
      if (panel === "text") return { made: textFrames(text, grid, { mode: textMode }) };
      if (panel === "move") return { made: motionFrames(frame, grid, { direction, steps, wrap }) };
    } catch (err) {
      return { error: err.message };
    }
    return {};
  }, [panel, text, textMode, grid, frame, direction, steps, wrap]);
  const room = MAX_FRAMES - frames.length;
  const overCap = generated.made && generated.made.length > room;
  const panelError =
    generated.error ?? (overCap ? `Adding ${generated.made.length} frames would pass the ${MAX_FRAMES}-frame limit (${room} left). Shorten it or delete frames.` : null);
  const togglePanel = (name) => setPanel((p) => (p === name ? null : name));

  const previous = index > 0 ? frames[index - 1] : null;
  const labelOf = (r, c) => {
    const o = grid.owner(r, c);
    return `Row ${rowLabel(o.row)} seat ${o.col + 1}${multi ? `, section ${o.section}` : ""}`;
  };

  return (
    <div className="frames-editor" ref={editorRef} tabIndex={-1} onKeyDown={onKeyDown}>
      <div className="frames-stage">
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
                    endStroke();
                  }}
                >
                  {multi && o.row === 0 && o.col === 0 && <i className="frames-tag">{o.section}</i>}
                </button>
              );
            })}
          </div>
        </div>
        <div className="frames-front">
          <span />
          Front of room
          <span />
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
          <button type="button" className="icon-button" aria-label="Undo" title="Undo (Ctrl/Cmd+Z)" disabled={disabled || !canUndo(history.current)} onClick={() => stepHistory(undo)}>
            <Undo2 size={16} />
          </button>
          <button type="button" className="icon-button" aria-label="Redo" title="Redo (Shift+Ctrl/Cmd+Z)" disabled={disabled || !canRedo(history.current)} onClick={() => stepHistory(redo)}>
            <Redo2 size={16} />
          </button>
          <button type="button" className="frames-tool" disabled={disabled} onClick={scoped("clear")}>
            <Eraser size={14} />
            Clear
          </button>
          <button type="button" className="frames-tool" disabled={disabled} onClick={scoped("invert")}>
            <Contrast size={14} />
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

      <div className="frames-tools" role="toolbar" aria-label="Drawing tools">
        <div className="frames-tools-group" role="group" aria-label="Shift frame">
          {[
            ["up", "Shift up", ArrowUp, -1, 0],
            ["down", "Shift down", ArrowDown, 1, 0],
            ["left", "Shift left", ArrowLeft, 0, -1],
            ["right", "Shift right", ArrowRight, 0, 1],
          ].map(([key, label, Icon, dr, dc]) => (
            <button key={key} type="button" className="icon-button" aria-label={label} title={label} disabled={disabled} onClick={transform((f) => shift(f, grid, dr, dc, { wrap }))}>
              <Icon size={16} />
            </button>
          ))}
          <button type="button" className="icon-button" aria-label="Flip horizontal" title="Flip horizontal" disabled={disabled} onClick={transform((f) => flipH(f, grid))}>
            <FlipHorizontal2 size={16} />
          </button>
          <button type="button" className="icon-button" aria-label="Flip vertical" title="Flip vertical" disabled={disabled} onClick={transform((f) => flipV(f, grid))}>
            <FlipVertical2 size={16} />
          </button>
        </div>
        <label className="frames-toggle" title="Cells pushed off one edge come back on the other">
          <input type="checkbox" checked={wrap} onChange={(e) => setWrap(e.target.checked)} disabled={disabled} />
          <Repeat size={13} aria-hidden="true" />
          Wrap
        </label>
        <div className="frames-segment" role="group" aria-label="Apply to">
          <span>Apply to</span>
          {[
            ["one", "This frame"],
            ["all", "All frames"],
          ].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={scope === value} className={scope === value ? "on" : ""} disabled={disabled} onClick={() => setScope(value)}>
              {label}
            </button>
          ))}
        </div>
        <div className="frames-tools-group">
          <button type="button" className={`frames-tool ${panel === "text" ? "on" : ""}`} aria-expanded={panel === "text"} disabled={disabled} onClick={() => togglePanel("text")}>
            <Type size={14} />
            Text
          </button>
          <button type="button" className={`frames-tool ${panel === "move" ? "on" : ""}`} aria-expanded={panel === "move"} disabled={disabled} onClick={() => togglePanel("move")}>
            <Move size={14} />
            Move
          </button>
        </div>
      </div>

      {panel && (
        <div className="frames-panel" role="group" aria-label={panel === "text" ? "Text frames" : "Move frames"}>
          {panel === "text" ? (
            <>
              <label className="frames-field">
                <span>Text</span>
                <input
                  type="text"
                  value={text}
                  maxLength={MAX_TEXT}
                  disabled={disabled}
                  placeholder="UMD"
                  autoFocus
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <div className="frames-segment" role="group" aria-label="Text mode">
                {[
                  ["scroll", "Scroll"],
                  ["static", "Static"],
                ].map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={textMode === value} className={textMode === value ? "on" : ""} disabled={disabled} onClick={() => setTextMode(value)}>
                    {label}
                  </button>
                ))}
              </div>
              <p className="frames-hint">Characters: {FONT_HELP}. Lowercase is drawn as capitals.</p>
            </>
          ) : (
            <>
              <div className="frames-field">
                <span>Direction</span>
                <div className="frames-tools-group" role="group" aria-label="Direction">
                  {DIRECTIONS.map(([key, Icon]) => (
                    <button
                      key={key}
                      type="button"
                      className={`icon-button ${direction === key ? "on" : ""}`}
                      aria-label={`Move ${key}`}
                      aria-pressed={direction === key}
                      title={`Move ${key}`}
                      disabled={disabled}
                      onClick={() => {
                        setDirection(key);
                        setStepsInput(null);
                      }}
                    >
                      <Icon size={16} />
                    </button>
                  ))}
                </div>
              </div>
              <label className="frames-field">
                <span>Steps</span>
                <input
                  type="number"
                  min={1}
                  max={MAX_FRAMES}
                  value={steps}
                  disabled={disabled}
                  onChange={(e) => setStepsInput(e.target.value === "" ? 0 : Math.trunc(Number(e.target.value)))}
                />
              </label>
              <p className="frames-hint">Repeats this frame's shape one cell further each step{wrap ? ", wrapping around the edges" : ", clipping at the edges"}.</p>
            </>
          )}
          <div className="frames-panel-actions">
            <button type="button" className="frames-insert" disabled={disabled || !generated.made || overCap} onClick={() => insertAfter(generated.made)}>
              Insert frames
            </button>
            <span className="frames-hint">
              {generated.made ? `Adds ${generated.made.length} frame${generated.made.length === 1 ? "" : "s"} after frame ${index + 1}.` : ""}
            </span>
            <button type="button" className="icon-button" aria-label="Close panel" onClick={() => setPanel(null)}>
              <X size={16} />
            </button>
          </div>
          {panelError && (!generated.error || (panel === "text" && text) || panel === "move") && (
            <p className="frames-error" role="alert">
              {panelError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
