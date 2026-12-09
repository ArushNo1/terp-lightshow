import { useEffect, useRef } from "react";
import { X, Info, LockKeyhole } from "lucide-react";

export function Button({
  children,
  variant = "secondary",
  className = "",
  icon: Icon,
  ...props
}) {
  return (
    <button className={`button ${variant} ${className}`} {...props}>
      {Icon && <Icon size={16} aria-hidden="true" />}
      {children}
    </button>
  );
}
export function Badge({ children, kind = "" }) {
  return (
    <span className={`badge ${kind}`}>
      {kind === "published" && <LockKeyhole size={12} aria-hidden="true" />}
      {children}
    </span>
  );
}
export function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`field ${className}`}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Notice({ children, error = false }) {
  return (
    <div
      className={`notice ${error ? "error" : ""}`}
      role={error ? "alert" : undefined}
    >
      <Info size={17} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}
export function SectionHead({ title, subtitle, children }) {
  return (
    <div className="section-head">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Modal({ title, children, onClose, wide = false }) {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    const dialog = ref.current;
    dialog.showModal();
    const handler = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    dialog.addEventListener("keydown", handler);
    return () => {
      dialog.removeEventListener("keydown", handler);
      dialog.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? "wide" : ""}`}
      aria-labelledby="dialog-title"
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="modal-head">
        <h2 id="dialog-title">{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}

// One section's seats as a preview grid, in the audience view (front row at the bottom, see
// fanView in lib/runtime/seat.js). `lit(row, col)` says whether a seat is ON. With `onSelect`
// each seat is a button that calls `onSelect(row, col)`; `selected` is the `[row, col]` to mark.
export function SeatGrid({ rows, cols, lit, label = "Seat map", compact = false, onSelect, selected }) {
  return (
    <div className={`seat-map ${compact ? "compact" : ""}`}>
      <div
        className="seat-grid"
        role="group"
        aria-label={`${label}, ${rows} rows and ${cols} columns`}
        style={{ "--seat-columns": cols }}
      >
        <span />
        {Array.from({ length: cols }, (_, c) => (
          <span className="grid-label" key={`c${c}`}>
            {c + 1}
          </span>
        ))}
        {Array.from({ length: rows }, (_, r) => (
          <div className="seat-row" key={r}>
            <span className="grid-label">{String.fromCharCode(65 + r)}</span>
            {Array.from({ length: cols }, (_, c) => {
              const on = Boolean(lit?.(r, c));
              const name = `Seat ${String.fromCharCode(65 + r)}${c + 1}`;
              const chosen = selected?.[0] === r && selected?.[1] === c;
              const className = `seat ${on ? "occupied" : ""} ${chosen ? "selected" : ""}`;
              return onSelect ? (
                <button
                  type="button"
                  key={c}
                  className={className}
                  aria-label={chosen ? `${name}, selected` : name}
                  aria-pressed={chosen}
                  onClick={() => onSelect(r, c)}
                >
                  <span className="seat-center" />
                </button>
              ) : (
                <div key={c} className={className} aria-label={`${name}, ${on ? "lit" : "dark"}`}>
                  <span className="seat-center" />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="room-front">
        <span />
        Front of room
        <span />
      </div>
      <div className="grid-legend" hidden={Boolean(onSelect)}>
        <span>
          <i className="legend-box filled" />
          Light on
        </span>
        <span>
          <i className="legend-box" />
          Light off
        </span>
      </div>
    </div>
  );
}
