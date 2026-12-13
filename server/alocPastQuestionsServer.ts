import crypto from 'node:crypto';
import type {
  CBTOptionKey,
  CBTQuestion,
  ClassLevelId,
  PastQuestionExamBoard,
} from '../src/types/index.ts';

const ALOC_V1_ENDPOINT = 'https://dev.aloc.com.ng/api/v1/questions';
const ALOC_PAGE_LIMIT = 15;
const MAX_PAGES_PER_FETCH = 4; // Cap at 4 pages (60 questions max) for Full UTME Use of English while protecting free credits
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_CACHE_ENTRIES = 160;
const OPTION_KEYS: CBTOptionKey[] = ['A', 'B', 'C', 'D'];

export type AlocV1ExamType = 'jamb' | 'waec' | 'neco' | 'post_utme';

export const ALLOWED_EXAM_BOARDS: readonly PastQuestionExamBoard[] = [
  'utme',
  'wassce',
  'neco',
  'post-utme',
];

const INPUT_BOARD_TO_CANONICAL: Record<string, PastQuestionExamBoard> = {
  utme: 'utme',
  jamb: 'utme',
  wassce: 'wassce',
  waec: 'wassce',
  neco: 'neco',
  'post-utme': 'post-utme',
  post_utme: 'post-utme',
  postutme: 'post-utme',
};

const CANONICAL_TO_ALOC_V1_EXAM_TYPE: Record<
  PastQuestionExamBoard,
  AlocV1ExamType
> = {
  utme: 'jamb',
  wassce: 'waec',
  neco: 'neco',
  'post-utme': 'post_utme',
};

const EXAM_BOARD_LABELS: Record<PastQuestionExamBoard, string> = {
  utme: 'JAMB',
  wassce: 'WAEC',
  neco: 'NECO',
  'post-utme': 'POST-UTME',
};

// Explicit allowlist mapping NaijaPass subject names (and slugs) -> ALOC lowercase slugs
const SUBJECT_TO_ALOC_SLUG: Record<string, string> = {
  'use of english': 'english',
  'english studies': 'english',
  'english language': 'english',
  english: 'english',
  mathematics: 'mathematics',
  'general mathematics': 'mathematics',
  physics: 'physics',
  chemistry: 'chemistry',
  biology: 'biology',
  commerce: 'commerce',
  'financial accounting': 'accounting',
  accounting: 'accounting',
  economics: 'economics',
  government: 'government',
  geography: 'geography',
  'literature-in-english': 'englishlit',
  'literature in english': 'englishlit',
  englishlit: 'englishlit',
  'christian religious studies': 'crk',
  'christian religious studies (crs)': 'crk',
  'christian religious knowledge': 'crk',
  crs: 'crk',
  crk: 'crk',
  'islamic religious studies': 'irk',
  'islamic religious studies (irs)': 'irk',
  'islamic religious knowledge': 'irk',
  irs: 'irk',
  irk: 'irk',
  'civic education': 'civiledu',
  civiledu: 'civiledu',
  'current affairs': 'currentaffairs',
  currentaffairs: 'currentaffairs',
  history: 'history',
  insurance: 'insurance',
};

export interface AlocPastQuestionsRequest {
  subject: string;
  examType: PastQuestionExamBoard | AlocV1ExamType | string;
  year?: string;
  questionCount?: number;
  excludeIds?: string[];
  classLevel?: ClassLevelId;
}

type RawAlocRecord = Record<string, unknown>;

interface CanonicalAlocQuestion {
  id: string;
  subject: string;
  topic: string;
  questionText: string;
  options: Record<CBTOptionKey, string>;
  correctOption: CBTOptionKey;
  explanation: string;
  imageUrl?: string;
  sourceBadge: string;
  examType: PastQuestionExamBoard;
  examYear?: string;
}

interface CacheEntry {
  fetchedAt: number;
  items: CanonicalAlocQuestion[];
  nextCursor: string | null;
  hasMore: boolean;
  pagesFetched: number;
}

