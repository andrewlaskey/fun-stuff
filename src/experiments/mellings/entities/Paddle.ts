import { Bodies, Body, Composite, Engine } from "matter-js";
import { Graphics } from "pixi.js";

import { CATEGORIES } from "../utils/constants";
import { lerp } from "../../../utils/lerp";
import { drawPlatform } from "../utils/platformGraphics";
import { PlatformOrientation } from "../types/LevelConfig";

interface Point {
  x: number;
  y: number;
}

// Optional confidence property for keypoints
interface Keypoint extends Point {
  confidence: number;
}

// Consecutive matching frames required before flipping orientation, so a
// marginal/flickering fist detection doesn't toggle the paddle every frame.
const FIST_FRAMES_TO_SWITCH = 5;

export class Paddle {
  public body: Body;
  public view: Graphics;
  public orientation: PlatformOrientation = "horizontal";

  private paddleVerticalOffset = 60;
  private smoothness = 0.2; // Lower = smoother/slower, Higher = more responsive
  private targetPosition: Point = { x: 0, y: 0 };
  private hasTarget = false;
  private fistFrameCount = 0;
  private openFrameCount = 0;

  constructor(
    public width: number,
    public height: number,
    public color: string
  ) {
    this.body = Bodies.rectangle(0, 0, width, height, {
      isStatic: true,
      restitution: 0.8,
      collisionFilter: {
        mask: CATEGORIES.MELLING,
      },
    });

    this.view = new Graphics();
    drawPlatform(this.view, this.width, this.orientation, this.color, this.height);
  }

  setupPhysics(engine: Engine): void {
    Composite.add(engine.world, [this.body]);
  }

  update(deltaTime: number, pose: Keypoint | undefined, isFist: boolean): void {
    this.updateOrientation(isFist);

    if (pose && pose.confidence > 0.1) {
      this.targetPosition = {
        x: pose.x,
        y: pose.y - this.paddleVerticalOffset,
      };
      this.hasTarget = true;
    }

    if (this.hasTarget) {
      const smoothFactor = 1 - Math.pow(1 - this.smoothness, deltaTime * 60);

      const newPosition = {
        x: lerp(this.body.position.x, this.targetPosition.x, smoothFactor),
        y: lerp(this.body.position.y, this.targetPosition.y, smoothFactor),
      };

      Body.setPosition(this.body, newPosition);
      this.view.position.set(newPosition.x, newPosition.y);
    }
  }

  private updateOrientation(isFist: boolean): void {
    if (isFist) {
      this.fistFrameCount++;
      this.openFrameCount = 0;
    } else {
      this.openFrameCount++;
      this.fistFrameCount = 0;
    }

    const targetOrientation: PlatformOrientation = isFist
      ? "vertical"
      : "horizontal";
    const confirmedFrames = isFist ? this.fistFrameCount : this.openFrameCount;

    if (
      targetOrientation !== this.orientation &&
      confirmedFrames >= FIST_FRAMES_TO_SWITCH
    ) {
      this.setOrientation(targetOrientation);
    }
  }

  // Matter rectangle bodies can't be resized directly, but scaling a
  // width x height rect by swapped ratios turns it into a height x width
  // rect around the same centroid - cheaper than tearing down and rebuilding
  // the body. The scale factors are the inverse of each other depending on
  // which direction we're switching, since the body's current footprint
  // always matches `this.orientation` going into the call.
  private setOrientation(orientation: PlatformOrientation): void {
    const scaleX =
      orientation === "vertical"
        ? this.height / this.width
        : this.width / this.height;
    const scaleY =
      orientation === "vertical"
        ? this.width / this.height
        : this.height / this.width;

    Body.scale(this.body, scaleX, scaleY);
    this.orientation = orientation;
    drawPlatform(this.view, this.width, this.orientation, this.color, this.height);
  }

  setSmoothness(value: number): void {
    this.smoothness = Math.max(0.01, Math.min(1.0, value));
  }

  getDistanceToTarget(): number {
    if (!this.hasTarget) return 0;
    const dx = this.targetPosition.x - this.body.position.x;
    const dy = this.targetPosition.y - this.body.position.y;
    return Math.sqrt(dx * dx + dy * dy);
  }
}
