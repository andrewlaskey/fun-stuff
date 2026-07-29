# Hand pose mellings — plan

Replace ml5.js body pose (MoveNet wrist tracking) with ml5.js hand pose
estimation for controlling the paddles. Body pose requires big, tiring
"gorilla arm" sweeps to move a paddle across an 800×600 desktop canvas; hand
pose tracks the hand itself at a much smaller, more natural scale for a
desk-and-webcam setup. Body pose stays the right tool for a future
full-body/wall-projector experiment, so this is a swap for *this* experiment,
not a deletion of the concept.

Phases are meant to be executed and committed independently, in order. Each
should leave the app in a working state. Phase 3 is an explicit bonus/stretch
goal — if fist detection turns out unreliable at desk scale/lighting, it's
fine to stop after Phase 2 and park Phase 3.

## Post-playtest fix: real landmark names + a more robust fist check

Live playtest after Phase 3 confirmed left/right resolution and the
gorilla-arm fix both work well, but fist detection didn't. Root-caused by
downloading the actual CDN bundle (`https://unpkg.com/ml5@1/dist/ml5.js`) and
grepping it directly, since the docs site wouldn't render for automated
fetching and the tutorials referenced in this doc's original research section
never confirmed the full 21-name list:

- **The pinky landmarks are `pinky_finger_mcp/pip/dip/tip`** — every other
  finger follows an `X_finger_Y` pattern, but pinky was assumed to drop the
  `_finger_` infix (`pinky_mcp`, etc.) by analogy with bodyPose's older
  `left_wrist`-style naming. It doesn't; the real bundle's name table
  confirms `_finger_` is used consistently across all five fingers except
  the thumb. Fixed in `ml5-handpose.d.ts` and `handPose.ts`.
- **`isFist()` was rewritten** from a single global ratio (average fingertip-
  to-palm distance vs. average knuckle-to-palm distance, threshold 0.6 - a
  magic constant never validated against a real hand) to a per-finger check:
  a finger counts as curled if its tip sits closer to the wrist than its own
  PIP joint does. `isFist` returns true once at least 3 of the 4 non-thumb
  fingers are curled. This has no absolute-distance threshold to tune and
  tolerates one noisy finger reading, so it should generalize better than
  the ratio approach even though it's equally untested live.
- Confirmed via the bundle grep: `hand.confidence` genuinely exists (ml5
  renames the model's internal `score` field to `confidence` before handing
  results to user code) - that part of the original research held up.
