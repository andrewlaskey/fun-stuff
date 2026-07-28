import gsap from "gsap";
import {
  Bodies,
  Body,
  Vector,
  World,
  Query,
  Composite,
  Engine,
  Events,
  Collision,
} from "matter-js";
import { Container, Graphics } from "pixi.js";

import { CATEGORIES } from "../utils/constants";
import { buildAvatarGraphics, type AvatarSvgLookup } from "../../../utils/avatarPixi";

const AVATAR_SVGS = import.meta.glob("../../avatars/avatar_shapes/**/*.svg", {
  eager: true,
  query: "?raw",
  import: "default",
}) as Record<string, string>;

const getAvatarSvg: AvatarSvgLookup = (type, file, n) => {
  return AVATAR_SVGS[`../../avatars/avatar_shapes/${type}/${file}_${n}.svg`];
};

export type MellingState = "alive" | "dying" | "dead" | "goal";
export class Melling {
  public body: Body;
  public groundSensor: Body;
  public name: string;
  public color: string;
  public state: MellingState = "alive";
  public isOnGround = true; // always move horizontally for now regardless if on ground. it looks better

  public view: Container;

  private width = 40;
  private height = 45;
  private direction = 1; // 1 for right, -1 for left
  private speed = 0.5;

  private dealthCountdown = 0.5;

  private particleFactor = 0;
  private scaleFactor = 1;

  private avatarContainer: Container;
  private deathContainer: Container;

  constructor(x: number, y: number, name: string) {
    this.body = Bodies.rectangle(x, y, this.width, this.height, {
      restitution: 0.75,
      inertia: Infinity,
      collisionFilter: {
        category: CATEGORIES.MELLING,
        mask: ~CATEGORIES.MELLING,
      },
    });
    this.groundSensor = Bodies.rectangle(
      x,
      y + this.height / 2,
      this.width * 1.2,
      this.height * 0.1,
      {
        isSensor: true,
        collisionFilter: {
          category: CATEGORIES.MELLING,
          mask: ~CATEGORIES.MELLING,
        },
      }
    );
    this.name = name;

    this.view = new Container();
    this.view.position.set(x, y);

    const { container: avatarBody, faceColor } = buildAvatarGraphics(
      name,
      getAvatarSvg,
      this.width
    );
    // avatar_shapes SVGs are 440x490; buildAvatarGraphics scales to `width`
    // wide and preserves that aspect, so the rendered height follows from it.
    const avatarHeight = (this.width * 490) / 440;
    avatarBody.position.set(-this.width / 2, -avatarHeight / 2);
    this.color = faceColor;

    this.avatarContainer = new Container();
    this.avatarContainer.addChild(avatarBody);

    this.deathContainer = new Container();
    this.deathContainer.visible = false;
    for (let i = 0; i < 4; i++) {
      this.deathContainer.addChild(
        new Graphics().rect(0, 0, 5, 5).fill(this.color)
      );
    }

    this.view.addChild(this.avatarContainer, this.deathContainer);
  }

  getBodies(): Body[] {
    return [this.body, this.groundSensor];
  }

  render(): void {
    this.view.position.set(this.body.position.x, this.body.position.y);

    if (this.state === "alive") {
      this.view.visible = true;
      this.avatarContainer.visible = true;
      this.deathContainer.visible = false;

      this.avatarContainer.scale.set(
        this.scaleFactor * this.direction,
        this.scaleFactor
      );
    } else if (this.state === "dying") {
      this.view.visible = true;
      this.avatarContainer.visible = false;
      this.deathContainer.visible = true;

      const w = (this.width / 2) * this.particleFactor;
      const h = (this.height / 2) * this.particleFactor;
      const [topRight, topLeft, bottomRight, bottomLeft] =
        this.deathContainer.children;
      topRight.position.set(w, -h);
      topLeft.position.set(-w, -h);
      bottomRight.position.set(w, h);
      bottomLeft.position.set(-w, h);
    } else {
      this.view.visible = false;
    }
  }

  update(engine: Engine): void {
    if (this.state === "alive") {
      this.aliveUpdate(engine);
    }
  }

  kill(engine: Engine): void {
    this.state = "dying";

    gsap.to(this, {
      particleFactor: 1,
      duration: this.dealthCountdown,
      ease: "expoOut",
      onComplete: () => {
        this.state = "dead";
        Composite.remove(engine.world, this.getBodies());
      },
    });
  }

  goal(engine: Engine): void {
    gsap.to(this, {
      scaleFactor: 0,
      delay: 0.5,
      duration: this.dealthCountdown,
      ease: "circOut",
      onComplete: () => {
        this.state = "goal";
        Composite.remove(engine.world, this.getBodies());
      },
    });
  }

  private aliveUpdate(engine: Engine): void {
    // Only move horizontally if on ground
    if (this.isOnGround) {
      // Check for wall collision
      const hitWall = this.checkWallCollision(engine);
      if (hitWall) {
        // Change direction when hitting a wall
        this.direction *= -1;
      }

      // Move in current direction
      Body.setVelocity(this.body, {
        x: this.speed * this.direction,
        y: this.body.velocity.y,
      });
    } else {
      // If falling, stop horizontal movement
      Body.setVelocity(this.body, {
        x: 0,
        y: this.body.velocity.y,
      });
    }

    Body.setPosition(this.groundSensor, {
      x: this.body.position.x,
      y: this.body.position.y + +(this.height / 2),
    });
  }

  // Check for wall collision using raycast
  private checkWallCollision(engine: Engine): boolean {
    const rayDistance = this.width / 2 + 2;
    const rayStart = Vector.create(this.body.position.x, this.body.position.y);
    const rayEnd = Vector.create(
      this.body.position.x + rayDistance * this.direction,
      this.body.position.y
    );

    const collisions = Query.ray(
      Composite.allBodies(engine.world),
      rayStart,
      rayEnd
    );

    // Filter out self and other Mellings from results
    return collisions.some((collision) => {
      const bodyA = collision.bodyA;
      const bodyB = collision.bodyB;

      // Check that it's not self
      if (bodyA === this.body || bodyB === this.body) {
        return false;
      }

      // Check that it's not another Melling by checking category
      const otherBody = bodyA === this.body ? bodyB : bodyA;
      return (
        otherBody.collisionFilter.category !== CATEGORIES.MELLING &&
        otherBody.collisionFilter.category !== CATEGORIES.GOAL
      );
    });
  }
}
