import type { LessonId, LessonPack } from '../types/domain.ts'
import { lessonB4 } from './lessons/b4.ts'
import { lessonC5 } from './lessons/c5.ts'
import { lessonD1 } from './lessons/d1.ts'
import { lessonD2 } from './lessons/d2.ts'
import { lessonD3 } from './lessons/d3.ts'
import { lessonD4 } from './lessons/d4.ts'

export const ALL_LESSONS: readonly LessonPack[] = [
  lessonB4,
  lessonC5,
  lessonD1,
  lessonD2,
  lessonD3,
  lessonD4,
] as const

export const LESSON_MAP: Record<LessonId, LessonPack> = {
  B4: lessonB4,
  C5: lessonC5,
  D1: lessonD1,
  D2: lessonD2,
  D3: lessonD3,
  D4: lessonD4,
}