- **Not fixed, flagged for awareness only**: `ml5.handPose()`'s `flipped`
  option (passed in `handpose.ts`'s `initialize()`) doesn't appear to be a
  real option for the mediapipe-runtime handPose at all - the bundle shows
  it uses `selfieMode`/`flipHorizontal` instead, set per `detectStart` call,
  not per-constructor. Since left/right already resolves correctly in
  practice, this was left alone rather than risk regressing something
  confirmed working without being able to test the change live.

## Findings from research before planning

Checked the current implementation (`composables/bodypose.ts`) and ml5.js's
handPose API (docs site is JS-rendered and didn't yield full field-level
detail via fetch, so this is cross-referenced from ml5 tutorials/examples
rather than the reference page directly — exact keypoint name strings should
be confirmed by logging one real detection in Phase 1/2, not trusted blind):

- **Same lifecycle shape as bodyPose**: `ml5.handPose(options, callback)` to
  load, `.detectStart(video, callback)` / `.detectStop()` to stream results —
  today's `initialize()`/`startTracking()`/`stopTracking()` structure in
  `bodypose.ts` carries over almost unchanged.
- **Left/right comes from the model, not our own convention.** bodyPose
  results are one `PoseResult` per detected body, with `left_wrist`/
  `right_wrist` keys we pick out. handPose results are an *array of hands*,
  each with its own `handedness: 'Left' | 'Right'` and `confidence`. This is
  actually simpler than today's code but means left/right needs to be read
  from `hand.handedness` per result, not from a fixed key.
- **21 keypoints per hand**, each `{ x, y, name }` (plus a separate
  `keypoints3D` array with normalized x/y/z) — indices 0-4 thumb, 5-8 index,
  9-12 middle, 13-16 ring, 17-20 pinky, per the standard hand-landmark
  layout. `confidence` is per-hand, not per-keypoint (unlike bodyPose's
  per-keypoint confidence) — the "confidence > threshold" gating we do today
  moves to the whole-hand level.
- **Gesture recognition is just geometry on the keypoints** — the existing
  tutorials build things like thumbs-up detection from relative positions of
  two named landmarks. A fist gesture (Phase 3) is the same idea: fingertip
  keypoints (indices 4, 8, 12, 16, 20) sit close to the palm/wrist when
  curled, far from it when open.
- **No shared/generic pose-processing util exists yet** — everything ml5
  related lives in the mellings-specific `composables/bodypose.ts` and the
  global `src/types/ml5.d.ts`. Per the repo's established pattern of pulling
  reusable logic into `src/utils/` (see `avatarIdentity.ts`/`avatarPixi.ts`),
  the generic hand-data processing (landmark math, gesture detection) belongs
  in `src/utils/`, leaving only the Vue/ml5-wiring composable in mellings.
- **ml5 is CDN-loaded**, not an npm dependency (`index.html` script tag) —
  `ml5.handPose` ships in the same `ml5@1` bundle as `ml5.bodyPose`, so no
  loading changes needed, just a different global function call.

## Phase 1 — generic hand-pose processing utility

Goal: plain-TypeScript, ml5-agnostic-in-spirit (types the ml5 result shape,
but no Vue/DOM/video dependency) module for turning raw hand keypoints into
useful values: a control point and a gesture. Fully unit-testable without a
live model or camera. No visible change to the app yet.

- [x] Add `src/types/ml5-handpose.d.ts` alongside the existing
      `src/types/ml5.d.ts`, declaring `ml5.handPose(options, callback)`, its
      `HandPose` interface (`detectStart`/`detectStop`), `Hand`
      (`handedness`, `confidence`, `keypoints`, `keypoints3D`), and
      `HandKeypoint { x, y, name }` — mirroring the style of the existing
      bodyPose defs.
- [x] Add `src/utils/handPose.ts` with pure functions operating on a `Hand`:
      - `getKeypoint(hand, name)` — typed lookup by landmark name.
      - `getPalmCenter(hand)` — average of wrist + finger MCP joints, used as
        the control point (replaces the single `wrist` keypoint bodyPose
        gave us).
      - `isFist(hand): boolean` — average fingertip-to-palm-center distance
        vs. a knuckle-baseline distance, thresholded. Needed for Phase 3 but
        built here since it's pure hand-geometry, not mellings-specific.
- [x] Vitest unit tests for `getPalmCenter`/`isFist` using hand-authored
      fixture keypoint sets (an "open hand" and "closed fist" coordinate set
      per the 21-landmark layout) — no ml5/DOM/camera required, matching how
      `getAvatarLayers` was tested in the avatar-mellings plan.
- [x] Commit.

## Phase 2 — swap the mellings composable to hand pose

Goal: paddles are driven by ml5 handPose instead of bodyPose. Gorilla-arm
problem solved. No orientation/fist gameplay yet — behavior should feel like
today otherwise (same smoothing, same confidence gating, same paddle code).

- [x] Rename `composables/bodypose.ts` → `composables/handpose.ts`. Keep the
      exported `useHandTracking()` name and its external shape
      (`leftHand`/`rightHand` refs of `Keypoint { x, y, confidence }`,
      `isInitialized`/`isTracking`/`error`, `initialize`/`startTracking`/
      `stopTracking`) so `GameView.vue`, `OptionsView.vue`, and `game.ts`'s
      `Keypoint` type import need only an updated import path, not logic
      changes.
- [x] Internally, call `ml5.handPose(...)` / `detectStart` instead of
      `ml5.bodyPose`, and rewrite `updateHandPositions` to consume `Hand[]`
      results: resolve left/right via each hand's `handedness` (accounting
      for the `flipped` option's effect on which physical hand reads as
      which label), gate on the hand's own `confidence`, and use
      `getPalmCenter()` from Phase 1's util for the `x`/`y`.
