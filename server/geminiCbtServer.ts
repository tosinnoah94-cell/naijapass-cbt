import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import {
  NAPPS_CURRICULUM_SYLLABUS,
  VALID_CLASS_LEVELS,
} from '../src/data/curriculumData.js';
import type {
  CBTOptionKey,
  CBTQuestion,
  ClassLevelId,
  QuestionDifficulty,
} from '../src/types/index.js';
import { sanitizeLatexFields } from './latexSanitizer.js';
import {
  GEMINI_PRIMARY_MODEL,
  generateWithFallback,
} from './geminiFallback.js';

const GEMINI_MODEL = GEMINI_PRIMARY_MODEL;
const OPTION_KEYS: CBTOptionKey[] = ['A', 'B', 'C', 'D'];
const MAX_QUESTIONS_PER_GEMINI_CALL = 12;
const MAX_TOTAL_AI_QUESTIONS_PER_REQUEST = 48;
const MAX_CONCURRENT_CALLS = 3;

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Please check your API key in Settings > Secrets.'
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function parseJsonResponse<T>(rawText: string | undefined): T {
  if (!rawText || !rawText.trim()) {
    throw new Error('Gemini returned an empty response for CBT generation.');
  }
  const cleaned = stripMarkdownFences(rawText);
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const startObj = cleaned.indexOf('{');
    const endObj = cleaned.lastIndexOf('}');
    if (startObj !== -1 && endObj > startObj) {
      return JSON.parse(cleaned.slice(startObj, endObj + 1)) as T;
    }
    throw new Error('Gemini returned malformed JSON for CBT questions.');
  }
}

export interface DifficultyMix {
  easy: number;
  medium: number;
  hard: number;
}

export interface GenerateCbtRequest {
  classLevel: ClassLevelId;
  subjects: string[];
  selectedTopics?: Record<string, string[]>;
  questionCount: number;
  difficultyMix?: Partial<DifficultyMix>;
  sessionSeed?: string;
  excludeStems?: string[] | Record<string, string[]>;
}

interface RawGeminiQuestion {
  topic?: string;
  difficulty?: string;
  questionText?: string;
  options?: {
    A?: string;
    B?: string;
    C?: string;
    D?: string;
  };
  correctOption?: string;
  explanation?: string;
}

interface RawGeminiCbtBatchResponse {
  questions?: RawGeminiQuestion[];
}

const CBT_BATCH_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: {
            type: Type.STRING,
            description:
              'Exact syllabus topic name from the provided topic list that this question tests.',
          },
          difficulty: {
            type: Type.STRING,
            description: 'One of: easy, medium, hard.',
          },
          questionText: {
            type: Type.STRING,
            description:
              'Complete, self-contained multiple-choice exam question stem. Use LaTeX inside $...$ for math/science expressions. Never reference external figures or diagrams.',
          },
          options: {
            type: Type.OBJECT,
            properties: {
              A: { type: Type.STRING },
              B: { type: Type.STRING },
              C: { type: Type.STRING },
              D: { type: Type.STRING },
            },
            required: ['A', 'B', 'C', 'D'],
          },
          correctOption: {
            type: Type.STRING,
            description: 'Single uppercase letter: A, B, C, or D.',
          },
          explanation: {
            type: Type.STRING,
            description:
              'Clear, teacher-grade step-by-step explanation proving the correct answer value/concept and clarifying common traps. Refer to the answer value/concept rather than option letters. Use LaTeX inside $...$ for formulas.',
          },
        },
        required: [
          'topic',
          'difficulty',
          'questionText',
          'options',
          'correctOption',
          'explanation',
        ],
      },
    },
  },
  required: ['questions'],
};

