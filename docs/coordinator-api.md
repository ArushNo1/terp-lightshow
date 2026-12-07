# Classroom coordinator API proposal

This is an implementation plan. The existing compiler emits [payload v1](payload-schema.md). The examples below describe a proposed successor and use relative milliseconds for seat events and absolute UTC for scheduling.

## Run the venue endpoint locally

From the repository root, use Python 3 to create an isolated environment and start the API on loopback.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8001
```

In another terminal, request the venue list with `curl -fsS http://127.0.0.1:8001/api/venues`, or open `http://127.0.0.1:8001/docs` for the interactive API docs. The response is an array with one entry per demo section in `shows/venue.json`. An entry has `id` (for example, `demo-A`), `name`, `rows`, `cols`, and `sectionCode`. The current venue list uses the demo fixture. The classroom layout and remaining routes are described below.

To run the API test:

```sh
.venv/bin/python -m pip install -r backend/requirements-dev.txt
.venv/bin/python -m unittest backend.test_venues
```

## From editor to classroom

One coordinator opens the desktop/laptop route `/coordinator`, selects the UMD Toll Physics Building classroom and activates the game. Its QR opens the fan page for that session. The editor shows a 7-row by 6-column preview. The coordinator chooses a preset such as a row sweep, chooses flashlight or screen color, adjusts timing, direction and color as applicable, previews the result, and schedules a fixed start and end. Presets describe how to generate a pattern. One published show has one output type.

**Timing rule.** A draft can be added, edited or published while the server's UTC time is at or before `startUtc - leadTime`. The default lead time is 120 seconds. The demo uses 15 seconds for up to 35 people. The API checks both the existing and proposed start on edits so moving the start cannot unlock a frozen draft. Publishing commits one immutable version immediately. Even before the cutoff, later edits to a preset apply only to future shows. A draft that misses the cutoff stays unpublished. For a noon classroom show, publish by 11:59:45. A phone that fetches at 11:59:46 can disconnect and still start at noon.

Publishing compiles all 42 seats, validates their timelines, and writes every seat file to a new immutable path. Commit the publication record and expose its URLs in the schedule only after every write succeeds and the cutoff still holds. On failure leave the draft unpublished and the partial files unreachable from the schedule. A repeated publish of an already published draft returns the same publication. Reject overlapping published shows in a session, including concurrent publication attempts, so a phone always knows which output to run.

On the `FRONT-END-mock` branch, `src/main.jsx` takes the fan from welcome to section to seat. **Choose!** opens the final `show` page with the buttons. In the classroom the single section is the room. Resolve the seat to zero-based row 0–6 and column 0–5. Entering that final page requests the schedule and caches only that seat’s files. Honor the photosensitivity acknowledgment before joining playback. While online and waiting, refresh the schedule to discover newly published shows. Default to the next two unexpired shows, including one already underway. Deduplicate downloads by publication and seat, evict expired files first, and prioritize the nearest show if storage is tight. Changing seats invalidates the old seat selection.

## HTTP contract

Proposed JSON routes are relative to `/api`. Demo routes allow one coordinator per event and anonymous fan access without accounts or authentication. This trust model is for the classroom deployment.

| Method and path | Request and result |
|---|---|
| GET /venues | List layouts with ID, name, rows, columns and section code. |
| GET /presets, POST /presets, PATCH /presets/{id} | List, create or edit a named generator, output type and default parameters. |
| POST /sessions | Accept a venue ID and game name. Return 201 with session ID and QR join URL. |
| POST /sessions/{id}/activate | Open the game for joins. Repeating activation returns the active session. |
| POST /sessions/{id}/shows | Create a draft from a preset ID, parameter overrides, name and UTC bounds. Snapshot preset settings into the draft. Return 201 with show ID. |
| PATCH /shows/{id} | Edit a draft before cutoff. Return the updated draft. |
| POST /shows/{id}/preview | Compile the draft against its layout and return the full seat map for the editor. |
| POST /shows/{id}/publish | Validate, partition and commit. Return the show ID, publication ID and UTC bounds. |
| GET /sessions/{id}/schedule?row=2&col=4 | Return up to two published entries sorted by start. Each has ID, type, UTC bounds and the immutable static URL for just this seat. An empty list means wait. |
| PUT /sessions/{id}/coverage/{row}/{col} | Record a seat check-in on confirmation. Retries update the same occupied cell. |
| GET /sessions/{id}/summary | Return session state, occupied seat count, grid coverage and ordered activity. |

