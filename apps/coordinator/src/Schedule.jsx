import { useState } from "react";
import { Plus, Search, CalendarDays, LockKeyhole } from "lucide-react";
import { Button, Notice, ShowTable } from "./components.jsx";
import { parseUtc } from "./model.js";

export default function Schedule({ state, now, newShow, openShow }) {
  const [filter, setFilter] = useState("All shows");
  const [query, setQuery] = useState("");
  const [date, setDate] = useState("");
  const sorted = [...state.shows].sort(
    (a, b) => parseUtc(a.start) - parseUtc(b.start),
  );
  const shows = sorted.filter(
    (s) =>
      (filter === "All shows" ||
        (filter === "Drafts"
          ? s.state === "draft"
          : s.state === "published")) &&
      s.name.toLowerCase().includes(query.toLowerCase()) &&
      (!date || s.start.slice(0, 10) === date),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">PLAN AHEAD</div>
          <h1>Event schedule</h1>
          <p>Scheduled in UTC. Published ahead of time. Played locally.</p>
        </div>
        <Button variant="primary" icon={Plus} onClick={newShow}>
          Add show
        </Button>
      </div>
      <div className="schedule-summary">
        <CalendarDays size={22} />
        <div>
          <strong>{state.event.name}</strong>
          <p>
            {state.shows.filter((s) => s.state === "published").length}{" "}
            published shows ·{" "}
            {state.shows.filter((s) => s.state === "draft").length} drafts
          </p>
        </div>
        <span className="timezone">ALL TIMES UTC</span>
      </div>
      <Notice>
        <strong>Publish before the cutoff.</strong> This event uses a{" "}
        {state.event.leadTime === 15
          ? "15-second classroom"
          : "2-minute standard"}{" "}
        lead time. Drafts lock after their cutoff. Published shows are
        immutable, and overlapping published times are rejected.
      </Notice>
      <section className="panel schedule-panel">
        <div className="schedule-toolbar">
          <div className="tabs" aria-label="Filter shows">
            {["All shows", "Published", "Drafts"].map((tab) => (
              <button
                key={tab}
                className={tab === filter ? "selected" : ""}
                onClick={() => setFilter(tab)}
                aria-pressed={tab === filter}
              >
                {tab}
                <span>
                  {
                    state.shows.filter(
                      (s) =>
                        tab === "All shows" ||
                        s.state === (tab === "Drafts" ? "draft" : "published"),
                    ).length
                  }
                </span>
              </button>
            ))}
          </div>
          <div className="schedule-filters">
            <label className="search-field">
              <Search size={17} />
              <input
                type="search"
                placeholder="Search shows"
                aria-label="Search shows"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <input
              type="date"
              aria-label="Filter by UTC date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>
        <ShowTable
          shows={shows}
          onOpen={openShow}
          now={now}
          empty="No shows match these filters."
        />
        <div className="table-footer">
          <span>
            {shows.length} {shows.length === 1 ? "show" : "shows"}
          </span>
          <span>
            <LockKeyhole size={13} /> Published shows are locked
          </span>
        </div>
      </section>
      <div className="schedule-guidance">
        <div>
          <h3>Fixed start. Fixed end.</h3>
          <p>
            Phones use the published UTC schedule. There is no live start
            button, and output turns off at the end.
          </p>
        </div>
        <div>
          <h3>Complete publication only.</h3>
          <p>
            A show enters the schedule only after every seat timeline is ready.
            Failed publication leaves the show as a draft.
          </p>
        </div>
        <div>
          <h3>Need to change a show?</h3>
          <p>
            Duplicate a published show and schedule a new time. Edits to library
            presets affect future shows only.
          </p>
        </div>
      </div>
    </>
  );
}
