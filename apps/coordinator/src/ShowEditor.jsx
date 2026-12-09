import { useEffect, useMemo, useState } from "react";
import { Download, Eye, Library, Pause, Play, Plus, RotateCcw, Save, Check, LockKeyhole, Undo2 } from "lucide-react";
import { Badge, Button, Field, Modal, Notice, SeatGrid, SectionHead } from "./components.jsx";
import StepEditor from "./StepEditor.jsx";
import Timeline from "./Timeline.jsx";
import {
  initialView,
  soloAfterMove,
  soloAfterRemove,
  viewAfterAdd,
  viewAfterMove,
  viewAfterRemove,
  viewSelect,
  viewToggle,
} from "./editor-model.js";
import {
  buildPlan,
  compile,
  defaultStep,
  durationMs,
  frozen,
  litAt,
  patternName,
  soloDraft,
  stepSpanMs,
  toDraft,
  parseOffset,
  startPicks,
  toShowBody,
  validateDraft,
  withEnd,
  zoneName,
  localInput,
  PICK_MARGIN_MS,
} from "./model.js";

function downloadPlan(draft, session) {
  const plan = buildPlan(draft, session);
  const url = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2) + "\n"], { type: "application/json" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `${plan.showId}.plan.json` });
  link.click();
  URL.revokeObjectURL(url);
}