Use 404 for unknown resources, 422 for bad coordinates, unsafe events or invalid timing bounds, and 409 for cutoff, overlap, inactive session joins or edits to published shows. Return a machine-readable reason, e.g. `{"code":"cutoff_passed"}`. Keep schedule responses fresh and allow long-lived caching of immutable seat URLs.

## Compiled data

Excerpt of a coordinator preview with two neighboring seats. Each array is sorted by elapsed milliseconds. The compiler emits all cells, including empty timelines for dark seats.

```json
{
  "version": 2,
  "type": "torch",
  "name": "Classroom sweep",
  "id": "show-12",
  "startUtc": "2026-12-09T17:00:00Z",
  "endUtc": "2026-12-09T17:00:10Z",
  "seats": {
    "2,4": [{"time": 1000, "action": "on"}, {"time": 1200, "action": "off"}],
    "2,5": [{"time": 1300, "action": "on"}, {"time": 1500, "action": "off"}]
  }
}
```

The static file for seat (2,4) contains everything its phone needs to play offline.

```json
{
  "version": 2,
  "type": "torch",
  "name": "Classroom sweep",
  "id": "show-12",
  "startUtc": "2026-12-09T17:00:00Z",
  "endUtc": "2026-12-09T17:00:10Z",
  "seat": "2,4",
  "events": [{"time": 1000, "action": "on"}, {"time": 1200, "action": "off"}]
}
```

For type `screenColor` each event sets an absolute color, e.g. `{"time":1000,"color":"#E21833"}`. Begin dark, choose the last event at or before corrected elapsed time on resume or late join, and turn output off at end or local Stop. Reuse the existing [playback clock and guard](playback.md). Enforce the three-flashes-per-second limit at compile time and on the phone, including screen output. For the first color implementation, conservatively space all visible color changes at least 334 ms apart. The desktop preview should surface validation errors before publish.

## Persistence

A single SQLite database is sufficient for the proposed single-service demo. Store fan downloads on static storage. The relational records below identify what each implementation needs to read or write.

| Record | Fields and relationships |
|---|---|
| venues | id, name, section code, rows, cols, layout JSON |
| presets | id, name, generator, output type, parameters JSON, updated UTC |
| sessions | id, venue ID, layout snapshot, name, state, activation UTC, lead time in seconds |
| shows | id, session ID, source preset ID, name, output type, frozen generator parameters, start UTC, end UTC, state |
| publications | id, unique show ID, publish UTC, format version, immutable file prefix and seat index. Store the compiled map and per-seat JSON at that prefix. |
| coverage | Composite primary key (session ID, row, col), first and latest check-in UTC |
| activity | id, session ID, optional show ID, event kind, UTC time, detail. Record activation, first seat check-in and publication with their corresponding state changes. |
| audio assets (future) | Reserve asset ID, name, media type and storage key. Audio file storage, output device, timing and routes are deferred. |

Seat coverage counts distinct selected cells over the session. Two people choosing the same cell count once, and moving seats can leave a previous check-in behind. This is an estimate of participation. Exact device counts or current presence would require another signal. A possible future coordinator Stop could reach connected phones on a best-effort basis. Local Stop and the fixed end time work offline.

## Classroom acceptance walkthrough

Activate one session and scan its QR on two phones. Select neighboring cells and enter the button page. Publish a sweep before the cutoff and confirm the phones receive different seat files for the same UTC window. Disconnect both phones and observe the staggered outputs. Reconnect and reload one seat, then confirm the coverage count remains two. Attempt to edit the published show and to add a separate draft inside the cutoff. Expect a 409 in both cases. Repeat with a screen-color preset and verify dark output after the end time.
