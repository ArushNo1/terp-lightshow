import { Plus } from "lucide-react";
import { Badge, Button, Notice } from "./components.jsx";
import { dateLabel, shortTime } from "./model.js";

export default function Dashboard({ session, shows, presets, now, navigate, openShow, newShow, deleteShow }) {
  if (!session)
    return (
      <section className="create-show-prompt">
        <h1>Create an event to get started</h1>
        <p>An event is one game: one QR code for fans, holding all of that game's shows.</p>
        <Button variant="primary" onClick={() => navigate("setup")}>
          Create event
        </Button>
      </section>
    );
  const upcoming = shows.filter((show) => Date.parse(show.endUtc) > now);
  const past = shows.filter((show) => Date.parse(show.endUtc) <= now);
  return (
    <div className="current-show-overview">
      <div className="page-heading">
        <div>
          <h1>{session.name}</h1>
          <p>
            A show is one timed light show. Fans' phones play every published show at its start time.
          </p>
          <p>
            {shows.filter((s) => s.state === "published").length} published · {shows.filter((s) => s.state === "draft").length} drafts
          </p>
        </div>
        <div className="button-row">
          <Button variant="primary" icon={Plus} onClick={() => newShow()}>
            Create show
          </Button>
        </div>
      </div>
      {session.state !== "active" && (
        <Notice>
          Activate the event in{" "}
          <button className="inline-link" onClick={() => navigate("setup")}>
            Settings
          </button>{" "}
          before publishing. Fans only see published shows.
        </Notice>
      )}
      {shows.length === 0 ? (
        <section className="create-show-prompt">
          <h2>No shows yet</h2>
          <p>Create a show or start from a template below.</p>
        </section>
      ) : (
        [["Upcoming", upcoming], ["Ended", past]].map(
          ([title, list]) =>
            list.length > 0 && (
              <section className="panel show-list" key={title}>
                <h2>{title}</h2>
                <ul>
                  {list.map((show) => (
                    <li key={show.id}>
                      <div>
                        <strong>{show.name}</strong>
                        <small className="mono">
                          {dateLabel(show.startUtc)} · {shortTime(show.startUtc, false)} to {shortTime(show.endUtc)}
                        </small>
                      </div>
                      <Badge kind={show.state}>{show.state === "published" ? "Published" : "Draft"}</Badge>
                      <div className="button-row">
                        <Button onClick={() => openShow(show)}>{show.state === "published" ? "View" : "Edit"}</Button>
                        {show.state === "draft" && <Button onClick={() => deleteShow(show)}>Delete</Button>}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ),
        )
      )}
      <section className="show-presets" aria-label="Show templates">
        <h2>Start from a template</h2>
        <div className="preset-buttons">
          {presets.map((preset) => (
            <Button key={preset.id} onClick={() => newShow(preset)}>
              {preset.name}
            </Button>
          ))}
        </div>
      </section>
    </div>
  );
}
