import {
  CBTOptionKey,
  CBTPracticeSource,
  CBTQuestion,
  CBTSubjectId,
  ClassLevelId,
  PastQuestionExamBoard,
  UtmeMockPresetId,
} from '../types';
import { getQuestionsForConfiguration } from '../data/cbtQuestions';
import { storageService } from './storageService';
import {
  formatFriendlyAiError,
  FRIENDLY_AI_BUSY_MESSAGE,
} from '../utils/aiErrorFormatting';

const OPTION_KEYS: CBTOptionKey[] = ['A', 'B', 'C', 'D'];
const CLIENT_AI_BATCH_LIMIT = 36;
const MAX_TOTAL_AI_QUESTIONS = 72;
const REQUEST_TIMEOUT_MS = 65000;

export interface DynamicCbtGenerationResult {
  questions: CBTQuestion[];
  source: 'gemini' | 'hybrid' | 'offline_fallback';
  fallbackReason?: string;
  sessionSeed: string;
}

interface CbtGenerateApiResponse {
  questions: CBTQuestion[];
  model?: string;
  sessionSeed?: string;
  generatedCount?: number;
  requestedCount?: number;
}

export function createUniqueSessionSeed(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function fisherYatesShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function shuffleQuestionOptions(question: CBTQuestion, suffix: string): CBTQuestion {
  const entries = OPTION_KEYS.map((key) => ({
    text: question.options[key],
    isCorrect: key === question.correctOption,
  }));

  const shuffled = fisherYatesShuffle(entries);
  const newOptions: Record<CBTOptionKey, string> = {
    A: shuffled[0].text,
    B: shuffled[1].text,
    C: shuffled[2].text,
    D: shuffled[3].text,
  };

  const correctIdx = shuffled.findIndex((e) => e.isCorrect);
  const newCorrect: CBTOptionKey =
    correctIdx >= 0 ? OPTION_KEYS[correctIdx] : question.correctOption;

  return {
    ...question,
    id: `${question.id}-${suffix}`,
    options: newOptions,
    correctOption: newCorrect,
    correctAnswer: newCorrect,
  };
}

function normalizeStem(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type DrillDifficultyFilter = 'easy_medium' | 'hard' | 'mixed';

function prioritizeByDifficulty(
  questions: CBTQuestion[],
  difficultyFilter?: DrillDifficultyFilter
): CBTQuestion[] {
  if (!difficultyFilter || difficultyFilter === 'mixed') {
    return questions;
  }
  if (difficultyFilter === 'easy_medium') {
    const easy = questions.filter((q) => q.difficulty === 'easy');
    const medium = questions.filter((q) => q.difficulty === 'medium');
    const hard = questions.filter((q) => q.difficulty === 'hard');
    return [...easy, ...medium, ...hard];
  }
  // 'hard' — Chief Examiner Challenge prioritizes hard questions first
  const hard = questions.filter((q) => q.difficulty === 'hard');
  const medium = questions.filter((q) => q.difficulty === 'medium');
  const easy = questions.filter((q) => q.difficulty === 'easy');
  return [...hard, ...medium, ...easy];
}

export function buildShuffledFallbackExam(params: {
  classLevel: ClassLevelId;
  selectedSubjects: CBTSubjectId[];
  questionCount: number;
  selectedTopics?: Record<CBTSubjectId, string[]>;
  excludeNormalizedStems?: Set<string>;
  difficultyFilter?: DrillDifficultyFilter;
}): CBTQuestion[] {
  const {
    classLevel,
    selectedSubjects,
    questionCount,
    selectedTopics,
    excludeNormalizedStems,
    difficultyFilter,
  } = params;

  // Request a larger sample so we can prefer unseen stems and matching difficulty first
  const oversampled = getQuestionsForConfiguration(
    classLevel,
    selectedSubjects,
    Math.max(questionCount * 3, questionCount + 30),
    selectedTopics
  );

  const seenMap = storageService.getSeenQuestionStemsMap();
  const recentSet = new Set<string>(excludeNormalizedStems || []);
  selectedSubjects.forEach((sub) => {
    (seenMap[sub] || []).forEach((s) => recentSet.add(normalizeStem(s)));
  });

  // Group by subject to preserve ExamHeader sequential subject order
  const bySubject: Record<string, CBTQuestion[]> = {};
  selectedSubjects.forEach((sub) => {
    bySubject[sub] = [];
  });
  oversampled.forEach((q) => {
    if (!bySubject[q.subject]) bySubject[q.subject] = [];
    bySubject[q.subject].push(q);
  });

  const basePerSubject = Math.floor(
    questionCount / Math.max(1, selectedSubjects.length)
  );
  let remainder = questionCount % Math.max(1, selectedSubjects.length);

  const runSalt = Date.now().toString(36);
  const finalPaper: CBTQuestion[] = [];
  const usedIds = new Set<string>();

  selectedSubjects.forEach((subject, subIdx) => {
    const target = basePerSubject + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;

    const subjectPool = bySubject[subject] || [];
    const unseen = prioritizeByDifficulty(
      fisherYatesShuffle(
        subjectPool.filter((q) => !recentSet.has(normalizeStem(q.questionText)))
      ),
      difficultyFilter
    );
    const seen = prioritizeByDifficulty(
      fisherYatesShuffle(
        subjectPool.filter((q) => recentSet.has(normalizeStem(q.questionText)))
      ),
      difficultyFilter
    );
    const ordered = prioritizeByDifficulty([...unseen, ...seen], difficultyFilter);

    for (let i = 0; i < ordered.length && target > 0; i += 1) {
      const q = ordered[i];
      if (usedIds.has(q.id)) continue;
      usedIds.add(q.id);
      finalPaper.push(shuffleQuestionOptions(q, `${runSalt}-${subIdx}-${i}`));
      if (
        finalPaper.filter((item) => item.subject === subject).length >= target
      ) {
        break;
      }
    }
  });

  // If any subject had fewer questions than its target, top up cleanly
  if (finalPaper.length < questionCount) {
    const remaining = fisherYatesShuffle(
      oversampled.filter((q) => !usedIds.has(q.id))
    );
    for (
      let i = 0;
      i < remaining.length && finalPaper.length < questionCount;
      i += 1
    ) {
      usedIds.add(remaining[i].id);
      finalPaper.push(shuffleQuestionOptions(remaining[i], `${runSalt}-x-${i}`));
    }
  }

  return finalPaper.slice(0, questionCount);
}

function formatRateLimitMessage(
  response: Response,
  parsed: Record<string, unknown> | null
): string {
  const headerRetry = Number(response.headers.get('Retry-After') || '0');
  const bodyRetry =
    parsed && typeof parsed.retryAfterSeconds === 'number'
      ? parsed.retryAfterSeconds
      : 0;
  const retrySeconds = Math.max(
    0,
    Math.ceil(bodyRetry || (Number.isFinite(headerRetry) ? headerRetry : 0))
  );

  const baseMessage =
    parsed && typeof parsed.error === 'string' && parsed.error.trim()
      ? parsed.error.trim()
      : 'Too many requests. Please wait a moment before trying again.';

  if (retrySeconds <= 0) {
    return baseMessage;
  }

  const waitLabel =
    retrySeconds >= 60
      ? `about ${Math.ceil(retrySeconds / 60)} minute${
          Math.ceil(retrySeconds / 60) === 1 ? '' : 's'
        }`
      : `${retrySeconds} second${retrySeconds === 1 ? '' : 's'}`;

  return `${baseMessage} (Try again in ${waitLabel}.)`;
}

async function callCbtGenerateEndpoint(
  payload: Record<string, unknown>
): Promise<CbtGenerateApiResponse> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

  try {
    const response = await fetch('/api/cbt/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed: Record<string, unknown> | null = null;

    if (rawText.trim()) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        if (response.status === 503) {
          throw new Error(FRIENDLY_AI_BUSY_MESSAGE);
        }
        if (response.status === 429) {
          throw new Error(formatRateLimitMessage(response, null));
        }
        throw new Error(
          formatFriendlyAiError(rawText, {
            statusCode: response.status,
            fallbackMessage:
              'AI Teacher is busy right now — tap Retry in a few seconds.',
          })
        );
      }
    }

    if (response.status === 503) {
      throw new Error(FRIENDLY_AI_BUSY_MESSAGE);
    }

    if (response.status === 429) {
      throw new Error(formatRateLimitMessage(response, parsed));
    }

    if (!response.ok) {
      throw new Error(
        formatFriendlyAiError(parsed?.error ?? parsed ?? rawText, {
          statusCode: response.status,
          fallbackMessage:
            'AI Teacher is busy right now — tap Retry in a few seconds.',
        })
      );
    }

    if (!parsed || !Array.isArray(parsed.questions)) {
      throw new Error('CBT generator returned an empty question list.');
    }

    return parsed as unknown as CbtGenerateApiResponse;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function generateDynamicCBTExam(params: {
  classLevel: ClassLevelId;
  selectedSubjects: CBTSubjectId[];
  selectedTopics?: Record<CBTSubjectId, string[]>;
  questionCount: number;
  difficultyFilter?: DrillDifficultyFilter;
  onProgress?: (message: string) => void;
}): Promise<DynamicCbtGenerationResult> {
  const {
    classLevel,
    selectedSubjects,
    selectedTopics,
    questionCount,
    difficultyFilter,
    onProgress,
  } = params;

  const sessionSeed = createUniqueSessionSeed();
  // Oversample slightly when filtering by difficulty so we have enough matching questions
  const oversampleBuffer =
    difficultyFilter === 'hard' || difficultyFilter === 'easy_medium' ? 8 : 0;
  const aiTargetTotal = Math.min(
    questionCount + oversampleBuffer,
    MAX_TOTAL_AI_QUESTIONS
  );
  const excludeBySubject = storageService.getSeenQuestionStemsForSubjects(
    selectedSubjects,
    40
  );

  const collectedQuestions: CBTQuestion[] = [];
  const seenNormalizedInPaper = new Set<string>();
  let lastErrorMessage = '';

  const totalCalls = Math.ceil(aiTargetTotal / CLIENT_AI_BATCH_LIMIT);

  try {
    for (let callIdx = 0; callIdx < totalCalls; callIdx += 1) {
      const remainingToAsk = aiTargetTotal - collectedQuestions.length;
      if (remainingToAsk <= 0) break;

      const batchCount = Math.min(CLIENT_AI_BATCH_LIMIT, remainingToAsk);

      if (onProgress) {
        onProgress(
          totalCalls > 1
            ? `Generating your unique ${classLevel} exam paper from the NAPPS/WAEC syllabus (Set ${
                callIdx + 1
              } of ${totalCalls})...`
            : `Generating your unique ${classLevel} exam paper from the NAPPS/WAEC syllabus...`
        );
      }

      // Include already-generated stems from previous batches so batch 2 never overlaps batch 1
      const callExclude: Record<string, string[]> = {};
      selectedSubjects.forEach((sub) => {
        const previousHistory = excludeBySubject[sub] || [];
        const fromEarlierBatches = collectedQuestions
          .filter((q) => q.subject === sub)
          .map((q) => q.questionText);
        callExclude[sub] = [...fromEarlierBatches, ...previousHistory].slice(
          0,
          45
        );
      });

      const res = await callCbtGenerateEndpoint({
        classLevel,
        subjects: selectedSubjects,
        selectedTopics,
        questionCount: batchCount,
        sessionSeed: `${sessionSeed}-c${callIdx + 1}`,
        excludeStems: callExclude,
      });

      for (const q of res.questions) {
        const norm = normalizeStem(q.questionText);
        if (seenNormalizedInPaper.has(norm)) continue;
        seenNormalizedInPaper.add(norm);
        collectedQuestions.push(q);
      }
    }
  } catch (err: unknown) {
    lastErrorMessage =
      err instanceof Error ? err.message : 'Unable to reach live CBT AI generator.';
  }

  // Reorder sequentially by selectedSubjects so ExamHeader ranges stay cleanly grouped
  const orderedAiQuestions: CBTQuestion[] = [];
  selectedSubjects.forEach((sub) => {
    const subQuestions = prioritizeByDifficulty(
      collectedQuestions.filter((q) => q.subject === sub),
      difficultyFilter
    );
    orderedAiQuestions.push(...subQuestions);
  });

  // Case 1: Full Gemini exam succeeded cleanly
  if (orderedAiQuestions.length >= questionCount) {
    const finalPaper = orderedAiQuestions.slice(0, questionCount);
    storageService.recordSeenQuestionStems(finalPaper);
    return {
      questions: finalPaper,
      source: 'gemini',
      sessionSeed,
    };
  }

  // Case 2: Partial AI questions (e.g. student asked for > 72 questions or partial batch)
  if (orderedAiQuestions.length > 0) {
    const needed = questionCount - orderedAiQuestions.length;
    const topUp = buildShuffledFallbackExam({
      classLevel,
      selectedSubjects,
      questionCount: needed,
      selectedTopics,
      excludeNormalizedStems: seenNormalizedInPaper,
      difficultyFilter,
    });

    // Group sequentially by subject
    const combined: CBTQuestion[] = [];
    selectedSubjects.forEach((sub) => {
      orderedAiQuestions.forEach((q) => {
        if (q.subject === sub) combined.push(q);
      });
      topUp.forEach((q) => {
        if (q.subject === sub) combined.push(q);
      });
    });

    const finalPaper = combined.slice(0, questionCount);
    storageService.recordSeenQuestionStems(finalPaper);
    return {
      questions: finalPaper,
      source: lastErrorMessage ? 'hybrid' : 'gemini',
      fallbackReason: lastErrorMessage || undefined,
      sessionSeed,
    };
  }

  // Case 3: Graceful offline/error fallback — Fisher-Yates shuffled local bank
  const fallbackPaper = buildShuffledFallbackExam({
    classLevel,
    selectedSubjects,
    questionCount,
    selectedTopics,
    difficultyFilter,
  });

  storageService.recordSeenQuestionStems(fallbackPaper);

  return {
    questions: fallbackPaper,
    source: 'offline_fallback',
    fallbackReason:
      lastErrorMessage ||
      'Live Gemini question generation is temporarily unavailable.',
    sessionSeed,
  };
}

// ============================================================================
// REAL PAST QUESTIONS (ALOC NIGERIAN ARCHIVE) & GEMINI TEACHER EXPLANATIONS
// ============================================================================

export interface AlocSubjectOption {
  id: CBTSubjectId;
  slug: string;
  code: string;
  category: 'Compulsory' | 'Sciences' | 'Commercial' | 'Arts' | 'General';
}

export const ALOC_ARCHIVE_SUBJECTS: AlocSubjectOption[] = [
  { id: 'Use of English', slug: 'english', code: 'ENG', category: 'Compulsory' },
  { id: 'Mathematics', slug: 'mathematics', code: 'MTH', category: 'Compulsory' },
  { id: 'Civic Education', slug: 'civiledu', code: 'CVE', category: 'Compulsory' },
  { id: 'Physics', slug: 'physics', code: 'PHY', category: 'Sciences' },
  { id: 'Chemistry', slug: 'chemistry', code: 'CHM', category: 'Sciences' },
  { id: 'Biology', slug: 'biology', code: 'BIO', category: 'Sciences' },
  { id: 'Economics', slug: 'economics', code: 'ECO', category: 'Commercial' },
  { id: 'Commerce', slug: 'commerce', code: 'COM', category: 'Commercial' },
  { id: 'Financial Accounting', slug: 'accounting', code: 'ACC', category: 'Commercial' },
  { id: 'Insurance', slug: 'insurance', code: 'INS', category: 'Commercial' },
  { id: 'Government', slug: 'government', code: 'GOV', category: 'Arts' },
  { id: 'Literature-in-English', slug: 'englishlit', code: 'LIT', category: 'Arts' },
  { id: 'Geography', slug: 'geography', code: 'GEO', category: 'Arts' },
  { id: 'Christian Religious Studies', slug: 'crk', code: 'CRS', category: 'Arts' },
  { id: 'Islamic Religious Studies', slug: 'irk', code: 'IRS', category: 'Arts' },
  { id: 'History', slug: 'history', code: 'HIS', category: 'Arts' },
  { id: 'Current Affairs', slug: 'currentaffairs', code: 'CAF', category: 'General' },
];

export const PAST_EXAM_BOARDS: {
  id: PastQuestionExamBoard;
  label: string;
  shortLabel: string;
  subtitle: string;
}[] = [
  {
    id: 'utme',
    label: 'JAMB (UTME)',
    shortLabel: 'UTME',
    subtitle: 'Unified Tertiary Matriculation Examination',
  },
  {
    id: 'wassce',
    label: 'WAEC (WASSCE)',
    shortLabel: 'WASSCE',
    subtitle: 'West African Senior School Certificate Exam',
  },
  {
    id: 'neco',
    label: 'NECO',
    shortLabel: 'NECO',
    subtitle: 'National Examinations Council SSCE Papers',
  },
  {
    id: 'post-utme',
    label: 'Post-UTME',
    shortLabel: 'POST-UTME',
    subtitle: 'University Screening Past Questions',
  },
];

export const PAST_EXAM_YEARS: { value: string; label: string }[] = [
  { value: 'any', label: 'Any Year (Mixed)' },
  ...Array.from({ length: 2025 - 1998 + 1 }, (_, idx) => {
    const yr = String(2025 - idx);
    return { value: yr, label: yr };
  }),
];

export interface RealPastQuestionsResult {
  questions: CBTQuestion[];
  cached: boolean;
  totalAvailableInBatch: number;
  examType: PastQuestionExamBoard;
  year: string;
}

export async function fetchRealPastQuestions(params: {
  subject: CBTSubjectId;
  examType: PastQuestionExamBoard;
  year: string;
  questionCount: number;
  classLevel: ClassLevelId;
}): Promise<RealPastQuestionsResult> {
  const { subject, examType, year, questionCount, classLevel } = params;
  const excludeIds = storageService.getSeenAlocIdsForSubject(subject, 150);

  const response = await fetch('/api/cbt/past-questions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subject,
      examType,
      year,
      questionCount,
      excludeIds,
      classLevel,
    }),
  });

  const rawText = await response.text();
  let parsed: Record<string, unknown> | null = null;

  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      if (response.status === 429) {
        throw new Error(formatRateLimitMessage(response, null));
      }
      throw new Error(
        `Past Questions server returned a non-JSON response (HTTP ${response.status}). Please refresh or switch to AI Infinite Practice.`
      );
    }
  }

  if (response.status === 429) {
    throw new Error(formatRateLimitMessage(response, parsed));
  }

  if (!response.ok) {
    const serverMsg =
      parsed && typeof parsed.error === 'string'
        ? parsed.error
        : `Could not load past questions (HTTP ${response.status}).`;
    throw new Error(serverMsg);
  }

  if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
    throw new Error(
      'No verified past questions were returned for this selection. Try another year/board or switch to AI Infinite Practice.'
    );
  }

  const questions = parsed.questions as CBTQuestion[];
  storageService.recordSeenAlocIds(
    subject,
    questions.map((q) => q.id)
  );

  return {
    questions,
    cached: Boolean(parsed.cached),
    totalAvailableInBatch: Number(parsed.totalAvailableInBatch) || questions.length,
    examType,
    year,
  };
}

