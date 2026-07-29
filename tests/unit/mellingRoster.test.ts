import { describe, expect, it } from 'vitest';
import {
  aliveNames,
  applyRosterResults,
  createRoster,
  generateRosterNames,
  numberToWords,
} from '../../src/experiments/mellings/data/mellingRoster';

describe('numberToWords', () => {
  it('spells out single digits and teens', () => {
    expect(numberToWords(1)).toBe('one');
    expect(numberToWords(9)).toBe('nine');
    expect(numberToWords(13)).toBe('thirteen');
    expect(numberToWords(19)).toBe('nineteen');
  });

  it('spells out round tens', () => {
    expect(numberToWords(20)).toBe('twenty');
    expect(numberToWords(90)).toBe('ninety');
  });

  it('hyphenates compound tens', () => {
    expect(numberToWords(21)).toBe('twenty-one');
    expect(numberToWords(42)).toBe('forty-two');
    expect(numberToWords(99)).toBe('ninety-nine');
  });

  it('special-cases 100', () => {
    expect(numberToWords(100)).toBe('one-hundred');
  });
});

describe('generateRosterNames', () => {
  it('generates p_-prefixed names in order', () => {
    const names = generateRosterNames(5);
    expect(names).toEqual(['p_one', 'p_two', 'p_three', 'p_four', 'p_five']);
  });

  it('generates exactly `count` unique names, ending at p_one-hundred for 100', () => {
    const names = generateRosterNames(100);
    expect(names).toHaveLength(100);
    expect(new Set(names).size).toBe(100);
    expect(names[names.length - 1]).toBe('p_one-hundred');
  });
});

describe('createRoster', () => {
  it('starts everyone alive', () => {
    const roster = createRoster(5);
    expect(roster).toEqual([
      { name: 'p_one', status: 'alive' },
      { name: 'p_two', status: 'alive' },
      { name: 'p_three', status: 'alive' },
      { name: 'p_four', status: 'alive' },
      { name: 'p_five', status: 'alive' },
    ]);
  });
});

describe('aliveNames', () => {
  it('returns only alive entries', () => {
    const roster = [
      { name: 'p_one', status: 'alive' as const },
      { name: 'p_two', status: 'dead' as const },
      { name: 'p_three', status: 'alive' as const },
    ];
    expect(aliveNames(roster)).toEqual(['p_one', 'p_three']);
  });
});

describe('applyRosterResults', () => {
  it('marks non-survivors dead and leaves survivors alive', () => {
    const roster = createRoster(4); // p_one, p_two, p_three, p_four
    const next = applyRosterResults(roster, ['p_two', 'p_four']);
    expect(next).toEqual([
      { name: 'p_one', status: 'dead' },
      { name: 'p_two', status: 'alive' },
      { name: 'p_three', status: 'dead' },
      { name: 'p_four', status: 'alive' },
    ]);
  });

  it('never revives an already-dead entry, even if named as a survivor', () => {
    const roster = [
      { name: 'p_one', status: 'dead' as const },
      { name: 'p_two', status: 'alive' as const },
    ];
    const next = applyRosterResults(roster, ['p_one', 'p_two']);
    expect(next).toEqual([
      { name: 'p_one', status: 'dead' },
      { name: 'p_two', status: 'alive' },
    ]);
  });

  it('does not mutate the input roster', () => {
    const roster = createRoster(2);
    const frozen = JSON.parse(JSON.stringify(roster));
    applyRosterResults(roster, []);
    expect(roster).toEqual(frozen);
  });

  it('shrinks the alive set across repeated attempts, matching multi-level survival', () => {
    let roster = createRoster(5); // p_one..p_five
    roster = applyRosterResults(roster, ['p_one', 'p_two', 'p_three']); // level 1: 3 survive
    expect(aliveNames(roster)).toEqual(['p_one', 'p_two', 'p_three']);

    roster = applyRosterResults(roster, ['p_one']); // level 2: only p_one survives
    expect(aliveNames(roster)).toEqual(['p_one']);
    // p_two and p_three are now permanently dead, not just "not this attempt"
    expect(roster.find((e) => e.name === 'p_two')).toEqual({ name: 'p_two', status: 'dead' });
  });
});
