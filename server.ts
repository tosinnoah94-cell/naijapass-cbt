import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  formatGeminiError,
  generateActiveRecallFlashcards,
  generateCBTPracticeQuiz,
  generateLearningHierarchy,
  generateLessonDeepDive,
  generateTeacherLecture,
} from './server/geminiStudyServer.ts';
import { generateDynamicCbtExam } from './server/geminiCbtServer.ts';
import { isValidClassLevel } from './src/data/curriculumData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  // Health endpoint for verifying server & Gemini readiness
  app.get('/api/study/health', (_req, res) => {
    res.json({
      ok: true,
      model: 'gemini-3.5-flash-lite',
      geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    });
  });

  // 1. Document Learning Hierarchy Extraction
  app.post('/api/study/hierarchy', async (req, res) => {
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
  app.post('/api/study/lecture', async (req, res) => {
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
  app.post('/api/study/explain-deeper', async (req, res) => {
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
  app.post('/api/study/flashcards', async (req, res) => {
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
  app.post('/api/study/quiz', async (req, res) => {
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
  app.post('/api/cbt/generate', async (req, res) => {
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

  // Ensure unknown /api/* routes always return JSON instead of HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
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

startServer().catch((err) => {
  console.error('Failed to start NaijaPass server:', err);
  process.exit(1);
});
