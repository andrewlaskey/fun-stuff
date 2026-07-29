export interface Point {
  x: number;
  y: number;
}

export interface PaddleInputFrame {
  position: Point | null;
  toggleOrientation: boolean;
}

// Called once per game-loop tick to sample the current input state for one
// paddle. A function rather than a reactive Ref so debounce/edge-detection
// state (see paddleInput.ts) can't be read more than once per tick and
// double-fire a toggle pulse.
export type PaddleInputSampler = () => PaddleInputFrame;