const alocBatchCache = new Map<string, CacheEntry>();

export class AlocApiError extends Error {
  status: number;
  unsupportedSubject?: boolean;
  missingToken?: boolean;

  constructor(
    message: string,
    status = 500,
    opts?: { unsupportedSubject?: boolean; missingToken?: boolean }
  ) {
    super(message);
    this.name = 'AlocApiError';
    this.status = status;
    this.unsupportedSubject = opts?.unsupportedSubject;
    this.missingToken = opts?.missingToken;
  }
}

export function resolvePastQuestionBoard(
  rawBoard: unknown
): PastQuestionExamBoard | null {
  if (typeof rawBoard !== 'string') return null;
  const key = rawBoard.trim().toLowerCase();
  return INPUT_BOARD_TO_CANONICAL[key] || null;
}

export function resolveAlocSubjectSlug(subject: string): string | null {
  const normalized = subject.trim().toLowerCase().replace(/\s+/g, ' ');
  return SUBJECT_TO_ALOC_SLUG[normalized] || null;
}

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return undefined;
}

function decodeHtmlAndStripTags(input: unknown): string {
  let raw = '';
  if (typeof input === 'string') {
    raw = input;
  } else if (typeof input === 'number' && Number.isFinite(input)) {
    raw = String(input);
  } else if (input && typeof input === 'object') {
    const obj = input as Record<string, unknown>;
    const nested = obj.text ?? obj.content ?? obj.body ?? obj.value ?? obj.label;
    if (typeof nested === 'string') {
      raw = nested;
    }
  }

  if (!raw) return '';

  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&#8358;/gi, '₦')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function sanitizeImageUrl(raw: unknown): string | undefined {
  const trimmed = asNonEmptyString(raw);
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function extractOptionKeyLetter(raw: unknown): CBTOptionKey | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < 4) {
    return OPTION_KEYS[raw];
  }
  if (typeof raw !== 'string') return null;

  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) return null;

  // Match exact letter or patterns like "OPTION A", "option_a", "(A)", "A."
  const strictMatch = trimmed.match(/^(?:OPTION[\s_-]*)?\(?([ABCD])\)?\.?$/);
  if (strictMatch) {
    return strictMatch[1] as CBTOptionKey;
  }

  // Handle numeric string "0"-"3"
  if (/^[0-3]$/.test(trimmed)) {
    return OPTION_KEYS[Number(trimmed)];
  }

  return null;
}

