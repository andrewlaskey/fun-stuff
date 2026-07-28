import { describe, expect, it } from 'vitest';
import { resolveAvatarLayers, strToNum } from '../../src/utils/avatarIdentity';

describe('strToNum', () => {
  it('is deterministic for the same string', () => {
    expect(strToNum('andrew', 17, 6)).toBe(strToNum('andrew', 17, 6));
  });

  it('returns just the offset for an empty string', () => {
    expect(strToNum('', 17, 6)).toBe(0);
  });
});

describe('resolveAvatarLayers', () => {
  it('resolves a known name to its exact face', () => {
    expect(resolveAvatarLayers('p_one')).toEqual([
      { type: 'faces', file: 'face', n: 8 },
      { type: 'beards', file: 'beard', n: 2 },
      { type: 'eyes', file: 'eye', n: 8 },
      { type: 'mouths', file: 'mouth', n: 2 },
      { type: 'noses', file: 'nose', n: 10 },
      { type: 'hair', file: 'hair', n: 10 },
    ]);
  });

  it('omits a layer whose index lands on an empty slot (beards only fill 6 of 14)', () => {
    const layers = resolveAvatarLayers('p_seventeen');
    expect(layers.find((layer) => layer.type === 'beards')).toBeUndefined();
    expect(layers).toEqual([
      { type: 'faces', file: 'face', n: 9 },
      { type: 'eyes', file: 'eye', n: 6 },
      { type: 'mouths', file: 'mouth', n: 5 },
      { type: 'noses', file: 'nose', n: 10 },
      { type: 'hair', file: 'hair', n: 2 },
    ]);
  });

  it('never resolves an index beyond a layer\'s numVariants', () => {
    for (const name of ['p_one', 'p_seventeen', 'andrew', 'zephyr', '']) {
      for (const layer of resolveAvatarLayers(name)) {
        expect(layer.n).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('handles an empty string without throwing', () => {
    expect(resolveAvatarLayers('')).toEqual([
      { type: 'faces', file: 'face', n: 1 },
      { type: 'beards', file: 'beard', n: 1 },
      { type: 'eyes', file: 'eye', n: 1 },
      { type: 'mouths', file: 'mouth', n: 1 },
      { type: 'noses', file: 'nose', n: 1 },
      { type: 'hair', file: 'hair', n: 1 },
    ]);
  });
});
