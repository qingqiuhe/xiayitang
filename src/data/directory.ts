import type { LessonId, StageCode, StageFallbackOption } from '../types/domain.ts'

export interface StageGroupSpec {
  code: StageCode
  shortLabel: string
  title: string
  checkpoint: string
  note?: string
  lessonIds: LessonId[]
}

export const STAGE_GROUPS: readonly StageGroupSpec[] = [
  {
    code: 'A',
    shortLabel: '准备',
    title: '上雪准备',
    checkpoint: '能指出安全停留处、说清两侧板刃，知道何时请教练协助。',
    note: '本阶段为平地预习与安全准备；首次上雪请在现场教练协助下完成。',
    lessonIds: ['A1', 'A2', 'A3', 'A4'],
  },
  {
    code: 'B',
    shortLabel: '停板',
    title: '方向与停止',
    checkpoint: '在合适场地和必要指导下，能用两侧板刃调节速度并停住。',
    note: '本阶段建议在平缓初学区由现场教练协助完成。',
    lessonIds: ['B1', 'B2', 'B3', 'B4'],
  },
  {
    code: 'C',
    shortLabel: '单弯',
    title: '从一个弯到连续转弯',
    checkpoint: '能连续向两侧转弯，在需要时结束滑行。',
    lessonIds: ['C1', 'C2', 'C3', 'C4', 'C5'],
  },
  {
    code: 'D',
    shortLabel: '控速',
    title: '稳定连续转弯',
    checkpoint: '在熟悉缓坡上能重复保持可控速度，能说清两侧差异。',
    lessonIds: ['D1', 'D2', 'D3', 'D4', 'D5'],
  },
  {
    code: 'E',
    shortLabel: '进阶',
    title: '进阶选择',
    checkpoint: '按个人目标选学；每课单列地形要求与所需的现场指导。',
    note: 'E6 反脚基础有独立前置条件，不能直接沿用惯用方向的自评。',
    lessonIds: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'],
  },
] as const

export const COMMON_PROBLEM_CHIPS: ReadonlyArray<{
  id: string
  label: string
  query: string
}> = [
  { id: 'chip-prep', label: '雪道规则与装备', query: '雪道规则' },
  { id: 'chip-sideslip', label: '推坡怎么控速', query: '后刃推坡' },
  { id: 'chip-stop', label: '停板不够稳', query: '停不住' },
  { id: 'chip-single', label: '单个弯不敢过线', query: '单个前刃弯' },
  { id: 'chip-link', label: '两个弯接不起来', query: '换刃接不上' },
  { id: 'chip-fast', label: '连着转弯越滑越快', query: '越滑越快' },
  { id: 'chip-heel-fast', label: '后刃弯后更快', query: '后刃快' },
  { id: 'chip-asym', label: '前后刃弯不一样', query: '前后刃不一样' },
  { id: 'chip-carve', label: '想试走刃/刻滑', query: '刻滑' },
  { id: 'chip-switch', label: '反脚怎么起步', query: '反脚' },
] as const

export interface SynonymGroup {
  canonical: string
  terms: string[]
  allOf?: ReadonlyArray<readonly string[]>
  targets: Array<{ lessonId: LessonId; weight: number }>
  displayLabel: string
}

/**
 * Verified synonym groups ensuring equivalent phrasing (e.g. "后刃快" and "脚跟侧快")
 * always resolves to the exact same candidate lessons.
 * NOTE: Deliberately omits unreviewed terms such as "板尾老甩" so search falls back
 * to the stage selector without guessing a diagnosis.
 */