- [x] Drop the bodyPose-specific `modelType: 'MoveNet' | 'BlazePose'` option;
      keep `flipped` and `confidenceThreshold`. Added `maxHands: 2`
      explicitly.
- [x] Update the two importers (`GameView.vue`, `OptionsView.vue`) and
      `game.ts`'s `import { Keypoint } from "./bodypose"` for the new file
      path/name.
- [ ] Manual browser playtest with a real camera: confirm both paddles
      track hand position smoothly at desk-scale movement (no arm sweeps
      needed), left/right resolve to the correct physical hand, and
      confidence gating feels at least as responsive as bodyPose was.
      **Deferred to end of all phases per user request** — no camera
      available in this environment; unit tests + typecheck + build pass,
      but real hand-tracking behavior (especially whether `handedness`
      already accounts for the mirrored/`flipped` view the way the old
      wrist-key convention did) is unverified until a live playtest.
- [x] Commit.

## Phase 3 (bonus) — fist gesture flips paddle orientation

Goal: forming a fist turns a hand-controlled paddle vertical — a temporary
wall instead of a ledge — opening up new platforming strategies. Exploratory;
stop here if it doesn't feel reliable/fun after a real playtest.

- [x] Give `Paddle` an `orientation: 'horizontal' | 'vertical'` field. Reuse
      `drawPlatform()`/`PLATFORM_HEIGHT` from `utils/platformGraphics.ts` for
      its Pixi view instead of the flat rect it draws today, so a vertical
      paddle looks like the level's own vertical platforms. (`drawPlatform`
      gained an optional `thickness` param, defaulting to `PLATFORM_HEIGHT`,
      so `Platform.ts`/`EditorPlatform.ts`'s existing calls are unaffected
      and `Paddle` can pass its own configured height instead.)
- [x] On an orientation change, swap the Matter body's footprint in place
      with `Body.scale(body, scaleX, scaleY)` (Matter rectangle bodies can't
      be resized directly, but scaling a width×height rect by swapped
      ratios turns it into a height×width rect around the same centroid)
      rather than recreating the body. Verified with a standalone spike
      (not committed): debounce holds for 4 frames and switches on the 5th,
      `Body.scale` correctly swaps 200×12 ↔ 12×200, and 20 forced round
      trips show no floating-point drift in the bounds.
- [x] Wire `isFist()` from Phase 1 into `Paddle.update()`/`gameLoop()`: fist
      → vertical, open hand → horizontal. Added a 5-consecutive-frame
      hysteresis (`FIST_FRAMES_TO_SWITCH`) so marginal detections don't
      flicker the orientation. `useHandTracking()` now also exposes
      `leftHandIsFist`/`rightHandIsFist` refs (gated on the same
      per-hand confidence threshold as position), threaded through
      `game.ts`'s `start()`/`gameLoop()` into `Paddle.update()`.
- [x] Add a fist/open-hand readout to `OptionsView.vue`'s calibration screen
      next to the existing coordinate readout, so players can calibrate the
      gesture before playing.
- [ ] Playtest edge cases: flipping orientation while a melling is touching
      the paddle, and whether a fast-moving thin paddle profile can tunnel
      through a melling in one frame.
- [ ] Manual playtest: confirm the "temporary wall" mechanic is actually
      usable in time to matter (form a fist before a falling melling passes)
      and doesn't trigger by accident.
      **Deferred to end of all phases per user request**, alongside Phase
      2's live playtest — both require a real camera/hand, unavailable in
      this environment. Everything up to that point (typecheck, unit tests,
      production build, and the standalone Matter.js spike above) passes.
- [x] Commit.