export interface GeminiQuestionExplanation {
  explanation: string;
  commonTrap: string;
  keyTakeaway: string;
  model?: string;
}

export async function explainQuestionWithGeminiTeacher(params: {
  subject: string;
  topic?: string;
  question: string;
  options?: Partial<Record<CBTOptionKey, string>>;
  correctOption?: CBTOptionKey | null;
  correctAnswer?: string;
  studentSelectedOption?: CBTOptionKey | null;
  sourceBadge?: string;
}): Promise<GeminiQuestionExplanation> {
  const response = await fetch('/api/cbt/explain-question', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const rawText = await response.text();
  let parsed: Record<string, unknown> | null = null;

  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      if (response.status === 503) {
        throw new Error(FRIENDLY_AI_BUSY_MESSAGE);
      }
      if (response.status === 429) {
        throw new Error(formatRateLimitMessage(response, null));
      }
      throw new Error(
        formatFriendlyAiError(rawText, {
          statusCode: response.status,
          fallbackMessage: FRIENDLY_AI_BUSY_MESSAGE,
        })
      );
    }
  }

  if (response.status === 503) {
    throw new Error(FRIENDLY_AI_BUSY_MESSAGE);
  }

  if (response.status === 429) {
    throw new Error(formatRateLimitMessage(response, parsed));
  }

  if (!response.ok) {
    throw new Error(
      formatFriendlyAiError(parsed?.error ?? parsed ?? rawText, {
        statusCode: response.status,
        fallbackMessage: FRIENDLY_AI_BUSY_MESSAGE,
      })
    );
  }

  if (!parsed || typeof parsed.explanation !== 'string') {
    throw new Error('Gemini Teacher returned an empty explanation. Please try again.');
  }

  return {
    explanation: parsed.explanation,
    commonTrap:
      typeof parsed.commonTrap === 'string' ? parsed.commonTrap : '',
    keyTakeaway:
      typeof parsed.keyTakeaway === 'string' ? parsed.keyTakeaway : '',
    model: typeof parsed.model === 'string' ? parsed.model : undefined,
  };
}

