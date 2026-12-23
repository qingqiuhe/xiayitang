import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { ALL_LESSONS } from '../src/data/lessons.ts'
import { PUBLISHED_LESSON_IDS, type LessonCatalog, type LessonCatalogItem, type LessonPack } from '../src/types/domain.ts'

const root = path.resolve(import.meta.dirname, '..')
const outDir = path.join(root, 'public', 'lessons')
const audioManifestPath = path.join(root, 'public', 'audio', 'manifest.json')
const genFile = path.join(root, 'src', 'data', 'catalog.generated.ts')

interface AudioClipMeta {
  lessonId: string
  segmentId: string
  url: string
  bytes: number
  durationSec: number
  sha256: string
}

interface AudioManifest {
  provider: string
  model: string
  voiceName: string
  voiceAuthor?: string
  clips: Record<string, AudioClipMeta>
}

function loadAudioManifest(): AudioManifest | null {
  if (!fs.existsSync(audioManifestPath)) return null
  return JSON.parse(fs.readFileSync(audioManifestPath, 'utf-8')) as AudioManifest
}

const FORBIDDEN_PATTERNS = [
  /data:image\/jpeg/i,
  /Library\/Mobile Documents/i,
  /com~apple~CloudDocs/i,
  /\.\.\/\.\.\/\.\./,
  /\/Users\//,
  /\/Downloads\//,
  /file:\/\//i,
]

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    throw new Error(`Lesson validation failed: ${msg}`)
  }
}

function validateLesson(lesson: LessonPack, publishedSet: Set<string>) {
  assert(publishedSet.has(lesson.id), `Unexpected lesson id: ${lesson.id}`)
  assert(lesson.version && /^\d+\.\d+\.\d+$/.test(lesson.version), `${lesson.id}: invalid version`)
  assert(lesson.ruleVersion, `${lesson.id}: missing ruleVersion`)
  assert(lesson.diagram.tracks.length === 2, `${lesson.id}: must have 2 diagram tracks`)
  assert(lesson.diagram.phases.length === 3, `${lesson.id}: must have 3 diagram phases`)
  assert(lesson.explainer && lesson.explainer.durationSec > 0, `${lesson.id}: missing explainer`)
  assert(lesson.explainer.segments.length >= 2, `${lesson.id}: explainer needs at least 2 segments`)
  let prevEnd = 0
  for (const seg of lesson.explainer.segments) {
    assert(seg.startSec === prevEnd, `${lesson.id}/${seg.id}: expected startSec ${prevEnd}, got ${seg.startSec}`)
    assert(seg.endSec > seg.startSec && seg.endSec <= lesson.explainer.durationSec, `${lesson.id}/${seg.id}: invalid segment time range`)
    assert(seg.caption.trim().length > 0, `${lesson.id}/${seg.id}: empty caption`)
    if (seg.edge === 'heel') {
      assert(seg.edgeTilt >= 0, `${lesson.id}/${seg.id}: heel edge requires edgeTilt >= 0`)
    } else if (seg.edge === 'toe') {
      assert(seg.edgeTilt <= 0, `${lesson.id}/${seg.id}: toe edge requires edgeTilt <= 0`)
    } else {
      assert(Math.abs(seg.edgeTilt) <= 12, `${lesson.id}/${seg.id}: flat edge requires |edgeTilt| <= 12`)
    }
    prevEnd = seg.endSec
  }
  assert(prevEnd === lesson.explainer.durationSec, `${lesson.id}: explainer segments end at ${prevEnd}, expected ${lesson.explainer.durationSec}`)
  assert(lesson.references.length >= 1, `${lesson.id}: must have at least 1 reference`)
  assert(lesson.rules.length >= 4, `${lesson.id}: must have review rules`)
  assert(
    lesson.rules.some((r) => r.kind === 'unsafe'),
    `${lesson.id}: missing unsafe rule`,
  )
  assert(
    lesson.rules.some((r) => r.kind === 'unclear'),
    `${lesson.id}: missing unclear rule`,
  )

  const seenRuleIds = new Set<string>()
  for (const rule of lesson.rules) {
    assert(!seenRuleIds.has(rule.id), `${lesson.id}: duplicate rule id ${rule.id}`)
    seenRuleIds.add(rule.id)
    for (const tpl of [rule.single, rule.repeated]) {
      if (!tpl) continue
      if (tpl.targetLessonId !== null) {
        assert(
          publishedSet.has(tpl.targetLessonId),
          `${lesson.id}/${rule.id}: targetLessonId "${tpl.targetLessonId}" is not a published trial lesson`,
        )
      }
      assert(tpl.headline.trim().length > 0, `${lesson.id}/${rule.id}: empty headline`)
      assert(tpl.reason.trim().length > 0, `${lesson.id}/${rule.id}: empty reason`)
      assert(tpl.condition.trim().length > 0, `${lesson.id}/${rule.id}: empty condition`)
    }
  }

  if (lesson.fallbackLessonId !== null) {
    assert(
      publishedSet.has(lesson.fallbackLessonId),
      `${lesson.id}: fallbackLessonId "${lesson.fallbackLessonId}" is not published`,
    )
  }

  const serialized = JSON.stringify(lesson)
  for (const pat of FORBIDDEN_PATTERNS) {
    assert(!pat.test(serialized), `${lesson.id}: matched forbidden pattern ${pat}`)
  }
}

