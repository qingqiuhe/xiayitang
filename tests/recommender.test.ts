import { describe, expect, it } from 'vitest'
import { ALL_LESSONS, LESSON_MAP } from '../src/data/lessons.ts'
import {
  computeSafetyStatus,
  evaluateAndCreateLog,
  formatLocalDate,
  getActiveCardOverride,
  getContinuePracticeInfo,
} from '../src/engine/recommender.ts'
import type { PracticeLog, SafetyRecoveryRecord } from '../src/types/domain.ts'

const DAY1_10AM = new Date(2026, 11, 16, 10, 0, 0).getTime()
const DAY1_1015 = new Date(2026, 11, 16, 10, 15, 0).getTime()
const DAY1_1030 = new Date(2026, 11, 16, 10, 30, 0).getTime()
const DAY2_0900 = new Date(2026, 11, 17, 9, 0, 0).getTime()

function submit(
  logs: PracticeLog[],
  lessonId: keyof typeof LESSON_MAP,
  resultId: string,
  opts: { token?: string; timestamp?: number; terrainChanged?: boolean } = {},
): PracticeLog[] {
  const created = evaluateAndCreateLog({
    lesson: LESSON_MAP[lessonId],
    resultId,
    existingLogs: logs,
    terrainChanged: opts.terrainChanged ?? false,
    submissionToken: opts.token ?? `tok_${Math.random()}`,
    timestamp: opts.timestamp ?? DAY1_10AM,
  })
  return created ? [created, ...logs] : logs
}