// ============================================================================
// FULL JAMB UTME 4-SUBJECT MOCK PRESETS & SAFE BATCHED GENERATOR
// ============================================================================

export interface UtmeMockPresetConfig {
  id: UtmeMockPresetId;
  label: string;
  badge: string;
  description: string;
  englishCount: number;
  electiveCount: number;
  totalQuestions: number;
  durationMinutes: number;
}

export const UTME_COMPULSORY_SUBJECT: CBTSubjectId = 'Use of English';

export const UTME_MOCK_PRESETS: Record<UtmeMockPresetId, UtmeMockPresetConfig> = {
  quick_40: {
    id: 'quick_40',
    label: 'Quick Mock',
    badge: '40 Qs • 30 Mins',
    description: '10 questions per subject — fast diagnostic UTME sprint.',
    englishCount: 10,
    electiveCount: 10,
    totalQuestions: 40,
    durationMinutes: 30,
  },
  half_80: {
    id: 'half_80',
    label: 'Half Mock',
    badge: '80 Qs • 60 Mins',
    description: '20 questions per subject — balanced mid-length exam practice.',
    englishCount: 20,
    electiveCount: 20,
    totalQuestions: 80,
    durationMinutes: 60,
  },
  full_180: {
    id: 'full_180',
    label: 'Full UTME Simulation',
    badge: '180 Qs • 120 Mins',
    description: 'Official JAMB format: 60 Use of English + 40 per elective.',
    englishCount: 60,
    electiveCount: 40,
    totalQuestions: 180,
    durationMinutes: 120,
  },
};

