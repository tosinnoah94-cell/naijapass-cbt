// ==========================================
// 1. PUBLIC HOMEPAGE INTERFACES
// ==========================================
export interface SubjectCategory {
  id: string;
  title: string;
  department: 'Compulsory' | 'Sciences' | 'Arts & Humanities' | 'Commercial';
  subjects: string[];
  questionFormat: string;
}

export interface FeatureItem {
  id: string;
  title: string;
  description: string;
  iconName: 'Clock' | 'Keyboard' | 'BarChart3' | 'BookOpen' | 'ShieldCheck' | 'Zap';
}

export interface StepItem {
  stepNumber: string;
  title: string;
  description: string;
}

export interface StudentBenefitCard {
  id: string;
  badge: string;
  title: string;
  description: string;
  highlightMetric: string;
  iconName: 'BookOpen' | 'Clock' | 'BarChart3';
}

// ==========================================
// 2. STUDENT DASHBOARD & ONBOARDING INTERFACES
// ==========================================
export type DashboardNavId =
  | 'dashboard'
  | 'practice-cbt'
  | 'compete'
  | 'invite-earn'
  | 'mistake-bank'
  | 'study-assistant'
  | 'subjects'
  | 'my-results'
  | 'bookmarks'
  | 'subscription'
  | 'settings';

export type StudentDepartment =
  | 'Junior Secondary'
  | 'Science'
  | 'Arts'
  | 'Commercial';

export type AcademicGoalOption =
  | 'Improve School Performance'
  | 'Prepare for Promotion Exams'
  | 'Prepare for WAEC'
  | 'Prepare for NECO'
  | 'Prepare for JAMB';

export type SubscriptionTier = 'free' | 'beta' | 'pro';

export interface StudentOnboardingProfile {
  studentName: string;
  classLevel: ClassLevelId;
  department: StudentDepartment;
  targetSubjects: CBTSubjectId[];
  academicGoal: AcademicGoalOption;
  completedOnboarding: boolean;
  updatedAtIso: string;
  subscriptionTier?: SubscriptionTier;
  subscriptionPlan?: string | null;
  subscriptionExpiresAt?: string | null;
}

export interface StudentProfileDemo {
  displayName: string;
  pathway: string;
  planLabel: string;
  avatarInitials: string;
  unreadNotifications: number;
  subscriptionTier?: SubscriptionTier;
  subscriptionPlan?: string | null;
  subscriptionExpiresAt?: string | null;
}

export interface DashboardSubjectCard {
  id: string;
  name: string;
  code: string;
  tag: string;
  questionsCount: number;
  durationMinutes: number;
  completionPercentage: number;
  masteredTopics: number;
  totalTopics: number;
  lastTopicPractised: string;
}

export interface PracticeSessionDemo {
  id: string;
  title: string;
  subject: string;
  mode: 'Timed CBT' | 'Topic Drill' | 'Mock Simulation';
  dateLabel: string;
  completionStatus: string;
  accuracyRateDemo: string;
}

export interface ContinueLearningDemo {
  subject: string;
  moduleTitle: string;
  currentQuestion: number;
  totalQuestions: number;
  remainingMinutes: number;
  progressPercent: number;
}

export interface StudyActivityRecommendation {
  id: string;
  title: string;
  subject: string;
  estimatedTime: string;
  priorityLabel: 'Focus Area' | 'Speed Drill' | 'Revision';
  description: string;
}

// ==========================================
// 3. CLASS-LEVEL CURRICULUM & CBT ENGINE
// ==========================================
export type ClassLevelId = 'JSS1' | 'JSS2' | 'JSS3' | 'SS1' | 'SS2' | 'SS3';

export type CBTSubjectId = string;

export type SubjectDepartment =
  | 'Compulsory'
  | 'Sciences'
  | 'Arts'
  | 'Commercial'
  | 'National Values'
  | 'Pre-Vocational'
  | 'Languages'
  | 'Technical & Vocational';

