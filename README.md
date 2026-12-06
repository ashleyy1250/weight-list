# Weight List

A mobile-first workout-plan app (prototype). Build progressive-overload plans, run several at once, log your sets, and review your form on video. Everything runs in the browser with no backend and no paid APIs. All data stays on the device.

```bash
npm install
npm run dev        # http://127.0.0.1:5174
npm test           # core logic tests (node)
npm run build      # production build → dist/
```

## Features

### Plan generator
- **Inputs:** target area (glutes, all lower body, abs/core, all upper body, back, chest, shoulders, arms, cardio, full body), frequency 1–6x/week with the exact weekdays, duration (4/6/8/12 weeks or custom), equipment (multi-select: full gym, home/bodyweight, dumbbells, kettlebell, bands, barbell, bench, cable, Smith machine, selectorized machines, pull-up bar, treadmill/bike/rower), experience level, optional bodyweight, lb/kg, start date.
- Glute plans put one exercise from each category on every day: a thrust or bridge, a squat or lunge, a hinge, and an abduction or kickback. When a category has nothing eligible it is skipped or filled from the nearest category. Other days per week use a different exercise from each category when they can. Other targets use a slot system (lower body mixes squats, hinges, lunges, thrusts, leg isolation and calves). Favorites are preferred, and excluded or limitation-flagged moves stay out. The preview lists every exercise that was filtered out and why.
- **Starting weights** scale with experience and bodyweight, rounded to real plate or dumbbell steps. The UI labels them as suggestions.

### Progressive overload
- **Weighted lifts:** double progression. Reps climb through the range (for example 6 → 8 → 10), then the weight goes up by the item's increment and reps reset. You can switch an item to linear load (+weight every week).
- **Bodyweight/band moves** add reps, and roll into an extra set at 20 reps. **Holds and carries** add seconds. **Steady cardio** adds minutes. **Intervals** add rounds.
- **8+ week plans** add a set to compound lifts in the second half.
- **Optional deload:** every 4th week on plans of 6+ weeks (never the last week). Deload weeks use −10% weight, −1 set and bottom-of-range reps, and they don't count toward progression.
- A **week-by-week grid** shows the target for every exercise in every week.

### Editing
- Swap exercises (suggestions use the same movement pattern and respect your limitations; hidden options show their reason and a "use anyway" button), add, remove and reorder them, rename session days, and add extra days.
- Edit start weight, sets, rep range, weekly increment, rest, progression mode and notes. Change plan days, duration, start date, deload, color, or pause/resume a plan.

### Multiple plans
- Any number of plans can run at once. **Today** combines them into one schedule: a Mon–Sun strip with a colored dot per plan (filled once logged), the sessions due that day from every active plan with their week-specific targets, and a "this week across plans" tracker. You can browse past and future weeks.

### Exercise library
- **132 built-in exercises.** Each is tagged with target areas, muscles, movement pattern, equipment, difficulty, joint stress (knee, lower back, shoulder, wrist, hip, impact), plus "lying on back" and "crunch-style flexion" flags.
- Search, filter by area and equipment, favorite, exclude, and add custom exercises (with their own tags, joint stress and cues, used by the generator and swaps).

### Limitations
- **Presets:** bad knees, lower back pain, shoulder issues, wrist pain, hip pain, no jumping/high impact, and pregnancy/postpartum (conservative). Free-text notes suggest matching presets but never turn them on automatically.
- The generator, swap suggestions and library all filter on these. Hidden exercises show the reason (for example "Bad knees: high knee stress"). Moderate-stress moves stay visible with a caution.
- The UI says clearly that this is general guidance, not medical advice.

### References
- Every exercise gets a default YouTube search link.
- You can add YouTube links (embedded with youtube-nocookie), any other link, photos (compressed to JPEG ≤1280 px) and video clips (≤80 MB). Media is stored in **IndexedDB**, not localStorage.

### Set tracking
- Log each set's weight, reps/seconds/minutes/rounds, optional RPE, a done checkbox and notes. Each exercise shows this week's target and **what you did last time**. Ticking a set starts a rest timer.
- **Logged results shape the next suggestion:**
  - Hit every rep: progress.
  - Missed reps: hold the same weight.
  - Missed by 3+ reps per set on average: drop about 10%.
  - "Shift plan ±X" applies the change to all later weeks.
- **Progress tab:** estimated 1RM (Epley) or best reps/time chart per exercise, a history table, and weekly and total stats.

### Form video and feedback
- Record in the app with the camera (getUserMedia + MediaRecorder, front/back flip), or use the phone's camera app or upload a clip (`<input type=file accept=video/* capture>`). Clips are saved in IndexedDB and attached to the exercise (and session date).
- Playback at 0.25x, 0.5x and 1x, with frame-by-frame stepping and looping.
- **Form checklist per exercise:** key cues to tick and common mistakes to flag, plus notes and a summary score. Saved per video.
- **Pose check (beta, off by default):** on-device MoveNet (TensorFlow.js, loaded from jsDelivr on first use, about 5 MB). The video never leaves the device. Heuristics:
  - **Squat:** min knee angle → depth, torso lean, knee/ankle width ratio (knee-cave check from front or back view), rep count.
  - **Lunge/split squat:** front-knee depth and torso angle.
  - **Hip hinge (RDL, deadlift, swing):** hinge depth (torso angle), knee bend ("you're squatting it"), lockout.
  - **Hip thrust/bridge:** hip extension at lockout, shin angle.
  - **Push-up:** elbow depth, sagging or piking hips.
  - Shows the key frame with a skeleton overlay. The UI says clearly that the results are approximate.