export const UTME_MOCK_PRESET_LIST: UtmeMockPresetConfig[] = [
  UTME_MOCK_PRESETS.quick_40,
  UTME_MOCK_PRESETS.half_80,
  UTME_MOCK_PRESETS.full_180,
];

const EXTRA_AI_UTME_ELECTIVES: AlocSubjectOption[] = [
  { id: 'Further Mathematics', slug: 'furthermaths', code: 'FTH', category: 'Sciences' },
  { id: 'Agricultural Science', slug: 'agric', code: 'AGR', category: 'Sciences' },
  { id: 'Computer Studies', slug: 'computer', code: 'CMP', category: 'Sciences' },
  { id: 'Data Processing', slug: 'dataprocessing', code: 'DPR', category: 'Commercial' },
  { id: 'Marketing', slug: 'marketing', code: 'MKT', category: 'Commercial' },
  { id: 'French', slug: 'french', code: 'FRE', category: 'Arts' },
];

export function getUtmeElectiveSubjects(
  source: CBTPracticeSource
): AlocSubjectOption[] {
  const alocElectives = ALOC_ARCHIVE_SUBJECTS.filter(
    (s) => s.id !== UTME_COMPULSORY_SUBJECT && s.id !== 'Current Affairs'
  );
  if (source === 'past_questions') {
    return alocElectives;
  }
  return [...alocElectives, ...EXTRA_AI_UTME_ELECTIVES];
}