export type CBTOptionKey = 'A' | 'B' | 'C' | 'D';

export type QuestionDifficulty = 'easy' | 'medium' | 'hard';

export type ExamMode = 'practice' | 'timed_mock';

export type ExamStage = 'setup' | 'instructions' | 'active' | 'results';

export type CBTPracticeSource = 'past_questions' | 'ai_infinite';

export type PastQuestionExamBoard = 'utme' | 'wassce' | 'neco' | 'post-utme';

export type UtmeMockPresetId = 'quick_40' | 'half_80' | 'full_180';

export interface UtmeSubjectScoreBreakdown {
  subject: CBTSubjectId;
  correct: number;
  total: number;
  scoreOutOf100: number;
}

export interface CBTQuestion {
  id: string;
  classLevel: ClassLevelId;
  subject: CBTSubjectId;
  topic: string;
  difficulty: QuestionDifficulty;
  estimatedTime: number;
  questionText: string;
  options: Record<CBTOptionKey, string>;
  correctOption: CBTOptionKey;
  correctAnswer?: CBTOptionKey;
  explanation: string;
  imageUrl?: string;
  sourceBadge?: string;
  isRealPastQuestion?: boolean;
  examType?: PastQuestionExamBoard;
  examYear?: string;
}

export interface TopicCurriculumNode {
  id: string;
  title: string;
  questions: CBTQuestion[];
}

export interface SubjectCurriculumNode {
  id: CBTSubjectId;
  code: string;
  category: SubjectDepartment;
  description: string;
  topics: TopicCurriculumNode[];
}

export type CurriculumHierarchy = Record<
  ClassLevelId,
  Record<CBTSubjectId, SubjectCurriculumNode>
>;

export interface CBTSubjectConfig {
  id: CBTSubjectId;
  classLevel: ClassLevelId;
  code: string;
  category: SubjectDepartment;
  description: string;
  topics: string[];
  topicCount: number;
  availableQuestions: number;
}

export type AdaptiveDrillType =
  | 'foundation_builder'
  | 'gap_closer'
  | 'chief_examiner'
  | 'retention_check';

export interface AdaptiveDrillMeta {
  type: AdaptiveDrillType;
  label: string;
  allowHints: boolean;
  exactDurationSeconds?: number;
  targetDifficulty?: 'easy_medium' | 'hard' | 'mixed';
  targetTopics?: string[];
}

export interface ExamConfiguration {
  classLevel: ClassLevelId;
  selectedSubjects: CBTSubjectId[];
  selectedTopics?: Record<CBTSubjectId, string[]>;
  questionCount: number;
  mode: ExamMode;
  durationMinutes: number;
  practiceSource?: CBTPracticeSource;
  pastExamBoard?: PastQuestionExamBoard;
  pastExamYear?: string;
  isUtmeMock?: boolean;
  utmeMockPreset?: UtmeMockPresetId;
  adaptiveDrill?: AdaptiveDrillMeta | null;
}

export interface ActiveExamSessionDraft {
  savedAtIso: string;
  config: ExamConfiguration;
  questions: CBTQuestion[];
  answers: Record<string, CBTOptionKey>;
  flaggedIds: string[];
  currentIndex: number;
  remainingSeconds: number;
  elapsedPracticeSeconds: number;
}

// ==========================================
// 4. STUDENT GROWTH, PROGRESS & RECOVERY
// ==========================================
export type TopicMasteryTier =
  | 'Beginner'
  | 'Improving'
  | 'Proficient'
  | 'Mastered';

export type TopicRecoveryStatus = 'Recovering' | 'Improved' | 'Mastered';

export interface TopicRecoveryRecord {
  key: string;
  classLevel: ClassLevelId;
  subject: CBTSubjectId;
  topic: string;
  shortTopic: string;
  initialWeakAccuracy: number;
  currentAccuracy: number;
  lastMasteryCheckScore: number | null;
  masteryChecksCompleted: number;
  status: TopicRecoveryStatus;
  promotedTier?: TopicMasteryTier;
  lastPracticedAt?: string;
  updatedAtIso: string;
  updatedDateLabel: string;
}

