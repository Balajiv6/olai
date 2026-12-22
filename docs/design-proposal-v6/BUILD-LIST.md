# BUILD LIST: what gets built from the mockups (read this first)

The numbered mockup files overlap because they were drawn in rounds. **This file is the single source of truth**:
it says which frames are built, how they fit together, and which are superseded. If this file and a mockup disagree,
this file wins. Detailed behaviour lives in `docs/PRD-olai-next.md`.

## Goals: four reusable pieces, used by three areas (Finance, Fitness, Personal)

There is **one goal model and one set of screens**. The area only changes the label and the progress source.

| # | Piece | What it is | Built from (frames) |
|---|---|---|---|
| G1 | **Area goal list** with **List \| Timeline** switch | Finance = the Savings screen (This year / Long term groups). Fitness = Fitness goals section. Personal = Planner > Goals (user-named categories). | List: 06-A (Finance), 08-A (Fitness), 07-A (Personal). Timeline: 14-E, 14-F, 14-G, 14-H (same component in every area) |
| G2 | **Goal detail** | Header chips, progress (style = measured, milestone or habit), **Plan** section, linked tasks, Update progress. | Style variants: 06-B milestone, 08-D measured, 08-C habit. Plan section: 15-A, 15-B, 15-C |
| G3 | **Add / edit goal sheet** | Name, target, horizon (This year / Long term + date); Personal also picks its category; Fitness picks the metric. | 06-C (Finance), 07-B (Personal and Fitness use the same sheet) |
| G4 | **Plan builder** | Steps with a month or date and a kind: Step, Task (makes a to-do), Amount, Target. Templates. | 15-D add step, 15-E template, 15-F how progress moves |
| G5 | **Year-end review and history** | Achieved, carry over, drop. | 07-C, 07-D |

### Savings only (Finance > Savings)
| # | Piece | Built from |
|---|---|---|
| S1 | Month card: "I can save" + split bar by goal + Unallocated | 14-A (dark), 14-A2 (light) |
| S2 | Allocate sheet (stepper per goal, Split evenly, Clear all, over-allocated warning) | 14-B, 14-B2, 14-C |
| S3 | Month x goal grid (planned over saved, sticky month and total) | 14-D, 14-D2 |

**One source of data:** Savings "Amount" plan steps (G4) *are* the allocation cells (S2/S3) and the existing monthly
savings plan. Nothing is entered twice.

## Superseded or changed (do not build as drawn)
- `06-goals-finance` frame B shows progress from linked tasks only: build G2 with the Plan section (15) instead.
- `07-goals-planner` frame A is built as the Personal instance of G1, with the same List | Timeline switch.
- Every frame's header still shows the old icon set: build the **new header** (see 16-profile when ready): avatar
  and logout on the left, name centre, amounts eye and bell on the right. **No sun/moon and no calendar shortcut.**
- 15's House plan lists one row per month: build a **single "monthly amount" rule row** that expands into months
  (decision recorded; change only if the owner says otherwise).
- Over-allocation only warns (does not block Save), per 14-C.

## Other screens (built as drawn, no overlap)
01 header states, 02 dashboard, 03 calendar (Upcoming, Month, Dates, add sheet), 04 calendar forms, 05 tasks with goal
chip, 08-B Health permission, 09 settings (AI card is a preview only, off by default), 10 share with family,
11 erase everything, 12 onboarding, 13 lock and privacy shield, 16 profile and header (when approved).

## Build order (one P0 at a time, web first)
1. Brand single source + header and profile (16) -> 2. Privacy mode + appearance -> 3. Data lifecycle (encrypted export,
share, erase) -> 4. Calendar -> 5. Goals G1 to G5 and Savings S1 to S3 (shared components first) -> 6. Onboarding,
Health. Swift parity last.