function extractNormalizedOptions(raw: RawAlocRecord): {
  options: Record<CBTOptionKey, string>;
  flaggedCorrectKey: CBTOptionKey | null;
} | null {
  const rawOptions = raw.options ?? raw.option;
  const collected: Partial<Record<CBTOptionKey, string>> = {};
  let flaggedCorrectKey: CBTOptionKey | null = null;

  if (Array.isArray(rawOptions)) {
    rawOptions.forEach((entry, index) => {
      if (typeof entry === 'string' || typeof entry === 'number') {
        if (index < 4) {
          const text = decodeHtmlAndStripTags(entry);
          if (text) collected[OPTION_KEYS[index]] = text;
        }
        return;
      }

      if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        const explicitKey =
          extractOptionKeyLetter(obj.key) ||
          extractOptionKeyLetter(obj.label) ||
          extractOptionKeyLetter(obj.letter) ||
          extractOptionKeyLetter(obj.option_key) ||
          extractOptionKeyLetter(obj.optionKey) ||
          extractOptionKeyLetter(obj.code) ||
          extractOptionKeyLetter(obj.id);

        const targetKey =
          explicitKey || (index < 4 ? OPTION_KEYS[index] : null);
        if (!targetKey) return;

        const text = decodeHtmlAndStripTags(
          obj.text ?? obj.value ?? obj.option ?? obj.content ?? obj.body ?? obj.label_text
        );
        if (text) {
          collected[targetKey] = text;
        }

        if (
          obj.isCorrect === true ||
          obj.is_correct === true ||
          obj.correct === true
        ) {
          flaggedCorrectKey = targetKey;
        }
      }
    });
  } else if (rawOptions && typeof rawOptions === 'object') {
    const obj = rawOptions as Record<string, unknown>;
    const keyCandidates: Record<CBTOptionKey, string[]> = {
      A: ['a', 'A', 'option_a', 'optionA', '0'],
      B: ['b', 'B', 'option_b', 'optionB', '1'],
      C: ['c', 'C', 'option_c', 'optionC', '2'],
      D: ['d', 'D', 'option_d', 'optionD', '3'],
    };

    for (const letter of OPTION_KEYS) {
      for (const candidate of keyCandidates[letter]) {
        if (candidate in obj && obj[candidate] !== undefined && obj[candidate] !== null) {
          const text = decodeHtmlAndStripTags(obj[candidate]);
          if (text) {
            collected[letter] = text;
            break;
          }
        }
      }
    }
  } else {
    // Some schemas flatten option_a..option_d directly onto the question object
    const flatCandidates: Record<CBTOptionKey, unknown[]> = {
      A: [raw.option_a, raw.optionA],
      B: [raw.option_b, raw.optionB],
      C: [raw.option_c, raw.optionC],
      D: [raw.option_d, raw.optionD],
    };
    for (const letter of OPTION_KEYS) {
      for (const val of flatCandidates[letter]) {
        const text = decodeHtmlAndStripTags(val);
        if (text) {
          collected[letter] = text;
          break;
        }
      }
    }
  }

  if (!collected.A || !collected.B || !collected.C || !collected.D) {
    return null;
  }

  return {
    options: {
      A: collected.A,
      B: collected.B,
      C: collected.C,
      D: collected.D,
    },
    flaggedCorrectKey,
  };
}

function resolveCorrectOption(
  raw: RawAlocRecord,
  options: Record<CBTOptionKey, string>,
  flaggedCorrectKey: CBTOptionKey | null
): CBTOptionKey | null {
  const candidates = [
    raw.correct_answer,
    raw.correctAnswer,
    raw.answer,
    raw.correct_option,
    raw.correctOption,
  ];

  for (const candidate of candidates) {
    const directLetter = extractOptionKeyLetter(candidate);
    if (directLetter) return directLetter;

    const cleanVal = decodeHtmlAndStripTags(candidate).toLowerCase();
    if (cleanVal) {
      for (const key of OPTION_KEYS) {
        if (options[key].trim().toLowerCase() === cleanVal) {
          return key;
        }
      }
    }
  }

  return flaggedCorrectKey;
}

function formatSourceBadge(
  rawExamType: unknown,
  rawYear: unknown,
  fallbackBoard: PastQuestionExamBoard,
  fallbackYear?: string
): { badge: string; resolvedYear?: string } {
  const parsedBoard = resolvePastQuestionBoard(rawExamType);
  const rawTypeStr = asNonEmptyString(rawExamType);
  const boardLabel = parsedBoard
    ? EXAM_BOARD_LABELS[parsedBoard]
    : rawTypeStr
    ? rawTypeStr.toUpperCase().replace(/_/g, '-')
    : EXAM_BOARD_LABELS[fallbackBoard] || 'PAST PAPER';

  const yearStr = String(rawYear ?? fallbackYear ?? '').trim();
  const validYear = /^\d{4}$/.test(yearStr) ? yearStr : undefined;

  return {
    badge: validYear ? `${boardLabel} ${validYear}` : boardLabel,
    resolvedYear: validYear,
  };
}

