export type LessonId = 'B4' | 'C5' | 'D1' | 'D2' | 'D3' | 'D4'

export const PUBLISHED_LESSON_IDS: readonly LessonId[] = [
  'B4',
  'C5',
  'D1',
  'D2',
  'D3',
  'D4',
] as const

export type StageCode = 'A' | 'B' | 'C' | 'D' | 'E'

export type LessonPracticeMode = 'standard' | 'preview_and_coach'

export type TextbookCode = 'L1' | 'RG' | 'L2'

export type PageRoute = 'home' | 'learn' | 'snow' | 'log'

export type FocusSide = 'toe' | 'heel'

export type TargetMode =
  | 'stay'
  | 'optional_advance'
  | 'optional_switch'
  | 'review'
  | 'pause'

export interface TextbookMeta {
  code: TextbookCode
  shortTitle: string
  fullTitle: string
  language: string
  edition: string
  fileId: string
  pages: number
  onlineBaseUrl?: string
  distributionNote: string
}

export interface DiagramTrack {
  id: string
  label: string
  variant: 'compare' | 'reference'
  path: string
  arrowAt: number[]
  /** Optional rider rotation offset in degrees (0 = board nose aligned with path tangent). */
  boardYawOffset?: number
  /** Optional static beat/checkpoint dots (e.g. for counting rhythm or stop points). */
  markers?: Array<{ t: number; label: string }>
}

export interface DiagramPhase {
  index: number
  label: string
  /** Normalized progress t (0..1) on the tracks for static/single-step preview. */
  t: number
  /** Normalized progress threshold (0..1) inside one cycle when playing animation. */
  cycleEnd: number
  heading: string
  cue: string
  /** Detailed static text alternative describing the difference between tracks at this phase. */
  textAlt: string
}

export interface DiagramSpec {
  seed: number
  ariaLabel: string
  caption: string
  limitation: string
  durationMs: number
  defaultPhase: number
  /** Whether animation runs across one half-cycle repeated twice (like D2 S-turn). */
  cycles: number
  tracks: [DiagramTrack, DiagramTrack]
  phases: [DiagramPhase, DiagramPhase, DiagramPhase]
}

export interface VideoClipSpec {
  status: 'verified_local' | 'unverified_pending'
  title: string
  lessonLabel: string
  author?: string
  sourceVersion?: string
  expectedFilenameHint?: string
  /** Case-insensitive tokens used to detect whether the picked local file matches the verified cut. */
  matchTokens?: string[]
  startSec?: number
  endSec?: number
  timeLabel?: string
  footageType?: '室内讲解' | '雪上示范' | '图解讲解'
  summary: string
  cueDistinctionNote?: string
  scope: string
}

export interface LessonReference {
  book: TextbookCode
  title: string
  pageLabel: string
  pageNumber: number
  chapter: string
  englishTerm: string
  summary: string
  application: string
  authorCueNote?: string
  onlineUrl?: string
}

export interface SnowCardSpec {
  eyebrow: string
  mantra: string
  conditions: string
  focus: string
  howTo: string
  checkQuestion: string
  pauseCondition: string
  coachNotice?: string
}

export interface RuleOutcomeTemplate {
  headline: string
  detail: string
  reason: string
  condition: string
  targetLessonId: LessonId | null
  targetMode: TargetMode
  focusSide?: FocusSide
  coachSuggested: boolean
  /** Override mantra & howTo shown on the Snow Card on the next run when staying in this lesson. */
  nextCardMantra?: string
  nextCardHowTo?: string
  nextCardCheck?: string
  refIndex?: number
}

export interface ReviewRule {
  id: string
  label: string
  kind: 'unsafe' | 'issue' | 'stable' | 'unclear'
  /** Optional short hint under the pick label. */
  sublabel?: string
  single: RuleOutcomeTemplate
  /** Triggered when streak >= 2 (same day, same lesson, adjacent valid record, not terrainChanged). */
  repeated?: RuleOutcomeTemplate
}

