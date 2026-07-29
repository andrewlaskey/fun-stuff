import { ref, reactive, onUnmounted, Ref } from "vue";
import {
  Bodies,
  Body,
  Common,
  Composite,
  Engine,
  Events,
} from "matter-js";
import { Application as PixiApplication, TickerCallback } from "pixi.js";
import { group } from "radash";
import { CATEGORIES, COLORS } from "../utils/constants";
import { Level } from "../entities/Level";
import { Melling } from "../entities/Melling";
import { Paddle } from "../entities/Paddle";
import { LevelConfig } from "../types/LevelConfig";
import {
  createRoster,
  aliveNames,
  applyRosterResults,
  type MellingRosterEntry,
} from "../data/mellingRoster";
import { Keypoint } from "./handpose";

export type GameState =
  | "loading"
  | "ready"
  | "playing"
  | "win"
  | "lose"
  | "pause";

export interface GameOptions {
  width?: number;
  height?: number;
  gravityScale?: number;
  totalMellings?: number;
  addMellingIntervalMs?: number;
}

export function useGame(options: GameOptions = {}) {
  let pixiApp: PixiApplication | null = null;

  const isInitialized = ref(false);
  const state = ref<GameState>("loading");

  const uiState = reactive({
    spawnedCount: 0,
    totalCount: 0,
    aliveCount: 0,
    deadCount: 0,
    savedCount: 0,
    level: 0,
  });

  const engine = Engine.create();

  const config = {
    width: options?.width ?? 800,
    height: options?.height ?? 600,
    gravityScale: options?.gravityScale ?? 0.0005,
    totalMellings: options?.totalMellings ?? 100,
    addMellingIntervalMs: options?.addMellingIntervalMs ?? 500,
  };

  let levelConfigs: LevelConfig[] = [];
  let levels: Level[] = [];
  let mellings: Melling[] = [];
  let leftPaddle: Paddle;
  let rightPaddle: Paddle;
  let currentLevelIndex = 0;
  let roster: MellingRosterEntry[] = [];
  // The names spawned for the level attempt currently in progress - a subset
  // of the roster's alive names, fixed for the duration of that attempt.
  let currentAttemptNames: string[] = [];

  let spawnTimeoutId: ReturnType<typeof setTimeout> | null = null;
  let spawnIntervalId: ReturnType<typeof setInterval> | null = null;
  let tickerCallback: TickerCallback<unknown> | null = null;

  const currentLevel = () => levels[currentLevelIndex];

  const hasNextLevel = (): boolean => currentLevelIndex + 1 < levels.length;

  const resetRoster = (): void => {
    roster = createRoster(config.totalMellings);
  };

  const aliveRosterNames = (): string[] => aliveNames(roster);

  // Marks every roster member from the just-finished attempt that didn't
  // reach the goal as dead, so they're excluded from future attempts.
  // Survivors are left "alive" untouched - they carry into the next level.
  const recordAttemptResults = (finishedMellings: Melling[]): void => {
    const survivorNames = finishedMellings
      .filter((m) => m.state === "goal")
      .map((m) => m.name);
    roster = applyRosterResults(roster, survivorNames);
  };

  onUnmounted(() => {
    if (spawnTimeoutId) clearTimeout(spawnTimeoutId);
    if (spawnIntervalId) clearInterval(spawnIntervalId);
    if (tickerCallback) pixiApp?.ticker?.remove(tickerCallback);
    state.value = "pause";
  });

  const setup = async (
    pixi: PixiApplication,
    levelData: LevelConfig[]
  ): Promise<void> => {
    pixiApp = pixi;
    engine.gravity.scale = config.gravityScale;

    addWorldBounds();

    levelConfigs = levelData;
    levels = levelData.map((levelConfig) => new Level(levelConfig));
    currentLevelIndex = 0;
    resetRoster();
    currentAttemptNames = aliveRosterNames();
    uiState.level = currentLevelIndex;
    uiState.totalCount = currentAttemptNames.length;

    const paddleWidth = 200;
    const paddleHeight = 12;
    leftPaddle = new Paddle(paddleWidth, paddleHeight, COLORS["Hunyadi yellow"]);
    rightPaddle = new Paddle(paddleWidth, paddleHeight, COLORS["Flame"]);

    currentLevel().setupPhysics(engine, mellings);
    leftPaddle.setupPhysics(engine);
    rightPaddle.setupPhysics(engine);

    pixiApp.stage.addChild(currentLevel().view, leftPaddle.view, rightPaddle.view);

    setupCollisions();

    isInitialized.value = true;
    state.value = "ready";
  };

  const start = (
    leftHand: Ref<Keypoint | null>,
    rightHand: Ref<Keypoint | null>,
    leftHandIsFist: Ref<boolean>,
    rightHandIsFist: Ref<boolean>
  ): void => {
    if (!isInitialized.value || !pixiApp) return;

    state.value = "playing";

    spawnTimeoutId = setTimeout(() => {
      spawnMellings();
    }, 3 * 1000);

    tickerCallback = (ticker) => {
      gameLoop(
        ticker.deltaMS / 1000,
        leftHand,
        rightHand,
        leftHandIsFist,
        rightHandIsFist
      );
    };
    pixiApp.ticker.add(tickerCallback);
  };

  const gameLoop = (
    deltaTime: number,
    leftHand: Ref<Keypoint | null>,
    rightHand: Ref<Keypoint | null>,
    leftHandIsFist: Ref<boolean>,
    rightHandIsFist: Ref<boolean>
  ): void => {
    if (state.value !== "playing") return;

    leftPaddle.update(deltaTime, leftHand.value ?? undefined, leftHandIsFist.value);
    rightPaddle.update(deltaTime, rightHand.value ?? undefined, rightHandIsFist.value);

    for (const melling of mellings) {
      melling.update(engine);
    }

    Engine.update(engine, 1000 / 60);

    checkEndCondition();

    uiState.spawnedCount = mellings.length;
    uiState.aliveCount = mellings.filter((m) => m.state === "alive").length;
    uiState.deadCount = mellings.filter((m) => m.state === "dead" || m.state === "dying").length;
    uiState.savedCount = mellings.filter((m) => m.state === "goal").length;

    for (const melling of mellings) {
      melling.render();
    }
  };

  const spawnMellings = (): void => {
    let index = 0;

    spawnIntervalId = setInterval(() => {
      if (!pixiApp || !spawnIntervalId) return;

      if (index < currentAttemptNames.length) {
        const level = currentLevel();
        const x = Common.random(
          level.startLocation.x,
          level.startLocation.x + level.startWidth
        );
        const melling = new Melling(x, level.startLocation.y, currentAttemptNames[index]);
        mellings.push(melling);
        Composite.add(engine.world, melling.getBodies());
        pixiApp.stage.addChild(melling.view);
        index++;
      } else {
        clearInterval(spawnIntervalId);
        spawnIntervalId = null;
      }
    }, config.addMellingIntervalMs);
  };

  const addWorldBounds = (): void => {
    const topWall = Bodies.rectangle(config.width / 2, -30, 1000, 60, {
      isStatic: true,
      restitution: 0.8,
    });
    const floorIsLava = Bodies.rectangle(
      config.width / 2,
      config.height + 30,
      1000,
      60,
      {
        isStatic: true,
        restitution: 1,
        collisionFilter: {
          category: CATEGORIES.LAVA,
        },
      }
    );
    const leftWall = Bodies.rectangle(-30, config.height / 2, 60, 1000, {
      isStatic: true,
      restitution: 0.8,
    });
    const rightWall = Bodies.rectangle(config.width + 30, config.height / 2, 60, 1000, {
      isStatic: true,
      restitution: 0.8,
    });

    Composite.add(engine.world, [topWall, floorIsLava, leftWall, rightWall]);
  };

  const setupCollisions = (): void => {
    Events.on(engine, "collisionStart", (event) => {
      for (const pair of event.pairs) {
        checkLavaCollision(pair.bodyA, pair.bodyB);
        checkGoalCollision(pair.bodyA, pair.bodyB);
      }
    });
  };

  const checkLavaCollision = (bodyA: Body, bodyB: Body): void => {
    const isMellingA = bodyA.collisionFilter.category === CATEGORIES.MELLING;
    const isLavaB = bodyB.collisionFilter.category === CATEGORIES.LAVA;
    const isMellingB = bodyB.collisionFilter.category === CATEGORIES.MELLING;
    const isLavaA = bodyA.collisionFilter.category === CATEGORIES.LAVA;

    if ((isMellingA && isLavaB) || (isMellingB && isLavaA)) {
      const mellingBody = isMellingA ? bodyA : bodyB;
      const melling = mellings.find((m) => m.body === mellingBody);
      melling?.kill(engine);
    }
  };

  const checkGoalCollision = (bodyA: Body, bodyB: Body): void => {
    const goalBody = currentLevel().goal;
    const isMellingA = bodyA.collisionFilter.category === CATEGORIES.MELLING;
    const isGoalB = bodyB === goalBody;
    const isMellingB = bodyB.collisionFilter.category === CATEGORIES.MELLING;
    const isGoalA = bodyA === goalBody;

    if ((isMellingA && isGoalB) || (isMellingB && isGoalA)) {
      const mellingBody = isMellingA ? bodyA : bodyB;
      const melling = mellings.find((m) => m.body === mellingBody);
      melling?.goal(engine);
    }
  };

  const checkEndCondition = (): void => {
    if (mellings.length === 0) return;
    // Don't resolve win/lose until every melling for this attempt has
    // spawned - an early batch dying out shouldn't end the round while
    // more are still queued to appear.
    if (mellings.length < currentAttemptNames.length) return;

    const mellingStates = group(mellings, (m) => m.state);

    if (!mellingStates.alive) {
      state.value = mellingStates.goal ? "win" : "lose";
    }
  };

  const clearSpawning = (): void => {
    if (spawnTimeoutId) {
      clearTimeout(spawnTimeoutId);
      spawnTimeoutId = null;
    }
    if (spawnIntervalId) {
      clearInterval(spawnIntervalId);
      spawnIntervalId = null;
    }
  };

  const startLevelAttempt = (levelIndex: number, names: string[]): void => {
    if (!pixiApp) return;

    clearSpawning();

    for (const melling of mellings) {
      pixiApp.stage.removeChild(melling.view);
      melling.view.destroy({ children: true });
    }
    mellings = [];

    const previousLevel = currentLevel();
    if (previousLevel) {
      pixiApp.stage.removeChild(previousLevel.view);
      previousLevel.teardown(engine);
    }

    currentLevelIndex = levelIndex;
    currentAttemptNames = names;

    // Rebuild from the original config rather than reusing the torn-down
    // Level - its Pixi view was just destroy()'d, and Pixi doesn't support
    // reviving a destroyed Container.
    const freshLevel = new Level(levelConfigs[levelIndex]);
    levels[levelIndex] = freshLevel;

    freshLevel.setupPhysics(engine, mellings);
    // Insert directly below the paddles, wherever they currently sit in the
    // stage - not a hardcoded index 0, which would land the level below
    // the video feed sprite that GameView adds to the stage before setup()
    // ever runs.
    pixiApp.stage.addChildAt(
      freshLevel.view,
      pixiApp.stage.getChildIndex(leftPaddle.view)
    );

    uiState.level = currentLevelIndex;
    uiState.totalCount = currentAttemptNames.length;
    uiState.spawnedCount = 0;
    uiState.aliveCount = 0;
    uiState.deadCount = 0;
    uiState.savedCount = 0;

    state.value = "playing";

    spawnTimeoutId = setTimeout(() => {
      spawnMellings();
    }, 3 * 1000);
  };

  const retry = (): void => {
    if (state.value !== "lose") return;
    // Nobody reached the goal on a loss, so the roster is left untouched -
    // retrying replays the same names, not a freshly-culled roster.
    startLevelAttempt(currentLevelIndex, currentAttemptNames);
  };

  const nextLevel = (): void => {
    if (state.value !== "win" || !hasNextLevel()) return;
    recordAttemptResults(mellings);
    startLevelAttempt(currentLevelIndex + 1, aliveRosterNames());
  };

  const restartGame = (): void => {
    resetRoster();
    startLevelAttempt(0, aliveRosterNames());
  };

  return {
    isInitialized,
    state,
    uiState,
    hasNextLevel,
    setup,
    start,
    retry,
    nextLevel,
    restartGame,
  };
}