function normalizeAlocRecord(
  raw: RawAlocRecord,
  subjectDisplay: string,
  requestedBoard: PastQuestionExamBoard,
  requestedYear?: string
): CanonicalAlocQuestion | null {
  if (!raw || typeof raw !== 'object') return null;

  const cleanPassage = decodeHtmlAndStripTags(
    raw.passage ?? raw.section ?? raw.instruction ?? raw.context
  );
  const cleanQuestion = decodeHtmlAndStripTags(
    raw.text ?? raw.question ?? raw.stem ?? raw.body ?? raw.content
  );

  if (!cleanQuestion || cleanQuestion.length < 4) return null;

  const questionText =
    cleanPassage && cleanPassage !== cleanQuestion
      ? `${cleanPassage}\n\n${cleanQuestion}`
      : cleanQuestion;

  const parsedOptions = extractNormalizedOptions(raw);
  if (!parsedOptions) return null;

  const correctOption = resolveCorrectOption(
    raw,
    parsedOptions.options,
    parsedOptions.flaggedCorrectKey
  );
  if (!correctOption) return null;

  const rawId =
    asNonEmptyString(raw.id) ??
    asNonEmptyString(raw._id) ??
    asNonEmptyString(raw.question_id) ??
    asNonEmptyString(raw.questionId);

  const stableId = rawId
    ? `aloc-${rawId}`
    : `aloc-${crypto
        .createHash('sha1')
        .update(`${subjectDisplay}|${questionText}`)
        .digest('hex')
        .slice(0, 12)}`;

  const cleanSolution = decodeHtmlAndStripTags(
    raw.solution ?? raw.explanation ?? raw.answer_explanation ?? raw.rationale
  );

  const { badge, resolvedYear } = formatSourceBadge(
    raw.exam_type ?? raw.examType ?? raw.examtype,
    raw.year ?? raw.exam_year ?? raw.examYear ?? raw.examyear,
    requestedBoard,
    requestedYear
  );

  const rawTopic = decodeHtmlAndStripTags(raw.topic ?? raw.category);
  const cleanTopic =
    rawTopic && !/^(others?|general|none|n\/a|unknown|misc)$/i.test(rawTopic)
      ? rawTopic
      : '';
  const topicLabel = cleanTopic ? `${badge} • ${cleanTopic}` : `${badge} Past Paper`;

  const explanation =
    cleanSolution.length > 0
      ? cleanSolution
      : `Verified official ${badge} past question. Click "Explain with Gemini Teacher" for a deep step-by-step walkthrough.`;

  return {
    id: stableId,
    subject: subjectDisplay,
    topic: topicLabel,
    questionText,
    options: parsedOptions.options,
    correctOption,
    explanation,
    imageUrl: sanitizeImageUrl(
      raw.image_url ?? raw.imageUrl ?? raw.image ?? raw.diagram_url ?? raw.diagramUrl
    ),
    sourceBadge: badge,
    examType: requestedBoard,
    examYear: resolvedYear,
  };
}

function extractQuestionsList(parsed: Record<string, unknown> | null): RawAlocRecord[] {
  if (!parsed) return [];
  const dataField = parsed.data;
  if (Array.isArray(dataField)) {
    return dataField.filter(
      (item): item is RawAlocRecord => Boolean(item && typeof item === 'object')
    );
  }
  if (dataField && typeof dataField === 'object') {
    const nestedObj = dataField as Record<string, unknown>;
    const nestedArray = nestedObj.questions ?? nestedObj.items ?? nestedObj.data;
    if (Array.isArray(nestedArray)) {
      return nestedArray.filter(
        (item): item is RawAlocRecord => Boolean(item && typeof item === 'object')
      );
    }
    return [nestedObj];
  }
  if (Array.isArray(parsed.questions)) {
    return parsed.questions.filter(
      (item): item is RawAlocRecord => Boolean(item && typeof item === 'object')
    );
  }
  return [];
}