export function getDefaultUtmeElectivesForProfile(params: {
  profileSubjects?: string[] | null;
  department?: string | null;
  source: CBTPracticeSource;
}): [CBTSubjectId, CBTSubjectId, CBTSubjectId] {
  const allowed = getUtmeElectiveSubjects(params.source);
  const allowedSet = new Set(allowed.map((s) => s.id));
  const lowerToCanonical = new Map<string, CBTSubjectId>(
    allowed.map((s) => [s.id.toLowerCase(), s.id])
  );

  const normalizeCandidate = (raw: string): CBTSubjectId | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (allowedSet.has(trimmed)) return trimmed;
    const lower = trimmed.toLowerCase();
    if (lowerToCanonical.has(lower)) return lowerToCanonical.get(lower)!;
    if (lower.includes('crs') || lower.includes('christian religious')) {
      return 'Christian Religious Studies';
    }
    if (lower.includes('irs') || lower.includes('islamic religious')) {
      return 'Islamic Religious Studies';
    }
    if (lower.includes('account')) return 'Financial Accounting';
    if (lower.includes('literature')) return 'Literature-in-English';
    if (lower.includes('math') && !lower.includes('further')) return 'Mathematics';
    return null;
  };

  const picked: CBTSubjectId[] = [];
  const pushUnique = (sub: CBTSubjectId | null) => {
    if (!sub || sub === UTME_COMPULSORY_SUBJECT) return;
    if (!allowedSet.has(sub)) return;
    if (!picked.includes(sub)) picked.push(sub);
  };

  if (Array.isArray(params.profileSubjects)) {
    params.profileSubjects.forEach((s) => pushUnique(normalizeCandidate(s)));
  }

  const dept = (params.department || '').toLowerCase();
  const departmentDefaults: CBTSubjectId[] = dept.includes('art')
    ? ['Literature-in-English', 'Government', 'Christian Religious Studies']
    : dept.includes('comm')
    ? ['Mathematics', 'Economics', 'Financial Accounting']
    : ['Mathematics', 'Physics', 'Chemistry'];

  departmentDefaults.forEach((s) => pushUnique(s));

  // Final safety fill in case any combination still has fewer than 3
  for (const fallback of ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Economics', 'Government']) {
    if (picked.length >= 3) break;
    pushUnique(fallback);
  }

  return [picked[0], picked[1], picked[2]];
}

