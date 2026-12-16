import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  analyzeStudyImagesWithGemini,
  formatGeminiError,
  generateActiveRecallFlashcards,
  generateCBTPracticeQuiz,
  generateLearningHierarchy,
  generateLessonDeepDive,
  generateTeacherLecture,
  type StudyImageInput,
} from './server/geminiStudyServer.js';
import {
  explainPastQuestionWithGemini,
  generateDynamicCbtExam,
} from './server/geminiCbtServer.js';
import {
  AlocApiError,
  fetchAlocPastQuestions,
  resolvePastQuestionBoard,
} from './server/alocPastQuestionsServer.js';
import { isValidClassLevel } from './src/data/curriculumData.js';
import type { CBTOptionKey } from './src/types/index.js';
import { sanitizeLatexFields } from './server/latexSanitizer.js';
export {
  generateWithFallback,
  GEMINI_PRIMARY_MODEL,
  GEMINI_FALLBACK_MODELS,
} from './server/geminiFallback.js';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

interface RawBodyRequest extends express.Request {
  rawBody?: Buffer;
}

export const app = express();
app.use(
  express.json({
    limit: '8mb',
    verify: (req, _res, buf) => {
      (req as RawBodyRequest).rawBody = buf;
    },
  })
);

// ============================================================================
// ZERO-DEPENDENCY IN-MEMORY SLIDING-WINDOW RATE LIMITER
// ============================================================================
const TEN_MINUTES_MS = 10 * 60 * 1000;
const MAX_TRACKED_RATE_LIMIT_BUCKETS = 2500;

function extractClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  } else if (Array.isArray(forwarded) && forwarded.length > 0) {
    const first = forwarded[0]?.split(',')[0]?.trim();
    if (first) return first;
  }
  return (req.ip || req.socket?.remoteAddress || 'unknown').trim();
}

function createSlidingWindowRateLimiter(options: {
  bucketName: string;
  maxRequests: number;
  windowMs: number;
}): express.RequestHandler {
  const { bucketName, maxRequests, windowMs } = options;
  const hitLogByIp = new Map<string, number[]>();

  return (req, res, next) => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const ip = extractClientIp(req);
    const key = `${bucketName}:${ip}`;

    // Bound map memory in case of rotating client IPs
    if (hitLogByIp.size >= MAX_TRACKED_RATE_LIMIT_BUCKETS && !hitLogByIp.has(key)) {
      for (const [existingKey, timestamps] of hitLogByIp.entries()) {
        const recent = timestamps.filter((t) => t > cutoff);
        if (recent.length === 0) {
          hitLogByIp.delete(existingKey);
        } else {
          hitLogByIp.set(existingKey, recent);
        }
      }
      if (hitLogByIp.size >= MAX_TRACKED_RATE_LIMIT_BUCKETS) {
        const oldestKey = hitLogByIp.keys().next().value;
        if (oldestKey) hitLogByIp.delete(oldestKey);
      }
    }

    const existing = hitLogByIp.get(key) || [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      const oldestActiveTs = recent[0] ?? now;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldestActiveTs + windowMs - now) / 1000)
      );
      hitLogByIp.set(key, recent);
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
        retryAfterSeconds,
      });
      return;
    }

    recent.push(now);
    hitLogByIp.set(key, recent);
    next();
  };
}

const geminiRateLimiter = createSlidingWindowRateLimiter({
  bucketName: 'gemini',
  maxRequests: 15,
  windowMs: TEN_MINUTES_MS,
});

const alocRateLimiter = createSlidingWindowRateLimiter({
  bucketName: 'aloc',
  maxRequests: 30,
  windowMs: TEN_MINUTES_MS,
});

const notifyRateLimiter = createSlidingWindowRateLimiter({
  bucketName: 'admin-notify',
  maxRequests: 10,
  windowMs: TEN_MINUTES_MS,
});

const paystackRateLimiter = createSlidingWindowRateLimiter({
  bucketName: 'paystack',
  maxRequests: 25,
  windowMs: TEN_MINUTES_MS,
});

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeField(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeMultiline(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isSafeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function formatNigeriaTimestamp(date: Date = new Date()): string {
  try {
    return `${date.toLocaleString('en-NG', {
      timeZone: 'Africa/Lagos',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })} WAT`;
  } catch {
    return date.toISOString();
  }
}

async function sendAdminResendEmail(params: {
  subject: string;
  html: string;
  replyTo?: string | null;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const adminEmail = (process.env.ADMIN_NOTIFY_EMAIL || '').trim();

  if (!apiKey || !adminEmail) {
    return { ok: true, skipped: true };
  }

  try {
    const payload: Record<string, unknown> = {
      from: 'NaijaPass CBT <onboarding@resend.dev>',
      to: [adminEmail],
      subject: params.subject,
      html: params.html,
    };

    if (params.replyTo && isSafeEmail(params.replyTo)) {
      payload.reply_to = params.replyTo;
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.error(
        `[NaijaPass Notify] Resend API returned ${response.status}:`,
        errText.slice(0, 300)
      );
      return {
        ok: false,
        error: `Email delivery failed (${response.status}).`,
      };
    }

    return { ok: true, skipped: false };
  } catch (err) {
    console.error('[NaijaPass Notify] Resend fetch failed:', err);
    return { ok: false, error: 'Email delivery request failed.' };
  }
}

// Lightweight serverless health check (exempt from rate limiting; booleans only)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasAlocToken: Boolean(
      (process.env.ALOC_ACCESS_TOKEN || process.env.ALOC_API_KEY || '').trim()
    ),
    hasGeminiKey: Boolean((process.env.GEMINI_API_KEY || '').trim()),
  });
});

