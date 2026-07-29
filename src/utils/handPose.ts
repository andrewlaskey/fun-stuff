export interface Point {
  x: number;
  y: number;
}

const PALM_LANDMARKS: ml5.HandLandmarkName[] = [
  'wrist',
  'index_finger_mcp',
  'middle_finger_mcp',
  'ring_finger_mcp',
  'pinky_mcp',
];

const FINGERTIP_LANDMARKS: ml5.HandLandmarkName[] = [
  'thumb_tip',
  'index_finger_tip',
  'middle_finger_tip',
  'ring_finger_tip',
  'pinky_tip',
];

const KNUCKLE_LANDMARKS: ml5.HandLandmarkName[] = [
  'thumb_mcp',
  'index_finger_mcp',
  'middle_finger_mcp',
  'ring_finger_mcp',
  'pinky_mcp',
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

// A fist is detected by comparing how far fingertips sit from the palm
// center against how far the knuckles sit from it. A curled fingertip ends
// up close to the palm (comparable to or nearer than its own knuckle);
// distances are compared as a ratio, not absolute pixels, so it stays valid
// regardless of hand size or distance from the camera.
export function isFist(hand: ml5.Hand, curlRatioThreshold = 0.6): boolean {
  const palmCenter = getPalmCenter(hand);
  if (!palmCenter) return false;

  const tipDistances: number[] = [];
  const knuckleDistances: number[] = [];

  for (let i = 0; i < FINGERTIP_LANDMARKS.length; i++) {
    const tip = getKeypoint(hand, FINGERTIP_LANDMARKS[i]);
    const knuckle = getKeypoint(hand, KNUCKLE_LANDMARKS[i]);
    if (!tip || !knuckle) continue;

    tipDistances.push(distance(tip, palmCenter));
    knuckleDistances.push(distance(knuckle, palmCenter));
  }

  if (tipDistances.length === 0) return false;

  const avgTipDistance =
    tipDistances.reduce((a, b) => a + b, 0) / tipDistances.length;
  const avgKnuckleDistance =
    knuckleDistances.reduce((a, b) => a + b, 0) / knuckleDistances.length;

  if (avgKnuckleDistance === 0) return false;

  return avgTipDistance / avgKnuckleDistance < curlRatioThreshold;
}
