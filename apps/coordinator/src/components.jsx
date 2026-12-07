import { useEffect, useRef, useState } from "react";
import {
  X,
  Check,
  Copy,
  Download,
  QrCode,
  Info,
  LockKeyhole,
  ArrowUpRight,
} from "lucide-react";
import QRCode from "qrcode";
import {
  COLS,
  ROWS,
  shortTime,
  dateLabel,
  duration,
  patternName,
} from "./model.js";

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
        aria-label="Classroom seat map, 7 rows and 6 columns"
      >
        <span />
        {Array.from({ length: COLS }, (_, c) => (
          <span className="grid-label" key={`c${c}`}>
            {c + 1}
          </span>
        ))}
        {Array.from({ length: ROWS }, (_, r) => (
          <div className="seat-row" key={r}>
            <span className="grid-label">{String.fromCharCode(65 + r)}</span>
            {Array.from({ length: COLS }, (_, c) => {
              const index = r * COLS + c;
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

export function ShowTable({
  shows,
  onOpen,
  now,
  empty = "No shows yet. Add your first show in the editor.",
}) {
  return shows.length ? (
    <div className="table-scroll">
      <table className="show-table">
        <thead>
          <tr>
            <th>Show</th>
            <th>Start · UTC</th>
            <th>Duration</th>
            <th>Status</th>
            <th>
              <span className="sr-only">Open show</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {shows.map((show) => (
            <tr key={show.id}>
              <td>
                <button className="table-title" onClick={() => onOpen(show)}>
                  {show.name}
                </button>
                <small>
                  {patternName(show.pattern)} ·{" "}
                  {show.output === "torch" ? "Flashlight" : "Screen color"}
                </small>
              </td>
              <td className="mono">
                {shortTime(`${show.start}Z`)}
                <small className="date-cell">
                  {dateLabel(`${show.start}Z`)}
                </small>
              </td>
              <td>{duration(show)} sec</td>
              <td>
                <Badge kind={show.state}>
                  {show.state === "published"
                    ? Date.parse(`${show.end}Z`) < now
                      ? "Ended"
                      : "Published"
                    : "Draft"}
                </Badge>
              </td>
              <td>
                <button
                  className="icon-button"
                  aria-label={`Open ${show.name}`}
                  onClick={() => onOpen(show)}
                >
                  <ArrowUpRight size={18} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div className="empty-state">{empty}</div>
  );
}

export function QrPanel({ event, onPreview, notify, expanded = false }) {
  const [data, setData] = useState("");
  const url = new URL(window.location.href);
  url.hash = "";
  url.search = "";
  url.searchParams.set("participant", event.id);
  const joinUrl = url.toString();
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(joinUrl, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: "M",
    })
      .then((value) => {
        if (!cancelled) setData(value);
      })
      .catch(() => notify("QR generation is unavailable. Use the join link."));
    return () => {
      cancelled = true;
    };
  }, [joinUrl]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      notify("Demo join link copied.");
    } catch {
      notify("Clipboard unavailable. Select and copy the link below.");
    }
  }
  function download() {
    const a = document.createElement("a");
    a.href = data;
    a.download = "terp-lightshow-event-qr.png";
    a.click();
  }
  return (
    <div className={`qr-panel ${expanded ? "expanded" : ""}`}>
      <div className="qr-image">
        {data ? (
          <img
            src={data}
            alt="QR code for this event's participant preview"
            width="160"
            height="160"
          />
        ) : (
          <QrCode size={120} strokeWidth={1} />
        )}
      </div>
      <h3>One event. One QR code.</h3>
      <p>Participants scan, choose a seat, and join.</p>
      <Badge kind={event.state === "active" ? "active" : ""}>
        {event.state === "active"
          ? "Event open for joins"
          : "Activate to open joins"}
      </Badge>
      <div className="qr-actions">
        <Button icon={Copy} onClick={copy}>
          Copy link
        </Button>
        <Button icon={Download} onClick={download} disabled={!data}>
          Download QR
        </Button>
      </div>
      <input
        className="join-url"
        value={joinUrl}
        readOnly
        aria-label="Demo participant join URL"
        onFocus={(e) => e.target.select()}
      />
      <button className="text-button" onClick={onPreview}>
        Preview participant flow
      </button>
      <small>
        Demo link opens a local participant preview. No phone delivery is
        connected.
      </small>
    </div>
  );
}