export default function ShowEditor({ initial, session, shows, presets, now, save, publish, duplicate, unpublish, savePreset, onBack }) {
  const [draft, setDraft] = useState(() => (initial.state === "published" || initial.id ? initial : withEnd(initial, session)));
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [library, setLibrary] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [view, setView] = useState(() => initialView(draft.steps.length));
  const [solo, setSolo] = useState(null); // index of the step previewed alone
  const [seek, setSeek] = useState(0); // bumped when the playhead jumps while playing, to restart the clock
  const [reveal, setReveal] = useState(null); // { index } to scroll a step's editor into view
  const locked = frozen(initial, session, now);
  const [offsetText, setOffsetText] = useState("");
  const [offsetError, setOffsetError] = useState("");
  // "Enter a show name." waits for the first save attempt; everything else shows while editing.
  const errors = validateDraft(draft, session, shows, now, { requireName: attempted });
  const result = useMemo(() => compile(draft, session), [draft.steps, draft.start, draft.end, draft.id, session]);
  const soloIndex = solo !== null && solo < draft.steps.length ? solo : null;
  const soloResult = useMemo(
    () => (soloIndex === null ? result : compile(soloDraft(draft, soloIndex), session)),
    [result, soloIndex, draft.steps, draft.start, draft.end, draft.id, session],
  );
  const spans = draft.steps.map((step) => stepSpanMs(step, session));
  const total = Math.max(1000, durationMs(draft) || 30000);
  const patch = (value) => {
    // end is always derived from start and steps (only name edits leave it alone). The preview
    // keeps its position and keeps playing; only the reset button rewinds it.
    setDraft((d) => {
      const next = { ...d, ...value };
      return "start" in value || "steps" in value ? withEnd(next, session) : next;
    });
  };
  // Sets start once to an absolute local time (no sliding); end recomputes through patch.
  const setStartAt = (ms) => {
    patch({ start: localInput(Math.ceil(ms / 1000) * 1000) });
    setOffsetError("");
  };
  const applyOffset = () => {
    const ms = parseOffset(offsetText);
    if (ms === null) return setOffsetError("Enter an offset like 90s, 5m or 1h30m.");
    const at = Date.now();
    if (at + ms < at + session.leadTimeS * 1000 + PICK_MARGIN_MS)
      return setOffsetError(`Inside the ${session.leadTimeS} s publish cutoff. Use at least ${session.leadTimeS + PICK_MARGIN_MS / 1000} s.`);
    setStartAt(at + ms);
    setOffsetText("");
  };
  const setSteps = (steps) => patch({ steps });
  const select = (index, scroll = true) => {
    setView((v) => viewSelect(v, index));
    if (scroll) setReveal({ index });
  };
  const soloStep = (index) => {
    if (soloIndex === index) return setSolo(null);
    setSolo(index);
    setElapsed(draft.steps[index].offsetMs);
    setSeek((n) => n + 1);
    setRunning(true);
  };
  const moveStep = (index, delta) => {
    const steps = [...draft.steps];
    [steps[index], steps[index + delta]] = [steps[index + delta], steps[index]];
    setSteps(steps);
    setView((v) => viewAfterMove(v, index, delta));
    setSolo((s) => soloAfterMove(s, index, delta));
  };
  const removeStep = (index) => {
    setSteps(draft.steps.filter((_, i) => i !== index));
    setView((v) => viewAfterRemove(v, index, draft.steps.length - 1));
    setSolo((s) => soloAfterRemove(s, index));
  };
  const addStep = () => {
    // Start the new step after the last one's offset plus a few seconds.
    const last = Math.max(0, ...draft.steps.map((s) => s.offsetMs));
    setSteps([...draft.steps, defaultStep("colByCol", last + 5000, session.sections)]);
    setView((v) => viewAfterAdd(v, draft.steps.length + 1));
    setReveal({ index: draft.steps.length });
  };
  const replaceSteps = (steps) => {
    setSteps(steps);
    setView(initialView(steps.length));
    setSolo(null);
  };

  useEffect(() => {
    if (elapsed > total) setElapsed(total);
  }, [total, elapsed]);
  useEffect(() => {
    if (reveal) document.getElementById(`step-${reveal.index}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [reveal]);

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
  }, [running, total, seek]);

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
    if (validateDraft(draft, session, shows, now).length || result.error) return;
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
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <button type="button" className="inline-link" onClick={onBack}>
              {session.name}
            </button>
            <span aria-hidden="true"> › </span>
            <span aria-current="page">{draft.name.trim() || "New show"}</span>
          </nav>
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
      <Timeline
        steps={draft.steps}
        spans={spans}
        totalMs={total}
        elapsed={elapsed}
        selected={view.selected}
        readOnly={locked}
        onSelect={select}
        onMove={(index, offsetMs) => setSteps(draft.steps.map((s, i) => (i === index ? { ...s, offsetMs } : s)))}
        onScrub={(ms) => {
          setRunning(false);
          setElapsed(ms);
        }}
      />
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
                <Field label="Start time">
                  <input type="datetime-local" step="1" value={draft.start} onChange={(e) => patch({ start: e.target.value })} />
                </Field>
                <Field label="End time">
                  <input type="datetime-local" step="1" value={draft.end} readOnly />
                  <small className="field-help">Computed: last light off plus 1 second.</small>
                </Field>
              </div>
              {!locked && (
                <div className="start-picks">
                  <div className="button-row">
                    {startPicks(now, session, shows, draft.id).map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        className="button secondary pick"
                        disabled={p.disabled}
                        title={p.disabled ? p.reason : `Start at ${localInput(p.ms).slice(11)}`}
                        onClick={() => setStartAt(p.ms)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <div className="offset-row">
                    <input
                      aria-label="Start in"
                      value={offsetText}
                      placeholder="Start in… e.g. 5m or 1h30m"
                      onChange={(e) => {
                        setOffsetText(e.target.value);
                        setOffsetError("");
                      }}
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), applyOffset())}
                    />
                    <button type="button" className="button secondary pick" onClick={applyOffset}>
                      Apply
                    </button>
                  </div>
                  {offsetError && <p className="error-text">{offsetError}</p>}
                </div>
              )}
            </fieldset>
            <p className="field-help">
              Times are in your time zone ({zoneName(now)}).{" "}
              {durationMs(draft) / 1000} second show · Publish at least {session.leadTimeS} seconds before start.
            </p>
            <button className="text-button preset-shortcut" disabled={locked} onClick={() => setLibrary(true)}>
              <Library size={15} />
              Templates
            </button>
          </section>
          <p className="field-help">Each step plays one pattern, starting at its offset into the show.</p>
          {draft.steps.map((step, index) => (
            <StepEditor
              key={index}
              step={step}
              index={index}
              count={draft.steps.length}
              sections={session.sections}
              session={session}
              disabled={locked}
              expanded={view.expanded.includes(index)}
              selected={view.selected === index}
              solo={soloIndex === index}
              spanMs={spans[index]}
              onToggle={() => setView((v) => viewToggle(v, index))}
              onSelect={() => view.selected !== index && select(index, false)}
              onSolo={() => soloStep(index)}
              onChange={(next) => setSteps(draft.steps.map((s, i) => (i === index ? next : s)))}
              onMove={(delta) => moveStep(index, delta)}
              onRemove={() => removeStep(index)}
            />
          ))}
          {!locked && (
            <Button icon={Plus} onClick={addStep}>
              Add pattern step
            </Button>
          )}
        </div>
        <div className="editor-preview">
          <section className="panel">
            <SectionHead title="Room preview" subtitle="Compiled in the browser with the same compiler the server publishes with." />
            {soloIndex !== null && (
              <div className="solo-chip">
                <Eye size={15} aria-hidden="true" />
                <span>Previewing step {soloIndex + 1} only</span>
                <button type="button" onClick={() => setSolo(null)}>
                  Show all steps
                </button>
              </div>
            )}
            {Object.entries(session.sections).map(([code, grid]) => (
              <SeatGrid
                key={code}
                rows={grid.rows}
                cols={grid.cols}
                label={grid.label}
                lit={(row, col) => litAt(soloResult.payload, code, row, col, elapsed)}
              />
            ))}
            <div className="preview-controls">
              <div className="button-row">
                <Button
                  variant="primary"
                  icon={running ? Pause : Play}
                  disabled={!soloResult.payload}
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
        <Modal title="Templates" onClose={() => setLibrary(false)}>
          <p className="modal-intro">Replace this show's steps with a template. Published shows keep their own steps.</p>
          <div className="preset-list">
            {presets.map((preset) => (
              <button
                key={preset.id}
                onClick={() => {
                  replaceSteps(structuredClone(preset.steps));
                  setLibrary(false);
                }}
              >
                <div>
                  <strong>{preset.name}</strong>
                  <small>{preset.steps.map((s) => patternName(s.pattern)).join(" · ")}</small>
                </div>
                <span>Apply template</span>
              </button>
            ))}
          </div>
          <div className="divider" />
          <h3>Save these steps as a template</h3>
          <Field label="Template name">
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
              Save as template
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
