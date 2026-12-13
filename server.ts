import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatGeminiError,
  generateActiveRecallFlashcards,
  generateCBTPracticeQuiz,
  generateLearningHierarchy,
  generateLessonDeepDive,
  generateTeacherLecture,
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

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

export const app = express();
app.use(express.json({ limit: '8mb' }));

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
      });

      res.json({ lecture });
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

  // 6. Real Past Questions Proxy (ALOC Nigerian Past Questions Archive + 24h Cache)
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

      const result = await fetchAlocPastQuestions({
        subject: subject.trim(),
        examType: normalizedBoard,
        year: typeof year === 'string' || typeof year === 'number' ? String(year) : undefined,
        questionCount:
          typeof questionCount === 'number' && Number.isFinite(questionCount)
            ? questionCount
            : 20,
        excludeIds: Array.isArray(excludeIds)
          ? excludeIds.filter((id): id is string => typeof id === 'string')
          : undefined,
        classLevel: isValidClassLevel(typeof classLevel === 'string' ? classLevel : null)
          ? classLevel
          : 'SS3',
      });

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

  // 7. On-Demand Gemini Teacher Explanation for Real Past Questions
  app.post('/api/cbt/explain-question', geminiRateLimiter, async (req, res) => {
    try {
      const {
        subject,
        question,
        options,
        correctOption,
        studentSelectedOption,
        sourceBadge,
      } = req.body || {};

      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({
          error: 'Question text is required to generate an explanation.',
        });
        return;
      }

      if (!options || typeof options !== 'object') {
        res.status(400).json({
          error: 'Question options (A–D) are required for explanation.',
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

      const parsedCorrect = validKey(correctOption);
      if (!parsedCorrect) {
        res.status(400).json({
          error: 'A valid correctOption (A, B, C, or D) is required.',
        });
        return;
      }

      const optsObj = options as Record<string, unknown>;
      const explanation = await explainPastQuestionWithGemini({
        subject:
          typeof subject === 'string' && subject.trim()
            ? subject.trim()
            : 'General Subject',
        question: question.trim(),
        options: {
          A: String(optsObj.A ?? ''),
          B: String(optsObj.B ?? ''),
          C: String(optsObj.C ?? ''),
          D: String(optsObj.D ?? ''),
        },
        correctOption: parsedCorrect,
        studentSelectedOption: validKey(studentSelectedOption),
        sourceBadge:
          typeof sourceBadge === 'string' ? sourceBadge.trim() : undefined,
      });

      res.json(explanation);
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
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
