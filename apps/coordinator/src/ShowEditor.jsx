import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Download, Library, Pause, Play, Plus, RotateCcw, Save, Trash2, Check, LockKeyhole, Undo2 } from "lucide-react";
import FramesEditor from "./FramesEditor.jsx";
import { Badge, Button, Field, Modal, Notice, SeatGrid, SectionHead } from "./components.jsx";
import {
  buildPlan,
  compile,
  defaultStep,
  durationMs,
  frozen,
  litAt,
  patternName,
  patterns,
  stepFields,
  toDraft,
  toShowBody,
  validateDraft,
  withEnd,
} from "./model.js";

function StepEditor({ step, index, count, sections, session, disabled, onChange, onMove, onRemove }) {
  const fields = stepFields[step.pattern];
  const grid = sections[step.params.originSection] ?? Object.values(sections)[0] ?? { rows: 1, cols: 1 };
  const options = (choices) =>
    choices === "sections"
      ? Object.entries(sections).map(([code, s]) => [code, `${code} · ${s.label}`])
      : choices === "rows"
        ? Array.from({ length: grid.rows }, (_, i) => [i, String.fromCharCode(65 + i)])
        : choices === "cols"
          ? Array.from({ length: grid.cols }, (_, i) => [i, String(i + 1)])
          : choices;
  const setParam = (key, value) => onChange({ ...step, params: { ...step.params, [key]: value } });
  return (
    <fieldset className="panel form-panel step-editor" disabled={disabled}>
      <SectionHead title={`${index + 1}. ${patternName(step.pattern)}`}>
        <div className="button-row">
          <button type="button" className="icon-button" aria-label="Move step up" disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp size={16} />
          </button>
          <button type="button" className="icon-button" aria-label="Move step down" disabled={index === count - 1} onClick={() => onMove(1)}>
            <ArrowDown size={16} />
          </button>
          <button type="button" className="icon-button" aria-label="Remove step" disabled={count === 1} onClick={onRemove}>
            <Trash2 size={16} />
          </button>
        </div>
      </SectionHead>
      <div className="form-columns">
        <Field label="Pattern">
          <select value={step.pattern} onChange={(e) => onChange(defaultStep(e.target.value, step.offsetMs, sections, session.layout))}>
            {patterns.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Starts at (ms into the show)">
          <input
            type="number"
            min="0"
            step="1"
            value={step.offsetMs}
            onChange={(e) => onChange({ ...step, offsetMs: Math.max(0, Math.round(+e.target.value || 0)) })}
          />
        </Field>
        {fields.map(({ key, label, type, choices, min, step: increment = 1, scale = 1 }) => (
          <Field label={label} key={key}>
            {choices ? (
              <select
                value={step.params[key]}
                onChange={(e) => setParam(key, typeof step.params[key] === "number" ? +e.target.value : e.target.value)}
              >
                {options(choices).map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
            ) : type === "text" ? (
              <input type="text" value={step.params[key] ?? ""} onChange={(e) => setParam(key, e.target.value)} />
            ) : (
              <input
                type="number"
                min={min}
                step={increment}
                value={+(step.params[key] * scale).toFixed(4)}
                onChange={(e) => {
                  const value = +e.target.value / scale;
                  setParam(key, increment === "any" ? value : Math.round(value));
                }}
              />
            )}
          </Field>
        ))}
      </div>
      {step.pattern === "frames" && <FramesEditor step={step} session={session} disabled={disabled} onChange={onChange} />}
      <small className="field-help">{patterns.find((p) => p.id === step.pattern)?.description}</small>
    </fieldset>
  );
}

function downloadPlan(draft, session) {
  const plan = buildPlan(draft, session);
  const url = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2) + "\n"], { type: "application/json" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `${plan.showId}.plan.json` });
  link.click();
  URL.revokeObjectURL(url);
}

