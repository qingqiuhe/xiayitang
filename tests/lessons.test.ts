import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUNDLED_CATALOG } from '../src/data/catalog.generated.ts'
import { ALL_LESSONS, LESSON_MAP } from '../src/data/lessons.ts'
import { checkLocalVideoVersion, shouldStopOrLoopClip } from '../src/engine/videoGuard.ts'
import { PUBLISHED_LESSON_IDS } from '../src/types/domain.ts'

describe('Lesson schema, public boundary, and D2 video guard', () => {
  it('publishes strictly the 6 trial lessons with valid cross-references', () => {
    expect(ALL_LESSONS.map((l) => l.id)).toEqual([...PUBLISHED_LESSON_IDS])
    expect(BUNDLED_CATALOG.lessons).toHaveLength(6)
    const published = new Set<string>(PUBLISHED_LESSON_IDS)

    for (const lesson of ALL_LESSONS) {
      expect(lesson.diagram.tracks).toHaveLength(2)
      expect(lesson.diagram.phases).toHaveLength(3)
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
    }
  })

  it('verifies D2 textbook pages (22, 87-88, 32) and video clip (2681-2691)', () => {
    const d2 = LESSON_MAP.D2
    expect(d2.references.map((r) => r.pageLabel)).toEqual(['22', '87–88', '32'])
    expect(d2.video.status).toBe('verified_local')
    expect(d2.video.startSec).toBe(2681)
    expect(d2.video.endSec).toBe(2691)
    expect(d2.video.footageType).toBe('室内讲解')
  })

  it('enforces B4 as preview_and_coach mode only', () => {
    expect(LESSON_MAP.B4.practiceMode).toBe('preview_and_coach')
  })

  it('validates local video version and duration before auto-seeking (T04/T05)', () => {
    const clip = LESSON_MAP.D2.video
    const matched = checkLocalVideoVersion(
      clip,
      '单板滑雪进阶教程（Mel-Band RoFormer 人声版）.mp4',
      3600,
    )
    expect(matched.status).toBe('matched')
    expect(matched.canAutoSeek).toBe(true)

    const mismatch = checkLocalVideoVersion(clip, '单板滑雪进阶教程.mp4', 3600)
    expect(mismatch.status).toBe('filename_mismatch')
    expect(mismatch.canAutoSeek).toBe(false)

    const short = checkLocalVideoVersion(
      clip,
      '单板滑雪进阶教程（Mel-Band RoFormer 人声版）.mp4',
      1200,
    )
    expect(short.status).toBe('too_short')
    expect(short.canAutoSeek).toBe(false)

    const pending = checkLocalVideoVersion(LESSON_MAP.D1.video, 'any.mp4', 4000)
    expect(pending.status).toBe('no_clip')
    expect(pending.canAutoSeek).toBe(false)

    expect(shouldStopOrLoopClip(2690.9, 2691)).toBe(false)
    expect(shouldStopOrLoopClip(2690.96, 2691)).toBe(true)
  })

  it('keeps public/lessons JSON packs generated and free of .mp4/.pdf', () => {
    const publicDir = path.resolve(import.meta.dirname, '..', 'public')
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const full = path.join(dir, e.name)
        return e.isDirectory() ? walk(full) : [full]
      })
    const files = walk(publicDir)
    expect(files.some((f) => /\.(mp4|pdf|mov)$/i.test(f))).toBe(false)
    for (const id of PUBLISHED_LESSON_IDS) {
      const p = path.join(publicDir, 'lessons', `${id}.json`)
      expect(fs.existsSync(p)).toBe(true)
    }
  })
})
