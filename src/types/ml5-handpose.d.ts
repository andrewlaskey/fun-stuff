// Type definitions for ml5.js handPose
declare namespace ml5 {
  type HandLandmarkName =
    | 'wrist'
    | 'thumb_cmc'
    | 'thumb_mcp'
    | 'thumb_ip'
    | 'thumb_tip'
    | 'index_finger_mcp'
    | 'index_finger_pip'
    | 'index_finger_dip'
    | 'index_finger_tip'
    | 'middle_finger_mcp'
    | 'middle_finger_pip'
    | 'middle_finger_dip'
    | 'middle_finger_tip'
    | 'ring_finger_mcp'
    | 'ring_finger_pip'
    | 'ring_finger_dip'
    | 'ring_finger_tip'
    | 'pinky_finger_mcp'
    | 'pinky_finger_pip'
    | 'pinky_finger_dip'
    | 'pinky_finger_tip';

  interface HandKeypoint {
    x: number;
    y: number;
    name: HandLandmarkName;
  }

  interface HandKeypoint3D {
    x: number;
    y: number;
    z: number;
    name: HandLandmarkName;
  }

  interface Hand {
    handedness: 'Left' | 'Right';
    confidence: number;
    keypoints: HandKeypoint[];
    keypoints3D?: HandKeypoint3D[];
  }

  interface HandPoseOptions {
    flipped?: boolean;
    maxHands?: number;
    runtime?: 'tfjs' | 'mediapipe';
    modelType?: 'full' | 'lite';
  }

  interface HandPose {
    ready?: Promise<void>;
    detectStart: (
      input: HTMLVideoElement,
      callback: (results: Array<Hand>) => void
    ) => void;
    detectStop: () => void;
  }

  function handPose(
    options?: HandPoseOptions,
    callback?: () => void
  ): HandPose;
}
