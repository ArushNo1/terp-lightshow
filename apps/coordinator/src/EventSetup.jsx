import { useState } from "react";
import { Check, MapPin, Plus, QrCode } from "lucide-react";
import { Badge, Button, Field, Notice, SectionHead } from "./components.jsx";

export default function EventSetup({ session, sessions, venues, selectSession, createSession, activate }) {
  const [creating, setCreating] = useState(!session);
  const [name, setName] = useState("");
  const [leadTimeS, setLeadTimeS] = useState(15);
  const [section, setSection] = useState("P");
  const [busy, setBusy] = useState(false);
  const chosen = venues.find((v) => v.sectionCode === section);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await createSession({ name: name.trim(), sections: [section], leadTimeS });
      setCreating(false);
      setName("");
    } catch {
      /* Reported by the hook. */
    } finally {
      setBusy(false);
    }
  }
  async function run(action) {
    setBusy(true);
    try {
      await action();
    } catch {
      /* Reported by the hook. */
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Event settings</h1>
          <p>A venue section, an event name, and one QR for everyone.</p>
        </div>
        {!creating && (
          <Button icon={Plus} onClick={() => setCreating(true)}>
            Create new event
          </Button>
        )}
      </div>
      <div className="setup-simple">
        {sessions.length > 1 && !creating && (
          <section className="panel form-panel">
            <Field label="Current event">
              <select value={session?.id ?? ""} onChange={(e) => run(() => selectSession(e.target.value))}>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.state}
                  </option>
                ))}
              </select>
            </Field>
          </section>
        )}
        <section className="panel form-panel">
          {creating ? (
            <form onSubmit={submit}>
              <SectionHead title="Create an event">
                <Badge kind="draft">New event</Badge>
              </SectionHead>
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
              <Field label="Venue section">
                <select value={section} onChange={(e) => setSection(e.target.value)}>
                  {venues.map((v) => (
                    <option key={v.sectionCode} value={v.sectionCode}>
                      {v.sectionCode} · {v.name}
                    </option>
                  ))}
                </select>
              </Field>
              {chosen && (
                <div className="venue-summary">
                  <MapPin size={20} />
                  <div>
                    <strong>{chosen.name}</strong>
                    <p>
                      {chosen.rows} rows × {chosen.cols} columns · {chosen.rows * chosen.cols} seats
                    </p>
                  </div>
                </div>
              )}
              <Field label="Publish cutoff">
                <select value={leadTimeS} onChange={(e) => setLeadTimeS(+e.target.value)}>
                  <option value={15}>Classroom demo · 15 seconds before start</option>
                  <option value={120}>Standard event · 2 minutes before start</option>
                </select>
              </Field>
              <div className="button-row form-actions">
                <Button variant="primary" type="submit" disabled={busy || !name.trim()}>
                  Create event
                </Button>
                {session && (
                  <Button type="button" onClick={() => setCreating(false)}>
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          ) : (
            session && (
              <>
                <SectionHead title="Event details">
                  <Badge kind={session.state}>{session.state === "active" ? "Active" : "Draft"}</Badge>
                </SectionHead>
                <dl className="detail-list">
                  <div>
                    <dt>Event name</dt>
                    <dd>{session.name}</dd>
                  </div>
                  {Object.entries(session.sections).map(([code, s]) => (
                    <div key={code}>
                      <dt>Section {code}</dt>
                      <dd>
                        {s.label} · {s.rows} × {s.cols}
                      </dd>
                    </div>
                  ))}
                  <div>
                    <dt>Publish cutoff</dt>
                    <dd>{session.leadTimeS === 15 ? "15 seconds · Classroom demo" : "2 minutes · Standard event"}</dd>
                  </div>
                </dl>
                {session.state === "draft" ? (
                  <>
                    <Notice>Activate the event to publish shows. You can build drafts before activating.</Notice>
                    <Button className="form-actions" variant="primary" icon={QrCode} disabled={busy} onClick={() => run(activate)}>
                      Activate event
                    </Button>
                  </>
                ) : (
                  <div className="activation-status">
                    <Check size={18} />
                    <div>
                      <strong>Event activated</strong>
                      <p>Fans join with this event's QR code and get every published show.</p>
                    </div>
                  </div>
                )}
              </>
            )
          )}
        </section>
      </div>
    </>
  );
}
