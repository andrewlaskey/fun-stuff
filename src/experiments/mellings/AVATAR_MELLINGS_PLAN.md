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

- [ ] In `entities/Melling.ts`, replace the `POSE_1_PATH`/`POSE_2_PATH`
      pose-frame Graphics + separate eye circles + `color` tint with a
      `Container` built via `buildAvatarGraphics()`, keyed by a `name` the
      constructor now takes.
- [ ] Update `width`/`height` from `25`/`18` to `40`/`45` (matches the
      chosen visual size). This resizes the Matter.js body, ground sensor,
      and wall raycast too, since `Melling.ts` derives all of them from the
      same two fields — check those derived numbers (ground sensor
      `width * 1.2` × `height * 0.1`, wall raycast `width / 2 + 2`) still
      make sense at the new scale, don't just assume they scale cleanly.
- [ ] Playtest existing levels in `data/levels.json` with the taller hitbox
      — 45px vs. the old 18px is a big jump, gaps/ceilings that used to
      clear comfortably may now be tight or impassable. Adjust level data
      if needed.
- [ ] Screenshot the avatar in a real level (not flat background) to
      confirm 40×45 still reads fine against actual platform art.
- [ ] Replace the walk-cycle pose-swap animation with something that fits a
      face sprite (e.g. keep the existing horizontal flip for direction via
      `scale.x = direction`, drop the 2-frame body-pose toggle since there's
      no second pose anymore). Keep `kill()`/`goal()` particle/shrink
      animations, but source their color from the melling's own face color
      instead of the old flat `color` field.
- [ ] Decide the fate of `MELLING_COLORS` / `draw(MELLING_COLORS)` in
      `composables/game.ts` — likely removed, since the avatar's own
      multi-part coloring replaces the flat tint.
- [ ] Commit.

## Phase 3 — persistent named roster, survive/die tracked across levels

Goal: `nextLevel()` carries forward *which* mellings survived, not just a
count, so a surviving melling is the literal same face/color next level.

- [ ] Add a roster module (e.g. `data/mellingRoster.ts`) that generates the
      100 identity names programmatically — `p_one`, `p_two`, ...
      `p_one-hundred` — via a small number→words helper (no new dependency
      needed for 1-100).
- [ ] Add roster state to `composables/game.ts` (or a new
      `composables/mellingRoster.ts`): each identity's status
      (`unspawned | alive | dead | goal`), reset on `restartGame()`.
- [ ] Rework `startLevelAttempt()` to spawn `Melling` instances from the
      roster's currently-alive identities (their persistent name), instead
      of spawning N fresh anonymous mellings.
- [ ] Rework `nextLevel()` to update each surviving/dying identity's status
      in the roster (instead of just computing a `survivors` count) before
      calling `startLevelAttempt` for the next level.
- [ ] Commit.

## Phase 4 — verification & polish

- [ ] Playwright run through spawn → play → win → next level, confirming a
      specific named melling (e.g. `p_seventeen`) shows the identical face
      before and after surviving a level transition, and is absent from the
      next level if it died.
- [ ] Check frame rate with a full 100-melling level (each avatar is ~6
      `Graphics#svg()` calls at spawn) — if spawning is janky, consider
      building each identity's `Container` once and reusing/cloning rather
      than re-parsing SVG per attempt.
- [ ] Sanity-check `Scoreboard.vue`'s counts still make sense against
      roster-driven spawning.