export interface UtmeMockGenerationResult {
  questions: CBTQuestion[];
  source: CBTPracticeSource;
  notice?: string;
}

const UTME_AI_CHUNK_SIZE = 20;

async function generateAiBatchForUtmeSubject(params: {
  subject: CBTSubjectId;
  count: number;
  sessionSeed: string;
  subjectIndex: number;
  totalSubjects: number;
  seenNormalized: Set<string>;
  onProgress?: (message: string) => void;
}): Promise<{ questions: CBTQuestion[]; hadFallback: boolean }> {
  const {
    subject,
    count,
    sessionSeed,
    subjectIndex,
    totalSubjects,
    seenNormalized,
    onProgress,
  } = params;

  const historyExclude =
    storageService.getSeenQuestionStemsForSubjects([subject], 40)[subject] || [];

  const collected: CBTQuestion[] = [];
  const totalBatches = Math.max(1, Math.ceil(count / UTME_AI_CHUNK_SIZE));
  let hadError = false;

  for (let batchIdx = 0; batchIdx < totalBatches; batchIdx += 1) {
    const remaining = count - collected.length;
    if (remaining <= 0) break;

    const batchSize = Math.min(UTME_AI_CHUNK_SIZE, remaining);
    if (onProgress) {
      onProgress(
        totalBatches > 1
          ? `Generating ${subject} — Part ${batchIdx + 1} of ${totalBatches} (Subject ${
              subjectIndex + 1
            } of ${totalSubjects})...`
          : `Generating ${subject} (${batchSize} UTME questions • Subject ${
              subjectIndex + 1
            } of ${totalSubjects})...`
      );
    }

    const excludeList = [
      ...collected.map((q) => q.questionText),
      ...historyExclude,
    ].slice(0, 45);

    try {
      const res = await callCbtGenerateEndpoint({
        classLevel: 'SS3',
        subjects: [subject],
        questionCount: batchSize,
        sessionSeed: `${sessionSeed}-s${subjectIndex + 1}-b${batchIdx + 1}`,
        excludeStems: { [subject]: excludeList },
      });

      for (const rawQ of res.questions) {
        const norm = normalizeStem(rawQ.questionText);
        if (seenNormalized.has(norm)) continue;
        seenNormalized.add(norm);
        collected.push({
          ...rawQ,
          subject,
          classLevel: 'SS3',
          id: `${rawQ.id}-utme-${subjectIndex}-${collected.length}`,
        });
        if (collected.length >= count) break;
      }
    } catch {
      hadError = true;
      break;
    }
  }

  let hadFallback = hadError;
  if (collected.length < count) {
    hadFallback = true;
    const shortfall = count - collected.length;
    const fallbackPool = buildShuffledFallbackExam({
      classLevel: 'SS3',
      selectedSubjects: [subject],
      questionCount: shortfall,
      excludeNormalizedStems: seenNormalized,
    });

    for (let i = 0; i < fallbackPool.length && collected.length < count; i += 1) {
      const q = fallbackPool[i];
      seenNormalized.add(normalizeStem(q.questionText));
      collected.push({
        ...q,
        subject,
        classLevel: 'SS3',
        id: `${q.id}-utme-fb-${subjectIndex}-${collected.length}`,
      });
    }
  }

  return {
    questions: collected.slice(0, count),
    hadFallback,
  };
}

