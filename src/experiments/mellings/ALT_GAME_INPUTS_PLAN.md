# Alternate game inputs — plan

The hand-tracking control scheme is a fun gimmick but a hard one, and it
requires a camera. This adds two more ways to control the paddles — mouse/
touch drag-and-drop ("Easy") and a twin-stick gamepad ("Hard") — alongside
the existing hand tracking ("Expert"), selectable from the options screen.
Beyond broadening who can play (no camera needed), the three modes double as
a difficulty ladder and a meta-game challenge: beat every level with every
input type.

Decisions locked in during planning:

- **Paddle orientation toggle is a discrete "flip now" pulse, not a held
  state**, for every input type. Drag-and-drop uses double-click/double-tap
  on the paddle. Gamepad uses the shoulder button (press edge). Hand
  tracking's existing fist detection already only *acts* at the moment its
  debounced state changes (see `FIST_FRAMES_TO_SWITCH` in `Paddle.ts`
  today), so re-expressing it as a pulse is a faithful refactor, not a
  behavior change.
- **Twin-stick means one gamepad, two sticks** — left stick drives the left
  paddle, right stick drives the right paddle, shoulder buttons flip their
  respective paddle. Not two separate gamepads.
- Drag-and-drop reuses `src/utils/pixiDraggable.ts`, which already exists
  as a generic Pixi drag helper — no new drag logic needed, just wiring.

Phases are meant to be executed and committed independently, in order. Each
should leave the app in a working state (hand tracking keeps working
throughout — nothing is removed until the new modes are proven out). Phases
2 and 3 depend on Phase 1's abstraction but not on each other, so their
order could swap if there's a reason to.

## Phase 1 — abstract paddle input behind a common interface

Goal: `game.ts` and `Paddle` stop knowing anything about hands specifically.
No visible/gameplay change — hand tracking is ported onto the new interface
and should feel identical to today.

- [x] Add `src/experiments/mellings/types/PaddleInput.ts` defining
      `PaddleInputFrame { position: Point | null; toggleOrientation: boolean }`
      — `position` is an absolute canvas-space target (matching what
      `Paddle.update` already expects from hand tracking today);
      `toggleOrientation` is `true` for exactly one frame when the paddle
      should flip, `false` otherwise.
      **Deviation from the original plan wording**: rather than a reactive
      `Ref<PaddleInputFrame>`, the shared type is
      `PaddleInputSampler = () => PaddleInputFrame` — a plain function
      called once per game-loop tick. The fist-debounce state (below) has to
      advance exactly once per tick regardless of how often the underlying
      ml5 callback actually fires new data; a passive `Ref` gives no
      guarantee a toggle pulse is read exactly once, so a function called
      once per tick from `game.ts` was the safer shape. Drag (poll pointer
      state) and gamepad (must poll every tick anyway) both fit this same
      shape, so it doesn't cost anything for the later phases.
- [x] Change `Paddle.update(deltaTime, input: PaddleInputFrame)` — replace
      the `pose`/`isFist` params with the single `input` object. Simplified
      `updateOrientation`: since the pulse is already edge-triggered by
      whoever produces it, `Paddle` just flips `this.orientation` when
      `toggleOrientation` is true — **deleted** `fistFrameCount`,
      `openFrameCount`, and `FIST_FRAMES_TO_SWITCH` from `Paddle.ts`; that
      debounce logic moved to the hand-tracking adapter below, since it's
      specific to noisy gesture detection, not something drag/gamepad need.
- [x] Added `src/experiments/mellings/composables/paddleInput.ts` with
      `usePaddleInputFromHandTracking(leftHand, rightHand, leftHandIsFist,
      rightHandIsFist)` returning `{ left: PaddleInputSampler, right:
      PaddleInputSampler }`. Internally: position passes through unchanged
      (gated on the same `confidence > 0.1` check `Paddle` used to do
      itself); `toggleOrientation` pulses on each debounced fist-state
      transition (open→fist or fist→open), reusing the existing 5-frame
      hysteresis constant (renamed `FIST_FRAMES_TO_CONFIRM`) so behavior
      matches today's gameplay exactly.
- [x] Updated `game.ts`: `start()`/`gameLoop()` take
      `leftInput: PaddleInputSampler, rightInput: PaddleInputSampler`
      instead of the four hand-specific refs, calling `leftInput()`/
      `rightInput()` once per tick and passing the result straight to
      `Paddle.update`.
- [x] Updated `GameView.vue`'s call site: builds the hand-tracking input via
      `usePaddleInputFromHandTracking(...)` and passes its `left`/`right`
      into `game.start(...)`. `OptionsView.vue`'s calibration readout keeps
      using `useHandTracking()` directly (position/confidence/fist
      booleans) since that's raw diagnostic display, not paddle control —
      it doesn't touch `PaddleInputFrame` at all, so it was left unchanged.
- [x] Added unit tests for the debounce logic in its new home
      (`tests/unit/paddleInput.test.ts`) — there were no pre-existing
      `Paddle` fist-detection tests to port, so these are new coverage:
      confidence gating, no-pulse-before-5-samples, exactly-one-pulse on
      confirm, the fist→open pulse, and a flicker/reset case.
- [ ] Manual playtest with a real camera: confirm hand tracking feels
      unchanged (position tracking, fist-to-vertical flip timing).
      **Deferred** — no camera available in this environment. Unit tests
      (41 passing across the suite), and a production build
      (`npm run build`), both pass; live camera behavior is unverified
      until a real playtest.
- [x] Commit. (`8d8b767`)