export default function ShowEditor({ initial, session, shows, presets, now, save, publish, duplicate, unpublish, savePreset }) {
  const [draft, setDraft] = useState(() => (initial.state === "published" || initial.id ? initial : withEnd(initial, session)));
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [library, setLibrary] = useState(false);
  const [presetName, setPresetName] = useState("");
  const locked = frozen(initial, session, now);
  const errors = validateDraft(draft, session, shows, now);
  const result = useMemo(() => compile(draft, session), [draft.steps, draft.start, draft.end, draft.id, session]);
  const total = Math.max(1000, durationMs(draft) || 30000);
  const patch = (value) => {
    // end is always derived from start and steps (only name edits leave it alone).
    setDraft((d) => {
      const next = { ...d, ...value };
      return "start" in value || "steps" in value ? withEnd(next, session) : next;
    });
    setRunning(false);
    setElapsed(0);
  };
  const setSteps = (steps) => patch({ steps });

  useEffect(() => {
    if (!running) return;
    let frame;
    const start = performance.now() - elapsed;
    function tick(time) {
      const next = time - start;
      if (next >= total) {
        setElapsed(total);
        setRunning(false);
      } else {
        setElapsed(next);
        frame = requestAnimationFrame(tick);
      }
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, total]);

  async function doUnpublish() {
    if (!window.confirm("Unpublish this show? Phones stop it within about 20 seconds.")) return;
    setBusy(true);
    try {
      setDraft(toDraft(await unpublish(draft.id)));
    } catch {
      /* The hook already reported the error. */
    } finally {
      setBusy(false);
    }
  }

  async function submit(andPublish) {
    setAttempted(true);
    if (errors.length || result.error) return;
    setBusy(true);
    try {
      const saved = await save(draft.id, toShowBody(draft));
      setDraft((d) => ({ ...d, id: saved.id }));
      if (andPublish) await publish(saved);
    } catch {
      /* The hook already reported the error. */
    } finally {
      setBusy(false);
    }
  }

  const problems = [...(attempted ? errors : []), ...(result.error ? [`The compiler rejected this show: ${result.error}`] : [])];
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{locked ? "Show details" : "Show editor"}</h1>
          <p>Compose pattern steps, preview the compiled show, then publish it to phones.</p>
        </div>
        <div className="button-row">
          <Button icon={Download} disabled={Boolean(result.error)} onClick={() => downloadPlan(draft, session)}>
            Download plan
          </Button>
          {locked ? (
            <>
              {draft.state === "published" && (
                <Button variant="primary" icon={Undo2} disabled={busy} onClick={doUnpublish}>
                  Unpublish
                </Button>
              )}
              <Button icon={Plus} onClick={() => duplicate(draft)}>
                Duplicate show
              </Button>
            </>
          ) : (
            <>
              <Button icon={Save} disabled={busy} onClick={() => submit(false)}>
                {draft.id ? "Save changes" : "Create show"}
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => submit(true)}>
                Publish show
              </Button>
            </>
          )}
        </div>
      </div>
      {locked && (
        <Notice>
          {draft.state === "published"
            ? "This show is published and locked. Unpublish it to edit or delete it, or duplicate it to make a new show."
            : "This draft has passed its publish cutoff. Duplicate it and choose a later start."}
        </Notice>
      )}
      {!locked && problems.length > 0 && (
        <Notice error>
          <strong>Check these details before continuing.</strong>
          <ul>
            {problems.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Notice>
      )}
      <div className="editor-layout">
        <div className="editor-fields">
          <section className="panel form-panel">
            <SectionHead title="Show details">
              <Badge kind={draft.state}>{draft.state === "published" ? "Published" : "Draft"}</Badge>
            </SectionHead>
            <fieldset disabled={locked}>
              <Field label="Show name">
                <input value={draft.name} placeholder="e.g. Opening sweep" maxLength={80} onChange={(e) => patch({ name: e.target.value })} />
              </Field>
              <div className="form-columns">
                <Field label="Start time · UTC">
                  <input type="datetime-local" step="1" value={draft.start} onChange={(e) => patch({ start: e.target.value })} />
                </Field>
                <Field label="End time · UTC">
                  <input type="datetime-local" step="1" value={draft.end} readOnly />
                  <small className="field-help">Computed: last light off plus 1 second.</small>
                </Field>
              </div>
            </fieldset>
            <p className="field-help">
              {durationMs(draft) / 1000} second show · Publish at least {session.leadTimeS} seconds before start.
            </p>
            <button className="text-button preset-shortcut" disabled={locked} onClick={() => setLibrary(true)}>
              <Library size={15} />
              Presets
            </button>
          </section>
          {draft.steps.map((step, index) => (
            <StepEditor
              key={index}
              step={step}
              index={index}
              count={draft.steps.length}
              sections={session.sections}
              session={session}
              disabled={locked}
              onChange={(next) => setSteps(draft.steps.map((s, i) => (i === index ? next : s)))}
              onMove={(delta) => {
                const steps = [...draft.steps];
                [steps[index], steps[index + delta]] = [steps[index + delta], steps[index]];
                setSteps(steps);
              }}
              onRemove={() => setSteps(draft.steps.filter((_, i) => i !== index))}
            />
          ))}
          {!locked && (
            <Button
              icon={Plus}
              onClick={() => {
                // Start the new step after the last one's offset plus a few seconds.
                const last = Math.max(0, ...draft.steps.map((s) => s.offsetMs));
                setSteps([...draft.steps, defaultStep("colByCol", last + 5000, session.sections)]);
              }}
            >
              Add pattern step
            </Button>
          )}
        </div>
        <div className="editor-preview">
          <section className="panel">
            <SectionHead title="Room preview" subtitle="Compiled in the browser with the same compiler the server publishes with." />
            {Object.entries(session.sections).map(([code, grid]) => (
              <SeatGrid
                key={code}
                rows={grid.rows}
                cols={grid.cols}
                label={grid.label}
                lit={(row, col) => litAt(result.payload, code, row, col, elapsed)}
              />
            ))}
            <div className="preview-controls">
              <div className="button-row">
                <Button
                  variant="primary"
                  icon={running ? Pause : Play}
                  disabled={!result.payload}
                  onClick={() => {
                    if (elapsed >= total) setElapsed(0);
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
                  {(elapsed / 1000).toFixed(1)} / {(total / 1000).toFixed(0)} s
                </span>
              </div>
              <input
                type="range"
                min="0"
                max={total}
                step="50"
                value={elapsed}
                aria-label="Preview timeline"
                onChange={(e) => {
                  setRunning(false);
                  setElapsed(+e.target.value);
                }}
              />
            </div>
            <div className="panel-note">Preview only. Nothing is sent to phones until you publish.</div>
          </section>
          <div className={`timing-status ${result.payload ? "" : "invalid"}`}>
            {result.payload ? <Check size={18} /> : <LockKeyhole size={18} />}
            <p>
              {result.payload
                ? `Compiled: ${Object.keys(result.payload.seats).length} seat timelines, flash check passed.`
                : "Fix the steps above; the show does not compile."}
            </p>
          </div>
        </div>
      </div>
      {library && (
        <Modal title="Presets" onClose={() => setLibrary(false)}>
          <p className="modal-intro">Replace this show's steps with a preset. Published shows keep their own steps.</p>
          <div className="preset-list">
            {presets.map((preset) => (
              <button
                key={preset.id}
                onClick={() => {
                  setSteps(structuredClone(preset.steps));
                  setLibrary(false);
                }}
              >
                <div>
                  <strong>{preset.name}</strong>
                  <small>{preset.steps.map((s) => patternName(s.pattern)).join(" · ")}</small>
                </div>
                <span>Use preset</span>
              </button>
            ))}
          </div>
          <div className="divider" />
          <h3>Save these steps as a preset</h3>
          <Field label="Preset name">
            <input maxLength={80} value={presetName} onChange={(e) => setPresetName(e.target.value)} placeholder="e.g. Slow opening sweep" />
          </Field>
          <div className="button-row">
            <Button
              variant="primary"
              disabled={!presetName.trim() || Boolean(result.error)}
              onClick={async () => {
                try {
                  await savePreset(null, { name: presetName.trim(), steps: draft.steps });
                  setLibrary(false);
                } catch {
                  /* Reported by the hook. */
                }
              }}
            >
              Save new preset
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
