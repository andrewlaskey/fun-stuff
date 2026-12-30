import { describe, it, expect } from 'vitest'
import { approachAngle, shortestAngleDelta } from '../../src/utils/angles'

describe('shortestAngleDelta', () => {
  it('crosses the PI seam instead of going the long way round', () => {
    expect(shortestAngleDelta(3, -3)).toBeCloseTo(2 * Math.PI - 6)
    expect(shortestAngleDelta(-3, 3)).toBeCloseTo(6 - 2 * Math.PI)
  })

  it('ignores whole turns accumulated in the starting angle', () => {
    expect(shortestAngleDelta(4 * Math.PI + 0.1, 0.3)).toBeCloseTo(0.2)
  })
})

describe('approachAngle', () => {
  it('does not move when no time passes', () => {
    expect(approachAngle(1, 2, 0)).toBe(1)
  })

  it('arrives exactly, without overshooting', () => {
    let angle = 0
    for (let i = 0; i < 120; i++) {
      angle = approachAngle(angle, 2, 1 / 60)
      expect(angle).toBeLessThanOrEqual(2)
    }
    expect(angle).toBeCloseTo(2, 10)
  })

  it('stays on a slowly moving target with no lag', () => {
    let target = 0
    let angle = 0
    for (let i = 0; i < 60; i++) {
      target += 0.2 / 60
      angle = approachAngle(angle, target, 1 / 60)
    }
    expect(angle).toBeCloseTo(target, 10)
  })
})