fs.mkdirSync(outDir, { recursive: true })
const publishedSet = new Set<string>(PUBLISHED_LESSON_IDS)
assert(
  ALL_LESSONS.length === PUBLISHED_LESSON_IDS.length,
  `Expected ${PUBLISHED_LESSON_IDS.length} lessons, got ${ALL_LESSONS.length}`,
)

const audioManifest = loadAudioManifest()
const catalogItems: LessonCatalogItem[] = []
for (const lesson of ALL_LESSONS) {
  validateLesson(lesson, publishedSet)

  let audioBytes = 0
  let audioCount = 0
  const audioHashes: string[] = []
  const enrichedLesson: LessonPack = audioManifest
    ? {
        ...lesson,
        explainer: {
          ...lesson.explainer,
          voiceCredit: `语音由 ${audioManifest.provider}（${audioManifest.model} · ${audioManifest.voiceName}）预先合成，保存到雪场卡后可离线播放。`,
          segments: lesson.explainer.segments.map((seg) => {
            const clip = audioManifest.clips[seg.id]
            if (!clip) {
              throw new Error(`Missing synthesized audio clip for ${lesson.id}/${seg.id} in public/audio/manifest.json`)
            }
            const clipFile = path.join(root, 'public', clip.url.replace(/^\.\//, ''))
            assert(fs.existsSync(clipFile), `${lesson.id}/${seg.id}: audio file missing on disk (${clip.url})`)
            audioBytes += clip.bytes
            audioCount += 1
            audioHashes.push(`${seg.id}:${clip.sha256}`)
            return {
              ...seg,
              audioUrl: clip.url,
              audioBytes: clip.bytes,
              audioDurationSec: clip.durationSec,
            }
          }),
        },
      }
    : lesson

  const json = JSON.stringify(enrichedLesson, null, 2) + '\n'
  const buf = Buffer.from(json, 'utf-8')
  const sha256 = crypto
    .createHash('sha256')
    .update(buf)
    .update(audioHashes.join('|'))
    .digest('hex')
  fs.writeFileSync(path.join(outDir, `${lesson.id}.json`), buf)

  catalogItems.push({
    id: lesson.id,
    version: lesson.version,
    ruleVersion: lesson.ruleVersion,
    stage: lesson.stage,
    stageLabel: lesson.stageLabel,
    shortTitle: lesson.shortTitle,
    title: lesson.title,
    summary: lesson.summary,
    practiceMode: lesson.practiceMode,
    prereqShortHint: lesson.prereqShortHint,
    prerequisites: lesson.prerequisites,
    prerequisiteItems: lesson.prerequisiteItems,
    commonQuestions: lesson.commonQuestions,
    bytes: buf.length + audioBytes,
    audioBytes,
    audioCount,
    sha256,
    withdrawn: Boolean(lesson.publish.withdrawn),
    withdrawnReason: lesson.publish.withdrawnReason,
    reviewStatus: lesson.publish.reviewStatus,
  })
}

const catalog: LessonCatalog = {
  schemaVersion: 2,
  appVersion: '1.0.0',
  generatedAt: '2026-12-23T00:00:00.000Z',
  trialNote: '正式版 24 节完整课程（A1–A4、B1–B4、C1–C5、D1–D5、E1–E6）。阶段与检查点为产品编排，不能用作 CASI 考级标准。',
  lessons: catalogItems,
}

fs.writeFileSync(path.join(outDir, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n', 'utf-8')

const tsBanner = `// Auto-generated by scripts/build-lessons.ts — do not edit manually.\n`
const tsContent =
  tsBanner +
  `import type { LessonCatalog } from '../types/domain.ts'\n\n` +
  `export const BUNDLED_CATALOG: LessonCatalog = ${JSON.stringify(catalog, null, 2)}\n`

fs.writeFileSync(genFile, tsContent, 'utf-8')

const totalAudioBytes = catalogItems.reduce((s, i) => s + (i.audioBytes ?? 0), 0)
const totalAllBytes = catalogItems.reduce((s, i) => s + i.bytes, 0)
console.log(
  `Built ${catalogItems.length} lesson packs -> public/lessons/ (total ${totalAllBytes} bytes, incl. ${totalAudioBytes} bytes audio)`,
)
