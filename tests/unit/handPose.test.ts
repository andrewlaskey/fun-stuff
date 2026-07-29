import { describe, expect, it } from 'vitest';
import { getKeypoint, getPalmCenter, isFist } from '../../src/utils/handPose';

function keypoint(name: ml5.HandLandmarkName, x: number, y: number): ml5.HandKeypoint {
  return { name, x, y };
}

function makeHand(keypoints: ml5.HandKeypoint[]): ml5.Hand {
  return { handedness: 'Right', confidence: 0.9, keypoints };
}

// Wrist + PIP/MCP joints are shared between fixtures below - only the
// fingertips move, mirroring how a real hand curls into a fist without the
// rest of the hand moving.
const wrist = keypoint('wrist', 100, 200);

const pipAndMcpJoints: ml5.HandKeypoint[] = [
  keypoint('thumb_cmc', 85, 190),
  keypoint('thumb_mcp', 80, 180),
  keypoint('thumb_ip', 70, 165),
  keypoint('index_finger_mcp', 90, 150),
  keypoint('index_finger_pip', 90, 120),
  keypoint('index_finger_dip', 90, 100),
  keypoint('middle_finger_mcp', 100, 150),
  keypoint('middle_finger_pip', 100, 115),
  keypoint('middle_finger_dip', 100, 90),
  keypoint('ring_finger_mcp', 110, 150),
  keypoint('ring_finger_pip', 110, 120),
  keypoint('ring_finger_dip', 110, 95),
  keypoint('pinky_finger_mcp', 120, 155),
  keypoint('pinky_finger_pip', 120, 130),
  keypoint('pinky_finger_dip', 120, 110),
];

// Fingertips far from the wrist relative to their PIP joint - an extended,
// open hand.
const extendedTips: ml5.HandKeypoint[] = [
  keypoint('thumb_tip', 60, 140),
  keypoint('index_finger_tip', 90, 80),
  keypoint('middle_finger_tip', 100, 70),
  keypoint('ring_finger_tip', 110, 80),
  keypoint('pinky_finger_tip', 120, 95),
];

// Fingertips folded back toward the wrist, closer than their PIP joint - a
// closed fist.
const curledTips: ml5.HandKeypoint[] = [
  keypoint('thumb_tip', 85, 175),
  keypoint('index_finger_tip', 98, 162),
  keypoint('middle_finger_tip', 102, 160),
  keypoint('ring_finger_tip', 106, 162),
  keypoint('pinky_finger_tip', 112, 165),
];

const openHand: ml5.Hand = makeHand([wrist, ...pipAndMcpJoints, ...extendedTips]);
const closedFist: ml5.Hand = makeHand([wrist, ...pipAndMcpJoints, ...curledTips]);

describe('getKeypoint', () => {
  it('finds a keypoint by landmark name', () => {
    expect(getKeypoint(openHand, 'wrist')).toEqual({ name: 'wrist', x: 100, y: 200 });
  });

  it('returns undefined for a missing landmark', () => {
    const bareHand = makeHand([keypoint('wrist', 0, 0)]);
    expect(getKeypoint(bareHand, 'thumb_tip')).toBeUndefined();
  });
});

describe('getPalmCenter', () => {
  it('averages the wrist and finger knuckles', () => {
    expect(getPalmCenter(openHand)).toEqual({ x: 104, y: 161 });
  });

  it('returns null when none of the palm landmarks are present', () => {
    const bareHand = makeHand([keypoint('thumb_tip', 0, 0)]);
    expect(getPalmCenter(bareHand)).toBeNull();
  });

  it('is unaffected by fingertip position', () => {
    expect(getPalmCenter(closedFist)).toEqual(getPalmCenter(openHand));
  });
});

describe('isFist', () => {
  it('is false for an open hand (no fingers curled)', () => {
    expect(isFist(openHand)).toBe(false);
  });

  it('is true for a closed fist (all four fingers curled)', () => {
    expect(isFist(closedFist)).toBe(true);
  });

  it('is false when fewer than minCurledFingers are curled', () => {
    // Only index and middle curled - ring and pinky stay extended.
    const twoCurled = makeHand([
      wrist,
      ...pipAndMcpJoints,
      keypoint('thumb_tip', 60, 140),
      keypoint('index_finger_tip', 98, 162),
      keypoint('middle_finger_tip', 102, 160),
      keypoint('ring_finger_tip', 110, 80),
      keypoint('pinky_finger_tip', 120, 95),
    ]);

    expect(isFist(twoCurled)).toBe(false);
  });

  it('is true once at least minCurledFingers are curled, tolerating one noisy finger', () => {
    // Index, middle, and ring curled; pinky stays extended.
    const threeCurled = makeHand([
      wrist,
      ...pipAndMcpJoints,
      keypoint('thumb_tip', 60, 140),
      keypoint('index_finger_tip', 98, 162),
      keypoint('middle_finger_tip', 102, 160),
      keypoint('ring_finger_tip', 106, 162),
      keypoint('pinky_finger_tip', 120, 95),
    ]);

    expect(isFist(threeCurled)).toBe(true);
  });

  it('returns false when the wrist landmark is missing', () => {
    const noWrist = makeHand([...pipAndMcpJoints, ...curledTips]);
    expect(isFist(noWrist)).toBe(false);
  });

  it('returns false when there are no tip/pip pairs to compare', () => {
    const bareHand = makeHand([wrist]);
    expect(isFist(bareHand)).toBe(false);
  });
});
