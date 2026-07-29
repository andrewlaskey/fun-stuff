import { Ref } from "vue";
import { Keypoint } from "./handpose";
import { PaddleInputFrame, PaddleInputSampler } from "../types/PaddleInput";

// Consecutive matching samples required before confirming a fist/open
// transition - moved here from Paddle so drag/gamepad inputs (which fire
// discrete, already-debounced events) don't inherit gesture-detection noise
// handling they don't need.
const FIST_FRAMES_TO_CONFIRM = 5;

// Paddle previously only accepted a hand target once its confidence cleared
// this bar, in addition to whatever gating useHandTracking() already did.
const POSITION_CONFIDENCE_THRESHOLD = 0.1;

function toPosition(hand: Keypoint | null): { x: number; y: number } | null {
  if (!hand || hand.confidence <= POSITION_CONFIDENCE_THRESHOLD) return null;
  return { x: hand.x, y: hand.y };
}

// Builds a per-tick sampler for one hand's input. Debounces the raw isFist
// boolean exactly as Paddle used to internally: `toggleOrientation` only
// pulses true once the fist/open state has held for FIST_FRAMES_TO_CONFIRM
// consecutive samples. The pulse fires on both the open->fist and
// fist->open transitions, matching the old behavior where holding a fist
// meant vertical and releasing it meant horizontal.
export function createHandTrackingSampler(
  hand: Ref<Keypoint | null>,
  isFist: Ref<boolean>
): PaddleInputSampler {
  let confirmedIsFist = false;
  let fistFrameCount = 0;
  let openFrameCount = 0;

  return (): PaddleInputFrame => {
    if (isFist.value) {
      fistFrameCount++;
      openFrameCount = 0;
    } else {
      openFrameCount++;
      fistFrameCount = 0;
    }

    const confirmedFrames = isFist.value ? fistFrameCount : openFrameCount;
    let toggleOrientation = false;

    if (
      isFist.value !== confirmedIsFist &&
      confirmedFrames >= FIST_FRAMES_TO_CONFIRM
    ) {
      confirmedIsFist = isFist.value;
      toggleOrientation = true;
    }

    return {
      position: toPosition(hand.value),
      toggleOrientation,
    };
  };
}

export function usePaddleInputFromHandTracking(
  leftHand: Ref<Keypoint | null>,
  rightHand: Ref<Keypoint | null>,
  leftHandIsFist: Ref<boolean>,
  rightHandIsFist: Ref<boolean>
): { left: PaddleInputSampler; right: PaddleInputSampler } {
  return {
    left: createHandTrackingSampler(leftHand, leftHandIsFist),
    right: createHandTrackingSampler(rightHand, rightHandIsFist),
  };
}