export interface TopicAttemptSnapshot {
  topic: string;
  subject: CBTSubjectId;
  attempted: number;
  correct: number;
  total: number;
  accuracy: number;
}

export interface CompletedExamRecord {
  id: string;
  timestampIso: string;
  dateLabel: string;
  classLevel: ClassLevelId;
  subjects: CBTSubjectId[];
  primarySubject: CBTSubjectId;
  mode: ExamMode;
  totalQuestions: number;
  answeredQuestions: number;
  correctAnswers: number;
  scorePercentage: number;
  timeSpentSeconds: number;
  topicSnapshots: TopicAttemptSnapshot[];
  isUtmeMock?: boolean;
  utmeAggregateScore?: number;
  utmeSubjectScores?: UtmeSubjectScoreBreakdown[];
}

export interface TopicMasteryRecord {
  key: string;
  subject: CBTSubjectId;
  topic: string;
  attemptsCount: number;
  questionsAnswered: number;
  correctAnswers: number;
  totalQuestions: number;
  accuracyPercentage: number;
  previousAccuracyPercentage: number | null;
  improvementDelta: number | null;
  masteryTier: TopicMasteryTier;
  lastPracticedAt?: string | null;
  daysSinceLastPracticed?: number | null;
  recoveryStatus?: TopicRecoveryStatus | null;
}

export interface SubjectPerformanceAggregate {
  subject: CBTSubjectId;
  examsCount: number;
  totalQuestions: number;
  correctAnswers: number;
  averageScorePercentage: number;
  bestScorePercentage: number;
}

export interface StudentGrowthReport {
  totalExamsTaken: number;
  averageScorePercentage: number;
  bestScorePercentage: number;
  currentStreakDays: number;
  totalQuestionsAnswered: number;
  lastFiveExams: CompletedExamRecord[];
  scoreTrendSeries: {
    id: string;
    label: string;
    subject: string;
    scorePercentage: number;
    dateLabel: string;
  }[];
  subjectPerformance: SubjectPerformanceAggregate[];
  topicMasteryList: TopicMasteryRecord[];
  topicRecoveryList: TopicRecoveryRecord[];
  strongAreas: TopicMasteryRecord[];
  needsAttentionAreas: TopicMasteryRecord[];
  smartRecommendations: string[];
}

// ==========================================
// 5. DOCUMENT KNOWLEDGE & STUDY ASSISTANT
// ==========================================

export type DocumentContentType =
  | 'Topic'
  | 'Definition'
  | 'Formula'
  | 'Worked Example'
  | 'Derivation'
  | 'Exam Question'
  | 'Solution Step';

export type AcceptedAcademicTopicType =
  | 'Concept'
  | 'Topic'
  | 'Principle'
  | 'Law'
  | 'Theory'
  | 'Process'
  | 'Model';

export interface RejectedTopicAuditItem {
  rawText: string;
  rejectionReason: string;
  confidenceScore: number;
}

export interface ClassifiedDocumentBlock {
  id: string;
  contentType: DocumentContentType;
  text: string;
  parentTopicTitle?: string;
}

export interface FormulaVariableComponent {
  symbol: string;
  meaning: string;
}

export interface HierarchyFormulaNode {
  id: string;
  expression: string;
  description: string;
  variables: FormulaVariableComponent[];
}

export interface HierarchyWorkedExampleNode {
  id: string;
  problemStatement: string;
  solutionSteps: string[];
}

export interface HierarchyConceptNode {
  id: string;
  title: string;
  explanation: string;
}

export interface HierarchySubtopicNode {
  id: string;
  title: string;
  parentTopicId: string;
  concepts: HierarchyConceptNode[];
  formulas: HierarchyFormulaNode[];
  workedExamples: HierarchyWorkedExampleNode[];
}

