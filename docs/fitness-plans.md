# Fitness: diet and workout plans

Estimates for healthy adults, **not medical advice**. Food values are approximate generic values per 100 g.

## Where it lives
- Data: `AppData.fitnessPlan` (`diet`, `training`, `log`), optional. Types in `client/src/types` (`FitnessPlanData`).
- Logic (pure, unit-tested): `client/src/utils/diet/` `energy.ts` (calculator), `foods.ts` (food table, totals), `plan.ts` (day mapping, dated targets, set log, cardio), `sanitize.ts` (import whitelist and plan file), `templates.ts`, `bridge.ts` (feeds the rings, coach and "Today's plan").
- UI: Fitness page tiles `Today's progress` (steps, water, calories, workout, weight), `Your daily targets` (opens the one Targets sheet with the calculator), weight to target, `Today's plan` (Edit opens the Plans sheet: Diet and Workout tabs, plan file import/export), `This week` (with the week split).

## Formulas
- BMR (Mifflin-St Jeor): `10 kg + 6.25 cm - 5 age + 5` (male) or `- 161` (female).
- NEAT from steps: `0.04 kcal/step x kg / 70` (0.04 at 70 kg, linear in weight).
- Exercise: `kcal per session x sessions per week / 7`. Session estimate: `(MET - 1) x kg x hours`, strength 3.5 / 5 / 6 MET (net of resting, BMR already counts it).
- TEF = 10% of intake, solved: `intake = (BMR + NEAT + exercise) / 0.9`, TDEE = intake. A coach's sheet that rounds TEF to a fixed number (e.g. 200) comes out about 2% lower; `tdee({ tefKcal })` reproduces such a sheet exactly (worked example 83 kg, 179 cm, 36 y, male, NEAT 180, exercise 250: BMR 1774, TDEE 2404 with TEF 200, 2449 solved).
- Goal kcal (rounded to 10): cut = TDEE x (1 - 10..25%, default 15%), maintain and recomposition = TDEE, lean gain = +10%.
- Macros: protein 2.2 (cut) / 2.0 (recomp) / 1.8 (lean gain) / 1.6 (maintain) g/kg, fat 0.8 g/kg (floor 0.6), carbs = the rest (4/4/9 kcal per g). Whole grams; within 2 kcal of the target; never negative.

## Limits and warnings
- Adults only: under 18 shows a message and no result. Ranges: age 18-100, height 120-230 cm, weight 35-300 kg, steps 0-60000, sessions 0-14/week, 0-1500 kcal/session.
- Floor 1500 kcal (men) / 1200 kcal (women) with a warning; warnings for protein above 2.5 g/kg and fat below 0.6 g/kg.
- Targets are effective-dated (`diet.targets[]`, `from: YYYY-MM-DD`): saving from today never changes earlier days.

## Plan file (import / export)
JSON, at most 2 MB, validated by the same whitelist as backups (unknown fields dropped, ids `[A-Za-z0-9_-]{1,40}`, names 80 chars, notes 300, max 14 diet days x 10 meals x 30 items, 300 own foods, 14 training days x 40 exercises, 52 cardio weeks, grams 0.1-2000, per 100 g at most 900 kcal and protein+carbs+fat at most 100 g; items pointing at an unknown food are dropped). Import previews counts first; it replaces diet days, own foods and the training plan, merges targets by date and keeps the set log. Export never contains the set log. Not part of "Share with family".

```json
{ "kind": "fitness-plan", "v": 1,
  "diet": { "mapping": "weekday",
    "customFoods": [{ "id": "my-curry", "name": "House curry", "kcal": 150, "proteinG": 10, "carbsG": 8, "fatG": 9 }],
    "days": [{ "id": "day1", "name": "Day 1", "meals": [
      { "id": "d1-b", "name": "Breakfast", "time": "08:00", "items": [{ "foodId": "oats", "grams": 50 }, { "foodId": "my-curry", "grams": 150 }] }] }] },
  "training": { "name": "Push pull legs", "cardioStart": "2030-01-07",
    "days": [{ "id": "push", "name": "Push", "weekdays": [1, 4],
      "exercises": [{ "id": "e1", "name": "Bench press", "sets": 4, "reps": "6-10", "restSec": 120, "notes": "Slow down" }] }],
    "cardio": [{ "week": 1, "minutes": 30, "speed": 4, "incline": 15 }] } }
```
Diet days map to weekdays (Day 1 = Monday) or rotate from `cycleStart`. Set ticks are logged per date with the exercise name copied, so later edits never rewrite history.

## Not verified
Food values are generic approximations, not lab data. MET and per-step factors are population averages. Not checked by a dietitian. No PDF export of plans (the old workout PDF went with the old Workout sheet).
