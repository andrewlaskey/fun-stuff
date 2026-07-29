import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { createHandTrackingSampler } from '../../src/experiments/mellings/composables/paddleInput';
import type { Keypoint } from '../../src/experiments/mellings/composables/handpose';

const OPEN_HAND: Keypoint = { x: 10, y: 20, confidence: 0.9 };

describe('createHandTrackingSampler', () => {
  it('reports position only above the confidence threshold', () => {
    const hand = ref<Keypoint | null>({ x: 10, y: 20, confidence: 0.1 });
    const isFist = ref(false);
    const sample = createHandTrackingSampler(hand, isFist);

    expect(sample().position).toBeNull();

    hand.value = { x: 10, y: 20, confidence: 0.11 };
    expect(sample().position).toEqual({ x: 10, y: 20 });

    hand.value = null;
    expect(sample().position).toBeNull();
  });

  it('does not pulse toggleOrientation before FIST_FRAMES_TO_CONFIRM consecutive samples', () => {
    const hand = ref<Keypoint | null>(OPEN_HAND);
    const isFist = ref(false);
    const sample = createHandTrackingSampler(hand, isFist);

    sample(); // establish baseline (open)
    isFist.value = true;

    for (let i = 0; i < 4; i++) {
      expect(sample().toggleOrientation).toBe(false);
    }
  });

  it('pulses toggleOrientation exactly once when a fist is confirmed', () => {
    const hand = ref<Keypoint | null>(OPEN_HAND);
    const isFist = ref(false);
    const sample = createHandTrackingSampler(hand, isFist);

    sample(); // establish baseline (open)
    isFist.value = true;

    for (let i = 0; i < 4; i++) sample();
    expect(sample().toggleOrientation).toBe(true);
    expect(sample().toggleOrientation).toBe(false);
  });

  it('pulses again on the fist->open transition', () => {
    const hand = ref<Keypoint | null>(OPEN_HAND);
    const isFist = ref(false);
    const sample = createHandTrackingSampler(hand, isFist);

    sample();
    isFist.value = true;
    for (let i = 0; i < 5; i++) sample();

    isFist.value = false;
    for (let i = 0; i < 4; i++) {
      expect(sample().toggleOrientation).toBe(false);
    }
    expect(sample().toggleOrientation).toBe(true);
  });

  it('resets the debounce count when the raw state flickers', () => {
    const hand = ref<Keypoint | null>(OPEN_HAND);
    const isFist = ref(false);
    const sample = createHandTrackingSampler(hand, isFist);

    sample();
    isFist.value = true;
    sample();
    sample();
    isFist.value = false; // flicker back before confirming
    sample();
    isFist.value = true;

    for (let i = 0; i < 4; i++) {
      expect(sample().toggleOrientation).toBe(false);
    }
    expect(sample().toggleOrientation).toBe(true);
  });
});