## Phase 2 — drag-and-drop input (Easy)

Goal: mouse or touch can grab and move either paddle directly. No camera
required. Double-click/double-tap a paddle to flip its orientation.

- [ ] Add `usePaddleInputFromDrag(pixiApp, leftPaddle, rightPaddle)` to
      `paddleInput.ts`, returning `{ left: PaddleInputSampler, right:
      PaddleInputSampler }` per Phase 1's interface (a function sampled once
      per tick, not a reactive `Ref`). Call `makeDraggable` from
      `src/utils/pixiDraggable.ts` against each `Paddle.view`, with `bounds`
      clamped to the canvas (800×600) — unlike hand tracking, which never
      clamps, an unclamped mouse drag could yank a paddle off-screen, so
      this mode gets bounds where the others don't need them.
- [ ] On `onDragMove`, set the emitted `PaddleInputFrame.position` for that
      side to the clamped position, offset the same way `Paddle.update`
      already offsets hand targets by `paddleVerticalOffset` — reconcile so
      drag doesn't inherit a hand-tracking-specific offset that makes no
      sense for a direct pointer grab (drag target should probably be the
      pointer position with no offset).
- [ ] Detect double-click/double-tap for the orientation pulse: track the
      timestamp of each `onDragStart` (pointerdown) per paddle; if a second
      one lands within a short window (~300ms) and small movement threshold,
      emit `toggleOrientation: true` for exactly one frame instead of
      treating it as a normal drag-start. A single tap still starts a normal
      drag as it does today.
- [ ] Wire `GameView.vue` to use this input source when drag mode is
      selected (ties into Phase 4's mode switch — until then, gate it behind
      a temporary local toggle or query param for testing).
- [ ] Unit test the double-click/double-tap timing+distance logic in
      isolation (pure function, no Pixi/DOM needed).
- [ ] Manual playtest: drag feels responsive with both mouse and touch,
      double-click/double-tap reliably flips orientation without
      accidentally triggering on a normal quick drag.
- [ ] Commit.

## Phase 3 — twin-stick gamepad input (Hard)

Goal: a connected gamepad's left stick drives the left paddle, right stick
drives the right paddle, shoulder buttons flip orientation. No camera
required; gamepad required.

- [ ] Add `usePaddleInputFromGamepad()` to `paddleInput.ts`. Poll
      `navigator.getGamepads()` once per tick (the Gamepad API has no
      per-axis change events — position has to be sampled every frame, same
      as hand tracking already does via the Pixi ticker).
- [ ] Handle the absolute-vs-relative mismatch: hand tracking and drag both
      report an absolute target position, but an analog stick reports
      *deflection*, not a position. The adapter maintains its own internal
      target `{x, y}` per paddle, nudged each frame by
      `axis * maxSpeed * deltaTime`, clamped to the canvas — and emits that
      accumulated point as `PaddleInputFrame.position`, so `Paddle`/`game.ts`
      never need to know the difference.
- [ ] Standard gamepad mapping: `axes[0/1]` = left stick → left paddle,
      `axes[2/3]` = right stick → right paddle, `buttons[4]`/`buttons[5]`
      (L1/R1) → orientation pulse for left/right paddle respectively, fired
      on the press edge (`pressed` transitioning false→true).
- [ ] Apply a small deadzone (e.g. ignore axis values under ~0.15) so stick
      drift doesn't slowly walk the paddle when idle.
- [ ] Listen for `gamepadconnected`/`gamepaddisconnected` to know which
      gamepad index to poll; handle the case where it disconnects mid-game
      (freeze the paddle in place rather than snapping to origin).
- [ ] Wire into `GameView.vue` the same way as Phase 2, behind a temporary
      toggle until Phase 4 lands.
- [ ] Manual playtest with a real gamepad: both sticks feel controllable at
      a reasonable speed, shoulder-button flip is reliable and doesn't
      double-fire. Defer if no gamepad is available when this phase is
      executed.
- [ ] Commit.

## Phase 4 — input selection on the options screen

Goal: player picks hand tracking / drag / gamepad from Options, the choice
persists, and `GameView.vue` uses whichever was picked — no more temporary
toggles from Phases 2–3.

- [ ] Extend `composables/settings.ts` with an `inputMode` ref
      (`'hand' | 'drag' | 'gamepad'`), persisted to `localStorage` the same
      way `showCameraFeed` already is.
- [ ] Feature-detect what's actually available:
      - Camera: `navigator.mediaDevices?.enumerateDevices()`, filter for a
        `videoinput` kind. Reliable without needing permission first.
      - Gamepad: **cannot** be reliably detected up front — most browsers
        only populate `navigator.getGamepads()` after the user presses a
        button on it. Don't disable the option based on absence; instead,
        default it to selectable and show a live "press any button on your
        gamepad to connect" hint via the `gamepadconnected` event.
- [ ] Add a mode picker to `OptionsView.vue` (three options, camera one
      disabled with an explanation if no video input is detected). Keep the
      existing hand-tracking calibration readout, but only show it when hand
      mode is selected.
- [ ] Update `GameView.vue` to read `inputMode` and construct the matching
      `usePaddleInputFromHandTracking` / `usePaddleInputFromDrag` /
      `usePaddleInputFromGamepad` source, passing its `left`/`right` into
      `game.start(...)`. Remove the temporary toggles from Phases 2–3.
- [ ] Manual playtest: switching modes in Options and starting a game
      actually drives the paddles with the selected input, for all three
      modes.
- [ ] Commit.