function extractPagination(parsed: Record<string, unknown> | null): {
  nextCursor: string | null;
  hasMore: boolean;
} {
  if (!parsed) return { nextCursor: null, hasMore: false };

  const meta =
    parsed.meta && typeof parsed.meta === 'object'
      ? (parsed.meta as Record<string, unknown>)
      : null;
  const pagination =
    (parsed.pagination && typeof parsed.pagination === 'object'
      ? (parsed.pagination as Record<string, unknown>)
      : null) ||
    (meta?.pagination && typeof meta.pagination === 'object'
      ? (meta.pagination as Record<string, unknown>)
      : null) ||
    meta;

  if (!pagination) return { nextCursor: null, hasMore: false };

  const nextCursor =
    asNonEmptyString(pagination.nextCursor) ??
    asNonEmptyString(pagination.next_cursor) ??
    asNonEmptyString(pagination.next) ??
    null;

  const rawHasMore =
    pagination.hasMore ?? pagination.has_more ?? pagination.hasNextPage;

  const hasMore =
    typeof rawHasMore === 'boolean' ? rawHasMore : Boolean(nextCursor);

  return {
    nextCursor,
    hasMore: hasMore && Boolean(nextCursor),
  };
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

function toShuffledSessionQuestion(
  canonical: CanonicalAlocQuestion,
  classLevel: ClassLevelId
): CBTQuestion {
  const entries = OPTION_KEYS.map((key) => ({
    text: canonical.options[key],
    isCorrect: key === canonical.correctOption,
  }));

  const shuffled = cryptoShuffle(entries);
  const options: Record<CBTOptionKey, string> = {
    A: shuffled[0].text,
    B: shuffled[1].text,
    C: shuffled[2].text,
    D: shuffled[3].text,
  };

  const newCorrectIdx = shuffled.findIndex((e) => e.isCorrect);
  const correctOption: CBTOptionKey =
    newCorrectIdx >= 0 ? OPTION_KEYS[newCorrectIdx] : canonical.correctOption;

  return {
    id: canonical.id,
    classLevel,
    subject: canonical.subject,
    topic: canonical.topic,
    difficulty: 'medium',
    estimatedTime: 50,
    questionText: canonical.questionText,
    options,
    correctOption,
    correctAnswer: correctOption,
    explanation: canonical.explanation,
    imageUrl: canonical.imageUrl,
    sourceBadge: canonical.sourceBadge,
    isRealPastQuestion: true,
    examType: canonical.examType,
    examYear: canonical.examYear,
  };
}

function getCachedEntry(cacheKey: string): CacheEntry | null {
  const entry = alocBatchCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
    alocBatchCache.delete(cacheKey);
    return null;
  }
  return entry;
}

function setCachedEntry(cacheKey: string, entry: CacheEntry): void {
  if (!alocBatchCache.has(cacheKey) && alocBatchCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = alocBatchCache.keys().next().value;
    if (oldestKey) alocBatchCache.delete(oldestKey);
  }
  alocBatchCache.set(cacheKey, entry);
}

