import {
  CBTOptionKey,
  CBTQuestion,
  CBTSubjectId,
  ClassLevelId,
  PastQuestionExamBoard,
} from '../types';
import { getQuestionsForConfiguration } from '../data/cbtQuestions';
import { storageService } from './storageService';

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

export function buildShuffledFallbackExam(params: {
  classLevel: ClassLevelId;
  selectedSubjects: CBTSubjectId[];
  questionCount: number;
  selectedTopics?: Record<CBTSubjectId, string[]>;
  excludeNormalizedStems?: Set<string>;
}): CBTQuestion[] {
  const {
    classLevel,
    selectedSubjects,
    questionCount,
    selectedTopics,
    excludeNormalizedStems,
  } = params;

  // Request a slightly larger sample so we can prefer unseen stems first
  const oversampled = getQuestionsForConfiguration(
    classLevel,
    selectedSubjects,
    Math.max(questionCount * 2, questionCount + 20),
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
    const unseen = fisherYatesShuffle(
      subjectPool.filter((q) => !recentSet.has(normalizeStem(q.questionText)))
    );
    const seen = fisherYatesShuffle(
      subjectPool.filter((q) => recentSet.has(normalizeStem(q.questionText)))
    );
    const ordered = [...unseen, ...seen];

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
        throw new Error(
          `CBT generator returned non-JSON response (HTTP ${response.status}).`
        );
      }
    }

    if (!response.ok) {
      const serverMsg =
        parsed && typeof parsed.error === 'string'
          ? parsed.error
          : `CBT generator failed with HTTP ${response.status}.`;
      throw new Error(serverMsg);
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
  onProgress?: (message: string) => void;
}): Promise<DynamicCbtGenerationResult> {
  const {
    classLevel,
    selectedSubjects,
    selectedTopics,
    questionCount,
    onProgress,
  } = params;

  const sessionSeed = createUniqueSessionSeed();
  const aiTargetTotal = Math.min(questionCount, MAX_TOTAL_AI_QUESTIONS);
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
    collectedQuestions.forEach((q) => {
      if (q.subject === sub) orderedAiQuestions.push(q);
    });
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
      throw new Error(
        `Past Questions server returned a non-JSON response (HTTP ${response.status}). Please refresh or switch to AI Infinite Practice.`
      );
    }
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
  question: string;
  options: Record<CBTOptionKey, string>;
  correctOption: CBTOptionKey;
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
      throw new Error(
        `Explanation server returned a non-JSON response (HTTP ${response.status}).`
      );
    }
  }

  if (!response.ok) {
    const errMsg =
      parsed && typeof parsed.error === 'string'
        ? parsed.error
        : `Gemini Teacher explanation failed (HTTP ${response.status}).`;
    throw new Error(errMsg);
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

