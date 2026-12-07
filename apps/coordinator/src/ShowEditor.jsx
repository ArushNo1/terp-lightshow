import { useEffect, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Save,
  Plus,
  Check,
  Zap,
  Monitor,
  LockKeyhole,
  Library,
  Layers,
  MoveDown,
  MoveRight,
  Waves,
  Route,
} from "lucide-react";
import {
  Badge,
  Button,
  Field,
  Modal,
  Notice,
  SeatGrid,
  SectionHead,
} from "./components.jsx";
import {
  patterns,
  defaultSettings,
  frozen,
  duration,
  seatLit,
  validateShow,
  uid,
} from "./model.js";

const patternIcons = {
  row: MoveDown,
  column: MoveRight,
  ripple: Waves,
  snake: Route,
};
export default function ShowEditor({
  initial,
  state,
  now,
  save,
  publish,
  duplicate,
  savePreset,
}) {
  const [show, setShow] = useState({ ...initial });
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const [library, setLibrary] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [selectedPreset, setSelectedPreset] = useState("");
  const original = state.shows.find((s) => s.id === initial.id);
  useEffect(() => {
    if (original?.state === "published") {
      setShow({ ...original });
      setRunning(false);
      setElapsed(0);
    }
  }, [original]);
  const locked = frozen(original || initial, state.event.leadTime, now);
  const errors = validateShow(show, state.event, state.shows, now, original);
  const safe =
    show.stepMs >= 334 &&
    show.pulseMs > 0 &&
    show.pulseMs <= show.stepMs &&
    (show.output !== "screenColor" ||
      (show.pulseMs >= 334 && show.stepMs - show.pulseMs >= 334));
  const maxTime = Math.max(1000, duration(show) * 1000 || 30000);
  const patch = (value) => {
    setShow((s) => ({ ...s, ...value }));
    setRunning(false);
    setElapsed(0);
  };
  useEffect(() => {
    if (!running) return;
    let frame;
    const start = performance.now() - elapsed;
    function tick(time) {
      const next = time - start;
      if (next >= maxTime) {
        setElapsed(maxTime);
        setRunning(false);
      } else {
        setElapsed(next);
        frame = requestAnimationFrame(tick);
      }
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, maxTime]);
  function submit(publishing) {
    setAttempted(true);
    if (!errors.length) {
      if (publishing) publish(show);
      else save(show);
    }
  }
  function applyPreset(preset) {
    const settings = Object.fromEntries(
      Object.keys(defaultSettings).map((key) => [key, preset[key]]),
    );
    patch(settings);
    setSelectedPreset(preset.id);
    setPresetName(preset.name);
    setLibrary(false);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">BUILD A SHOW</div>
          <h1>{locked ? "Show details" : "Show editor"}</h1>
          <p>Choose a pattern. See it in the room. Set its time.</p>
        </div>
        <div className="button-row">
          {locked ? (
            <Button icon={Plus} onClick={() => duplicate(show)}>
              Duplicate show
            </Button>
          ) : (
            <>
              <Button icon={Save} onClick={() => submit(false)}>
                Save draft
              </Button>
              <Button variant="primary" onClick={() => submit(true)}>
                Review & publish
              </Button>
            </>
          )}
        </div>
      </div>
      {locked && (
        <Notice>
          {show.state === "published"
            ? "This published show is immutable. Duplicate it to create a new draft."
            : "This draft has passed its publish cutoff. Duplicate it and choose a new start time."}
        </Notice>
      )}
      {attempted && errors.length > 0 && !locked && (
        <Notice error>
          <strong>Check these details before continuing.</strong>
          <ul>
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Notice>
      )}
      <div className="editor-layout">
        <div className="editor-fields">
          <section className="panel form-panel">
            <SectionHead title="Show details">
              <Badge kind={show.state}>
                {show.state === "published" ? "Published" : "Draft"}
              </Badge>
            </SectionHead>
            <Field label="Show name">
              <input
                value={show.name}
                disabled={locked}
                placeholder="e.g. Opening sweep"
                maxLength={80}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </Field>
            <div className="field-title">
              <h3>Pattern</h3>
              <button
                className="text-button"
                disabled={locked}
                onClick={() => setLibrary(true)}
              >
                <Library size={15} />
                Pattern library
              </button>
            </div>
            <div className="pattern-options">
              {patterns.map((pattern) => {
                const Icon = patternIcons[pattern.id];
                return (
                  <button
                    key={pattern.id}
                    className={`pattern-option ${show.pattern === pattern.id ? "chosen" : ""}`}
                    disabled={locked}
                    aria-pressed={show.pattern === pattern.id}
                    onClick={() =>
                      patch({
                        pattern: pattern.id,
                        direction: pattern.directions[0],
                      })
                    }
                  >
                    <Icon size={21} strokeWidth={1.5} />
                    <span>
                      <strong>{pattern.name}</strong>
                      <small>{pattern.description}</small>
                    </span>
                    {show.pattern === pattern.id && <Check size={16} />}
                  </button>
                );
              })}
            </div>
            <h3 className="field-title">Output</h3>
            <div className="output-options">
              <button
                disabled={locked}
                className={show.output === "torch" ? "chosen" : ""}
                aria-pressed={show.output === "torch"}
                onClick={() => patch({ output: "torch" })}
              >
                <Zap size={19} />
                Flashlight
              </button>
              <button
                disabled={locked}
                className={show.output === "screenColor" ? "chosen" : ""}
                aria-pressed={show.output === "screenColor"}
                onClick={() => patch({ output: "screenColor" })}
              >
                <Monitor size={19} />
                Screen color
              </button>
            </div>
            <p className="field-help">One output type per show.</p>
          </section>
          <section className="panel form-panel">
            <SectionHead title="Pattern settings" />
            <fieldset disabled={locked}>
              <Field label="Direction">
                <select
                  value={show.direction}
                  onChange={(e) => patch({ direction: e.target.value })}
                >
                  {patterns
                    .find((p) => p.id === show.pattern)
                    .directions.map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                </select>
              </Field>
              <div className="form-columns">
                <Field label="Step interval (ms)" hint="Minimum 334 ms">
                  <input
                    type="number"
                    min="334"
                    max="10000"
                    step="1"
                    value={show.stepMs}
                    onChange={(e) =>
                      patch({
                        stepMs:
                          e.target.value === "" ? "" : Number(e.target.value),
                      })
                    }
                  />
                </Field>
                <Field
                  label="Pulse duration (ms)"
                  hint="How long each seat lights"
                >
                  <input
                    type="number"
                    min="1"
                    max={show.stepMs}
                    value={show.pulseMs}
                    onChange={(e) =>
                      patch({
                        pulseMs:
                          e.target.value === "" ? "" : Number(e.target.value),
                      })
                    }
                  />
                </Field>
              </div>
              {show.pattern === "ripple" && (
                <div className="form-columns">
                  <Field label="Origin row">
                    <select
                      value={show.originRow}
                      onChange={(e) => patch({ originRow: +e.target.value })}
                    >
                      {Array.from({ length: 7 }, (_, i) => (
                        <option key={i} value={i}>
                          {String.fromCharCode(65 + i)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Origin column">
                    <select
                      value={show.originCol}
                      onChange={(e) => patch({ originCol: +e.target.value })}
                    >
                      {Array.from({ length: 6 }, (_, i) => (
                        <option key={i} value={i}>
                          {i + 1}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}
              {show.pattern === "snake" && (
                <Field label="Lit segment length (seats)">
                  <input
                    type="number"
                    min="1"
                    max="6"
                    value={show.segment}
                    onChange={(e) =>
                      patch({
                        segment: Math.max(1, Math.min(6, +e.target.value)),
                      })
                    }
                  />
                </Field>
              )}
              {show.output === "screenColor" && (
                <Field label="Screen color">
                  <div className="color-input">
                    <input
                      type="color"
                      aria-label="Pick screen color"
                      value={show.color}
                      onChange={(e) =>
                        patch({ color: e.target.value.toUpperCase() })
                      }
                    />
                    <span className="mono">{show.color}</span>
                    <span className="muted">
                      {show.color.toUpperCase() === "#E21833"
                        ? "Terps red"
                        : "Custom color"}
                    </span>
                  </div>
                </Field>
              )}
            </fieldset>
          </section>
          <section className="panel form-panel">
            <SectionHead
              title="Schedule"
              subtitle="All dates and times below are UTC."
            />
            <fieldset disabled={locked}>
              <Field label="Start time · UTC">
                <input
                  type="datetime-local"
                  step="1"
                  value={show.start}
                  onChange={(e) => patch({ start: e.target.value })}
                />
              </Field>
              <Field label="End time · UTC">
                <input
                  type="datetime-local"
                  step="1"
                  value={show.end}
                  onChange={(e) => patch({ end: e.target.value })}
                />
              </Field>
            </fieldset>
            <p className="field-help">
              {duration(show)} second show · Publish at least{" "}
              {state.event.leadTime} seconds before start.
            </p>
          </section>
        </div>
        <div className="editor-preview">
          <section className="panel">
            <SectionHead
              title="Room preview"
              subtitle="7 rows × 6 columns · 42 seats"
            >
              <Badge>SIMULATOR</Badge>
            </SectionHead>
            <SeatGrid
              lit={(index) => safe && seatLit(show, index, elapsed)}
              color={show.output === "screenColor" ? show.color : "#E21833"}
            />
            <div className="preview-controls">
              <div className="button-row">
                <Button
                  variant="primary"
                  icon={running ? Pause : Play}
                  disabled={!safe}
                  onClick={() => {
                    if (elapsed >= maxTime) setElapsed(0);
                    setRunning(!running);
                  }}
                >
                  {running ? "Pause" : "Play preview"}
                </Button>
                <button
                  className="icon-button"
                  aria-label="Reset preview"
                  onClick={() => {
                    setElapsed(0);
                    setRunning(false);
                  }}
                >
                  <RotateCcw size={18} />
                </button>
                <span className="mono">
                  {(elapsed / 1000).toFixed(1)} / {(maxTime / 1000).toFixed(0)}{" "}
                  s
                </span>
              </div>
              <input
                type="range"
                min="0"
                max={maxTime}
                step="50"
                value={elapsed}
                aria-label="Preview timeline"
                onChange={(e) => {
                  setRunning(false);
                  setElapsed(+e.target.value);
                }}
              />
              <div className="preview-caption">
                <span>0:00</span>
                <span>
                  {Math.floor(maxTime / 60000)}:
                  {String(Math.floor(maxTime / 1000) % 60).padStart(2, "0")}
                </span>
              </div>
            </div>
            <div className="panel-note">
              Visual approximation only. No flashlight or phone output is
              triggered. Preview does not replace compiler or phone safety
              checks.
            </div>
          </section>
          <section className={`safety-check ${safe ? "" : "invalid"}`}>
            <span className="check-icon">
              {safe ? <Check size={21} /> : <LockKeyhole size={21} />}
            </span>
            <div>
              <h3>
                {safe ? "Local timing check passed" : "Timing needs attention"}
              </h3>
              <p>
                {safe
                  ? "Intervals respect the 3 flashes / second limit."
                  : "Use at least 334 ms per step. Screen color also needs 334 ms on and dark."}
              </p>
              <small>
                The production compiler and each phone must enforce the flash
                cap independently.
              </small>
            </div>
          </section>
          <section className="editor-note">
            <Layers size={19} />
            <div>
              <h3>Publish once. Play locally.</h3>
              <p>
                Publishing locks the show. Every seat gets its own timeline
                before the schedule is exposed. Phones can play offline after
                downloading.
              </p>
            </div>
          </section>
        </div>
      </div>
      {library && (
        <Modal title="Pattern library" onClose={() => setLibrary(false)}>
          <p className="modal-intro">
            Reuse settings in future shows. Published shows keep their original
            settings.
          </p>
          <div className="preset-list">
            {state.presets.map((preset) => (
              <button key={preset.id} onClick={() => applyPreset(preset)}>
                <div>
                  <strong>{preset.name}</strong>
                  <small>
                    {patterns.find((p) => p.id === preset.pattern)?.name} ·{" "}
                    {preset.output === "torch" ? "Flashlight" : "Screen color"}{" "}
                    · {preset.stepMs} ms
                  </small>
                </div>
                <span>Use preset</span>
              </button>
            ))}
          </div>
          <div className="divider" />
          <h3>Save the current settings</h3>
          <Field label="Preset name">
            <input
              maxLength={80}
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="e.g. Slow opening sweep"
            />
          </Field>
          <div className="button-row">
            <Button
              variant="primary"
              disabled={!presetName.trim() || !safe}
              onClick={() => {
                savePreset({
                  ...Object.fromEntries(
                    Object.keys(defaultSettings).map((key) => [key, show[key]]),
                  ),
                  name: presetName.trim(),
                  id: uid(),
                });
                setLibrary(false);
              }}
            >
              Save new preset
            </Button>
            {selectedPreset && (
              <Button
                disabled={!presetName.trim() || !safe}
                onClick={() => {
                  savePreset({
                    ...Object.fromEntries(
                      Object.keys(defaultSettings).map((key) => [
                        key,
                        show[key],
                      ]),
                    ),
                    name: presetName.trim(),
                    id: selectedPreset,
                  });
                  setLibrary(false);
                }}
              >
                Update selected preset
              </Button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
