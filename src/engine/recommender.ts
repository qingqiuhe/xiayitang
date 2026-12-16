import type {
  LessonId,
  LessonPack,
  PracticeLog,
  RecommendationSnapshot,
  RuleOutcomeTemplate,
  SafetyRecoveryRecord,
  SafetyStatus,
} from '../types/domain.ts'

export function formatLocalDate(timestamp: number): string {
  const d = new Date(timestamp)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function formatLogTime(timestamp: number): string {
  const d = new Date(timestamp)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${m}/${day} ${hh}:${mm}`
}

export function generateLogId(timestamp: number): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return `run_${timestamp}_${rand}`
}

export function generateSubmissionToken(): string {
  return `sub_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Computes whether an unrecovered "unsafe" ("没把握随时停住") log is currently blocking on-snow practice.
 * Safety pause applies globally across all lessons, refreshes, and offline reloads.
 */
export function computeSafetyStatus(
  logs: readonly PracticeLog[],
  safetyRecovery: SafetyRecoveryRecord | null,
  clearedUnsafeIds: readonly string[] = [],
): SafetyStatus {
  const latestUnsafe = logs.find((entry) => entry.resultKind === 'unsafe') ?? null
  if (!latestUnsafe) {
    return { paused: false, triggerLog: null, reason: '', recoveryHint: '' }
  }

  const isCleared =
    clearedUnsafeIds.includes(latestUnsafe.id) ||
    (safetyRecovery !== null &&
      safetyRecovery.afterLogId === latestUnsafe.id &&
      safetyRecovery.confirmedTerrain &&
      safetyRecovery.confirmedStop &&
      safetyRecovery.confirmedPrereqs)

  if (isCleared) {
    return { paused: false, triggerLog: null, reason: '', recoveryHint: '' }
  }

  return {
    paused: true,
    triggerLog: latestUnsafe,
    reason: `你在 ${formatLogTime(latestUnsafe.timestamp)}（${latestUnsafe.lessonShortTitle}）记录了“${latestUnsafe.resultLabel}”。`,
    recoveryHint:
      '安全暂停对所有上雪卡生效。恢复前需主动确认当前场地适合、两侧都能随时停住，并符合课程前置条件。期间仍可查看动作拆解、教材依据和“钟摆与定点停板”预习。',
  }
}

/**
 * Computes the consecutive streak count for a new submission.
 * Rules (per PRD):
 * - "unclear" ("没看清") and "unsafe" return 0 and break any prior streak.
 * - Otherwise, increments streak only if the immediately preceding record (logs[0]) is:
 *   1. the same lesson,
 *   2. on the same local calendar day,
 *   3. the same resultId,
 *   4. and the new run is NOT marked terrainChanged ("换了场地").
 * - Switching lessons, crossing midnight, clicking "换了场地", or logging "没看清" resets to 1.
 */
export function computeNextStreak(
  existingLogs: readonly PracticeLog[],
  lessonId: LessonId,
  resultId: string,
  resultKind: PracticeLog['resultKind'],
  timestamp: number,
  terrainChanged: boolean,
): number {
  if (resultKind === 'unclear' || resultKind === 'unsafe') {
    return 0
  }
  if (terrainChanged || existingLogs.length === 0) {
    return 1
  }
  const prev = existingLogs[0]
  const today = formatLocalDate(timestamp)
  if (
    prev.lessonId === lessonId &&
    prev.resultId === resultId &&
    prev.localDate === today &&
    prev.streak > 0
  ) {
    return prev.streak + 1
  }
  return 1
}

function toSnapshot(tpl: RuleOutcomeTemplate, isRepeated: boolean): RecommendationSnapshot {
  return {
    headline: tpl.headline,
    detail: tpl.detail,
    reason: tpl.reason,
    condition: tpl.condition,
    targetLessonId: tpl.targetLessonId,
    targetMode: tpl.targetMode,
    focusSide: tpl.focusSide,
    coachSuggested: tpl.coachSuggested,
    isRepeated,
    refIndex: tpl.refIndex,
    nextCardMantra: tpl.nextCardMantra,
    nextCardHowTo: tpl.nextCardHowTo,
    nextCardCheck: tpl.nextCardCheck,
  }
}

export interface CreateLogInput {
  lesson: LessonPack
  resultId: string
  existingLogs: readonly PracticeLog[]
  terrainChanged: boolean
  submissionToken: string
  timestamp?: number
}

/**
 * Evaluates a review result against the lesson's reviewed rule set and creates an immutable log snapshot.
 * If submissionToken already exists in existingLogs, returns null (double-click protection).
 */
export function evaluateAndCreateLog(input: CreateLogInput): PracticeLog | null {
  const { lesson, resultId, existingLogs, terrainChanged, submissionToken } = input
  if (existingLogs.some((l) => l.submissionToken === submissionToken)) {
    return null
  }

  const rule = lesson.rules.find((r) => r.id === resultId)
  if (!rule) {
    throw new Error(`Unknown resultId "${resultId}" for lesson ${lesson.id}`)
  }

  const timestamp = input.timestamp ?? Date.now()
  const localDate = formatLocalDate(timestamp)
  const streak = computeNextStreak(
    existingLogs,
    lesson.id,
    rule.id,
    rule.kind,
    timestamp,
    terrainChanged,
  )

  const useRepeated = Boolean(rule.repeated && streak >= 2)
  const template = useRepeated && rule.repeated ? rule.repeated : rule.single
  const recommendation = toSnapshot(template, useRepeated)

  return {
    id: generateLogId(timestamp),
    submissionToken,
    timestamp,
    localDate,
    lessonId: lesson.id,
    lessonShortTitle: lesson.shortTitle,
    lessonVersion: lesson.version,
    resultId: rule.id,
    resultLabel: rule.label,
    resultKind: rule.kind,
    terrainChanged,
    streak,
    ruleVersion: lesson.ruleVersion,
    recommendation,
  }
}

/**
 * Returns the latest active log (which drives the current recommendation when not paused).
 * Note: old logs preserve their historical snapshot; recomputation after undo simply reads logs[0] again.
 */
export function getLatestLog(logs: readonly PracticeLog[]): PracticeLog | null {
  return logs.length > 0 ? logs[0] : null
}

/**
 * Returns a tailored Snow Card prompt for a lesson if the latest log belongs to the same lesson,
 * occurred on the same day, is not paused, and terrain was not just changed.
 */
export function getActiveCardOverride(
  lesson: LessonPack,
  latestLog: PracticeLog | null,
  terrainChangedPending: boolean,
  nowTimestamp: number = Date.now(),
): {
  mantra: string
  howTo: string
  checkQuestion: string
  fromLog: PracticeLog | null
} {
  const base = {
    mantra: lesson.snowCard.mantra,
    howTo: lesson.snowCard.howTo,
    checkQuestion: lesson.snowCard.checkQuestion,
    fromLog: null as PracticeLog | null,
  }

  if (!latestLog || terrainChangedPending) return base
  if (latestLog.lessonId !== lesson.id) return base
  if (latestLog.resultKind === 'unsafe') return base
  if (latestLog.localDate !== formatLocalDate(nowTimestamp)) return base

  const rec = latestLog.recommendation
  if (!rec.nextCardMantra && !rec.nextCardHowTo && !rec.nextCardCheck) {
    return base
  }

  return {
    mantra: rec.nextCardMantra ?? base.mantra,
    howTo: rec.nextCardHowTo ?? base.howTo,
    checkQuestion: rec.nextCardCheck ?? base.checkQuestion,
    fromLog: latestLog,
  }
}

/**
 * Counts how many consecutive times the user got the same result on the latest log (for display clarity).
 */
export function describeStreakContext(log: PracticeLog): string | null {
  if (log.resultKind === 'unclear') {
    return '不计入连续稳定次数'
  }
  if (log.resultKind === 'unsafe') {
    return '已触发全局安全暂停'
  }
  if (log.terrainChanged) {
    return '已标记换了场地，本趟重新计数'
  }
  if (log.streak >= 2) {
    return `今日同课连续第 ${log.streak} 次`
  }
  return null
}

/**
 * Computes the next recommended lesson ID for "继续上次练习" on HomePage.
 */
export function getContinuePracticeInfo(
  logs: readonly PracticeLog[],
  safety: SafetyStatus,
  declinedTargetLogId: string | null,
  safetyRecovery: SafetyRecoveryRecord | null = null,
): {
  log: PracticeLog
  recommendedLessonId: LessonId
  isOptionalMove: boolean
  recovered: boolean
  headline: string
  detail: string
  badgeLabel: string
} | null {
  if (safety.paused) return null
  const latest = getLatestLog(logs)
  if (!latest) return null

  // If the latest log was "unsafe" and has been actively recovered, do not keep showing "先暂停".
  if (latest.resultKind === 'unsafe') {
    const resumeLessonId = safetyRecovery?.lessonId ?? latest.lessonId
    return {
      log: latest,
      recommendedLessonId: resumeLessonId,
      isOptionalMove: false,
      recovered: true,
      badgeLabel: '已确认恢复',
      headline: '已确认恢复练习条件，可从基础提示重新开始',
      detail: `上次（${latest.lessonShortTitle}）曾因“${latest.resultLabel}”暂停${safetyRecovery ? `，你已于 ${formatLogTime(safetyRecovery.at)} 确认恢复` : ''}。请保持在熟悉、开阔的缓坡谨慎滑行。`,
    }
  }

  const rec = latest.recommendation
  const declined = declinedTargetLogId === latest.id
  if (
    !declined &&
    rec.targetLessonId &&
    rec.targetLessonId !== latest.lessonId &&
    rec.targetMode !== 'pause'
  ) {
    return {
      log: latest,
      recommendedLessonId: rec.targetLessonId,
      isOptionalMove: rec.targetMode === 'optional_advance' || rec.targetMode === 'optional_switch',
      recovered: false,
      badgeLabel: '继续上次练习',
      headline: rec.headline,
      detail: rec.detail,
    }
  }

  return {
    log: latest,
    recommendedLessonId: latest.lessonId,
    isOptionalMove: false,
    recovered: false,
    badgeLabel: '继续上次练习',
    headline: rec.headline,
    detail: rec.detail,
  }
}