export interface HierarchyTopicNode {
  id: string;
  title: string;
  parentSubject: string;
  academicCategory: AcceptedAcademicTopicType;
  confidenceScore: number;
  semanticValidationPassed: boolean;
  estimatedLocationLabel: string;
  subtopics: HierarchySubtopicNode[];
  concepts: HierarchyConceptNode[];
  formulas: HierarchyFormulaNode[];
  workedExamples: HierarchyWorkedExampleNode[];
}

export interface SubjectLearningHierarchy {
  subject: string;
  documentTitle: string;
  topics: HierarchyTopicNode[];
  rejectedItems: RejectedTopicAuditItem[];
}

export interface DocumentStructureSummary {
  counts: Record<DocumentContentType, number>;
  sampleBlocks: ClassifiedDocumentBlock[];
  rejectedCandidates?: RejectedTopicAuditItem[];
  confidenceThreshold?: number;
  learningHierarchy?: SubjectLearningHierarchy;
}

export interface DocumentExtractionDiagnostics {
  pageCount: number;
  pagesWithTextCount: number;
  charCount: number;
  wordCount: number;
  sentenceCount: number;
  uniqueWordRatio: number;
  qualityScore: number;
  qualityLabel: 'High' | 'Moderate' | 'Poor';
  extractionEngine: 'pdfjs-dist' | 'text-reader';
  passed: boolean;
  failureReason?: string;
  firstPagePreview: string;
  first500CharsPreview: string;
  structureSummary?: DocumentStructureSummary;
}

export interface DetectedDocumentTopic {
  id: string;
  title: string;
  parentSubject?: string;
  category: 'blueprint' | 'heading';
  academicCategory: AcceptedAcademicTopicType;
  confidenceScore: number;
  semanticValidationPassed?: boolean;
  blueprintId?: string;
  estimatedLocationLabel: string;
  excerptPreview: string;
  subtopics?: HierarchySubtopicNode[];
  concepts?: HierarchyConceptNode[];
  associatedFormulas?: string[];
  formulaNodes?: HierarchyFormulaNode[];
  workedExampleNodes?: HierarchyWorkedExampleNode[];
  associatedExamplesCount?: number;
}

export type StudyAssistantToolId =
  | 'upload-pdf'
  | 'summarise-notes'
  | 'explain-topic'
  | 'revision-notes'
  | 'practice-questions'
  | 'flashcards'
  | 'study-library';

export interface StudyAssistantContext {
  classLevel: ClassLevelId;
  subject: CBTSubjectId;
  topic: string;
  questionText?: string;
  correctAnswer?: string;
  source?: 'mistake_bank' | 'dashboard' | 'results';
  performanceData?: {
    accuracyPercentage: number;
    correctAnswers: number;
    totalQuestions: number;
    weakAreasNote?: string;
  };
}

export interface UploadedStudyFile {
  id: string;
  title: string;
  fileName: string;
  fileSizeLabel: string;
  mimeType: string;
  studyMode: 'curriculum' | 'document';
  classLevel?: ClassLevelId;
  subject?: string;
  topic?: string;
  detectedSubject?: string;
  detectedTopics?: string[];
  allDetectedTopics?: DetectedDocumentTopic[];
  learningHierarchy?: SubjectLearningHierarchy;
  classifiedBlocks?: ClassifiedDocumentBlock[];
  completedTopicIds?: string[];
  keywords?: string[];
  content: string;
  extractedTextPreview: string;
  extractionDiagnostics?: DocumentExtractionDiagnostics;
  uploadedAtIso: string;
}

export type StudyScopeType =
  | 'entire-document'
  | 'specific-topic'
  | 'specific-subtopic';

export interface OriginalWorkedExample {
  title: string;
  problem: string;
  teacherThinking: string;
  solutionSteps: string[];
  finalAnswer: string;
  sanityCheck?: string;
}