describe('T07 · D2 six outcomes & consecutive rules', () => {
  it('handles all 6 D2 single outcomes per PRD rule table', () => {
    const d2 = LESSON_MAP.D2
    expect(d2.rules.map((r) => r.id)).toEqual([
      'unsafe',
      'both_faster',
      'toe_faster',
      'heel_faster',
      'stable',
      'unclear',
    ])

    const unsafe = submit([], 'D2', 'unsafe')[0]
    expect(unsafe.recommendation.targetMode).toBe('pause')
    expect(unsafe.recommendation.coachSuggested).toBe(true)
    expect(unsafe.streak).toBe(0)

    const both = submit([], 'D2', 'both_faster')[0]
    expect(both.recommendation.targetLessonId).toBe('D2')
    expect(both.recommendation.coachSuggested).toBe(false)
    expect(both.streak).toBe(1)

    const toe = submit([], 'D2', 'toe_faster')[0]
    expect(toe.recommendation.targetLessonId).toBe('D2')
    expect(toe.recommendation.focusSide).toBe('toe')
    expect(toe.streak).toBe(1)

    const heel = submit([], 'D2', 'heel_faster')[0]
    expect(heel.recommendation.targetLessonId).toBe('D2')
    expect(heel.recommendation.focusSide).toBe('heel')
    expect(heel.streak).toBe(1)

    const stable = submit([], 'D2', 'stable')[0]
    expect(stable.recommendation.targetLessonId).toBe('D2')
    expect(stable.recommendation.isRepeated).toBe(false)
    expect(stable.streak).toBe(1)

    const unclear = submit([], 'D2', 'unclear')[0]
    expect(unclear.recommendation.targetLessonId).toBe('D2')
    expect(unclear.streak).toBe(0)
  })

  it('triggers optional D4 suggestion on 2 consecutive same-day D2 stable runs', () => {
    let logs = submit([], 'D2', 'stable', { timestamp: DAY1_10AM })
    expect(logs[0].streak).toBe(1)
    expect(logs[0].recommendation.targetLessonId).toBe('D2')

    logs = submit(logs, 'D2', 'stable', { timestamp: DAY1_1015 })
    expect(logs[0].streak).toBe(2)
    expect(logs[0].recommendation.isRepeated).toBe(true)
    expect(logs[0].recommendation.targetLessonId).toBe('D4')
    expect(logs[0].recommendation.targetMode).toBe('optional_advance')
  })

  it('triggers coach warning on 2 consecutive same-day D2 both_faster runs', () => {
    let logs = submit([], 'D2', 'both_faster', { timestamp: DAY1_10AM })
    logs = submit(logs, 'D2', 'both_faster', { timestamp: DAY1_1015 })
    expect(logs[0].streak).toBe(2)
    expect(logs[0].recommendation.isRepeated).toBe(true)
    expect(logs[0].recommendation.coachSuggested).toBe(true)
  })

  it('triggers optional D3 switch on repeated heel_faster or toe_faster', () => {
    let heelLogs = submit([], 'D2', 'heel_faster', { timestamp: DAY1_10AM })
    heelLogs = submit(heelLogs, 'D2', 'heel_faster', { timestamp: DAY1_1015 })
    expect(heelLogs[0].recommendation.targetLessonId).toBe('D3')
    expect(heelLogs[0].recommendation.targetMode).toBe('optional_switch')

    let toeLogs = submit([], 'D2', 'toe_faster', { timestamp: DAY1_10AM })
    toeLogs = submit(toeLogs, 'D2', 'toe_faster', { timestamp: DAY1_1015 })
    expect(toeLogs[0].recommendation.targetLessonId).toBe('D3')
  })

  it('resets streak on unclear, day rollover, terrainChanged, and switching lessons', () => {
    // Unclear breaks streak
    let logs = submit([], 'D2', 'stable', { timestamp: DAY1_10AM })
    logs = submit(logs, 'D2', 'unclear', { timestamp: DAY1_1015 })
    expect(logs[0].streak).toBe(0)
    logs = submit(logs, 'D2', 'stable', { timestamp: DAY1_1030 })
    expect(logs[0].streak).toBe(1)
    expect(logs[0].recommendation.isRepeated).toBe(false)

    // Cross-day breaks streak
    let dayLogs = submit([], 'D2', 'stable', { timestamp: DAY1_10AM })
    expect(formatLocalDate(DAY1_10AM)).not.toBe(formatLocalDate(DAY2_0900))
    dayLogs = submit(dayLogs, 'D2', 'stable', { timestamp: DAY2_0900 })
    expect(dayLogs[0].streak).toBe(1)
    expect(dayLogs[0].recommendation.isRepeated).toBe(false)

    // terrainChanged breaks streak
    let terrainLogs = submit([], 'D2', 'stable', { timestamp: DAY1_10AM })
    terrainLogs = submit(terrainLogs, 'D2', 'stable', {
      timestamp: DAY1_1015,
      terrainChanged: true,
    })
    expect(terrainLogs[0].streak).toBe(1)
    expect(terrainLogs[0].terrainChanged).toBe(true)

    // Switching lessons breaks streak
    let switchLogs = submit([], 'D2', 'stable', { timestamp: DAY1_10AM })
    switchLogs = submit(switchLogs, 'D3', 'stable', { timestamp: DAY1_1015 })
    expect(switchLogs[0].streak).toBe(1)
    switchLogs = submit(switchLogs, 'D2', 'stable', { timestamp: DAY1_1030 })
    expect(switchLogs[0].streak).toBe(1)
  })
})

describe('T02 · Safety pause & recovery priority', () => {
  it('pauses globally on unsafe log and requires active recovery with all 3 confirmations', () => {
    const logs = submit([], 'D2', 'unsafe', { timestamp: DAY1_10AM })
    const paused = computeSafetyStatus(logs, null)
    expect(paused.paused).toBe(true)
    expect(paused.triggerLog?.id).toBe(logs[0].id)

    // Continue card hidden while paused
    expect(getContinuePracticeInfo(logs, paused, null)).toBeNull()

    // Partial recovery cannot lift pause
    const partial: SafetyRecoveryRecord = {
      at: DAY1_1015,
      afterLogId: logs[0].id,
      confirmedTerrain: true,
      confirmedStop: false,
      confirmedPrereqs: true,
      lessonId: 'D2',
    }
    expect(computeSafetyStatus(logs, partial).paused).toBe(true)

    // Full recovery lifts pause
    const full: SafetyRecoveryRecord = { ...partial, confirmedStop: true, lessonId: 'D4' }
    const lifted = computeSafetyStatus(logs, full)
    expect(lifted.paused).toBe(false)

    // Continue card after recovery shows calm recovered copy instead of "先暂停"
    const cont = getContinuePracticeInfo(logs, lifted, null, full)
    expect(cont).not.toBeNull()
    expect(cont?.recovered).toBe(true)
    expect(cont?.badgeLabel).toBe('已确认恢复')
    expect(cont?.recommendedLessonId).toBe('D4')
    expect(cont?.headline).not.toContain('先暂停')

    // A NEW unsafe log pauses again
    const logs2 = submit(logs, 'D3', 'unsafe', { timestamp: DAY1_1030 })
    expect(computeSafetyStatus(logs2, full, [logs[0].id]).paused).toBe(true)

    // Undoing the NEW unsafe log restores recovered state for earlier unsafe log
    const afterUndo = logs2.slice(1)
    expect(computeSafetyStatus(afterUndo, full, [logs[0].id]).paused).toBe(false)
  })
})