// Health endpoint for verifying server & Gemini readiness (exempt from rate limiting)
app.get('/api/study/health', (_req, res) => {
  res.json({
    ok: true,
    model: 'gemini-3.5-flash-lite',
    geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
  });
});

  // 1. Document Learning Hierarchy Extraction
  app.post('/api/study/hierarchy', geminiRateLimiter, async (req, res) => {
    try {
      const { fullText, documentTitle, pageCount } = req.body || {};
      if (!fullText || typeof fullText !== 'string' || !fullText.trim()) {
        res.status(400).json({
          error: 'Extracted document text is required to build a learning hierarchy.',
        });
        return;
      }

      const hierarchy = await generateLearningHierarchy({
        fullText,
        documentTitle:
          typeof documentTitle === 'string' && documentTitle.trim()
            ? documentTitle.trim()
            : 'Uploaded Study Document',
        pageCount: typeof pageCount === 'number' ? pageCount : undefined,
      });

      res.json({ hierarchy });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. Gemini Live Teacher Lecture
  app.post('/api/study/lecture', geminiRateLimiter, async (req, res) => {
    try {
      const {
        fullText,
        documentTitle,
        subject,
        classLevel,
        scope,
        topicTitle,
        subtopicTitle,
        focusQuestionText,
        focusCorrectAnswer,
        includePracticePack,
      } = req.body || {};

      if (!subject || typeof subject !== 'string') {
        res.status(400).json({ error: 'Subject is required for lecture generation.' });
        return;
      }

      const lecture = await generateTeacherLecture({
        fullText: typeof fullText === 'string' ? fullText : undefined,
        documentTitle:
          typeof documentTitle === 'string' ? documentTitle : undefined,
        subject: subject.trim(),
        classLevel: typeof classLevel === 'string' ? classLevel : 'SS3',
        scope:
          scope === 'specific-topic' || scope === 'specific-subtopic'
            ? scope
            : 'entire-document',
        topicTitle: typeof topicTitle === 'string' ? topicTitle : undefined,
        subtopicTitle:
          typeof subtopicTitle === 'string' ? subtopicTitle : undefined,
        focusQuestionText:
          typeof focusQuestionText === 'string'
            ? focusQuestionText.trim()
            : undefined,
        focusCorrectAnswer:
          typeof focusCorrectAnswer === 'string'
            ? focusCorrectAnswer.trim()
            : undefined,
        includePracticePack: Boolean(includePracticePack),
      });

      res.json({ lecture: sanitizeLatexFields(lecture) });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2a. Gemini Multimodal Vision — Analyze Study Photos / Screenshots (up to 3 images)
  const ALLOWED_STUDY_IMAGE_MIMES = new Set<StudyImageInput['mimeType']>([
    'image/jpeg',
    'image/png',
    'image/webp',
  ]);
  const MAX_STUDY_IMAGE_COUNT = 3;
  const MAX_SINGLE_IMAGE_BASE64_CHARS = 2_200_000;
  const MAX_TOTAL_IMAGES_BASE64_CHARS = 5_000_000;
  const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

  app.post('/api/study/analyze-images', geminiRateLimiter, async (req, res) => {
    try {
      const { images, subject, classLevel, topic } = req.body || {};

      if (!Array.isArray(images) || images.length === 0) {
        res.status(400).json({
          error: 'Please attach at least 1 photo or screenshot to analyze.',
        });
        return;
      }

      if (images.length > MAX_STUDY_IMAGE_COUNT) {
        res.status(400).json({
          error: `You can analyze up to ${MAX_STUDY_IMAGE_COUNT} photos at a time.`,
        });
        return;
      }

      const validatedImages: StudyImageInput[] = [];
      let totalBase64Chars = 0;

      for (let i = 0; i < images.length; i += 1) {
        const rawItem = images[i] as Record<string, unknown> | null;
        if (!rawItem || typeof rawItem !== 'object') {
          res.status(400).json({
            error: `Image #${i + 1} is invalid. Please re-select your photo.`,
          });
          return;
        }

        const rawMime =
          typeof rawItem.mimeType === 'string'
            ? rawItem.mimeType.trim().toLowerCase()
            : '';
        if (
          !ALLOWED_STUDY_IMAGE_MIMES.has(rawMime as StudyImageInput['mimeType'])
        ) {
          res.status(400).json({
            error:
              'Unsupported image format. Please upload JPG, PNG, or WEBP photos or screenshots.',
          });
          return;
        }

        const rawDataStr =
          typeof rawItem.data === 'string' ? rawItem.data.trim() : '';
        const cleanedBase64 = rawDataStr
          .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '')
          .replace(/\s+/g, '');

        if (!cleanedBase64 || !BASE64_PATTERN.test(cleanedBase64)) {
          res.status(400).json({
            error: `Image #${i + 1} could not be decoded. Please retake or re-upload the image.`,
          });
          return;
        }

        if (cleanedBase64.length > MAX_SINGLE_IMAGE_BASE64_CHARS) {
          res.status(413).json({
            error: `Image #${i + 1} is too large. Please try a smaller or cropped photo.`,
          });
          return;
        }

        totalBase64Chars += cleanedBase64.length;
        if (totalBase64Chars > MAX_TOTAL_IMAGES_BASE64_CHARS) {
          res.status(413).json({
            error:
              'Combined photo size is too large. Please upload fewer or smaller images.',
          });
          return;
        }

        validatedImages.push({
          mimeType: rawMime as StudyImageInput['mimeType'],
          data: cleanedBase64,
        });
      }

      const safeSubject =
        typeof subject === 'string' ? subject.trim().slice(0, 80) : undefined;
      const safeClassLevel =
        typeof classLevel === 'string'
          ? classLevel.trim().slice(0, 20)
          : undefined;
      const safeTopic =
        typeof topic === 'string' ? topic.trim().slice(0, 140) : undefined;

      const result = await analyzeStudyImagesWithGemini({
        images: validatedImages,
        subject: safeSubject || undefined,
        classLevel: safeClassLevel || undefined,
        topic: safeTopic || undefined,
      });

      if (result.unreadable) {
        res.status(422).json({
          error: result.reason,
          unreadable: true,
        });
        return;
      }

      res.json({ lecture: sanitizeLatexFields(result.lecture) });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2b. On-Demand Deeper Explanation & Brand-New Worked Example
  app.post('/api/study/explain-deeper', geminiRateLimiter, async (req, res) => {
    try {
      const {
        subject,
        topicTitle,
        subtopicTitle,
        classLevel,
        fullText,
        studentQuestion,
        existingExampleTitles,
      } = req.body || {};

      if (
        !subject ||
        typeof subject !== 'string' ||
        !topicTitle ||
        typeof topicTitle !== 'string'
      ) {
        res.status(400).json({
          error: 'Subject and topicTitle are required for a deeper explanation.',
        });
        return;
      }

      const deepDive = await generateLessonDeepDive({
        subject: subject.trim(),
        topicTitle: topicTitle.trim(),
        subtopicTitle:
          typeof subtopicTitle === 'string' ? subtopicTitle.trim() : undefined,
        classLevel: typeof classLevel === 'string' ? classLevel : 'SS3',
        fullText: typeof fullText === 'string' ? fullText : undefined,
        studentQuestion:
          typeof studentQuestion === 'string' ? studentQuestion.trim() : undefined,
        existingExampleTitles: Array.isArray(existingExampleTitles)
          ? existingExampleTitles.filter((t): t is string => typeof t === 'string')
          : undefined,
      });

      res.json({ deepDive });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Active-Recall Flashcards
  app.post('/api/study/flashcards', geminiRateLimiter, async (req, res) => {
    try {
      const {
        fullText,
        documentTitle,
        subject,
        classLevel,
        scope,
        topicTitle,
        subtopicTitle,
        count,
      } = req.body || {};

      if (!subject || typeof subject !== 'string') {
        res.status(400).json({ error: 'Subject is required for flashcards.' });
        return;
      }

      const cards = await generateActiveRecallFlashcards({
        fullText: typeof fullText === 'string' ? fullText : undefined,
        documentTitle:
          typeof documentTitle === 'string' ? documentTitle : undefined,
        subject: subject.trim(),
        classLevel: typeof classLevel === 'string' ? classLevel : 'SS3',
        scope:
          scope === 'specific-topic' || scope === 'specific-subtopic'
            ? scope
            : 'entire-document',
        topicTitle: typeof topicTitle === 'string' ? topicTitle : undefined,
        subtopicTitle:
          typeof subtopicTitle === 'string' ? subtopicTitle : undefined,
        count: typeof count === 'number' ? count : 8,
      });

      res.json({ cards });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. CBT Practice Quiz
  app.post('/api/study/quiz', geminiRateLimiter, async (req, res) => {
    try {
      const {
        fullText,
        documentTitle,
        subject,
        classLevel,
        scope,
        topicTitle,
        subtopicTitle,
        count,
      } = req.body || {};

      if (!subject || typeof subject !== 'string') {
        res.status(400).json({ error: 'Subject is required for CBT quiz.' });
        return;
      }

      const questions = await generateCBTPracticeQuiz({
        fullText: typeof fullText === 'string' ? fullText : undefined,
        documentTitle:
          typeof documentTitle === 'string' ? documentTitle : undefined,
        subject: subject.trim(),
        classLevel: typeof classLevel === 'string' ? classLevel : 'SS3',
        scope:
          scope === 'specific-topic' || scope === 'specific-subtopic'
            ? scope
            : 'entire-document',
        topicTitle: typeof topicTitle === 'string' ? topicTitle : undefined,
        subtopicTitle:
          typeof subtopicTitle === 'string' ? subtopicTitle : undefined,
        count: typeof count === 'number' ? count : 6,
      });

      res.json({ questions });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5. Dynamic Exam-Grade CBT Question Generator (NAPPS/NERDC & WAEC/JAMB)
  app.post('/api/cbt/generate', geminiRateLimiter, async (req, res) => {
    try {
      const {
        classLevel,
        subjects,
        selectedTopics,
        questionCount,
        difficultyMix,
        sessionSeed,
        excludeStems,
      } = req.body || {};

      if (!isValidClassLevel(typeof classLevel === 'string' ? classLevel : null)) {
        res.status(400).json({
          error:
            'A valid Nigerian class level (JSS1–JSS3 or SS1–SS3) is required.',
        });
        return;
      }

      if (!Array.isArray(subjects) || subjects.length === 0) {
        res.status(400).json({
          error: 'At least one subject must be selected to generate a CBT exam.',
        });
        return;
      }

      const sanitizedSubjects = subjects
        .filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim());

      if (sanitizedSubjects.length === 0) {
        res.status(400).json({
          error: 'Valid subject names are required to generate a CBT exam.',
        });
        return;
      }

      const sanitizedSelectedTopics: Record<string, string[]> = {};
      if (selectedTopics && typeof selectedTopics === 'object' && !Array.isArray(selectedTopics)) {
        for (const [sub, topics] of Object.entries(
          selectedTopics as Record<string, unknown>
        )) {
          if (Array.isArray(topics)) {
            const cleanTopics = topics
              .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
              .map((t) => t.trim());
            if (cleanTopics.length > 0) {
              sanitizedSelectedTopics[sub] = cleanTopics;
            }
          }
        }
      }

      const result = await generateDynamicCbtExam({
        classLevel,
        subjects: sanitizedSubjects,
        selectedTopics: sanitizedSelectedTopics,
        questionCount:
          typeof questionCount === 'number' && Number.isFinite(questionCount)
            ? questionCount
            : 20,
        difficultyMix:
          difficultyMix && typeof difficultyMix === 'object'
            ? difficultyMix
            : undefined,
        sessionSeed: typeof sessionSeed === 'string' ? sessionSeed : undefined,
        excludeStems:
          Array.isArray(excludeStems) ||
          (excludeStems && typeof excludeStems === 'object')
            ? excludeStems
            : undefined,
      });

      res.json(result);
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 6. Real Past Questions Proxy (ALOC Nigerian Past Questions Archive + 15-min Route LRU Cache)
  const PAST_QUESTIONS_ROUTE_CACHE_TTL_MS = 15 * 60 * 1000;
  const PAST_QUESTIONS_ROUTE_CACHE_MAX_ENTRIES = 100;
  type PastQuestionsRouteResult = Awaited<
    ReturnType<typeof fetchAlocPastQuestions>
  >;
  const pastQuestionsRouteCache = new Map<
    string,
    {
      expiresAt: number;
      result: PastQuestionsRouteResult;
    }
  >();

  function getCachedPastQuestionsRoute(
    cacheKey: string
  ): PastQuestionsRouteResult | null {
    const entry = pastQuestionsRouteCache.get(cacheKey);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      pastQuestionsRouteCache.delete(cacheKey);
      return null;
    }
    // Refresh LRU order
    pastQuestionsRouteCache.delete(cacheKey);
    pastQuestionsRouteCache.set(cacheKey, entry);
    return entry.result;
  }

  function setCachedPastQuestionsRoute(
    cacheKey: string,
    result: PastQuestionsRouteResult
  ): void {
    if (pastQuestionsRouteCache.has(cacheKey)) {
      pastQuestionsRouteCache.delete(cacheKey);
    } else if (
      pastQuestionsRouteCache.size >= PAST_QUESTIONS_ROUTE_CACHE_MAX_ENTRIES
    ) {
      const oldestKey = pastQuestionsRouteCache.keys().next().value;
      if (oldestKey !== undefined) {
        pastQuestionsRouteCache.delete(oldestKey);
      }
    }
    pastQuestionsRouteCache.set(cacheKey, {
      expiresAt: Date.now() + PAST_QUESTIONS_ROUTE_CACHE_TTL_MS,
      result,
    });
  }

  app.post('/api/cbt/past-questions', alocRateLimiter, async (req, res) => {
    try {
      const { subject, examType, year, questionCount, excludeIds, classLevel } =
        req.body || {};

      if (!subject || typeof subject !== 'string' || !subject.trim()) {
        res.status(400).json({
          error: 'Please select a subject to load real past questions.',
        });
        return;
      }

      const normalizedBoard =
        examType === undefined || examType === null || examType === ''
          ? 'utme'
          : resolvePastQuestionBoard(examType);

      if (!normalizedBoard) {
        res.status(400).json({
          error:
            'Invalid exam board. Choose JAMB (UTME), WAEC (WASSCE), NECO, or Post-UTME.',
        });
        return;
      }

      const cleanSubject = subject.trim();
      const yearStr =
        typeof year === 'string' || typeof year === 'number'
          ? String(year).trim()
          : '';
      const resolvedCount =
        typeof questionCount === 'number' && Number.isFinite(questionCount)
          ? Math.max(1, Math.min(60, Math.floor(questionCount)))
          : 20;
      const sanitizedExcludeIds = Array.isArray(excludeIds)
        ? excludeIds.filter((id): id is string => typeof id === 'string')
        : [];
      const resolvedClassLevel = isValidClassLevel(
        typeof classLevel === 'string' ? classLevel : null
      )
        ? classLevel
        : 'SS3';

      const cacheKey = `${normalizedBoard}::${cleanSubject.toLowerCase()}::${
        yearStr || 'any'
      }`;
      const cached = getCachedPastQuestionsRoute(cacheKey);
      if (cached && Array.isArray(cached.questions) && cached.questions.length > 0) {
        const excludeSet = new Set(sanitizedExcludeIds);
        const unseenPool =
          excludeSet.size > 0
            ? cached.questions.filter((q) => !excludeSet.has(q.id))
            : cached.questions;
        if (unseenPool.length >= resolvedCount) {
          const shuffled = [...unseenPool];
          for (let i = shuffled.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = shuffled[i];
            shuffled[i] = shuffled[j];
            shuffled[j] = tmp;
          }
          const sliced = shuffled.slice(0, resolvedCount).map((q) => ({
            ...q,
            classLevel: resolvedClassLevel,
          }));
          res.json({
            ...cached,
            questions: sliced,
            fetchedCount: sliced.length,
            requestedCount: resolvedCount,
            cached: true,
          });
          return;
        }
      }

      const result = await fetchAlocPastQuestions({
        subject: cleanSubject,
        examType: normalizedBoard,
        year: yearStr || undefined,
        questionCount: resolvedCount,
        excludeIds:
          sanitizedExcludeIds.length > 0 ? sanitizedExcludeIds : undefined,
        classLevel: resolvedClassLevel,
      });

      if (Array.isArray(result.questions) && result.questions.length > 0) {
        const existing = getCachedPastQuestionsRoute(cacheKey);
        if (existing && existing.questions.length > result.questions.length) {
          // Merge any newly fetched questions into the cached pool for richer variety
          const mergedMap = new Map(existing.questions.map((q) => [q.id, q]));
          for (const q of result.questions) {
            mergedMap.set(q.id, q);
          }
          setCachedPastQuestionsRoute(cacheKey, {
            ...result,
            questions: Array.from(mergedMap.values()),
          });
        } else {
          setCachedPastQuestionsRoute(cacheKey, result);
        }
      }

      res.json(result);
    } catch (err: unknown) {
      if (err instanceof AlocApiError) {
        res.status(err.status).json({
          error: err.message,
          unsupportedSubject: Boolean(err.unsupportedSubject),
          missingToken: Boolean(err.missingToken),
        });
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Unexpected error loading real past questions.';
      res.status(500).json({ error: message });
    }
  });

  // 7. On-Demand Gemini Teacher Explanation for Real Past Questions & Mistake Bank
  app.post('/api/cbt/explain-question', geminiRateLimiter, async (req, res) => {
    try {
      const {
        subject,
        topic,
        question,
        questionText,
        options,
        correctOption,
        correctAnswer,
        studentSelectedOption,
        sourceBadge,
      } = req.body || {};

      const resolvedQuestion =
        typeof question === 'string' && question.trim()
          ? question.trim()
          : typeof questionText === 'string' && questionText.trim()
          ? questionText.trim()
          : '';

      if (!resolvedQuestion) {
        res.status(400).json({
          error: 'Question text is required to generate an explanation.',
        });
        return;
      }

      const validKey = (val: unknown): CBTOptionKey | null => {
        if (typeof val !== 'string') return null;
        const up = val.trim().toUpperCase();
        return up === 'A' || up === 'B' || up === 'C' || up === 'D'
          ? (up as CBTOptionKey)
          : null;
      };

      const parsedCorrect = validKey(correctOption) || validKey(correctAnswer);
      const correctAnswerText =
        typeof correctAnswer === 'string' && !validKey(correctAnswer)
          ? correctAnswer.trim()
          : undefined;

      const optsObj =
        options && typeof options === 'object'
          ? (options as Record<string, unknown>)
          : null;

      const explanation = await explainPastQuestionWithGemini({
        subject:
          typeof subject === 'string' && subject.trim()
            ? subject.trim()
            : 'General Subject',
        topic: typeof topic === 'string' ? topic.trim() : undefined,
        question: resolvedQuestion,
        options: optsObj
          ? {
              A: String(optsObj.A ?? ''),
              B: String(optsObj.B ?? ''),
              C: String(optsObj.C ?? ''),
              D: String(optsObj.D ?? ''),
            }
          : undefined,
        correctOption: parsedCorrect,
        correctAnswerText,
        studentSelectedOption: validKey(studentSelectedOption),
        sourceBadge:
          typeof sourceBadge === 'string' ? sourceBadge.trim() : undefined,
      });

      res.json(sanitizeLatexFields(explanation));
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // ==========================================================================
  // ADMIN EMAIL NOTIFICATIONS (Resend API — zero external packages)
  // ==========================================================================
  app.post('/api/notify/signup', notifyRateLimiter, async (req, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const fullName = sanitizeField(body.fullName, 120) || 'New Student';
      const email = sanitizeField(body.email, 160).toLowerCase();
      const classLevel = sanitizeField(body.classLevel, 24) || 'Unspecified';
      const department = sanitizeField(body.department, 60) || 'General';

      if (!email || !isSafeEmail(email)) {
        res.status(400).json({ error: 'Valid student email is required.' });
        return;
      }

      const timestamp = formatNigeriaTimestamp();
      const subject = `New NaijaPass Signup: ${fullName} (${classLevel})`;
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; color: #0f172a;">
          <div style="background: #123D83; padding: 20px 24px; color: #ffffff;">
            <p style="margin: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #34d399;">NaijaPass CBT Alert</p>
            <h2 style="margin: 6px 0 0; font-size: 20px; font-weight: 800;">New Student Signup</h2>
          </div>
          <div style="padding: 24px; background: #ffffff;">
            <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
              <tr>
                <td style="padding: 8px 0; color: #64748b; font-weight: 600; width: 130px;">Full Name</td>
                <td style="padding: 8px 0; font-weight: 700; color: #123D83;">${escapeHtml(fullName)}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b; font-weight: 600;">Email</td>
                <td style="padding: 8px 0;"><a href="mailto:${encodeURIComponent(email)}" style="color: #19A66A; font-weight: 700; text-decoration: none;">${escapeHtml(email)}</a></td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b; font-weight: 600;">Class Level</td>
                <td style="padding: 8px 0; font-weight: 700;">${escapeHtml(classLevel)}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b; font-weight: 600;">Department</td>
                <td style="padding: 8px 0;">${escapeHtml(department)}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b; font-weight: 600;">Signed Up</td>
                <td style="padding: 8px 0; color: #475569;">${escapeHtml(timestamp)}</td>
              </tr>
            </table>
          </div>
        </div>
      `;

      const result = await sendAdminResendEmail({
        subject,
        html,
        replyTo: email,
      });
      res.json(result);
    } catch (err) {
      console.error('[NaijaPass Notify] /api/notify/signup error:', err);
      res.status(500).json({ ok: false, error: 'Could not process signup alert.' });
    }
  });

  app.post('/api/notify/feedback', notifyRateLimiter, async (req, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const studentName = sanitizeField(body.studentName, 120) || 'Guest Student';
      const email = sanitizeField(body.email, 160).toLowerCase();
      const category = sanitizeField(body.category, 40) || 'general';
      const subjectName = sanitizeField(body.subject, 120);
      const topic = sanitizeField(body.topic, 180);
      const message = sanitizeMultiline(body.message, 2500);
      const pageUrl = sanitizeField(body.pageUrl, 240) || '/';

      if (!message) {
        res.status(400).json({ error: 'Feedback message is required.' });
        return;
      }

      const validReplyEmail = isSafeEmail(email) ? email : null;
      const timestamp = formatNigeriaTimestamp();
      const emailSubject = `[NaijaPass ${category}] New Student Message`;
      const replySubject = encodeURIComponent(
        `Re: Your NaijaPass CBT ${category.replace('_', ' ')} report`
      );

      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; color: #0f172a;">
          <div style="background: #123D83; padding: 20px 24px; color: #ffffff;">
            <p style="margin: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #34d399;">Student Feedback · ${escapeHtml(category)}</p>
            <h2 style="margin: 6px 0 0; font-size: 20px; font-weight: 800;">New Student Message</h2>
          </div>
          <div style="padding: 24px; background: #ffffff;">
            <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 16px;">
              <tr>
                <td style="padding: 6px 0; color: #64748b; font-weight: 600; width: 120px;">Student</td>
                <td style="padding: 6px 0; font-weight: 700; color: #123D83;">${escapeHtml(studentName)}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Email</td>
                <td style="padding: 6px 0;">${
                  validReplyEmail
                    ? `<a href="mailto:${encodeURIComponent(validReplyEmail)}?subject=${replySubject}" style="color: #19A66A; font-weight: 700; text-decoration: none;">${escapeHtml(validReplyEmail)}</a>`
                    : '<span style="color: #94a3b8;">Guest (no email)</span>'
                }</td>
              </tr>
              ${
                subjectName
                  ? `<tr>
                <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Subject</td>
                <td style="padding: 6px 0; font-weight: 600;">${escapeHtml(subjectName)}${topic ? ` · ${escapeHtml(topic)}` : ''}</td>
              </tr>`
                  : ''
              }
              <tr>
                <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Page</td>
                <td style="padding: 6px 0; color: #475569;">${escapeHtml(pageUrl)}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b; font-weight: 600;">Submitted</td>
                <td style="padding: 6px 0; color: #475569;">${escapeHtml(timestamp)}</td>
              </tr>
            </table>
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; font-size: 14px; line-height: 1.6; white-space: pre-wrap;">${escapeHtml(message)}</div>
            ${
              validReplyEmail
                ? `<div style="margin-top: 20px;">
              <a href="mailto:${encodeURIComponent(validReplyEmail)}?subject=${replySubject}" style="display: inline-block; background: #19A66A; color: #ffffff; padding: 10px 18px; border-radius: 10px; font-size: 13px; font-weight: 700; text-decoration: none;">Reply to ${escapeHtml(studentName)}</a>
            </div>`
                : ''
            }
          </div>
        </div>
      `;

      const result = await sendAdminResendEmail({
        subject: emailSubject,
        html,
        replyTo: validReplyEmail,
      });
      res.json(result);
    } catch (err) {
      console.error('[NaijaPass Notify] /api/notify/feedback error:', err);
      res.status(500).json({ ok: false, error: 'Could not process feedback alert.' });
    }
  });

  // ==========================================================================
  // AUTOMATED PAYSTACK CHECKOUT & WEBHOOKS (Zero Extra Dependencies)
  // ==========================================================================
  const PAYSTACK_PLANS = {
    pro_weekly: {
      plan: 'pro_weekly',
      label: 'Weekly Pro',
      amountKobo: 100000,
      amountNgn: 1000,
      days: 7,
    },
    pro_monthly: {
      plan: 'pro_monthly',
      label: 'Monthly Pro',
      amountKobo: 250000,
      amountNgn: 2500,
      days: 30,
    },
    utme_season: {
      plan: 'utme_season',
      label: '3-Month UTME Season Pass',
      amountKobo: 600000,
      amountNgn: 6000,
      days: 90,
    },
  } as const;

  type PaystackPlanId = keyof typeof PAYSTACK_PLANS;

  function resolvePaystackPlan(raw: unknown): PaystackPlanId | null {
    if (
      raw === 'pro_weekly' ||
      raw === 'pro_monthly' ||
      raw === 'utme_season'
    ) {
      return raw;
    }
    return null;
  }

  function resolvePaystackPlanByAmount(amountKobo: number): PaystackPlanId {
    if (amountKobo >= PAYSTACK_PLANS.utme_season.amountKobo) {
      return 'utme_season';
    }
    if (amountKobo >= PAYSTACK_PLANS.pro_monthly.amountKobo) {
      return 'pro_monthly';
    }
    return 'pro_weekly';
  }

  function isSafeUserId(value: string): boolean {
    return /^[0-9a-fA-F-]{8,80}$/.test(value);
  }

  function isSafePaystackReference(value: string): boolean {
    return /^[A-Za-z0-9._-]{4,120}$/.test(value);
  }

  function resolveSafeOrigin(req: express.Request): string {
    const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (rawOrigin) {
      try {
        const parsed = new URL(rawOrigin);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return parsed.origin;
        }
      } catch {
        // Ignore invalid origin header
      }
    }

    const forwardedProto =
      typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0]?.trim()
        : '';
    const protocol = forwardedProto === 'http' || forwardedProto === 'https'
      ? forwardedProto
      : req.protocol || 'https';
    const host =
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0]?.trim()
        : '') ||
      (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');

    if (host) {
      return `${protocol}://${host}`;
    }
    return 'https://naijapass-cbt.vercel.app';
  }

  async function grantProAccessFromPaystack(params: {
    reference: string;
    userId: string;
    plan: PaystackPlanId;
    amountNgn: number;
    days: number;
  }): Promise<{
    ok: boolean;
    alreadyProcessed: boolean;
    expiresAt: string;
    error?: string;
  }> {
    const supabaseUrl = (
      process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      ''
    )
      .trim()
      .replace(/\/+$/, '');
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

    if (!supabaseUrl || !serviceRoleKey) {
      console.error(
        '[NaijaPass Paystack] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.'
      );
      return {
        ok: false,
        alreadyProcessed: false,
        expiresAt: new Date(Date.now() + params.days * 86400000).toISOString(),
        error:
          'Payment succeeded, but server database sync is not configured yet. Please contact WhatsApp support with your reference.',
      };
    }

    const headers: Record<string, string> = {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    };

    try {
      // 1. Check if this Paystack reference was already processed (idempotency)
      let alreadyProcessed = false;
      const existingCheckRes = await fetch(
        `${supabaseUrl}/rest/v1/payments?reference=eq.${encodeURIComponent(
          params.reference
        )}&select=reference,status&limit=1`,
        { method: 'GET', headers }
      );
      if (existingCheckRes.ok) {
        const existingRows = (await existingCheckRes.json()) as Array<{
          reference?: string;
          status?: string;
        }>;
        if (
          Array.isArray(existingRows) &&
          existingRows.length > 0 &&
          String(existingRows[0]?.status || '').toLowerCase() === 'success'
        ) {
          alreadyProcessed = true;
        }
      }

      // 2. Upsert into public.payments
      const paymentUpsertRes = await fetch(
        `${supabaseUrl}/rest/v1/payments?on_conflict=reference`,
        {
          method: 'POST',
          headers: {
            ...headers,
            Prefer: 'resolution=merge-duplicates,return=minimal',
          },
          body: JSON.stringify({
            reference: params.reference,
            user_id: params.userId,
            plan: params.plan,
            amount_ngn: params.amountNgn,
            channel: 'paystack',
            status: 'success',
          }),
        }
      );

      if (!paymentUpsertRes.ok) {
        const errBody = await paymentUpsertRes.text().catch(() => '');
        console.error(
          `[NaijaPass Paystack] Failed to upsert payments (${paymentUpsertRes.status}):`,
          errBody.slice(0, 300)
        );
      }

      // 3. Read current profile expiry so repeat renewals extend cleanly
      let currentExpiresAtIso: string | null = null;
      const profileReadRes = await fetch(
        `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(
          params.userId
        )}&select=subscription_expires_at&limit=1`,
        { method: 'GET', headers }
      );
      if (profileReadRes.ok) {
        const rows = (await profileReadRes.json()) as Array<{
          subscription_expires_at?: string | null;
        }>;
        currentExpiresAtIso = rows[0]?.subscription_expires_at ?? null;
      }

      const nowMs = Date.now();
      const existingExpiryMs = currentExpiresAtIso
        ? Date.parse(currentExpiresAtIso)
        : Number.NaN;

      if (alreadyProcessed && Number.isFinite(existingExpiryMs) && existingExpiryMs > nowMs) {
        return {
          ok: true,
          alreadyProcessed: true,
          expiresAt: new Date(existingExpiryMs).toISOString(),
        };
      }

      const baseMs =
        Number.isFinite(existingExpiryMs) && existingExpiryMs > nowMs
          ? existingExpiryMs
          : nowMs;
      const newExpiresAtIso = new Date(
        baseMs + params.days * 24 * 60 * 60 * 1000
      ).toISOString();

      // 4. Upgrade public.profiles to Pro
      const profileUpdateRes = await fetch(
        `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(
          params.userId
        )}`,
        {
          method: 'PATCH',
          headers: {
            ...headers,
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            subscription_tier: 'pro',
            subscription_plan: params.plan,
            subscription_expires_at: newExpiresAtIso,
          }),
        }
      );

      if (!profileUpdateRes.ok) {
        const errBody = await profileUpdateRes.text().catch(() => '');
        console.error(
          `[NaijaPass Paystack] Failed to update profile (${profileUpdateRes.status}):`,
          errBody.slice(0, 300)
        );
        return {
          ok: false,
          alreadyProcessed: false,
          expiresAt: newExpiresAtIso,
          error:
            'Payment received, but could not activate your Pro profile automatically. Contact WhatsApp support with your reference.',
        };
      }

      // 5. Insert welcome Notification Bell alert (skip duplicate on repeat callback/webhook)
      if (!alreadyProcessed) {
        const planMeta = PAYSTACK_PLANS[params.plan];
        const formattedExpiry = new Date(newExpiresAtIso).toLocaleDateString(
          'en-NG',
          {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }
        );

        await fetch(`${supabaseUrl}/rest/v1/notifications`, {
          method: 'POST',
          headers: {
            ...headers,
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            user_id: params.userId,
            title: `${planMeta.label} Activated!`,
            message: `Your ₦${params.amountNgn.toLocaleString()} Paystack payment (${params.reference}) was confirmed. Unlimited Past Questions, 4-Subject UTME Mocks, AI Teacher & Study Assistant are active until ${formattedExpiry}.`,
            is_read: false,
          }),
        }).catch((notifyErr) => {
          console.error(
            '[NaijaPass Paystack] Welcome notification insert failed:',
            notifyErr
          );
        });
      }

      return {
        ok: true,
        alreadyProcessed,
        expiresAt: newExpiresAtIso,
      };
    } catch (err) {
      console.error('[NaijaPass Paystack] Supabase sync error:', err);
      return {
        ok: false,
        alreadyProcessed: false,
        expiresAt: new Date(Date.now() + params.days * 86400000).toISOString(),
        error: 'Could not reach NaijaPass Cloud to finish Pro activation.',
      };
    }
  }

  // Route 1: Initialize Paystack transaction
  app.post('/api/paystack/initialize', paystackRateLimiter, async (req, res) => {
    try {
      const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
      if (!secretKey) {
        res.status(503).json({
          error:
            'Paystack is not configured yet. Please use WhatsApp activation.',
        });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const email = sanitizeField(body.email, 160).toLowerCase();
      const userId = sanitizeField(body.userId, 80);
      const planId = resolvePaystackPlan(body.plan);

      if (!email || !isSafeEmail(email)) {
        res.status(400).json({ error: 'A valid student email is required.' });
        return;
      }
      if (!userId || !isSafeUserId(userId)) {
        res.status(400).json({
          error: 'Please sign in to your student account before checking out.',
        });
        return;
      }
      if (!planId) {
        res.status(400).json({
          error:
            'Invalid plan selected. Choose Weekly Pro (₦1,000), Monthly Pro (₦2,500), or 3-Month UTME Season Pass (₦6,000).',
        });
        return;
      }

      const planConfig = PAYSTACK_PLANS[planId];
      const origin = resolveSafeOrigin(req);
      const callbackUrl = `${origin}/dashboard?tab=subscription&paystack_ref=VERIFY`;

      const paystackRes = await fetch(
        'https://api.paystack.co/transaction/initialize',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email,
            amount: planConfig.amountKobo,
            currency: 'NGN',
            callback_url: callbackUrl,
            metadata: {
              userId,
              plan: planConfig.plan,
              days: planConfig.days,
            },
          }),
        }
      );

      const paystackJson = (await paystackRes.json().catch(() => ({}))) as {
        status?: boolean;
        message?: string;
        data?: {
          authorization_url?: string;
          reference?: string;
        };
      };

      const authUrl = paystackJson?.data?.authorization_url || '';
      const reference = paystackJson?.data?.reference || '';

      if (
        !paystackRes.ok ||
        !paystackJson.status ||
        !authUrl.startsWith('https://') ||
        !reference
      ) {
        console.error(
          '[NaijaPass Paystack] Initialize failed:',
          paystackRes.status,
          paystackJson?.message
        );
        res.status(502).json({
          error:
            paystackJson?.message ||
            'Could not initialize Paystack checkout. Please try again or use WhatsApp activation.',
        });
        return;
      }

      res.json({
        authorization_url: authUrl,
        reference,
      });
    } catch (err) {
      console.error('[NaijaPass Paystack] /api/paystack/initialize error:', err);
      res.status(500).json({
        error: 'Unable to start Paystack checkout right now. Please try again.',
      });
    }
  });

  // Route 2: Verify Paystack transaction and activate Pro
  app.get(
    '/api/paystack/verify/:reference',
    paystackRateLimiter,
    async (req, res) => {
      try {
        const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
        if (!secretKey) {
          res.status(503).json({
            error:
              'Paystack is not configured yet. Please use WhatsApp activation.',
          });
          return;
        }

        const reference = sanitizeField(req.params.reference, 120);
        if (!reference || !isSafePaystackReference(reference)) {
          res.status(400).json({ error: 'Invalid Paystack payment reference.' });
          return;
        }

        const verifyRes = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(
            reference
          )}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${secretKey}`,
            },
          }
        );

        const verifyJson = (await verifyRes.json().catch(() => ({}))) as {
          status?: boolean;
          message?: string;
          data?: {
            status?: string;
            amount?: number;
            reference?: string;
            metadata?: {
              userId?: string;
              plan?: string;
              days?: number;
            };
          };
        };

        const txData = verifyJson?.data;
        if (!verifyRes.ok || !verifyJson.status || !txData) {
          res.status(400).json({
            error:
              verifyJson?.message ||
              'Could not verify this Paystack transaction reference.',
          });
          return;
        }

        if (txData.status !== 'success') {
          res.status(402).json({
            error: `Payment status is "${txData.status || 'incomplete'}". Complete payment to activate Pro.`,
          });
          return;
        }

        const amountKobo = Number(txData.amount ?? 0);
        const amountNgn = Math.round(amountKobo / 100);
        const meta = txData.metadata || {};
        const userId = sanitizeField(meta.userId, 80);
        const resolvedPlan: PaystackPlanId =
          resolvePaystackPlan(meta.plan) ||
          resolvePaystackPlanByAmount(amountKobo);
        const planConfig = PAYSTACK_PLANS[resolvedPlan];

        // Server-side verification that amount paid covers selected plan
        if (amountKobo < planConfig.amountKobo) {
          res.status(400).json({
            error: 'Verified payment amount does not match the selected plan.',
          });
          return;
        }

        if (!userId || !isSafeUserId(userId)) {
          res.status(400).json({
            error:
              'Payment verified, but student account metadata was missing. Contact WhatsApp support with your reference.',
          });
          return;
        }

        const upgradeResult = await grantProAccessFromPaystack({
          reference: txData.reference || reference,
          userId,
          plan: resolvedPlan,
          amountNgn,
          days: planConfig.days,
        });

        if (!upgradeResult.ok) {
          res.status(500).json({
            error:
              upgradeResult.error ||
              'Payment confirmed, but Pro activation failed. Contact support.',
          });
          return;
        }

        res.json({
          ok: true,
          plan: resolvedPlan,
          amount_ngn: amountNgn,
          expires_at: upgradeResult.expiresAt,
        });
      } catch (err) {
        console.error('[NaijaPass Paystack] /api/paystack/verify error:', err);
        res.status(500).json({
          error: 'Could not verify Paystack payment right now.',
        });
      }
    }
  );

  // Route 3: Paystack Webhook (HMAC-SHA512 verified against raw body)
  app.post('/api/paystack/webhook', async (req, res) => {
    try {
      const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
      if (!secretKey) {
        res.status(503).json({ error: 'Paystack webhook not configured.' });
        return;
      }

      const rawSig = req.headers['x-paystack-signature'];
      const signature =
        typeof rawSig === 'string' ? rawSig.trim().toLowerCase() : '';
      const rawBody = (req as RawBodyRequest).rawBody;

      if (!signature || !rawBody || !/^[a-f0-9]{128}$/.test(signature)) {
        res.status(401).json({ error: 'Invalid Paystack signature.' });
        return;
      }

      const expectedHex = crypto
        .createHmac('sha512', secretKey)
        .update(rawBody)
        .digest('hex');

      const sigBuf = Buffer.from(signature, 'hex');
      const expectedBuf = Buffer.from(expectedHex, 'hex');

      if (
        sigBuf.length !== expectedBuf.length ||
        !crypto.timingSafeEqual(sigBuf, expectedBuf)
      ) {
        res.status(401).json({ error: 'Paystack signature mismatch.' });
        return;
      }

      const eventPayload = (req.body || {}) as {
        event?: string;
        data?: {
          status?: string;
          reference?: string;
          amount?: number;
          metadata?: {
            userId?: string;
            plan?: string;
            days?: number;
          };
        };
      };

      if (eventPayload.event === 'charge.success' && eventPayload.data) {
        const tx = eventPayload.data;
        const reference = sanitizeField(tx.reference, 120);
        const amountKobo = Number(tx.amount ?? 0);
        const amountNgn = Math.round(amountKobo / 100);
        const meta = tx.metadata || {};
        const userId = sanitizeField(meta.userId, 80);
        const resolvedPlan: PaystackPlanId =
          resolvePaystackPlan(meta.plan) ||
          resolvePaystackPlanByAmount(amountKobo);
        const planConfig = PAYSTACK_PLANS[resolvedPlan];

        if (
          reference &&
          isSafePaystackReference(reference) &&
          userId &&
          isSafeUserId(userId) &&
          amountKobo >= planConfig.amountKobo
        ) {
          await grantProAccessFromPaystack({
            reference,
            userId,
            plan: resolvedPlan,
            amountNgn,
            days: planConfig.days,
          });
        }
      }

      res.status(200).json({ received: true });
    } catch (err) {
      console.error('[NaijaPass Paystack] /api/paystack/webhook error:', err);
      res.status(500).json({ error: 'Webhook processing failed.' });
    }
  });

// Ensure unknown /api/* routes always return JSON instead of HTML
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Global JSON error-handling middleware so uncaught server errors never return HTML
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error('[NaijaPass Server] Unhandled API error:', err);
    if (res.headersSent) {
      return;
    }
    const isPayloadTooLarge =
      typeof err === 'object' &&
      err !== null &&
      (('type' in err && (err as { type?: unknown }).type === 'entity.too.large') ||
        ('status' in err && (err as { status?: unknown }).status === 413));
    if (isPayloadTooLarge) {
      res.status(413).json({
        error:
          'Your uploaded photo(s) exceed the server upload limit. Please attach up to 3 photos or try a clearer cropped shot.',
      });
      return;
    }
    const status =
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      typeof (err as { status?: unknown }).status === 'number' &&
      (err as { status: number }).status >= 400 &&
      (err as { status: number }).status < 600
        ? (err as { status: number }).status
        : 500;
    const message =
      err instanceof Error && err.message.trim()
        ? err.message.trim()
        : 'Internal server error.';
    res.status(status).json({ error: message });
  }
);

export async function startServer() {
  if (isProduction) {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        return res.sendFile(path.join(distDir, 'index.html'));
      }
      next();
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NaijaPass server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start NaijaPass server:', err);
    process.exit(1);
  });
}

export default app;