function getDefaultDifficultyMix(classLevel: ClassLevelId): DifficultyMix {
  switch (classLevel) {
    case 'JSS1':
      return { easy: 45, medium: 40, hard: 15 };
    case 'JSS2':
      return { easy: 35, medium: 45, hard: 20 };
    case 'JSS3':
      return { easy: 25, medium: 45, hard: 30 };
    case 'SS1':
      return { easy: 30, medium: 45, hard: 25 };
    case 'SS2':
      return { easy: 20, medium: 50, hard: 30 };
    case 'SS3':
    default:
      return { easy: 15, medium: 45, hard: 40 };
  }
}

function normalizeDifficultyMix(
  classLevel: ClassLevelId,
  input?: Partial<DifficultyMix>
): DifficultyMix {
  const defaults = getDefaultDifficultyMix(classLevel);
  if (!input) return defaults;

  const easy =
    typeof input.easy === 'number' && Number.isFinite(input.easy) && input.easy >= 0
      ? input.easy
      : defaults.easy;
  const medium =
    typeof input.medium === 'number' &&
    Number.isFinite(input.medium) &&
    input.medium >= 0
      ? input.medium
      : defaults.medium;
  const hard =
    typeof input.hard === 'number' && Number.isFinite(input.hard) && input.hard >= 0
      ? input.hard
      : defaults.hard;

  const total = easy + medium + hard;
  if (total <= 0) return defaults;

  const normEasy = Math.round((easy / total) * 100);
  const normMedium = Math.round((medium / total) * 100);
  const normHard = Math.max(0, 100 - normEasy - normMedium);
  return { easy: normEasy, medium: normMedium, hard: normHard };
}

function normalizeStem(stem: string): string {
  return stem
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanOptionText(raw: string): string {
  return raw
    .trim()
    .replace(/^[A-Da-d][\.\)]\s+/, '')
    .trim();
}

function normalizeOptionKey(raw: string | undefined): CBTOptionKey | null {
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.trim().toUpperCase().match(/[ABCD]/);
  return match ? (match[0] as CBTOptionKey) : null;
}

function normalizeDifficulty(raw: string | undefined): QuestionDifficulty {
  const lower = (raw || 'medium').trim().toLowerCase();
  if (lower === 'easy' || lower === 'medium' || lower === 'hard') {
    return lower;
  }
  return 'medium';
}

function calculateEstimatedTimeSeconds(
  classLevel: ClassLevelId,
  subject: string,
  difficulty: QuestionDifficulty
): number {
  const isStemCalc =
    /Math|Physics|Chemistry|Further Mathematics|Accounting|Economics|Statistics|Electricity|Electronics/i.test(
      subject
    );
  const base = isStemCalc ? 55 : 40;
  const classBonus = classLevel.startsWith('SS') ? 10 : 0;
  const diffBonus =
    difficulty === 'hard' ? 20 : difficulty === 'medium' ? 10 : 0;
  return base + classBonus + diffBonus;
}

function matchSyllabusTopic(
  rawTopic: string | undefined,
  allowedTopics: string[]
): string {
  if (allowedTopics.length === 0) {
    return (rawTopic || 'Core Syllabus').trim();
  }
  const candidate = (rawTopic || '').trim();
  if (!candidate) return allowedTopics[0];

  const exact = allowedTopics.find(
    (t) => t.toLowerCase() === candidate.toLowerCase()
  );
  if (exact) return exact;

  const partial = allowedTopics.find(
    (t) =>
      t.toLowerCase().includes(candidate.toLowerCase()) ||
      candidate.toLowerCase().includes(t.toLowerCase())
  );
  if (partial) return partial;

  const candidateWords = new Set(
    candidate
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3)
  );
  let bestTopic = allowedTopics[0];
  let bestOverlap = 0;

  for (const topic of allowedTopics) {
    const words = topic
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3);
    let overlap = 0;
    for (const w of words) {
      if (candidateWords.has(w)) overlap += 1;
    }
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestTopic = topic;
    }
  }

  return bestTopic;
}

function cryptoShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function shuffleOptionsAndRemap(
  rawOptions: Record<CBTOptionKey, string>,
  originalCorrect: CBTOptionKey
): {
  options: Record<CBTOptionKey, string>;
  correctOption: CBTOptionKey;
} | null {
  const entries = OPTION_KEYS.map((key) => ({
    text: cleanOptionText(rawOptions[key] || ''),
    isCorrect: key === originalCorrect,
  }));

  // Ensure all 4 options exist and are distinct
  if (entries.some((e) => !e.text)) return null;
  const uniqueLower = new Set(entries.map((e) => e.text.toLowerCase()));
  if (uniqueLower.size < 4) return null;

  const shuffled = cryptoShuffle(entries);
  const options: Record<CBTOptionKey, string> = {
    A: shuffled[0].text,
    B: shuffled[1].text,
    C: shuffled[2].text,
    D: shuffled[3].text,
  };

  const correctIndex = shuffled.findIndex((e) => e.isCorrect);
  if (correctIndex < 0) return null;

  return {
    options,
    correctOption: OPTION_KEYS[correctIndex],
  };
}

function resolveExcludeStemsForSubject(
  excludeStems: GenerateCbtRequest['excludeStems'],
  subject: string
): string[] {
  if (!excludeStems) return [];
  let list: string[] = [];
  if (Array.isArray(excludeStems)) {
    list = excludeStems;
  } else if (typeof excludeStems === 'object') {
    const subList = excludeStems[subject];
    if (Array.isArray(subList)) {
      list = subList;
    } else {
      list = Object.values(excludeStems).flat();
    }
  }
  return list
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 8)
    .map((s) => s.trim().slice(0, 140))
    .slice(0, 45);
}

interface BatchJob {
  subject: string;
  count: number;
  topics: string[];
  batchIndex: number;
  totalSubjectBatches: number;
}