export interface PublishMetadata {
  author: string
  reviewer: string
  reviewedAt: string
  reviewStatus: '待雪上复核（内部评审）' | '已复核'
  licenseStatus: string
  offlineScope: string
  withdrawn?: boolean
  withdrawnReason?: string
}

export interface LessonPack {
  id: LessonId
  version: string
  ruleVersion: string
  stage: 'B' | 'C' | 'D'
  stageLabel: string
  shortTitle: string
  title: string
  summary: string
  practiceMode: LessonPracticeMode
  prerequisites: string
  prerequisiteItems: string[]
  prereqShortHint: string
  fallbackLessonId: LessonId | null
  fallbackHint: string
  commonQuestions: string[]
  diagram: DiagramSpec
  video: VideoClipSpec
  references: LessonReference[]
  snowCard: SnowCardSpec
  reviewPrompt: string
  rules: ReviewRule[]
  publish: PublishMetadata
}

export interface LessonCatalogItem {
  id: LessonId
  version: string
  ruleVersion: string
  stage: 'B' | 'C' | 'D'
  stageLabel: string
  shortTitle: string
  title: string
  summary: string
  practiceMode: LessonPracticeMode
  prereqShortHint: string
  prerequisites: string
  prerequisiteItems: string[]
  commonQuestions: string[]
  bytes: number
  sha256: string
  withdrawn: boolean
  withdrawnReason?: string
  reviewStatus: string
}

export interface LessonCatalog {
  schemaVersion: number
  appVersion: string
  generatedAt: string
  trialNote: string
  lessons: LessonCatalogItem[]
}

export interface RecommendationSnapshot {
  headline: string
  detail: string
  reason: string
  condition: string
  targetLessonId: LessonId | null
  targetMode: TargetMode
  focusSide?: FocusSide
  coachSuggested: boolean
  isRepeated: boolean
  refIndex?: number
  nextCardMantra?: string
  nextCardHowTo?: string
  nextCardCheck?: string
}

export interface PracticeLog {
  id: string
  submissionToken: string
  timestamp: number
  localDate: string
  lessonId: LessonId
  lessonShortTitle: string
  lessonVersion: string
  resultId: string
  resultLabel: string
  resultKind: ReviewRule['kind']
  terrainChanged: boolean
  streak: number
  ruleVersion: string
  recommendation: RecommendationSnapshot
}

export interface SafetyRecoveryRecord {
  at: number
  afterLogId: string
  confirmedTerrain: boolean
  confirmedStop: boolean
  confirmedPrereqs: boolean
  lessonId: LessonId
}

export interface SafetyStatus {
  paused: boolean
  triggerLog: PracticeLog | null
  reason: string
  recoveryHint: string
}

export type OnboardingStopAnswer = 'yes' | 'no' | 'unsure' | 'skipped' | null
export type OnboardingLinkAnswer = 'yes' | 'no' | 'skipped' | null

export interface OnboardingState {
  completed: boolean
  canStop: OnboardingStopAnswer
  canLinkTurns: OnboardingLinkAnswer
  updatedAt?: number
}

export interface UserPrefs {
  onboarding: OnboardingState
  lastLessonId: LessonId
  lastPhaseByLesson: Partial<Record<LessonId, number>>
  terrainChangedPending: boolean
  confirmedTerrainLessons: Partial<Record<LessonId, string>>
  hasSeenSaveLossNotice: boolean
  declinedTargetLogId: string | null
  safetyRecovery: SafetyRecoveryRecord | null
}

export interface OfflineLessonStatus {
  lessonId: LessonId
  verified: boolean
  version: string | null
  bytes: number | null
  savedAt: number | null
  updateAvailable: boolean
  latestVersion: string | null
  withdrawn: boolean
  withdrawnReason?: string
}

export interface SearchMatch {
  lessonId: LessonId
  score: number
  matchedPhrase: string
}

export interface StageFallbackOption {
  id: string
  label: string
  description: string
  lessonIds: LessonId[]
  note?: string
}