export interface LessonDeepDiveNote {
  id: string;
  studentQuestion?: string;
  deeperExplanation: string;
  newWorkedExample: OriginalWorkedExample;
  createdAtIso: string;
}

export interface StudyTeacherLesson {
  topicTitle: string;
  humanAnalogyAndIntuition?: string;
  deepReasoningWalkthrough?: string;
  conceptExplanation: string;
  keyFormulas: string[];
  originalWorkedExamples?: OriginalWorkedExample[];
  whyStudentsGetConfused: string;
  commonMisconceptions: string;
  examinerTricks: string;
  realLifeApplications: string;
  studyTips: string;
  deepDiveFollowUps?: LessonDeepDiveNote[];
}

export interface StudyTeacherLecture {
  scope: StudyScopeType;
  scopeLabel: string;
  subject: string;
  lecturerIntro: string;
  lessons: StudyTeacherLesson[];
}

export interface StudySummaryRecord {
  id: string;
  mode: 'note-summary' | 'topic-explanation' | 'revision-notes';
  studyMode: 'curriculum' | 'document';
  classLevel?: ClassLevelId;
  subject?: string;
  topic?: string;
  detectedSubject?: string;
  detectedTopics?: string[];
  sourceFileId?: string;
  sourceFileTitle?: string;
  title: string;
  overview: string;
  shortSummary: string;
  teacherLecture?: StudyTeacherLecture;
  keyTakeaways: string[];
  detailedSections: {
    heading: string;
    body: string;
  }[];
  revisionChecklist: string[];
  examTips: string[];
  createdAtIso: string;
}

export interface StudyFlashcard {
  id: string;
  studyMode: 'curriculum' | 'document';
  classLevel?: ClassLevelId;
  subject?: string;
  topic?: string;
  detectedSubject?: string;
  sourceFileId?: string;
  sourceFileTitle?: string;
  frontPrompt: string;
  backAnswer: string;
  confidenceLevel: 'learning' | 'reviewing' | 'mastered';
  createdAtIso: string;
}

export interface StudyFlashcardDeck {
  id: string;
  title: string;
  studyMode: 'curriculum' | 'document';
  classLevel?: ClassLevelId;
  subject?: string;
  topic?: string;
  detectedSubject?: string;
  sourceFileId?: string;
  sourceFileTitle?: string;
  cards: StudyFlashcard[];
  createdAtIso: string;
}

export interface StudyPracticeSetRecord {
  id: string;
  title: string;
  studyMode: 'curriculum' | 'document';
  classLevel?: ClassLevelId;
  subject?: string;
  topic?: string;
  detectedSubject?: string;
  sourceFileId?: string;
  sourceFileTitle?: string;
  questions: CBTQuestion[];
  createdAtIso: string;
}

export interface StudySessionRecord {
  id: string;
  studyMode: 'curriculum' | 'document';
  classLevel?: ClassLevelId;
  subject?: string;
  topic?: string;
  detectedSubject?: string;
  sourceFileId?: string;
  sourceFileTitle?: string;
  sourceAccuracyPercentage?: number;
  toolsUsed: StudyAssistantToolId[];
  timestampIso: string;
  dateLabel: string;
}

// ==========================================
// 6. PERSONALIZED MISTAKE BANK
// ==========================================
export interface MistakeBankItem {
  questionId: string;
  question: CBTQuestion;
  classLevel: ClassLevelId;
  subject: CBTSubjectId;
  topic: string;
  failureReason: 'incorrect' | 'unanswered';
  lastSelectedOption: CBTOptionKey | null;
  timesMissed: number;
  consecutiveCorrectReviews: number;
  lastReviewedSessionId?: string;
  firstMissedIso: string;
  lastAttemptedIso: string;
  lastAttemptedDateLabel: string;
}

export interface MistakeTopicAggregate {
  key: string;
  subject: CBTSubjectId;
  topic: string;
  shortTopic: string;
  mistakeCount: number;
  totalMissOccurrences: number;
}