async function generateSingleSubjectBatch(params: {
  classLevel: ClassLevelId;
  subject: string;
  topics: string[];
  count: number;
  difficultyMix: DifficultyMix;
  sessionSeed: string;
  batchIndex: number;
  totalSubjectBatches: number;
  excludeStems: string[];
}): Promise<CBTQuestion[]> {
  const {
    classLevel,
    subject,
    topics,
    count,
    difficultyMix,
    sessionSeed,
    batchIndex,
    totalSubjectBatches,
    excludeStems,
  } = params;

  const isJss = classLevel.startsWith('JSS');
  const examStandard = isJss
    ? `Nigerian NAPPS / NERDC Junior Secondary (${classLevel}) & BECE / Junior WAEC examination standard`
    : `Nigerian NERDC / NAPPS Senior Secondary (${classLevel}) & WAEC WASSCE / NECO / JAMB UTME examination standard`;

  const easyCount = Math.max(0, Math.round((count * difficultyMix.easy) / 100));
  const hardCount = Math.max(0, Math.round((count * difficultyMix.hard) / 100));
  const mediumCount = Math.max(0, count - easyCount - hardCount);

  const systemInstruction = `You are a Chief Examination Setter for Nigeria's ${examStandard}.
Your job is to craft completely fresh, authentic, exam-grade multiple-choice CBT questions (options A–D) with rigorous pedagogical explanations.

STRICT QUALITY RULES:
1. NEVER write trivial, kindergarten, or repetitive pattern questions (e.g., never write "1+1", "2+2", or repeat the same question template back-to-back with different numbers).
2. NEVER write meta-questions about the syllabus itself (e.g., never ask "Which of these is a topic in SS2 Physics?"). Every question must test genuine subject knowledge and problem-solving.
3. Mix cognitive styles across the question set:
   - Conceptual understanding & first-principles reasoning
   - Real-world Nigerian everyday/industrial scenarios (e.g. Naira ₦ transactions, Lagos/Abuja/Kano/Port Harcourt contexts, local agriculture, power grids, Nigerian civic/history context where natural)
   - Multi-step numerical, algebraic, or scientific calculations
   - Self-contained diagram-free word problems (NEVER say "in the diagram above", "as shown in Figure 1", or "from the graph below" unless all values/coordinates are written out in text)
   - Classic WAEC / NECO / JAMB / BECE distractor traps (sign errors, unit conversion slips, partial calculation traps, close-concept misconceptions)
4. Every question must have 4 distinct, plausible options (A, B, C, D) with EXACTLY ONE unambiguously correct answer. Double-check all arithmetic, chemical equations, grammar, and factual accuracy before outputting.
5. Format all math, physics, chemistry, and economics formulas using clean LaTeX wrapped inside $...$ for inline math and $$...$$ for display equations. CRITICAL JSON ESCAPING RULE: Inside JSON strings, ALWAYS double-escape EVERY LaTeX backslash (e.g., $\\\\frac{360}{2 \\\\times 96500}$, $\\\\text{Pb(CH}_3\\\\text{COO)}_2 + \\\\text{H}_2\\\\text{S} \\\\rightarrow \\\\text{PbS}\\\\downarrow + 2\\\\text{CH}_3\\\\text{COOH}$, $v^2 = u^2 + 2as$). NEVER emit single-backslash \\t, \\f, \\r, or \\b sequences that corrupt LaTeX commands in JSON.
6. Explanations must be clear, teacher-grade, and step-by-step. IMPORTANT: Explain why the correct value/concept is right (and why the main trap fails) WITHOUT referring to option letters like "Option B is correct", because options are shuffled after generation.
7. NEVER repeat, reuse, or closely paraphrase any stem from the Excluded Recent Stems list. Make this paper completely distinct using the provided session entropy seed.`;

  const topicListText = topics.map((t, i) => `${i + 1}. ${t}`).join('\n');
  const excludeBlock =
    excludeStems.length > 0
      ? `\nEXCLUDED RECENT STEMS (DO NOT REPEAT OR CLOSELY PARAPHRASE ANY OF THESE):\n${excludeStems
          .map((s, i) => `- ${i + 1}. ${s}`)
          .join('\n')}\n`
      : '';

  const userPrompt = `Generate exactly ${count} brand-new, unique multiple-choice CBT questions.

EXAM PARAMETERS:
- Class Level: ${classLevel} (${examStandard})
- Subject: ${subject}
- Batch: ${batchIndex + 1} of ${totalSubjectBatches}
- Session Entropy Seed: ${sessionSeed}-b${batchIndex + 1}-${crypto.randomBytes(3).toString('hex')}
- Target Difficulty Mix: ~${easyCount} easy, ~${mediumCount} medium, ~${hardCount} hard

SYLLABUS TOPICS TO COVER (distribute questions cleanly across these exact topics and use the exact topic string in each question's "topic" field):
${topicListText}
${excludeBlock}
Return valid JSON matching the schema with exactly ${count} high-quality questions.`;

  const ai = getGeminiClient();
  const response = await generateWithFallback(ai, {
    model: 'gemini-2.5-flash',
    disableThinking: true,
    contents: userPrompt,
    config: {
      systemInstruction,
      temperature: 0.75,
      responseMimeType: 'application/json',
      responseSchema: CBT_BATCH_SCHEMA,
    },
  });

  const parsed = parseJsonResponse<RawGeminiCbtBatchResponse>(response.text);
  const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];

  const timestamp = Date.now();
  const batchRand = crypto.randomBytes(3).toString('hex');
  const validated: CBTQuestion[] = [];
  const excludedNormalized = new Set(excludeStems.map(normalizeStem));
  const batchSeenNormalized = new Set<string>();

  for (let i = 0; i < rawQuestions.length; i += 1) {
    const raw = rawQuestions[i];
    const questionText = (raw.questionText || '').trim();
    const explanation = (raw.explanation || '').trim();
    const parsedCorrect = normalizeOptionKey(raw.correctOption);

    if (!questionText || questionText.length < 12 || !parsedCorrect || !raw.options) {
      continue;
    }

    const normStem = normalizeStem(questionText);
    if (excludedNormalized.has(normStem) || batchSeenNormalized.has(normStem)) {
      continue;
    }

    const shuffled = shuffleOptionsAndRemap(
      {
        A: String(raw.options.A ?? ''),
        B: String(raw.options.B ?? ''),
        C: String(raw.options.C ?? ''),
        D: String(raw.options.D ?? ''),
      },
      parsedCorrect
    );

    if (!shuffled) continue;

    batchSeenNormalized.add(normStem);
    const difficulty = normalizeDifficulty(raw.difficulty);
    const matchedTopic = matchSyllabusTopic(raw.topic, topics);

    validated.push(
      sanitizeLatexFields({
        id: `cbt-ai-${timestamp}-${batchRand}-${batchIndex}-${i}`,
        classLevel,
        subject,
        topic: matchedTopic,
        difficulty,
        estimatedTime: calculateEstimatedTimeSeconds(classLevel, subject, difficulty),
        questionText,
        options: shuffled.options,
        correctOption: shuffled.correctOption,
        correctAnswer: shuffled.correctOption,
        explanation:
          explanation ||
          `Review the core ${classLevel} ${subject} concept under ${matchedTopic} to verify this solution.`,
      })
    );
  }

  return validated;
}

