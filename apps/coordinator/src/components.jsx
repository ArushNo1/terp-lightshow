import { useEffect, useRef } from "react";
import { X, Check, Info, LockKeyhole } from "lucide-react";
import { COLS, ROWS } from "./model.js";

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

export function SeatGrid({
  rows = ROWS,
  cols = COLS,
  occupied = [],
  lit,
  onSeat,
  selected,
  color = "#E21833",
  compact = false,
}) {
  return (
    <div className={`seat-map ${compact ? "compact" : ""}`}>
      <div className="room-front">
        <span />
        Front of room
        <span />
      </div>
      <div
        className="seat-grid"
        role="group"
        aria-label={`Classroom seat map, ${rows} rows and ${cols} columns`}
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
              const index = r * cols + c;
              const active = lit ? lit(index) : occupied.includes(index);
              const label = `${String.fromCharCode(65 + r)}${c + 1}`;
              const content = (
                <>
                  {active && !lit ? (
                    <Check size={compact ? 13 : 17} aria-hidden="true" />
                  ) : (
                    <span className="seat-center" />
                  )}
                </>
              );
              const props = {
                className: `seat ${active ? "occupied" : ""} ${selected === index ? "selected" : ""}`,
                style:
                  active && lit
                    ? { backgroundColor: color, borderColor: color }
                    : undefined,
                "aria-label": `Seat ${label}${active ? (lit ? ", lit" : ", checked in") : ", empty"}`,
              };
              return onSeat ? (
                <button
                  {...props}
                  key={index}
                  aria-pressed={selected === index}
                  onClick={() => onSeat(index)}
                >
                  {content}
                </button>
              ) : (
                <div {...props} key={index}>
                  {content}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="grid-legend">
        <span>
          <i className="legend-box filled" />
          {lit ? "Output on" : "Checked in"}
        </span>
        <span>
          <i className="legend-box" />
          {lit ? "Output off" : "No check-in"}
        </span>
      </div>
    </div>
  );
}