async function fetchAlocV1Page(params: {
  token: string;
  slug: string;
  v1ExamType: AlocV1ExamType;
  specificYear?: string;
  cursor?: string | null;
  boardLabel: string;
  subjectDisplay: string;
}): Promise<{
  status: number;
  records: RawAlocRecord[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const query = new URLSearchParams({
    subject: params.slug,
    examType: params.v1ExamType,
    limit: String(ALOC_PAGE_LIMIT),
  });
  if (params.specificYear) {
    query.set('year', params.specificYear);
  }
  if (params.cursor) {
    query.set('cursor', params.cursor);
  }

  const targetUrl = `${ALOC_V1_ENDPOINT}?${query.toString()}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 20000);

  let response: Response;
  let rawText = '';
  try {
    response = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-API-Key': params.token,
      },
      signal: controller.signal,
    });
    rawText = await response.text();
  } catch (err: unknown) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'ALOC Past Questions API timed out. Please retry or switch to "AI Infinite Practice".'
        : 'Could not reach the ALOC Past Questions API. Please check your connection or switch to "AI Infinite Practice".';
    throw new AlocApiError(msg, 502);
  } finally {
    clearTimeout(timeoutId);
  }

  let parsed: Record<string, unknown> | null = null;
  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      throw new AlocApiError(
        `ALOC Past Questions API returned a non-JSON response (HTTP ${response.status}). Please retry or switch to "AI Infinite Practice".`,
        response.ok ? 502 : response.status
      );
    }
  }

  if (!response.ok) {
    const nestedError =
      parsed?.error && typeof parsed.error === 'object'
        ? (parsed.error as Record<string, unknown>)
        : null;
    const alocErrMsg =
      asNonEmptyString(parsed?.error) ||
      asNonEmptyString(nestedError?.message) ||
      asNonEmptyString(parsed?.message) ||
      `ALOC API request failed (HTTP ${response.status}).`;

    if (response.status === 404) {
      const yearHint = params.specificYear
        ? ` for ${params.specificYear}`
        : '';
      throw new AlocApiError(
        `No verified ${params.boardLabel} past questions were found in the ALOC archive for ${params.subjectDisplay}${yearHint}. Try selecting "Any Year (Mixed)", choosing another year, or switching to "AI Infinite Practice".`,
        404
      );
    }

    if (
      response.status === 401 ||
      response.status === 403 ||
      response.status === 406
    ) {
      throw new AlocApiError(
        `ALOC Station rejected the API key (HTTP ${response.status}): ${alocErrMsg}. Please verify ALOC_ACCESS_TOKEN or ALOC_API_KEY in Settings > Secrets.`,
        response.status
      );
    }

    if (response.status === 429) {
      throw new AlocApiError(
        `ALOC Past Questions API rate limit reached (HTTP 429): ${alocErrMsg}. Please try again shortly or switch to "AI Infinite Practice".`,
        429
      );
    }

    throw new AlocApiError(
      `ALOC Past Questions API error (HTTP ${response.status}): ${alocErrMsg}`,
      response.status
    );
  }

  const records = extractQuestionsList(parsed);
  const { nextCursor, hasMore } = extractPagination(parsed);

  return {
    status: response.status,
    records,
    nextCursor,
    hasMore,
  };
}

export async function fetchAlocPastQuestions(
  request: AlocPastQuestionsRequest
): Promise<{
  questions: CBTQuestion[];
  cached: boolean;
  totalAvailableInBatch: number;
  alocSubjectSlug: string;
  examType: PastQuestionExamBoard;
  year: string;
}> {
  const subjectDisplay = (request.subject || '').trim();
  const slug = resolveAlocSubjectSlug(subjectDisplay);

  if (!slug) {
    throw new AlocApiError(
      `"${subjectDisplay || 'Selected subject'}" is not available in the ALOC Real Past Questions archive (which covers WAEC/JAMB/NECO/Post-UTME senior secondary subjects). Switch to "AI Infinite Practice" for authentic NAPPS/NERDC questions on this subject.`,
      400,
      { unsupportedSubject: true }
    );
  }

  const examType: PastQuestionExamBoard =
    resolvePastQuestionBoard(request.examType) || 'utme';
  const v1ExamType: AlocV1ExamType = CANONICAL_TO_ALOC_V1_EXAM_TYPE[examType];
  const boardLabel = EXAM_BOARD_LABELS[examType];

  const rawYear = (request.year || '').trim().toLowerCase();
  const specificYear =
    rawYear && rawYear !== 'any' && /^(199\d|20[0-2]\d|2030)$/.test(rawYear)
      ? rawYear
      : undefined;

  const questionCount = Math.max(
    1,
    Math.min(60, Math.floor(Number(request.questionCount) || 20))
  );

  const excludeSet = new Set(
    (Array.isArray(request.excludeIds) ? request.excludeIds : [])
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .slice(0, 300)
  );

  const classLevel: ClassLevelId = request.classLevel || 'SS3';
  const cacheKey = `${slug}|${v1ExamType}|${specificYear || 'any'}`;

  const cachedEntry = getCachedEntry(cacheKey);
  const canServeDirectlyFromCache = Boolean(
    cachedEntry &&
      (cachedEntry.items.length >= questionCount ||
        !cachedEntry.hasMore ||
        !cachedEntry.nextCursor ||
        cachedEntry.pagesFetched >= MAX_PAGES_PER_FETCH)
  );

  let canonicalBatch: CanonicalAlocQuestion[];
  let fromCache = false;

  if (canServeDirectlyFromCache && cachedEntry) {
    canonicalBatch = cachedEntry.items;
    fromCache = true;
  } else {
    const token = (
      process.env.ALOC_ACCESS_TOKEN ||
      process.env.ALOC_API_KEY ||
      ''
    ).trim();

    if (
      !token ||
      token === 'your_aloc_access_token_here' ||
      token === 'your_aloc_api_key_here'
    ) {
      throw new AlocApiError(
        'ALOC API key is not configured on the server. Add your ALOC Station v1 key as ALOC_ACCESS_TOKEN (or ALOC_API_KEY) in Settings > Secrets, or switch to "AI Infinite Practice" right now.',
        503,
        { missingToken: true }
      );
    }

    const dedupedById = new Map<string, CanonicalAlocQuestion>();
    if (cachedEntry) {
      for (const existing of cachedEntry.items) {
        dedupedById.set(existing.id, existing);
      }
    }

    let cursor: string | null = cachedEntry ? cachedEntry.nextCursor : null;
    let hasMore = cachedEntry ? cachedEntry.hasMore : true;
    let pagesFetched = cachedEntry ? cachedEntry.pagesFetched : 0;
    const seenCursors = new Set<string>();
    if (cursor) seenCursors.add(cursor);

    while (
      pagesFetched < MAX_PAGES_PER_FETCH &&
      dedupedById.size < questionCount &&
      hasMore
    ) {
      let pageResult;
      try {
        pageResult = await fetchAlocV1Page({
          token,
          slug,
          v1ExamType,
          specificYear,
          cursor,
          boardLabel,
          subjectDisplay,
        });
      } catch (err) {
        // If we already collected valid questions from earlier page(s), stop cleanly rather than failing the whole session
        if (dedupedById.size > 0) {
          hasMore = false;
          cursor = null;
          break;
        }
        throw err;
      }

      pagesFetched += 1;

      for (const record of pageResult.records) {
        const normalized = normalizeAlocRecord(
          record,
          subjectDisplay,
          examType,
          specificYear
        );
        if (normalized && !dedupedById.has(normalized.id)) {
          dedupedById.set(normalized.id, normalized);
        }
      }

      const nextCursor = pageResult.nextCursor;
      if (
        !pageResult.hasMore ||
        !nextCursor ||
        seenCursors.has(nextCursor) ||
        pageResult.records.length === 0
      ) {
        hasMore = false;
        cursor = null;
        break;
      }

      seenCursors.add(nextCursor);
      cursor = nextCursor;
      hasMore = true;
    }

    canonicalBatch = Array.from(dedupedById.values());

    if (canonicalBatch.length === 0) {
      const yearHint = specificYear ? ` for ${specificYear}` : '';
      throw new AlocApiError(
        `No verified ${boardLabel} past questions were found in the ALOC archive for ${subjectDisplay}${yearHint}. Try selecting "Any Year (Mixed)", choosing another year or exam board, or switching to "AI Infinite Practice".`,
        404
      );
    }

    setCachedEntry(cacheKey, {
      fetchedAt: cachedEntry ? cachedEntry.fetchedAt : Date.now(),
      items: canonicalBatch,
      nextCursor: cursor,
      hasMore,
      pagesFetched,
    });
    fromCache = false;
  }

  // Prefer unseen IDs first, then fall back to remaining cached items if needed
  const unseen = cryptoShuffle(
    canonicalBatch.filter((q) => !excludeSet.has(q.id))
  );
  const seen = cryptoShuffle(
    canonicalBatch.filter((q) => excludeSet.has(q.id))
  );
  const selected = [...unseen, ...seen].slice(0, questionCount);

  const sessionQuestions = selected.map((item) =>
    toShuffledSessionQuestion(item, classLevel)
  );

  return {
    questions: sessionQuestions,
    cached: fromCache,
    totalAvailableInBatch: canonicalBatch.length,
    alocSubjectSlug: slug,
    examType,
    year: specificYear || 'any',
  };
}