async function runWithConcurrency<TInput, TResult>(
  items: TInput[],
  concurrency: number,
  worker: (item: TInput) => Promise<TResult>
): Promise<TResult[]> {
  const results = new Array<TResult>(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current]);
    }
  }

  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
}

export async function generateDynamicCbtExam(
  request: GenerateCbtRequest
): Promise<{
  questions: CBTQuestion[];
  model: string;
  sessionSeed: string;
  generatedCount: number;
  requestedCount: number;
}> {
  const classLevel = VALID_CLASS_LEVELS.includes(request.classLevel)
    ? request.classLevel
    : 'SS1';

  const classCatalog = NAPPS_CURRICULUM_SYLLABUS[classLevel] || {};
  const subjects = Array.from(
    new Set(
      (request.subjects || [])
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim())
    )
  ).slice(0, 20);

  if (subjects.length === 0) {
    throw new Error('At least one subject is required to generate a CBT exam.');
  }

  const requestedCount = Math.max(
    1,
    Math.min(
      MAX_TOTAL_AI_QUESTIONS_PER_REQUEST,
      Math.floor(Number(request.questionCount) || 10)
    )
  );

  const difficultyMix = normalizeDifficultyMix(classLevel, request.difficultyMix);
  const sessionSeed =
    typeof request.sessionSeed === 'string' && request.sessionSeed.trim()
      ? request.sessionSeed.trim().slice(0, 80)
      : `seed-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

  // Allocate question count across selected subjects in order
  const basePerSubject = Math.floor(requestedCount / subjects.length);
  let remainder = requestedCount % subjects.length;

  const jobs: BatchJob[] = [];
  for (const subject of subjects) {
    const subjectAllocation = basePerSubject + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
    if (subjectAllocation <= 0) continue;

    const catalogTopics = classCatalog[subject]?.topics || [];
    const requestedTopics = request.selectedTopics?.[subject];
    const resolvedTopics =
      Array.isArray(requestedTopics) && requestedTopics.length > 0
        ? requestedTopics.filter(
            (t): t is string => typeof t === 'string' && t.trim().length > 0
          )
        : catalogTopics.length > 0
        ? catalogTopics
        : [`${subject} Core Syllabus`];

    const shuffledTopics = cryptoShuffle(resolvedTopics);
    const totalBatches = Math.ceil(
      subjectAllocation / MAX_QUESTIONS_PER_GEMINI_CALL
    );

    let remainingForSubject = subjectAllocation;
    for (let b = 0; b < totalBatches; b += 1) {
      const batchCount = Math.min(
        MAX_QUESTIONS_PER_GEMINI_CALL,
        remainingForSubject
      );
      remainingForSubject -= batchCount;

      // Distribute different syllabus topics across parallel batches for variety
      let batchTopics: string[];
      if (totalBatches === 1 || shuffledTopics.length <= 4) {
        batchTopics = shuffledTopics;
      } else {
        const sliceSize = Math.max(
          2,
          Math.ceil(shuffledTopics.length / totalBatches)
        );
        const start = (b * sliceSize) % shuffledTopics.length;
        batchTopics = [];
        for (let k = 0; k < Math.min(sliceSize + 1, shuffledTopics.length); k += 1) {
          batchTopics.push(shuffledTopics[(start + k) % shuffledTopics.length]);
        }
      }

      jobs.push({
        subject,
        count: batchCount,
        topics: batchTopics,
        batchIndex: b,
        totalSubjectBatches: totalBatches,
      });
    }
  }

  const batchResults = await runWithConcurrency(
    jobs,
    MAX_CONCURRENT_CALLS,
    (job) =>
      generateSingleSubjectBatch({
        classLevel,
        subject: job.subject,
        topics: job.topics,
        count: job.count,
        difficultyMix,
        sessionSeed,
        batchIndex: job.batchIndex,
        totalSubjectBatches: job.totalSubjectBatches,
        excludeStems: resolveExcludeStemsForSubject(
          request.excludeStems,
          job.subject
        ),
      })
  );

  // Merge sequentially by subject order while deduplicating across batches
  const globalSeen = new Set<string>();
  const finalQuestions: CBTQuestion[] = [];

  for (const batch of batchResults) {
    for (const q of batch) {
      const key = `${q.subject}::${normalizeStem(q.questionText)}`;
      if (globalSeen.has(key)) continue;
      globalSeen.add(key);
      finalQuestions.push(q);
    }
  }

  if (finalQuestions.length === 0) {
    throw new Error(
      'Gemini could not produce valid CBT questions for this selection. Please retry.'
    );
  }

  return {
    questions: finalQuestions.slice(0, requestedCount),
    model: GEMINI_MODEL,
    sessionSeed,
    generatedCount: Math.min(finalQuestions.length, requestedCount),
    requestedCount,
  };
}

export interface ExplainPastQuestionRequest {
  subject: string;
  topic?: string;
  question: string;
  options?: Partial<Record<CBTOptionKey, string>>;
  correctOption?: CBTOptionKey | null;
  correctAnswerText?: string;
  studentSelectedOption?: CBTOptionKey | null;
  sourceBadge?: string;
}

export interface ExplainPastQuestionResult {
  explanation: string;
  keyTakeaway: string;
  commonTrap: string;
  model: string;
}

const EXPLAIN_QUESTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    explanation: {
      type: Type.STRING,
      description:
        'A deep, comprehensive, classroom-quality Nigerian JAMB/WAEC/NECO explanation in clean Markdown (NEVER a brief 4-5 line summary). MUST contain ALL 5 clearly headed Markdown sections separated by blank lines: (1) "### 1. Core Concept & Intuition" (plain-English breakdown + relatable everyday Nigerian example), (2) "### 2. Step-by-Step Worked Solution" (all given values, exact formula/rule, every substitution, unit conversion, and intermediate line shown explicitly without skipping steps), (3) "### 3. Option-by-Option Breakdown (A, B, C, D)" (bullet list explicitly analyzing Option A, Option B, Option C, and Option D — why the correct option is right AND specifically why each of the other 3 distractors is wrong and the exact student mistake behind each trap), (4) "### 4. Key Takeaway & Memory Aid" (crisp formula box, golden rule, or mnemonic for exam recall), and (5) "### 5. JAMB / WAEC Chief Examiner Tip" (how examiners twist this topic in past papers and how to spot the right answer fast). Wrap inline math in $...$ and display equations in $$...$$, and ALWAYS double-escape ALL LaTeX backslashes in JSON (\\\\frac, \\\\times, \\\\text, \\\\rightarrow, \\\\downarrow).',
    },
    commonTrap: {
      type: Type.STRING,
      description:
        'Concise 2-3 sentence highlight of the #1 distractor trap or misconception candidates fall for on this question (directly addressing the student chosen wrong option if incorrect). Use $...$ with double-escaped backslashes for any math/chemical formulas.',
    },
    keyTakeaway: {
      type: Type.STRING,
      description:
        'Crisp 1-2 sentence golden rule or CBT speed shortcut to lock in memory before exam day. Use $...$ with double-escaped backslashes for any math/chemical formulas.',
    },
  },
  required: ['explanation', 'commonTrap', 'keyTakeaway'],
};

export async function explainPastQuestionWithGemini(
  request: ExplainPastQuestionRequest
): Promise<ExplainPastQuestionResult> {
  const subject = (request.subject || 'General Subject').trim().slice(0, 80);
  const topic = (request.topic || '').trim().slice(0, 140);
  const question = (request.question || '').trim().slice(0, 3500);
  const correctOption = request.correctOption
    ? normalizeOptionKey(request.correctOption)
    : null;
  const studentSelectedOption = request.studentSelectedOption
    ? normalizeOptionKey(request.studentSelectedOption)
    : null;
  const sourceBadge = (request.sourceBadge || 'Official Past Question')
    .trim()
    .slice(0, 60);

  if (!question) {
    throw new Error('Question text is required to generate an explanation.');
  }

  const hasOptions = Boolean(
    request.options &&
      OPTION_KEYS.some((k) => Boolean((request.options?.[k] || '').trim()))
  );

  const optionsText = hasOptions
    ? OPTION_KEYS.map(
        (k) => `${k}. ${(request.options?.[k] || '').trim().slice(0, 500)}`
      ).join('\n')
    : 'Options not provided — derive and clearly state the exact correct answer, and discuss 3 classic wrong answers/distractors students commonly choose.';

  const resolvedCorrectText =
    (correctOption && request.options?.[correctOption]) ||
    request.correctAnswerText ||
    '';

  const correctSummary = correctOption
    ? `${correctOption}${resolvedCorrectText ? ` ("${resolvedCorrectText.slice(0, 300)}")` : ''}`
    : resolvedCorrectText
    ? `"${resolvedCorrectText.slice(0, 300)}"`
    : 'Derive the exact official answer from first principles';

  const studentContext = studentSelectedOption
    ? correctOption && studentSelectedOption === correctOption
      ? `The student answered ${studentSelectedOption} (CORRECT). Reinforce why their reasoning works deeply, then unpack every distractor so they can handle harder twists on this topic.`
      : `The student selected ${studentSelectedOption}${
          request.options?.[studentSelectedOption]
            ? ` ("${request.options[studentSelectedOption]!.slice(0, 200)}")`
            : ''
        }, which is INCORRECT. Directly, warmly, and thoroughly explain why ${studentSelectedOption} is a classic exam trap and how to avoid it next time.`
    : 'The student missed or left this question unanswered. Teach them gently and thoroughly from first principles so they completely master the topic.';

  const systemInstruction = `You are an expert senior Nigerian JAMB/WAEC/NECO tutor. NEVER give a brief 4–5 line summary. Teach the concept deeply and clearly as if preparing a student to score 320+ in UTME and A1 in WAEC.

