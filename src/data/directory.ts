import type { LessonId, StageFallbackOption } from '../types/domain.ts'

export interface StageGroupSpec {
  code: 'B' | 'C' | 'D'
  title: string
  checkpoint: string
  /** Plain-text description of missing prerequisite lessons (NOT clickable entries). */
  missingPrereqNote: string
  lessonIds: LessonId[]
}

export const STAGE_GROUPS: readonly StageGroupSpec[] = [
  {
    code: 'B',
    title: '方向与停止',
    checkpoint: '在合适场地和必要指导下，能用两侧板刃调节速度并停住。',
    missingPrereqNote:
      '前置要求（暂未上线独立课）：雪道规则与场地选择、装备检查与求助、认识前后刃、基本站姿、单脚移动、前/后刃推坡。首次上雪请在现场教练协助下完成。',
    lessonIds: ['B4'],
  },
  {
    code: 'C',
    title: '从一个弯到连续转弯',
    checkpoint: '能连续向两侧转弯，在需要时结束滑行。',
    missingPrereqNote:
      '前置要求（暂未上线独立课）：斜滑降、J 弯、单个前刃弯、单个后刃弯。若单个弯还不稳，请先在平缓初学区复习或请教练协助。',
    lessonIds: ['C5'],
  },
  {
    code: 'D',
    title: '稳定连续转弯',
    checkpoint: '在熟悉缓坡上能重复保持可控速度，能说清两侧差异。',
    missingPrereqNote: '前置要求：能连续向两侧转弯并在需要时安全停住。',
    lessonIds: ['D1', 'D2', 'D3', 'D4'],
  },
] as const

export const COMMON_PROBLEM_CHIPS: ReadonlyArray<{
  id: string
  label: string
  query: string
}> = [
  { id: 'chip-fast', label: '连着转弯越滑越快', query: '越滑越快' },
  { id: 'chip-heel-fast', label: '后刃弯后更快', query: '后刃快' },
  { id: 'chip-toe-fast', label: '前刃弯后更快', query: '前刃快' },
  { id: 'chip-link', label: '两个弯接不起来', query: '换刃接不上' },
  { id: 'chip-asym', label: '前后刃弯不一样', query: '前后刃不一样' },
  { id: 'chip-rhythm', label: '左右节奏不均匀', query: '节奏不对' },
  { id: 'chip-phases', label: '分不清 S 弯阶段', query: '分不清入弯和出弯' },
  { id: 'chip-stop', label: '停板不够稳', query: '停不住' },
] as const

export interface SynonymGroup {
  canonical: string
  terms: string[]
  /**
   * Optional conjunctive token groups: every inner list must have at least one
   * token present in the normalized query when no contiguous term matches.
   */
  allOf?: ReadonlyArray<readonly string[]>
  /** Lessons matched by this verified problem group, ordered by relevance. */
  targets: Array<{ lessonId: LessonId; weight: number }>
  displayLabel: string
}

/**
 * Verified synonym groups ensuring equivalent phrasing (e.g. "后刃快" and "脚跟侧快")
 * always resolves to the exact same candidate lessons.
 */