### Data
- Export and import a JSON backup (media not included), load clearly labeled **sample plans** for a demo, reset everything. Shows how much storage is in use.

## What was verified
- `npm test`: 19 node tests covering plan generation for every target, equipment filtering, variety between days, double progression, deloads, bodyweight/time/cardio/interval progression, extra sets, load scaling, limitation filtering (knees, impact, pregnancy, lower back), exclusions and favorites, swap options, log-based suggestions, combining multiple plans into one schedule, plan-week math, free-text hints, e1RM, and the pose heuristics on synthetic keypoints.
- `npm run build` passes.
- `scripts/screenshots.mjs` drives the built app in headless Chrome at 390×844, with the date mocked to Mon Nov 16 and then Mon Nov 23, 2026. It builds 3 plans through the UI, logs two sessions, applies limitations, adds references, uploads a real squat clip, runs the pose beta, and records with Chrome's fake camera. No page errors. Screenshots are in `screenshots/`.
- **Pose beta on real footage** (Wikimedia Commons clips in `scripts/fixtures/` — not committed, see [Test fixtures](#test-fixtures)):
  - "Squat – exercise demonstration video" by FitnessScape, CC BY 3.0: 2 reps detected, depth and torso feedback.
  - "Kettlebell Goblet Squat" by Taco fleur, CC BY-SA 4.0: 2 reps detected, which matches the clip. Correctly says depth is unreliable from a front view.
  - Hinge, thrust, lunge and push-up heuristics are only unit-level. They haven't been checked on real video yet.

## Known limits
- **Local only:** no accounts or sync. Clearing browser data erases everything; export a backup first. iOS Safari can evict storage for sites that aren't installed, so add the app to the Home Screen.
- **Starting weights are rough:** bodyweight ratios × experience. The first session should be treated as calibration.
- **Joint-stress tags** are curated general guidance, not clinical advice.
- **Pose analysis** is 2D and single-camera. It can't see spine rounding, bar path or weight distribution, and it needs the whole body in frame and decent light. On slow phones it takes 10–40 s per clip. The model files come from public CDNs (jsDelivr/TF Hub), so the first analysis needs internet.
- **Browser support:** in-app recording needs MediaRecorder (Safari 14.5+). The upload/capture fallback works everywhere.
- YouTube embeds need internet. Instagram and TikTok links open as plain links, not embeds.

## Next steps
1. **Accounts and sync:** Supabase or Firebase auth, Postgres for plans and logs, object storage for media. Merge on sync, keep offline-first.
2. **Paid or advanced AI form analysis:** server-side 3D pose or a vision LLM for rep-by-rep coaching notes, bar-path tracking, side-by-side comparison with a reference rep.
3. **App stores:** wrap with **Capacitor** (fastest, reuses this React code) or rebuild in **Expo/React Native** for native camera and background timers. Add HealthKit/Google Fit sync and push reminders.
4. **Training:** auto-regulation from RPE, per-exercise rep ranges by goal (strength or hypertrophy), warm-up sets, plate calculator, supersets, a calendar-conflict warning when two plans hit the same muscles on back-to-back days.
5. **Creator angle:** shareable or sellable plan templates (export a plan as a link), branded PDFs.

## Test fixtures

Large pose-check and screenshot clips are gitignored under `scripts/fixtures/` so the repo stays small. Fetch them with `bash scripts/fetch-fixtures.sh`, or manually:

```bash
mkdir -p scripts/fixtures
curl -L -o scripts/fixtures/squat-demo.webm \
  "https://upload.wikimedia.org/wikipedia/commons/5/5c/Squat_-_exercise_demonstration_video.webm"
curl -L -o scripts/fixtures/kb-goblet-squat.webm \
  "https://upload.wikimedia.org/wikipedia/commons/c/c3/Kettlebell_Goblet_Squat.webm"
# Still used by scripts/screenshots.mjs (same license as the squat demo):
ffmpeg -y -ss 2.8 -i scripts/fixtures/squat-demo.webm -frames:v 1 -q:v 4 scripts/fixtures/ref-photo.jpg
```

Sources: [Squat – exercise demonstration video](https://commons.wikimedia.org/wiki/File:Squat_-_exercise_demonstration_video.webm) (FitnessScape, CC BY 3.0) and [Kettlebell Goblet Squat](https://commons.wikimedia.org/wiki/File:Kettlebell_Goblet_Squat.webm) (Taco fleur, CC BY-SA 4.0).

## Project layout
```
src/data/exercises.js     132-exercise library + cues
src/lib/generator.js      plan generation, progression math, suggestions
src/lib/limitations.js    limitation rules + reasons
src/lib/schedule.js       multi-plan calendar
src/lib/poseMath.js       pose heuristics (pure)
src/lib/pose.js           MoveNet loader + video sampling
src/lib/media.js          IndexedDB media store
src/lib/store.js          localStorage state
src/screens/*             Today, Plans, PlanBuilder, PlanDetail, Library, ExerciseDetail, LogSession, Progress, FormStudio, Profile
scripts/test-core.mjs     node tests
scripts/screenshots.mjs   headless screenshot run
scripts/pose-check.mjs    run pose beta on any local clip
```
