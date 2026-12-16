import { describe, expect, it } from 'vitest'
import {
  computeBoardAngle,
  describeNoseDirection,
  normalizeDownhillDeg,
} from '../src/engine/trackGeometry.ts'

describe('Track geometry helpers', () => {
  it('aligns tangent boardDeg directly with atan2(dy, dx)', () => {
    const right = computeBoardAngle(10, 0, 'tangent')
    expect(right.tangentDeg).toBeCloseTo(0, 5)
    expect(right.boardDeg).toBeCloseTo(0, 5)

    const down = computeBoardAngle(0, 10, 'tangent')
    expect(down.tangentDeg).toBeCloseTo(90, 5)
    expect(down.boardDeg).toBeCloseTo(90, 5)

    const diagLeft = computeBoardAngle(-10, 10, 'tangent')
    expect(diagLeft.tangentDeg).toBeCloseTo(135, 5)
    expect(diagLeft.boardDeg).toBeCloseTo(135, 5)
  })

  it('keeps across_slope board horizontal downhill and within [-14, 14] laterally', () => {
    const straightDown = computeBoardAngle(0, 20, 'across_slope')
    expect(straightDown.boardDeg).toBe(0)
    expect(straightDown.tangentDeg).toBeCloseTo(90, 5)

    const nearDown = computeBoardAngle(1, 20, 'across_slope') // |lateral| ~= 0.05 < 0.12
    expect(nearDown.boardDeg).toBe(0)

    const glideRight = computeBoardAngle(20, 4, 'across_slope')
    expect(glideRight.boardDeg).toBeGreaterThan(0)
    expect(glideRight.boardDeg).toBeLessThanOrEqual(14)

    const glideLeft = computeBoardAngle(-20, 4, 'across_slope')
    expect(glideLeft.boardDeg).toBeLessThan(0)
    expect(glideLeft.boardDeg).toBeGreaterThanOrEqual(-14)

    const pureRight = computeBoardAngle(10, 0, 'across_slope')
    expect(pureRight.boardDeg).toBe(14)

    const pureLeft = computeBoardAngle(-10, 0, 'across_slope')
    expect(pureLeft.boardDeg).toBe(-14)

    const degenerate = computeBoardAngle(0, 0, 'across_slope')
    expect(degenerate).toEqual({ tangentDeg: 90, boardDeg: 0 })
  })

  it('normalizes downhill hemisphere angles into [0, 180]', () => {
    expect(normalizeDownhillDeg(90)).toBe(90)
    expect(normalizeDownhillDeg(0)).toBe(0)
    expect(normalizeDownhillDeg(180)).toBe(180)
    expect(normalizeDownhillDeg(450)).toBe(90)
    expect(normalizeDownhillDeg(-30)).toBe(30)
    expect(normalizeDownhillDeg(210)).toBe(150)
  })

  it('describes nose/travel directions relative to the fall line', () => {
    expect(describeNoseDirection(90)).toBe('朝向坡下')
    expect(describeNoseDirection(72)).toBe('朝向坡下')
    expect(describeNoseDirection(108)).toBe('朝向坡下')
    expect(describeNoseDirection(60)).toBe('偏向坡下')
    expect(describeNoseDirection(120)).toBe('偏向坡下')
    expect(describeNoseDirection(25)).toBe('转向坡侧')
    expect(describeNoseDirection(165)).toBe('转向坡侧')
  })
})
