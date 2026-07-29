export interface Point {
  x: number;
  y: number;
}

const PALM_LANDMARKS: ml5.HandLandmarkName[] = [
  'wrist',
  'index_finger_mcp',
  'middle_finger_mcp',
  'ring_finger_mcp',
  'pinky_finger_mcp',
];

// Thumb is excluded - its tip-to-wrist distance doesn't shrink the same way
// on a curl as the other four fingers do, since it folds across the palm
// rather than down toward the wrist.
const CURL_FINGERS: { tip: ml5.HandLandmarkName; pip: ml5.HandLandmarkName }[] = [
  { tip: 'index_finger_tip', pip: 'index_finger_pip' },
  { tip: 'middle_finger_tip', pip: 'middle_finger_pip' },
  { tip: 'ring_finger_tip', pip: 'ring_finger_pip' },
  { tip: 'pinky_finger_tip', pip: 'pinky_finger_pip' },
];

export function getKeypoint(
  hand: ml5.Hand,
  name: ml5.HandLandmarkName
): ml5.HandKeypoint | undefined {
  return hand.keypoints.find((keypoint) => keypoint.name === name);
}

function averagePoint(points: Point[]): Point | null {
  if (points.length === 0) return null;

  const sum = points.reduce(
    (acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }),
    { x: 0, y: 0 }
  );

  return { x: sum.x / points.length, y: sum.y / points.length };
}

function distance(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// Center of the palm - wrist plus the four non-thumb knuckles - used as the
// hand's control point in place of bodyPose's single wrist keypoint.
export function getPalmCenter(hand: ml5.Hand): Point | null {
  const points = PALM_LANDMARKS.map((name) => getKeypoint(hand, name)).filter(
    (keypoint): keypoint is ml5.HandKeypoint => keypoint !== undefined
  );

  return averagePoint(points);
}

// A finger counts as curled if its tip sits closer to the wrist than its own
// PIP joint does - a folded finger doubles back toward the wrist, while an
// extended one reaches further away from it. This is a per-finger relative
// comparison (no absolute-distance threshold to tune), so it holds up
// regardless of hand size or distance from the camera. A fist is called once
// enough of the four fingers are curled, tolerating one finger's detection
// being noisy.
export function isFist(hand: ml5.Hand, minCurledFingers = 3): boolean {
  const wrist = getKeypoint(hand, 'wrist');
  if (!wrist) return false;

  let curledCount = 0;

  for (const { tip, pip } of CURL_FINGERS) {
    const tipPoint = getKeypoint(hand, tip);
    const pipPoint = getKeypoint(hand, pip);
    if (!tipPoint || !pipPoint) continue;

    if (distance(tipPoint, wrist) < distance(pipPoint, wrist)) {
      curledCount++;
    }
  }

  return curledCount >= minCurledFingers;
}
