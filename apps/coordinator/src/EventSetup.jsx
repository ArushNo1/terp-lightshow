import { useState } from "react";
import { Check, MapPin, Plus, QrCode } from "lucide-react";
import {
  Badge,
  Button,
  Field,
  Notice,
  QrPanel,
  SeatGrid,
  SectionHead,
} from "./components.jsx";

export default function EventSetup({
  state,
  createEvent,
  activate,
  participant,
  notify,
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [leadTime, setLeadTime] = useState(15);
  const [error, setError] = useState("");
  function submit(e) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Enter an event or game name.");
      return;
    }
    createEvent(name.trim(), leadTime);
    setCreating(false);
    setName("");
    setError("");
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">BEFORE THE ROOM JOINS</div>
          <h1>Event setup</h1>
          <p>A venue, an event name, and one QR for everyone.</p>
        </div>
        {!creating && (
          <Button icon={Plus} onClick={() => setCreating(true)}>
            Create new event
          </Button>
        )}
      </div>
      <div className="setup-layout">
        <section className="panel form-panel">
          <SectionHead title={creating ? "Create an event" : "Event details"}>
            <Badge kind={creating ? "draft" : state.event.state}>
              {creating
                ? "New event"
                : state.event.state === "active"
                  ? "Active"
                  : "Draft"}
            </Badge>
          </SectionHead>
          {error && <Notice error>{error}</Notice>}
          {creating ? (
            <form onSubmit={submit}>
              <Field label="Event or game name">
                <input
                  autoFocus
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Terps classroom light show"
                  required
                />
              </Field>
              <Field label="Venue layout">
                <select defaultValue="classroom">
                  <option value="classroom">
                    UMD Toll Physics Building · Classroom
                  </option>
                </select>
              </Field>
              <div className="venue-summary">
                <MapPin size={20} />
                <div>
                  <strong>Classroom demo</strong>
                  <p>7 rows × 6 columns · 42 seats · One section</p>
                </div>
              </div>
              <Field label="Publish cutoff">
                <select
                  value={leadTime}
                  onChange={(e) => setLeadTime(+e.target.value)}
                >
                  <option value={15}>
                    Classroom demo · 15 seconds before start
                  </option>
                  <option value={120}>
                    Standard event · 2 minutes before start
                  </option>
                </select>
              </Field>
              <Notice>
                Creating an event replaces this browser's current demo event and
                its local shows. Nothing is changed on a server.
              </Notice>
              <div className="button-row form-actions">
                <Button variant="primary" type="submit">
                  Create event
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setError("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <>
              <dl className="detail-list">
                <div>
                  <dt>Event name</dt>
                  <dd>{state.event.name}</dd>
                </div>
                <div>
                  <dt>Venue</dt>
                  <dd>{state.event.venue}</dd>
                </div>
                <div>
                  <dt>Section code</dt>
                  <dd className="mono">{state.event.section}</dd>
                </div>
                <div>
                  <dt>Layout</dt>
                  <dd>7 rows × 6 columns · 42 seats</dd>
                </div>
                <div>
                  <dt>Publish cutoff</dt>
                  <dd>
                    {state.event.leadTime === 15
                      ? "15 seconds · Classroom demo"
                      : "2 minutes · Standard event"}
                  </dd>
                </div>
              </dl>
              {state.event.state === "draft" ? (
                <>
                  <Notice>
                    Activate the event to open participant joins. You can build
                    show drafts before activating.
                  </Notice>
                  <Button
                    className="form-actions"
                    variant="primary"
                    icon={QrCode}
                    onClick={activate}
                  >
                    Activate event
                  </Button>
                </>
              ) : (
                <div className="activation-status">
                  <Check size={18} />
                  <div>
                    <strong>Event activated</strong>
                    <p>Participants can join using this event's QR code.</p>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
        <section className="panel">
          <SectionHead
            title={creating ? "Venue layout" : "Event QR code"}
            subtitle={
              creating
                ? "Proposed classroom seating arrangement."
                : "Display this at the entrance or on a projector."
            }
          />
          {creating ? (
            <SeatGrid occupied={[]} />
          ) : (
            <QrPanel
              expanded
              event={state.event}
              onPreview={participant}
              notify={notify}
            />
          )}
        </section>
      </div>
      <section className="workflow-guide">
        <h2>The event workflow</h2>
        <div>
          {[
            {
              name: "Create & activate",
              text: "Name the event and open the room for joins.",
            },
            {
              name: "Build & preview",
              text: "Pick a pattern, one output, and safe timing.",
            },
            {
              name: "Schedule & publish",
              text: "Set UTC bounds and publish before the cutoff.",
            },
            {
              name: "Monitor the room",
              text: "Follow the schedule, activity, and seat coverage.",
            },
          ].map((step, i) => (
            <div key={step.name}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              <h3>{step.name}</h3>
              <p>{step.text}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
