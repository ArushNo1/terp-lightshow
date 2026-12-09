import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Eye, EyeOff, Trash2 } from "lucide-react";
import FramesEditor from "./FramesEditor.jsx";
import { Field, SeatGrid, SectionHead } from "./components.jsx";
import { stepSummary } from "./editor-model.js";
import { defaultStep, fieldMinInput, fieldToInput, inputToField, msToSec, patternName, patterns, secToMs, stepFields } from "./model.js";

/** One step of the show: a collapsible card with the pattern's fields. `spanMs` is how long the step lasts. */
export default function StepEditor({
  step, index, count, sections, session, disabled, expanded, selected, solo, spanMs,
  onToggle, onSelect, onSolo, onChange, onMove, onRemove,
}) {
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
  const name = patternName(step.pattern);
  const Chevron = expanded ? ChevronDown : ChevronRight;
  const title = expanded ? `Step ${index + 1} · ${name}` : stepSummary(index, name, step.offsetMs, spanMs);
  return (
    <section id={`step-${index}`} className={`panel form-panel step-editor ${selected ? "selected" : ""} ${expanded ? "" : "collapsed"}`}>
      <SectionHead
        title={
          <button type="button" className="step-toggle" aria-expanded={expanded} aria-label={`${expanded ? "Collapse" : "Expand"} step ${index + 1}`} onClick={onToggle}>
            <Chevron size={16} aria-hidden="true" />
            <span>{title}</span>
          </button>
        }
      >
        <div className="button-row">
          <button
            type="button"
            className={`icon-button ${solo ? "active" : ""}`}
            aria-label={solo ? "Show all steps" : "Preview this step"}
            aria-pressed={solo}
            title={solo ? "Show all steps" : "Preview this step"}
            onClick={onSolo}
          >
            {solo ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
          <button type="button" className="icon-button" aria-label="Move step up" disabled={disabled || index === 0} onClick={() => onMove(-1)}>
            <ArrowUp size={16} />
          </button>
          <button type="button" className="icon-button" aria-label="Move step down" disabled={disabled || index === count - 1} onClick={() => onMove(1)}>
            <ArrowDown size={16} />
          </button>
          <button type="button" className="icon-button" aria-label="Remove step" disabled={disabled || count === 1} onClick={onRemove}>
            <Trash2 size={16} />
          </button>
        </div>
      </SectionHead>
      {expanded && (
        <fieldset className="step-body" disabled={disabled} onFocusCapture={onSelect}>
          <div className="form-columns">
            <Field label="Pattern type">
              <select value={step.pattern} onChange={(e) => onChange(defaultStep(e.target.value, step.offsetMs, sections, session.layout))}>
                {patterns.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Starts at (s)">
              <input
                type="number"
                min="0"
                step="0.1"
                value={msToSec(step.offsetMs)}
                onChange={(e) => onChange({ ...step, offsetMs: Math.max(0, secToMs(e.target.value)) })}
              />
            </Field>
            {fields.map((field) => {
              const { key, label, type, choices, step: increment = 1 } = field;
              return (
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
                      min={fieldMinInput(field)}
                      step={increment}
                      value={fieldToInput(field, step.params[key])}
                      onChange={(e) => setParam(key, inputToField(field, e.target.value))}
                    />
                  )}
                </Field>
              );
            })}
          </div>
          {step.pattern === "ripple" && (
            <div className="origin-picker">
              <small className="field-help">Click a seat to set where the ripple starts.</small>
              <SeatGrid
                compact
                rows={grid.rows}
                cols={grid.cols}
                label={`Ripple origin, section ${step.params.originSection}`}
                selected={[step.params.originRow, step.params.originCol]}
                onSelect={(row, col) => onChange({ ...step, params: { ...step.params, originRow: row, originCol: col } })}
              />
            </div>
          )}
          {step.pattern === "frames" && <FramesEditor step={step} session={session} disabled={disabled} onChange={onChange} />}
          <small className="field-help">{patterns.find((p) => p.id === step.pattern)?.description}</small>
        </fieldset>
      )}
    </section>
  );
}
