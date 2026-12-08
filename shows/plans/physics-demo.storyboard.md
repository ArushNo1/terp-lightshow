# Physics demo show: storyboard

Plan: `shows/plans/physics-demo.plan.json` (show `physics-demo`, 58 s of events inside a 60 s window). Section P only: 25 seats, 5 rows by 5 columns, the final grid size for the demo room (#81). The start and end times are placeholders for a future date, the coordinator reschedules.

| Time (s) | Step / pattern | What the room sees | Intent |
| --- | --- | --- | --- |
| 0 - 1.5 | none | Dark | Let the room settle and make the first light an event. |
| 1.5 - 12.7 | 3 x `ripple` from the middle seat (row 2, col 2), 4 s apart, ring width 1, 1.2 cells/s | A ring of light grows out from the middle and passes over the whole room, three times | Slow, wide, readable from the back. Teaches the audience that position matters. |
| 12.7 - 15.5 | none | Dark | Reset between ideas. |
| 15.5 - 20.9 | `rowByRow` down, step 0.9 s, on 1.8 s | A two-row band slides front to back | First coordinated move, whole rows at once. |
| 20.5 - 25.9 | `rowByRow` up | The band returns back to front; its first row overlaps the last row of the down pass, so the back row stays lit through the turn | Repeat in reverse so a late or missing phone gets a second chance. |
| 25.5 - 29.7 | `colByCol` right, step 0.7 s, on 1.4 s | A vertical band moves left to right | Changes the axis so the eye resets. |
| 30.2 - 34.4 | `colByCol` left | The band returns right to left | Same reason as the rows. |
| 34.4 - 35.5 | none | Dark | Short breath before the snake. |
| 35.5 - 49.9 | `snake`, serpentine, length 9, step 0.3 s, 2 loops | A band of 9 seats (over a third of the room) weaves back and forth through the rows, twice | The showpiece: one moving shape instead of many. Length 9 keeps it reading as a band even with seats missing. |
| 49.9 - 53.0 | none | Dark | The dark beat that makes the finale land. |
| 53.0 - 58.0 | `rowByRow` with 1 ms step, on 5 s | Every seat lights together, holds 5 s, then everything goes off | Finale: everyone is lit at once, then clean silence. |
| 58.0 - 60 | none | Dark | Margin inside the plan window. |

No seat turns on twice within 334 ms, so the intended look never depends on the compiler coalescing pulses.

## Robustness to 20 to 30 percent of phones missing

Every move is a whole row, column, ring or a 9 seat band, so a missing phone makes a small hole in a large shape instead of breaking the idea. The rows and columns are played in both directions, and the ripple three times, so a phone that is late for one pass is usually back for the next. The dark beats are real silence, not dependent on any single phone. Measured with `node scripts/demo-robustness.mjs shows/payloads/physics-demo.json 0.3 <seed>`: at each segment's peak moment, with 8 of the 25 seats (30 percent, seeded) removed, seed 86 leaves ripples 10 of 17 remaining seats lit (16 of 25 in the full room), sweeps 9 of 17 (10 of 25), snake 8 of 17 (9 of 25) and finale 17 of 17 (25 of 25). Across seeds 1 to 200 the worst case at the peak was ripples 8, sweeps 3, snake 2 and finale 17 of the 17 remaining seats, with means 10.8, 6.7, 6.0 and 17.0.

## How it ends

The snake finishes its second loop, then the room is dark for 3.1 s. The finale lights every seat together, holds for 5 s, then every seat goes off at 58.0 s and nothing else happens. It is the only moment all seats are lit, so a 30 percent loss still gives all of the remaining phones the same light at the same time, and the clean cut-off tells the audience it is over.
