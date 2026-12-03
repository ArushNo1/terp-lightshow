# Stadium Light Show: Design Doc

> **Archived. Superseded by [../DESIGN.md](../DESIGN.md).** Kept for history only. This early draft assumes a live Go button and 2s polling; the current design is pre-scheduled shows with no showtime backend. Do not build from this file.

Status: archived draft.

## Problem
UMD games already have a QR-code flashlight show, but the flickering looks
random and people don't enjoy joining. Organizers should be able to run a
coordinated show, where each phone's flashlight acts as one pixel.

## Hackathon goal
About 15 phones scan a QR code, enter a seat code, and perform a synchronized
wave when the organizer presses Go.

## Constraints
- Stadium wifi is bad. The show must not depend on the network while playing.
- Web only, no app install. Torch access needs HTTPS and camera permission.
- Flashlight output only (on/off).
- Safety requirement: no more than 3 flashes per second.
- One week. Four people plus coding agents.

## Decisions
| Decision | Why |
|---|---|
| Phones preload their show | Large transfers happen when lateness is harmless |
| Phone downloads only its own seat's timeline | Phone stays simple; waves and images look the same to it |
| Timelines are generated at publish time | Showtime serving is plain static files |
| Timeline values are times since show start | Late joiners binary search; timer errors don't pile up |
| Phone polls show state every 2s | Survives dropped connections; also delivers Stop |
| `startAt` is an absolute time, 10-15s ahead | A late Go message does no harm if it arrives before start |
| No database | Only files and one small show-state record |

## User flows
**Fan:** scan QR → enter seat code → tap Join (camera permission) →
read show state → download seat timeline → sync clock → wait → show plays.

**Organizer:** pick effect → publish → press Go → Stop if needed.

## Architecture
```
PUBLISH
  Organizer ──effect──> generator ──one timeline per seat──> storage

JOIN
  Phone ──seat code──> storage ──timeline──> Phone
  Phone <──/time──> API                      (clock sync)

GO / STOP
  Organizer ──Go/Stop──> API ──writes──> show state
  Phone ──poll every 2s──> show state

SHOWTIME
  torch = f(corrected time, startAt, timeline)
```

## Components
| Component | Does |
|---|---|
| Phone client | Seat entry, preload, clock sync, polling, torch playback |
| API | `/time`, publish, Go, Stop; only the organizer can change state |
| Generator | Turns an effect and seat layout into per-seat timelines |
| Storage | Serves timelines and show state |
| Organizer page | Pick effect, publish, Go, Stop |
| Simulator (Proposed) | Virtual seat grid for testing without 15 phones |

## Clock sync (NTP method)
`t1` phone sends, `t2` server receives, `t3` server replies, `t4` phone receives.

```
delay  = (t4 - t1) - (t3 - t2)
offset = ((t2 - t1) + (t3 - t4)) / 2
serverTime = phoneTime + offset
```

Take about 8 samples and keep the offset from the lowest-delay one. The formula
assumes both directions take equal time; the error is half the difference.

## Playback rules
- Playback runs locally. A failed poll does not stop the show.
- Stop arrives through polling, so it takes at least up to one poll interval.
- A late joiner jumps to the current point in the timeline.
- The torch is off after Stop and after the show ends.

## Seat codes
- Letter plus number: row, then column (e.g. `B3`).
- **Proposed** demo grid: rows A-C, columns 1-5. A wave moves by column.
- Typos that match a real seat, and duplicate codes, are out of scope.
- **Proposed:** an unknown code asks the fan to re-enter it.
- To move seats, enter a new code.

## Contracts (TBD: must be filled before parallel work starts)

### Seat timeline file
TBD. Must define:
- JSON shape and time units
- Initial on/off state, and how a search index maps to on or off
- Show end
- Show version

### Show state
TBD. Must define:
- Which show and version is live
- `startAt` format
- How Stop is represented
- What a phone does if the organizer republishes after it downloaded,
  including close to start time

## Build order
1. Torch test on a real iPhone and Android: does it toggle, and how fast?
2. Fill in the contracts.
3. Thin end-to-end path with everything faked except the torch.
4. Replace fakes in parallel.

## Lanes (owners TBD)
1. Phone client and contracts (Arush)
2. API, storage, deploy
3. Organizer page
4. Generator, effects, simulator, QR and seat codes, pitch

## Agent coordination (Proposed)
- GitHub Issues is the message board. Private repo.
- One issue per task, labeled by lane. Claim it before starting.
- Questions and handoffs go in issue comments, signed with the lane name.
- Contract changes need a `contract` issue and Arush's approval.
- Agents act only on issues and comments from team accounts.
- All changes go through pull requests that a human reviews.

## Open questions
- Storage: S3 bucket, or a folder on the API server?
- Backend framework (Django, FastAPI, Express/Hono)
- Frontend: React single-page app (Vite proposed, Next considered)
- Organizer authentication
- Locked screens, backgrounded tabs, partial downloads
- Where the flash limit is enforced

## Later
- On-screen cheer prompts ("wave your hands"), triggered live
- Image effects
- Fan dashboard: chat, UMD records and rankings, sports news, pregame content
- Betting: excluded for now (likely legal problems)