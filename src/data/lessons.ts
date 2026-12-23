import type { LessonId, LessonPack } from '../types/domain.ts'
import { lessonA1 } from './lessons/a1.ts'
import { lessonA2 } from './lessons/a2.ts'
import { lessonA3 } from './lessons/a3.ts'
import { lessonA4 } from './lessons/a4.ts'
import { lessonB1 } from './lessons/b1.ts'
import { lessonB2 } from './lessons/b2.ts'
import { lessonB3 } from './lessons/b3.ts'
import { lessonB4 } from './lessons/b4.ts'
import { lessonC1 } from './lessons/c1.ts'
import { lessonC2 } from './lessons/c2.ts'
import { lessonC3 } from './lessons/c3.ts'
import { lessonC4 } from './lessons/c4.ts'
import { lessonC5 } from './lessons/c5.ts'
import { lessonD1 } from './lessons/d1.ts'
import { lessonD2 } from './lessons/d2.ts'
import { lessonD3 } from './lessons/d3.ts'
import { lessonD4 } from './lessons/d4.ts'
import { lessonD5 } from './lessons/d5.ts'
import { lessonE1 } from './lessons/e1.ts'
import { lessonE2 } from './lessons/e2.ts'
import { lessonE3 } from './lessons/e3.ts'
import { lessonE4 } from './lessons/e4.ts'
import { lessonE5 } from './lessons/e5.ts'
import { lessonE6 } from './lessons/e6.ts'

export const ALL_LESSONS: readonly LessonPack[] = [
  lessonA1, lessonA2, lessonA3, lessonA4,
  lessonB1, lessonB2, lessonB3, lessonB4,
  lessonC1, lessonC2, lessonC3, lessonC4, lessonC5,
  lessonD1, lessonD2, lessonD3, lessonD4, lessonD5,
  lessonE1, lessonE2, lessonE3, lessonE4, lessonE5, lessonE6,
] as const

export const LESSON_MAP: Record<LessonId, LessonPack> = {
  A1: lessonA1, A2: lessonA2, A3: lessonA3, A4: lessonA4,
  B1: lessonB1, B2: lessonB2, B3: lessonB3, B4: lessonB4,
  C1: lessonC1, C2: lessonC2, C3: lessonC3, C4: lessonC4, C5: lessonC5,
  D1: lessonD1, D2: lessonD2, D3: lessonD3, D4: lessonD4, D5: lessonD5,
  E1: lessonE1, E2: lessonE2, E3: lessonE3, E4: lessonE4, E5: lessonE5, E6: lessonE6,
}
