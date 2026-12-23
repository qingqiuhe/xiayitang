import { describe, expect, it } from 'vitest'
import { BUNDLED_CATALOG } from '../src/data/catalog.generated.ts'
import { searchProblems } from '../src/engine/search.ts'

describe('T01 · Problem search & synonym equivalence', () => {
  it('returns the exact same ordered candidates for "后刃快" and "脚跟侧快"', () => {
    const a = searchProblems('后刃快', BUNDLED_CATALOG.lessons)
    const b = searchProblems('脚跟侧快', BUNDLED_CATALOG.lessons)
    expect(a.matches.length).toBeGreaterThan(0)
    expect(a.matches.map((m) => m.lessonId)).toEqual(b.matches.map((m) => m.lessonId))
    expect(a.matches[0].lessonId).toBe('D2')
    expect(a.matchedGroupLabel).toBe(b.matchedGroupLabel)
  })

  it('returns the exact same ordered candidates for "前刃快" and "脚尖侧快"', () => {
    const a = searchProblems('前刃快', BUNDLED_CATALOG.lessons)
    const b = searchProblems('脚尖侧快', BUNDLED_CATALOG.lessons)
    expect(a.matches.map((m) => m.lessonId)).toEqual(b.matches.map((m) => m.lessonId))
    expect(a.matches[0].lessonId).toBe('D2')
  })

  it('matches non-contiguous synonym phrasing "后刃有点快" and "脚跟侧总是太快" identically to [D2, D3]', () => {
    const a = searchProblems('后刃有点快', BUNDLED_CATALOG.lessons)
    const b = searchProblems('脚跟侧总是太快', BUNDLED_CATALOG.lessons)
    expect(a.matches.map((m) => m.lessonId)).toEqual(['D2', 'D3'])
    expect(b.matches.map((m) => m.lessonId)).toEqual(['D2', 'D3'])
    expect(a.matchedGroupLabel).toBe(b.matchedGroupLabel)
  })

  it('returns empty matches for unknown phrasing "板尾老甩" so UI never guesses a diagnosis', () => {
    const res = searchProblems('板尾老甩', BUNDLED_CATALOG.lessons)
    expect(res.matches).toEqual([])
    expect(res.matchedGroupLabel).toBeNull()
  })

  it('returns empty matches for blank input', () => {
    expect(searchProblems('   ', BUNDLED_CATALOG.lessons).matches).toEqual([])
  })

  it('matches all key problem areas cleanly', () => {
    expect(searchProblems('换刃接不上', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('C5')
    expect(searchProblems('停不住', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('B4')
    expect(searchProblems('分不清入弯和出弯', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('D1')
    expect(searchProblems('前后刃不一样', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('D3')
    expect(searchProblems('节奏不对', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('D4')
  })

  it('matches expanded Stage A-E lesson queries cleanly', () => {
    expect(searchProblems('雪道规则', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('A1')
    expect(searchProblems('装备检查', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('A2')
    expect(searchProblems('基本站姿', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('A4')
    expect(searchProblems('单脚移动', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('B1')
    expect(searchProblems('后刃推坡', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('B2')
    expect(searchProblems('前刃推坡', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('B3')
    expect(searchProblems('斜滑降', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('C1')
    expect(searchProblems('J弯', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('C2')
    expect(searchProblems('速度变化', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('D5')
    expect(searchProblems('搓雪', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('E1')
    expect(searchProblems('刻滑', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('E5')
    expect(searchProblems('反脚', BUNDLED_CATALOG.lessons).matches[0].lessonId).toBe('E6')
  })
})