export async function generateUtmeMockExam(params: {
  subjects: CBTSubjectId[];
  presetId: UtmeMockPresetId;
  source: CBTPracticeSource;
  pastExamYear?: string;
  onProgress?: (message: string) => void;
}): Promise<UtmeMockGenerationResult> {
  const { subjects, presetId, source, pastExamYear = 'any', onProgress } = params;
  const preset = UTME_MOCK_PRESETS[presetId] || UTME_MOCK_PRESETS.quick_40;
  const orderedSubjects = subjects.slice(0, 4);
  const sessionSeed = createUniqueSessionSeed();
  const seenNormalized = new Set<string>();
  const allQuestions: CBTQuestion[] = [];
  const toppedUpSubjects: string[] = [];
  let alocFailureCount = 0;
  let firstAlocError: Error | null = null;

  for (let subIdx = 0; subIdx < orderedSubjects.length; subIdx += 1) {
    const subject = orderedSubjects[subIdx];
    const targetCount =
      subIdx === 0 ? preset.englishCount : preset.electiveCount;

    if (source === 'past_questions') {
      if (onProgress) {
        onProgress(
          `Loading Subject ${subIdx + 1} of ${orderedSubjects.length}: ${subject} (${targetCount} JAMB past questions)...`
        );
      }

      let subjectQuestions: CBTQuestion[] = [];
      try {
        const res = await fetchRealPastQuestions({
          subject,
          examType: 'utme',
          year: pastExamYear,
          questionCount: targetCount,
          classLevel: 'SS3',
        });

        for (const q of res.questions) {
          const norm = normalizeStem(q.questionText);
          if (seenNormalized.has(norm)) continue;
          seenNormalized.add(norm);
          subjectQuestions.push({
            ...q,
            subject,
            classLevel: 'SS3',
          });
          if (subjectQuestions.length >= targetCount) break;
        }
      } catch (err: unknown) {
        alocFailureCount += 1;
        if (!firstAlocError) {
          firstAlocError =
            err instanceof Error
              ? err
              : new Error(`Could not load past questions for ${subject}.`);
        }

        // If the very first subject fails due to a missing/invalid ALOC API token, surface immediately
        const msgLower = firstAlocError.message.toLowerCase();
        if (
          msgLower.includes('api key') ||
          msgLower.includes('not configured') ||
          msgLower.includes('rejected')
        ) {
          throw firstAlocError;
        }
      }

      // If ALOC returned fewer than targetCount for this subject (e.g., 45 out of 60 available), top up cleanly
      if (subjectQuestions.length < targetCount) {
        const shortfall = targetCount - subjectQuestions.length;
        if (onProgress) {
          onProgress(
            `Completing ${subject} (${subjectQuestions.length}/${targetCount} from archive — generating ${shortfall} extra UTME questions)...`
          );
        }
        const topUp = await generateAiBatchForUtmeSubject({
          subject,
          count: shortfall,
          sessionSeed: `${sessionSeed}-topup`,
          subjectIndex: subIdx,
          totalSubjects: orderedSubjects.length,
          seenNormalized,
        });
        subjectQuestions = [...subjectQuestions, ...topUp.questions];
        toppedUpSubjects.push(subject);
      }

      allQuestions.push(...subjectQuestions.slice(0, targetCount));
    } else {
      const generated = await generateAiBatchForUtmeSubject({
        subject,
        count: targetCount,
        sessionSeed,
        subjectIndex: subIdx,
        totalSubjects: orderedSubjects.length,
        seenNormalized,
        onProgress,
      });

      if (generated.hadFallback) {
        toppedUpSubjects.push(subject);
      }

      allQuestions.push(...generated.questions);
    }
  }

  if (source === 'past_questions' && alocFailureCount >= orderedSubjects.length && firstAlocError) {
    throw firstAlocError;
  }

  storageService.recordSeenQuestionStems(allQuestions);

  let notice: string | undefined;
  if (toppedUpSubjects.length > 0) {
    notice =
      source === 'past_questions'
        ? `Some archive counts were smaller than the ${preset.label} target (${toppedUpSubjects.join(
            ', '
          )}), so NaijaPass topped them up with fresh UTME-standard questions to deliver your full ${
            allQuestions.length
          }-question mock.`
        : `Live AI generation needed offline syllabus top-up for ${toppedUpSubjects.join(
            ', '
          )} to complete all ${allQuestions.length} questions.`;
  }

  return {
    questions: allQuestions,
    source,
    notice,
  };
}


