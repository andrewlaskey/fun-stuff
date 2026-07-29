import { Graphics } from "pixi.js";
import { PlatformOrientation } from "../types/LevelConfig";

export const PLATFORM_HEIGHT = 15;

export function drawPlatform(
  graphics: Graphics,
  width: number,
  orientation: PlatformOrientation,
  color: string,
  thickness: number = PLATFORM_HEIGHT
): void {
  graphics.clear();

  if (orientation === "horizontal") {
    graphics
      .rect(-width / 2, -thickness / 2, width, thickness)
      .fill(color);
  } else {
    graphics
      .rect(-thickness / 2, -width / 2, thickness, width)
      .fill(color);
  }
}
