import { describe, expect, it } from 'vitest'
import { buildHash, parseHash } from '../src/hooks/useHashRoute.ts'

describe('hash routing helpers', () => {
  it('parses home and unknown hashes safely', () => {
    expect(parseHash('')).toEqual({ route: 'home', lessonId: null, refIndex: null })
    expect(parseHash('#/')).toEqual({ route: 'home', lessonId: null, refIndex: null })
    expect(parseHash('#/unknown/X9')).toEqual({ route: 'home', lessonId: null, refIndex: null })
  })

  it('parses learn, snow, and log routes', () => {
    expect(parseHash('#/learn/D2')).toEqual({ route: 'learn', lessonId: 'D2', refIndex: null })
    expect(parseHash('#/learn/A1')).toEqual({ route: 'learn', lessonId: 'A1', refIndex: null })
    expect(parseHash('#/snow/B4')).toEqual({ route: 'snow', lessonId: 'B4', refIndex: null })
    expect(parseHash('#/snow/E6')).toEqual({ route: 'snow', lessonId: 'E6', refIndex: null })
    expect(parseHash('#/log')).toEqual({ route: 'log', lessonId: null, refIndex: null })
  })

  it('parses optional ref index on learn route and rejects invalid lesson ids', () => {
    expect(parseHash('#/learn/D2?ref=1')).toEqual({ route: 'learn', lessonId: 'D2', refIndex: 1 })
    expect(parseHash('#/learn/D5?ref=2')).toEqual({ route: 'learn', lessonId: 'D5', refIndex: 2 })
    expect(parseHash('#/learn/D2?ref=abc')).toEqual({ route: 'learn', lessonId: 'D2', refIndex: null })
    expect(parseHash('#/learn/Z9')).toEqual({ route: 'learn', lessonId: null, refIndex: null })
    expect(parseHash('#/snow/Z9')).toEqual({ route: 'snow', lessonId: null, refIndex: null })
  })

  it('builds normalized hashes', () => {
    expect(buildHash('home', 'D2')).toBe('#/')
    expect(buildHash('log', 'D2')).toBe('#/log')
    expect(buildHash('learn', 'C5')).toBe('#/learn/C5')
    expect(buildHash('snow')).toBe('#/snow/D2')
  })
})