export const SYNONYM_GROUPS: readonly SynonymGroup[] = [
  {
    canonical: 'heel_fast',
    displayLabel: '后刃（脚跟侧）出弯更快',
    terms: [
      '后刃快',
      '后刃弯快',
      '后刃弯后更快',
      '后刃太快',
      '后刃加速',
      '脚跟侧快',
      '脚跟快',
      '脚跟侧太快',
      '脚跟侧加速',
      'heelside',
      'heel fast',
      '背坡快',
    ],
    allOf: [
      ['后刃', '脚跟', '背坡'],
      ['快', '加速'],
    ],
    targets: [
      { lessonId: 'D2', weight: 10 },
      { lessonId: 'D3', weight: 8 },
    ],
  },
  {
    canonical: 'toe_fast',
    displayLabel: '前刃（脚尖侧）出弯更快',
    terms: [
      '前刃快',
      '前刃弯快',
      '前刃弯后更快',
      '前刃太快',
      '前刃加速',
      '脚尖侧快',
      '脚尖快',
      '脚尖侧太快',
      '脚尖侧加速',
      'toeside',
      'toe fast',
      '面坡快',
    ],
    allOf: [
      ['前刃', '脚尖', '面坡'],
      ['快', '加速'],
    ],
    targets: [
      { lessonId: 'D2', weight: 10 },
      { lessonId: 'D3', weight: 8 },
    ],
  },
  {
    canonical: 'speed_up',
    displayLabel: '连续转弯越滑越快 / 控速',
    terms: [
      '越滑越快',
      '越来越快',
      '控不住速',
      '控制不住速度',
      '控速',
      '减速',
      '刹车',
      '弯尾',
      '收不住',
      '出弯加速',
      '加速',
      '速度太快',
      '弯形',
    ],
    allOf: [
      ['转弯', '连弯', '出弯', 's弯'],
      ['快', '加速', '控不住'],
    ],
    targets: [
      { lessonId: 'D2', weight: 10 },
      { lessonId: 'D1', weight: 4 },
    ],
  },
  {
    canonical: 'stop_unsafe',
    displayLabel: '停板 / 推坡 / 钟摆',
    terms: [
      '停不住',
      '停不稳',
      '停板',
      '钟摆',
      '落叶飘',
      '推坡',
      '一直往下掉',
      '往下溜',
      '单刃',
      'pendulum',
    ],
    targets: [{ lessonId: 'B4', weight: 10 }],
  },
  {
    canonical: 'link_turns',
    displayLabel: '连接两个弯 / 换刃衔接',
    terms: [
      '接不上',
      '连不上',
      '连起来',
      '连不起来',
      '连接两个弯',
      '接弯',
      '衔接',
      '换刃接不上',
      '卡住',
      '不敢换刃',
      '前刃转后刃',
      '后刃转前刃',
      '单个弯',
      '阶梯',
    ],
    allOf: [
      ['换刃', '两个弯', '单弯'],
      ['接不上', '连不上', '卡', '停死'],
    ],
    targets: [
      { lessonId: 'C5', weight: 10 },
      { lessonId: 'D1', weight: 4 },
    ],
  },
  {
    canonical: 'asymmetry',
    displayLabel: '前后刃弯不对称',
    terms: [
      '不对称',
      '不一样',
      '一边大一边小',
      '弯小',
      '弯大',
      '单边',
      '有一边',
      '偏一边',
      '前刃和后刃',
      '前后刃差异',
      'symmetry',
    ],
    allOf: [
      ['前刃', '脚尖', '后刃', '脚跟'],
      ['短', '窄', '早', '不同', '不一样'],
    ],
    targets: [
      { lessonId: 'D3', weight: 10 },
      { lessonId: 'D2', weight: 5 },
    ],
  },
  {
    canonical: 'turn_phases',
    displayLabel: 'S 弯三阶段 / 动作拆解',
    terms: [
      '三阶段',
      '入弯',
      '出弯',
      '滚落线',
      's弯',
      'S弯',
      '看懂一个弯',
      '看懂一个s弯',
      '分不清阶段',
      '何时换刃',
      '什么时候换刃',
      '顺坡',
    ],
    targets: [
      { lessonId: 'D1', weight: 10 },
      { lessonId: 'D2', weight: 5 },
    ],
  },
  {
    canonical: 'rhythm',
    displayLabel: '转弯节奏 / 数拍子',
    terms: [
      '节奏',
      '拍子',
      '数数',
      '抢拍',
      '一快一慢',
      '流畅',
      '用时不一样',
      '均匀',
      '计时',
      '节拍',
      'rhythm',
    ],
    allOf: [
      ['左右', '换刃', '转弯'],
      ['拍', '节奏', '抢', '均匀'],
    ],
    targets: [
      { lessonId: 'D4', weight: 10 },
      { lessonId: 'D3', weight: 4 },
    ],
  },
] as const

export const UNKNOWN_SEARCH_STAGES: readonly StageFallbackOption[] = [
  {
    id: 'stage-stop',
    label: '还没法稳稳停住',
    description: '滑行时不确定能否按意愿减速或停下来。',
    lessonIds: ['B4'],
    note: '涉及停板与安全，请优先在平缓初学区寻求现场教练协助。',
  },
  {
    id: 'stage-link',
    label: '单个弯会了，但在换刃衔接处卡住',
    description: '能完成单个前/后刃弯，接在一起时容易停死或犹豫。',
    lessonIds: ['C5'],
  },
  {
    id: 'stage-during',
    label: '连续转弯时，分不清哪一段出的问题',
    description: '能连着转弯，想先分清入弯、顺坡与出弯。',
    lessonIds: ['D1'],
  },
  {
    id: 'stage-exit',
    label: '连续转弯后越滑越快，或一侧更快',
    description: '出弯时感觉加速，或前后刃表现差异明显。',
    lessonIds: ['D2', 'D3'],
  },
  {
    id: 'stage-rhythm',
    label: '速度已稳住，但左右节奏不均匀',
    description: '想对比两侧的停留拍数和换刃时机。',
    lessonIds: ['D4', 'D3'],
  },
] as const

export const FUTURE_SCOPE_NOTE =
  '正式版规划 24 节，当前试用版仅开放上述 6 节。未上线的进阶内容（如速度变化与平衡、搓雪与走刃、刻滑、反脚基础等）均不在本版展示空入口；其中反脚练习未来将单列前置条件，不能直接沿用惯用方向的自评。'