MANDATORY 5-PART STRUCTURE INSIDE THE \`explanation\` FIELD (use these exact Markdown headings separated by blank lines):

### 1. Core Concept & Intuition
- Explain the underlying principle, law, definition, or grammatical/conceptual rule in clear, plain English as if teaching a bright SS3 student one-on-one.
- Anchor it with a vivid, relatable everyday Nigerian example (e.g., Lagos traffic/motion, market Naira change, NEPA/generator voltage, cooking heat, football, farming, bank transactions) so the student truly feels how the concept works.

### 2. Step-by-Step Worked Solution
- List all given values, conditions, or clues extracted from the question stem.
- State the exact formula, theorem, chemical equation, or grammatical/analytical rule.
- Show EVERY substitution, unit conversion, algebraic rearrangement, and intermediate calculation line by line — NEVER skip steps or jump straight to the answer.
- Conclude with the clearly verified final result.

### 3. Option-by-Option Breakdown (A, B, C, D)
- Go through ALL FOUR options individually using a clean bullet list:
  - **Option A:** ...
  - **Option B:** ...
  - **Option C:** ...
  - **Option D:** ...
- Clearly state why the correct option is unambiguously right AND specifically explain why EACH of the other 3 distractors is wrong, exposing the exact student misconception, sign error, unit slip, or close-concept trap behind each wrong option.

### 4. Key Takeaway & Memory Aid
- Give a crisp, high-retention rule, formula recap box, or catchy mnemonic the student can recall in 3 seconds under exam pressure.

### 5. JAMB / WAEC Chief Examiner Tip
- Explain how JAMB UTME, WAEC WASSCE, or NECO examiners frequently twist this exact topic in other past papers, and give a practical speed-check or elimination trick to spot the right answer fast.

ALSO POPULATE:
- \`commonTrap\`: A sharp 2–3 sentence callout summarizing the #1 distractor trap (especially addressing the student's chosen wrong option if they missed it).
- \`keyTakeaway\`: A crisp 1–2 sentence exam-hall golden rule to remember instantly.

CRITICAL JSON & LaTeX RULE: Because your output is JSON, ALWAYS double-escape EVERY LaTeX backslash inside JSON strings (for example: \\\\frac{360}{2 \\\\times 96500}, \\\\text{Pb(CH}_3\\\\text{COO)}_2 + \\\\text{H}_2\\\\text{S} \\\\rightarrow \\\\text{PbS}\\\\downarrow + 2\\\\text{CH}_3\\\\text{COOH}, \\\\times, \\\\theta, \\\\beta). Wrap inline math cleanly in $...$ and standalone display equations in $$...$$.`;

  const userPrompt = `QUESTION REVIEW (${sourceBadge}) — Subject: ${subject}${
    topic ? ` | Topic: ${topic}` : ''
  }

QUESTION:
${question}

OPTIONS:
${optionsText}

OFFICIAL CORRECT ANSWER: ${correctSummary}
STUDENT STATUS: ${studentContext}

Write a rich, thorough, classroom-quality 5-part Nigerian JAMB/WAEC/NECO tutor explanation in JSON. Do not rush or summarize into 5 lines — teach every detail cleanly.`;

  const ai = getGeminiClient();
  const response = await generateWithFallback(ai, {
    model: GEMINI_MODEL,
    contents: userPrompt,
    config: {
      systemInstruction,
      temperature: 0.45,
      maxOutputTokens: 3072,
      responseMimeType: 'application/json',
      responseSchema: EXPLAIN_QUESTION_SCHEMA,
    },
  });

  const parsed = parseJsonResponse<{
    explanation?: string;
    commonTrap?: string;
    keyTakeaway?: string;
  }>(response.text);

  const sanitized = sanitizeLatexFields({
    explanation: (parsed.explanation || '').trim(),
    commonTrap:
      (parsed.commonTrap || '').trim() ||
      'Watch out for sign errors, unit-conversion slips, partial steps, or look-alike distractors.',
    keyTakeaway:
      (parsed.keyTakeaway || '').trim() ||
      `Always verify your final step against the core ${subject} principle tested.`,
  });

  if (!sanitized.explanation) {
    throw new Error('Gemini returned an empty explanation. Please try again.');
  }

  return {
    ...sanitized,
    model: response.usedModel || GEMINI_MODEL,
  };
}