describe('T08 · Double-click idempotency & undo recomputation', () => {
  it('ignores duplicate submissionToken', () => {
    let logs = submit([], 'D2', 'heel_faster', { token: 'same-token' })
    logs = submit(logs, 'D2', 'heel_faster', { token: 'same-token' })
    expect(logs).toHaveLength(1)
  })

  it('restores prior recommendation and streak when latest log is undone', () => {
    let logs = submit([], 'D2', 'stable', { timestamp: DAY1_10AM })
    logs = submit(logs, 'D2', 'stable', { timestamp: DAY1_1015 })
    expect(logs[0].streak).toBe(2)
    expect(logs[0].recommendation.targetLessonId).toBe('D4')

    const undone = logs.slice(1)
    expect(undone[0].streak).toBe(1)
    expect(undone[0].recommendation.targetLessonId).toBe('D2')
  })

  it('does not mutate historical snapshot after creating newer logs', () => {
    const first = submit([], 'D2', 'heel_faster', { timestamp: DAY1_10AM })[0]
    const snapshotBefore = JSON.stringify(first)
    const secondList = submit([first], 'D2', 'heel_faster', { timestamp: DAY1_1015 })
    expect(JSON.stringify(secondList[1])).toBe(snapshotBefore)
  })

  it('applies snow card override only on same lesson, same day, without pending terrain change', () => {
    const logs = submit([], 'D2', 'heel_faster', { timestamp: DAY1_10AM })
    const sameDay = getActiveCardOverride(LESSON_MAP.D2, logs[0], false, DAY1_1015)
    expect(sameDay.fromLog?.id).toBe(logs[0].id)
    expect(sameDay.mantra).toContain('脚跟侧')

    const afterTerrain = getActiveCardOverride(LESSON_MAP.D2, logs[0], true, DAY1_1015)
    expect(afterTerrain.fromLog).toBeNull()

    const nextDay = getActiveCardOverride(LESSON_MAP.D2, logs[0], false, DAY2_0900)
    expect(nextDay.fromLog).toBeNull()
  })
})

describe('All 24 lessons rule evaluation', () => {
  it('evaluates every rule in every lesson cleanly (single and repeated)', () => {
    for (const lesson of ALL_LESSONS) {
      for (const rule of lesson.rules) {
        const first = evaluateAndCreateLog({
          lesson,
          resultId: rule.id,
          existingLogs: [],
          terrainChanged: false,
          submissionToken: `${lesson.id}-${rule.id}-1`,
          timestamp: DAY1_10AM,
        })
        expect(first).not.toBeNull()
        const second = evaluateAndCreateLog({
          lesson,
          resultId: rule.id,
          existingLogs: [first!],
          terrainChanged: false,
          submissionToken: `${lesson.id}-${rule.id}-2`,
          timestamp: DAY1_1015,
        })
        expect(second).not.toBeNull()
        if (rule.repeated && rule.kind !== 'unsafe' && rule.kind !== 'unclear') {
          expect(second!.recommendation.isRepeated).toBe(true)
        }
      }
    }
  })
})
