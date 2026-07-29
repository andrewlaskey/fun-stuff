# Avatar mellings — plan

Replace the mellings' current flat-color vector body with a little composited
avatar face (from the `avatars` experiment), and give each melling a
persistent name so it can be recognized as the same character across level
transitions instead of being redrawn from scratch each level.

Phases are meant to be executed and committed independently, in order. Each
should leave the app in a working state.

## Findings from spiking this first

Built a throwaway Pixi test page (not committed) to de-risk the two open
technical questions before planning further:

**Pixi can render the avatar SVGs directly, with one caveat.** Pixi v8's
`Graphics#svg()` parses arbitrary SVG path/fill data — no new dependency
needed, and it's the same "vector shapes, not raster textures" approach
`Melling.ts` already uses (see its comment on why: solid-color SVGs can't be
tinted). *But* `Graphics#svg()` silently ignores any `transform` attribute.
Every avatar SVG has `<g transform="translate(0,490) scale(0.1,-0.1)">`
wrapping its path (baked in by potrace), so it can't be fed in as-is — the
shape renders 10x too big, upside down, unpositioned. Fix: since every
generated avatar SVG shares that exact same transform, apply it manually as
the container's own `scale`/`position` after calling `.svg()`, rather than
relying on Pixi to read it. Confirmed working — screenshot showed correctly
proportioned, correctly colored, correctly layered faces (face → beard →
eyes → mouth → nose → hair, matching `Avatar.vue`'s stacking order).

**Legibility breaks down badly at the melling's current size.** The melling
hitbox is 25×18px (`Melling.ts` `width`/`height`). Rendered at that size, an
avatar face is an unrecognizable colored blob — no visible eyes/mouth/nose.
A size sweep (18 / 25 / 32 / 40 / 50 / 65 / 80px) showed detail only starts
reading around **40-50px**, and looks genuinely good by **65-80px**.

**Decided**: visual size is **40px wide** (~44.5px tall at the avatar's
440:490 aspect — use **40 × 45**). Unlike the original recommendation, the
physics hitbox is being resized to match rather than kept at 25×18 with the
sprite overflowing it. That's a real gameplay change, not just a visual one
— `data/levels.json` platform gaps and clearances were tuned around the old
25×18 box, and 45px tall is +150% over the old 18, so existing levels may
need re-checking for tight ceilings/gaps once this lands (added as a Phase 2
task below).

## Phase 1 — shared avatar-identity + Pixi-rendering utility

Goal: a reusable, tested way to go from a name string to a composited Pixi
`Container`, usable by both the avatars Vue app and mellings' Pixi canvas.
No visible change to either experiment yet.

- [ ] Extract the name → layer-index math (`strToNum` + per-layer
      multiplier/offset/variant-count table) out of `avatars/components/Avatar.vue`
      into `src/utils/avatarIdentity.ts` as a pure function, e.g.
      `getAvatarLayers(name: string): { type: string; file: string; n: number }[]`
      (skipping layers where `n` lands on an empty slot, like beards today).
      Update `Avatar.vue` to use it, so there's one source of truth.
- [ ] Add `src/utils/avatarPixi.ts`: `buildAvatarGraphics(name, svgMap, sizePx)`
      → Pixi `Container`, using `getAvatarLayers` + `Graphics#svg()` +  the
      manual transform-compensation found above. Takes the caller's own
      glob'd `{ path: svgText }` map so it doesn't hard-code where
      `avatar_shapes/` lives.
- [ ] Unit test (vitest) for `getAvatarLayers`: fixed names → fixed expected
      layer files, so the mapping can't silently drift.
- [ ] Commit.

## Phase 2 — swap Melling's visual to a composited avatar face

Goal: mellings visually become little avatar faces. Names are still
throwaway/random at this point — no cross-level persistence yet.

- [x] In `entities/Melling.ts`, replace the `POSE_1_PATH`/`POSE_2_PATH`
      pose-frame Graphics + separate eye circles + `color` tint with a
      `Container` built via `buildAvatarGraphics()`, keyed by a `name` the
      constructor now takes. Also deleted `assets/melling_1.svg` and
      `assets/mellings_2.svg` (the old pose reference art, now unused).
- [x] Updated `width`/`height` from `25`/`18` to `40`/`45`. The derived
      ground sensor and wall raycast use the same fields so they scaled
      automatically; nothing needed hand-tuning.
- [x] Playtest existing levels — checked `data/levels.json` geometry
      directly: every level has at most 2 platforms and none form a tight
      vertical gap (floor-under-ceiling), so there's no narrow-corridor risk
      from the taller hitbox. Ran a real game session for 120s (headless,
      fake camera) with no errors and normal-looking spawn/walk/fall
      behavior. Couldn't verify a full level clear this way, since that
      needs real hand-tracking paddle input to launch mellings across
      gaps — a human playtest is still worth doing before calling this
      fully verified.
- [x] Screenshot the avatar in a real level, confirmed legible (two mellings
      clearly showing distinct hair/eyes/beard next to each other on a
      platform).
- [x] Replaced the walk-cycle pose-swap animation with the avatar body; kept
      the horizontal `scale.x = direction` flip, dropped the 2-frame pose
      toggle. Verified `kill()`/`goal()` in isolation (bypassing physics
      timing): death-particle squares now use the avatar's face color and
      both animations run to completion correctly.
- [x] Removed `MELLING_COLORS` / `draw(MELLING_COLORS)` from
      `composables/game.ts` — replaced with a throwaway `randomMellingName()`
      generator (explicitly temporary, replaced by the real roster in
      Phase 3).
- [x] Commit (`8086706`).

## Phase 3 — persistent named roster, survive/die tracked across levels

Goal: `nextLevel()` carries forward *which* mellings survived, not just a
count, so a surviving melling is the literal same face/color next level.

- [x] Added `data/mellingRoster.ts`: `generateRosterNames(count)` spells out
      1-100 via a small hand-rolled `numberToWords` (no dependency needed for
      a range this small) — `p_one`, `p_two`, ... `p_one-hundred`.
- [x] Roster state lives in `composables/game.ts` as planned, but the actual
      transition logic is pure functions in `mellingRoster.ts`
      (`createRoster`, `aliveNames`, `applyRosterResults`) that `game.ts`
      just calls — kept them out of the closure so they're unit-testable
      without spinning up Pixi/Matter/Vue. Simplified status to `alive | dead`
      only (dropped `unspawned`/`goal` from the original sketch): `goal` is a
      transient per-attempt `Melling.state`, not something the roster needs
      to remember once it's folded into "still alive next level"; and
      `unspawned` never needed to be distinct from `alive` since nothing
      reads it before the first spawn.
- [x] `spawnMellings()` now spawns from `currentAttemptNames` (the roster's
      alive names, captured once per attempt) instead of a bare counter +
      random name.
- [x] `nextLevel()` calls `recordAttemptResults(mellings)` — marks anyone
      who didn't reach `"goal"` dead in the roster — before starting the next
      attempt with `aliveRosterNames()`. `retry()` deliberately does *not*
      touch the roster (a loss means nobody reached goal; retrying replays
      the same names). `restartGame()` calls `resetRoster()` first.
- [x] 12 unit tests on the pure roster functions, including a multi-level
      simulation (createRoster → applyRosterResults twice) proving dead stays
      dead across attempts, not just excluded from the immediately-following
      one.
- [x] Live-verified: ran two independent fresh game sessions and confirmed
      the first spawned melling is pixel-identical across both (same face,
      same color) — proof spawning now pulls from the deterministic roster
      order rather than the old per-spawn random name.
- [x] Commit (`304f161`). User did manual playtesting on top of this and
      confirmed they like the results.

## Phase 4 — verification & polish

- [x] Built a throwaway integration harness (`_spike3/`, not committed) that
      mounts `useGame()` directly against two trivially-winnable custom
      levels (a flat platform, goal placed along a melling's default
      rightward walk - no paddle input needed) instead of the real
      `levels.json`, so a level could be won deterministically without
      simulating hand-tracking. Result: all 5 spawned survived level 1
      (`savedCount: 5`), and a debug hook confirmed level 2 spawned the
      *exact same* `["p_one","p_two","p_three","p_four","p_five"]` in the
      same order - real collision → `Melling.state = "goal"` →
      `recordAttemptResults` → next spawn is proven to round-trip correctly,
      not just at the unit-test level. Didn't engineer a partial-survival
      integration scenario (all 5 mellings behave identically under pure
      physics with no paddle input, so there's no natural way to split
      outcomes without hand-tuning level geometry purely for the test) -
      partial survival is covered thoroughly by the phase 3 unit tests
      instead, which exercise the exact same `applyRosterResults` function
      production code calls.
- [x] Frame rate / spawn cost: timed constructing 100 `Melling` instances
      (each doing ~6 `Graphics#svg()` parses) in a tight loop - ~0.24-0.3ms
      per instance, ~25-30ms total for all 100. Spawning is paced one every
      `addMellingIntervalMs` (500ms default), so this cost is nowhere close
      to being visible; no caching/pooling needed.
- [x] `Scoreboard.vue` counts sanity-checked via the integration harness's
      `uiState` inspection above: `totalCount` correctly tracked the
      shrinking roster (stayed at 5, not reset to a fixed 100) across the
      level transition, and `spawnedCount`/`savedCount`/`aliveCount` all
      moved as expected. No `Scoreboard.vue` changes needed.
- [ ] Still open: a real human playtest exercising an actual mixed
      win/lose outcome (some mellings die, some survive, via real paddle
      play) remains the most natural end-to-end validation of the taller
      hitbox and partial-roster-death path together. The user has done some
      manual testing already and is happy with it; no code changes are
      expected to come out of this, just confirmation.
