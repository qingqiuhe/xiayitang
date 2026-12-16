import { SYNONYM_GROUPS } from '../data/directory.ts'
import type { LessonCatalogItem, LessonId, SearchMatch } from '../types/domain.ts'

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s，。？！、,.?!\-_/（）()「」“”"']+/g, '')
    .trim()
}

/**
 * Matches user problem phrasing against verified synonym groups and lesson metadata.
 * - Equivalent phrasing (e.g. "后刃快" and "脚跟侧快") yields the exact same ordered candidates.
 * - Unknown / unreviewed phrasing (e.g. "板尾老甩") returns an empty array so the UI displays
 *   the stage selector & directory instead of guessing a movement diagnosis.
 */
export function searchProblems(
  rawQuery: string,
  catalogLessons: readonly LessonCatalogItem[],
): {
  query: string
  matches: SearchMatch[]
  matchedGroupLabel: string | null
} {
  const query = rawQuery.trim()
  const norm = normalize(query)
  if (!norm) {
    return { query, matches: [], matchedGroupLabel: null }
  }

  const publishedSet = new Set<LessonId>(catalogLessons.map((l) => l.id))
  const scores = new Map<LessonId, { score: number; phrase: string }>()
  let topGroupLabel: string | null = null
  let topGroupScore = 0

  const addScore = (lessonId: LessonId, score: number, phrase: string) => {
    if (!publishedSet.has(lessonId)) return
    const prev = scores.get(lessonId)
    if (!prev || score > prev.score) {
      scores.set(lessonId, { score, phrase })
    }
  }

  // 1. Check verified synonym groups first (exact or substring match against curated phrases)
  for (const group of SYNONYM_GROUPS) {
    let bestTermScore = 0
    for (const term of group.terms) {
      const nt = normalize(term)
      if (!nt) continue
      if (norm === nt) {
        bestTermScore = Math.max(bestTermScore, 100)
      } else if (norm.includes(nt) && nt.length >= 2) {
        bestTermScore = Math.max(bestTermScore, 70 + Math.min(20, nt.length * 3))
      } else if (nt.includes(norm) && norm.length >= 2) {
        bestTermScore = Math.max(bestTermScore, 60 + Math.min(20, norm.length * 3))
      }
    }
    if (bestTermScore === 0 && group.allOf && group.allOf.length > 0) {
      const allMatched = group.allOf.every((alts) =>
        alts.some((tok) => {
          const nt = normalize(tok)
          return nt.length > 0 && norm.includes(nt)
        }),
      )
      if (allMatched) {
        bestTermScore = Math.max(bestTermScore, 85)
      }
    }
    if (bestTermScore > 0) {
      if (bestTermScore > topGroupScore) {
        topGroupScore = bestTermScore
        topGroupLabel = group.displayLabel
      }
      for (const target of group.targets) {
        addScore(target.lessonId, bestTermScore + target.weight, group.displayLabel)
      }
    }
  }

  // 2. If no synonym group matched strongly, check lesson shortTitle, id, and exact reviewed commonQuestions
  if (scores.size === 0) {
    for (const lesson of catalogLessons) {
      const idNorm = normalize(lesson.id)
      const shortNorm = normalize(lesson.shortTitle)
      const titleNorm = normalize(lesson.title)
      if (norm === idNorm || norm === shortNorm) {
        addScore(lesson.id, 95, lesson.shortTitle)
      } else if (shortNorm.includes(norm) && norm.length >= 2) {
        addScore(lesson.id, 75, lesson.shortTitle)
      } else if (norm.includes(shortNorm) && shortNorm.length >= 2) {
        addScore(lesson.id, 72, lesson.shortTitle)
      } else if (titleNorm.includes(norm) && norm.length >= 3) {
        addScore(lesson.id, 62, lesson.shortTitle)
      }

      for (const q of lesson.commonQuestions) {
        const nq = normalize(q)
        if (!nq) continue
        if (norm === nq) {
          addScore(lesson.id, 90, q)
        } else if (nq.includes(norm) && norm.length >= 2) {
          addScore(lesson.id, 65, q)
        } else if (norm.includes(nq) && nq.length >= 3) {
          addScore(lesson.id, 65, q)
        }
      }
    }
  }

  const orderIndex = new Map<LessonId, number>(catalogLessons.map((l, idx) => [l.id, idx]))
  const matches: SearchMatch[] = [...scores.entries()]
    .map(([lessonId, info]) => ({
      lessonId,
      score: info.score,
      matchedPhrase: info.phrase,
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      return (orderIndex.get(a.lessonId) ?? 99) - (orderIndex.get(b.lessonId) ?? 99)
    })

  return { query, matches, matchedGroupLabel: topGroupLabel }
}