export const SYNONYM_GROUPS: readonly SynonymGroup[] = [
  // Core T01 equivalence groups (preserved verbatim)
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
    displayLabel: '停板 / 钟摆 / 落叶飘',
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
    targets: [
      { lessonId: 'B4', weight: 10 },
      { lessonId: 'B2', weight: 4 },
      { lessonId: 'B3', weight: 4 },
    ],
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
  // Expanded groups for A, B1-B3, C1-C4, D5, and E1-E6
  {
    canonical: 'prep_rules',
    displayLabel: '雪道规则与安全停留',
    terms: ['雪道规则', '绿道', '蓝道', '黑道', '哪里停', '盲区', '避让', '第一次去雪场', '安全守则'],
    targets: [{ lessonId: 'A1', weight: 10 }],
  },
  {
    canonical: 'gear_setup',
    displayLabel: '装备检查与求助',
    terms: ['装备检查', '固定器', '防脱绳', '雪鞋', '左脚在前', '右脚在前', '怎么求助', '正脚反脚'],
    targets: [{ lessonId: 'A2', weight: 10 }],
  },
  {
    canonical: 'edge_basics',
    displayLabel: '认识前后刃',
    terms: ['认识前后刃', '什么是前刃', '什么是后刃', '什么是脚尖侧', '什么是脚跟侧', '分不清前后刃', '踩油门', '前后刃区别'],
    targets: [{ lessonId: 'A3', weight: 10 }],
  },
  {
    canonical: 'stance_balance',
    displayLabel: '基本居中站姿',
    terms: ['基本站姿', '居中站姿', '腰疼腿酸', '老往后坐', '视线看哪', 'neutral position'],
    targets: [{ lessonId: 'A4', weight: 10 }],
  },
  {
    canonical: 'one_foot',
    displayLabel: '单脚移动 / 下缆车',
    terms: ['单脚移动', '单脚滑', '下缆车', '魔毯', '推推滑', 'skating', '拖雪刹车'],
    targets: [{ lessonId: 'B1', weight: 10 }],
  },
  {
    canonical: 'heel_sideslip',
    displayLabel: '后刃推坡',
    terms: ['后刃推坡', '脚跟侧推坡', '面朝坡下', 'heelside sideslip', '推坡往后坐'],
    targets: [
      { lessonId: 'B2', weight: 10 },
      { lessonId: 'B4', weight: 4 },
    ],
  },
  {
    canonical: 'toe_sideslip',
    displayLabel: '前刃推坡',
    terms: ['前刃推坡', '脚尖侧推坡', '面朝坡上', 'toeside sideslip', '前刃起身', '前刃跪倒'],
    targets: [
      { lessonId: 'B3', weight: 10 },
      { lessonId: 'B4', weight: 4 },
    ],
  },
  {
    canonical: 'traverse',
    displayLabel: '斜滑降',
    terms: ['斜滑降', '横穿雪道', 'traverse'],
    targets: [
      { lessonId: 'C1', weight: 10 },
      { lessonId: 'C2', weight: 4 },
    ],
  },
  {
    canonical: 'jturn',
    displayLabel: 'J 弯',
    terms: ['j弯', 'J弯', 'J字弯', 'j-turn', '直滑怎么拐弯'],
    targets: [
      { lessonId: 'C2', weight: 10 },
      { lessonId: 'C1', weight: 4 },
    ],
  },
  {
    canonical: 'single_turn',
    displayLabel: '单个前刃弯 / 单个后刃弯',
    terms: ['单个前刃弯', '单个后刃弯', '前刃弯', '后刃弯', '单弯', '不敢过滚落线', '阶梯状练习'],
    targets: [
      { lessonId: 'C3', weight: 9 },
      { lessonId: 'C4', weight: 9 },
    ],
  },
  {
    canonical: 'speed_balance',
    displayLabel: '速度变化与动态平衡',
    terms: ['速度变化', '一快就后仰', '高速平衡', '重心后躲', '变坡', '坡度变化', '动态平衡'],
    targets: [
      { lessonId: 'D5', weight: 10 },
      { lessonId: 'D2', weight: 4 },
    ],
  },
  {
    canonical: 'skid_vs_edge',
    displayLabel: '搓雪与走刃 / 立刃调节',
    terms: ['搓雪', '走刃', '雪痕', '倾倒', '反弓', '立刃调节', '立刃角', 'rail to rail', '刃到刃'],
    targets: [
      { lessonId: 'E1', weight: 10 },
      { lessonId: 'E2', weight: 8 },
    ],
  },
  {
    canonical: 'pressure_size',
    displayLabel: '压力变化 / 弯的大小',
    terms: ['压力变化', '过小包', '吸震', '下沉释压', '弯的大小', '小弯', '大弯', '窄雪道', 'turn size'],
    targets: [
      { lessonId: 'E3', weight: 9 },
      { lessonId: 'E4', weight: 9 },
    ],
  },
  {
    canonical: 'carving',
    displayLabel: '初识刻滑 / 铅笔线',
    terms: ['刻滑', '初识刻滑', '铅笔线', 'carving', 'sidecut', '侧切', '刻滑入门'],
    targets: [
      { lessonId: 'E5', weight: 10 },
      { lessonId: 'E1', weight: 5 },
      { lessonId: 'E2', weight: 5 },
    ],
  },
  {
    canonical: 'switch_riding',
    displayLabel: '反脚基础（独立前置）',
    terms: ['反脚', '反脚基础', 'switch', 'switch riding', '反脚怎么练', '旧前脚', '反脚转弯'],
    targets: [
      { lessonId: 'E6', weight: 10 },
      { lessonId: 'B4', weight: 3 },
    ],
  },
] as const

export const UNKNOWN_SEARCH_STAGES: readonly StageFallbackOption[] = [
  {
    id: 'stage-prep',
    label: '还没上过雪，或停板不够稳',
    description: '先从规则、装备、站姿、推坡或钟摆停板开始。',
    lessonIds: ['A1', 'A4', 'B2', 'B3', 'B4'],
    note: '涉及基础安全与停板，请优先在平缓初学区寻求现场教练协助。',
  },
  {
    id: 'stage-link',
    label: '单个弯或换刃衔接处卡住',
    description: '想复习斜滑降、J 弯、单弯或把两个弯接起来。',
    lessonIds: ['C1', 'C2', 'C3', 'C4', 'C5'],
  },
  {
    id: 'stage-exit',
    label: '连续转弯后越滑越快，或分不清阶段',
    description: '回到弯阶段拆解与出弯控速观察。',
    lessonIds: ['D1', 'D2'],
  },
  {
    id: 'stage-rhythm',
    label: '速度已稳，想对比差异、节奏与平衡',
    description: '分侧观察、数拍子与微坡动态平衡。',
    lessonIds: ['D3', 'D4', 'D5'],
  },
  {
    id: 'stage-advanced',
    label: '进阶选择：搓雪/走刃、刻滑或反脚',
    description: '按目标选学，注意 E5 场地与 E6 反脚独立前置。',
    lessonIds: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'],
  },
] as const
