import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUNDLED_CATALOG } from '../src/data/catalog.generated.ts'
import { ALL_LESSONS, LESSON_MAP } from '../src/data/lessons.ts'
import { PUBLISHED_LESSON_IDS } from '../src/types/domain.ts'

describe('Lesson schema, built-in explainer, and public boundary', () => {
  it('publishes all 24 lessons with valid cross-references and explainers', () => {
    expect(ALL_LESSONS.map((l) => l.id)).toEqual([...PUBLISHED_LESSON_IDS])
    expect(BUNDLED_CATALOG.lessons).toHaveLength(24)
    const published = new Set<string>(PUBLISHED_LESSON_IDS)

    for (const lesson of ALL_LESSONS) {
      expect(lesson.version).toBe('1.0.0')
      expect(lesson.diagram.tracks).toHaveLength(2)
      expect(lesson.diagram.phases).toHaveLength(3)
      expect(lesson.explainer.durationSec).toBeGreaterThanOrEqual(10)
      expect(lesson.explainer.segments.length).toBeGreaterThanOrEqual(4)
      expect(lesson.explainer.segments[0].startSec).toBe(0)
      expect(lesson.explainer.segments.at(-1)?.endSec).toBe(lesson.explainer.durationSec)
      for (const seg of lesson.explainer.segments) {
        expect(seg.endSec).toBeGreaterThan(seg.startSec)
        expect(seg.caption.trim().length).toBeGreaterThan(0)
        expect(seg.frontWeight).toBeGreaterThanOrEqual(0)
        expect(seg.frontWeight).toBeLessThanOrEqual(100)
      }

      if (lesson.fallbackLessonId) {
        expect(published.has(lesson.fallbackLessonId)).toBe(true)
      }

      expect(lesson.rules.some((r) => r.kind === 'unsafe')).toBe(true)
      expect(lesson.rules.some((r) => r.kind === 'unclear')).toBe(true)
      for (const rule of lesson.rules) {
        for (const tpl of [rule.single, rule.repeated]) {
          if (tpl?.targetLessonId) {
            expect(published.has(tpl.targetLessonId)).toBe(true)
          }
        }
      }

      const raw = JSON.stringify(lesson)
      expect(raw).not.toMatch(/data:image\/jpeg/i)
      expect(raw).not.toMatch(/Library\/Mobile Documents/i)
      expect(raw).not.toMatch(/\.\.\/\.\.\/\.\./)
      expect(raw).not.toMatch(/选择本机视频/)
    }
  })

  it('enforces Stage A/B preview_and_coach mode and E5/E6 mandatory coachNotice & switch prerequisites', () => {
    for (const id of ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4'] as const) {
      expect(LESSON_MAP[id].practiceMode).toBe('preview_and_coach')
    }
    for (const id of ['C1', 'C2', 'C3', 'C4', 'C5', 'D1', 'D2', 'D3', 'D4', 'D5', 'E1', 'E2', 'E3', 'E4', 'E5', 'E6'] as const) {
      expect(LESSON_MAP[id].practiceMode).toBe('standard')
    }
    expect(LESSON_MAP.E5.snowCard.coachNotice).toBeTruthy()
    expect(LESSON_MAP.E6.snowCard.coachNotice).toContain('不能直接沿用惯用')
    expect(LESSON_MAP.E6.prerequisites).toContain('不能直接沿用惯用')
  })

  it('verifies D2 textbook pages (22, 87-88, 32) and 10s built-in explainer', () => {
    const d2 = LESSON_MAP.D2
    expect(d2.references.map((r) => r.pageLabel)).toEqual(['22', '87–88', '32'])
    expect(d2.explainer.durationSec).toBe(10)
    expect(d2.explainer.title).toBe('把 S 弯拆开看')
  })

  it('enforces B4 as preview_and_coach mode with across_slope board orientation and C5 toe->flat->heel edges', () => {
    expect(LESSON_MAP.B4.practiceMode).toBe('preview_and_coach')
    expect(LESSON_MAP.B4.diagram.tracks.every((t) => t.boardOrientation === 'across_slope')).toBe(true)
    expect(LESSON_MAP.C5.explainer.segments.map((s) => s.edge)).toEqual(['toe', 'flat', 'heel', 'heel'])
  })

  it('keeps public/lessons JSON packs and 96 synthesized MP3 clips present and free of .mp4/.pdf', () => {
    const publicDir = path.resolve(import.meta.dirname, '..', 'public')
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const full = path.join(dir, e.name)
        return e.isDirectory() ? walk(full) : [full]
      })
    const files = walk(publicDir)
    expect(files.some((f) => /\.(mp4|pdf|mov)$/i.test(f))).toBe(false)
    let mp3Count = 0
    for (const id of PUBLISHED_LESSON_IDS) {
      const p = path.join(publicDir, 'lessons', `${id}.json`)
      expect(fs.existsSync(p)).toBe(true)
      const built = JSON.parse(fs.readFileSync(p, 'utf-8')) as {
        explainer: { voiceCredit?: string; segments: Array<{ audioUrl?: string; audioDurationSec?: number }> }
      }
      expect(built.explainer.voiceCredit).toContain('Adrian')
      for (const seg of built.explainer.segments) {
        expect(seg.audioUrl).toMatch(/^\.\/audio\/[A-Z]\d\/.+\.mp3$/)
        expect(seg.audioDurationSec).toBeGreaterThan(2)
        const mp3Path = path.join(publicDir, seg.audioUrl!.replace(/^\.\//, ''))
        expect(fs.existsSync(mp3Path)).toBe(true)
        expect(fs.statSync(mp3Path).size).toBeGreaterThan(1024)
        mp3Count += 1
      }
    }
    expect(mp3Count).toBe(96)
  })
})
