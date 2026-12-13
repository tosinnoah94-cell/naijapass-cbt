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
  generateTeacherLecture,
} from './server/geminiStudyServer.ts';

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
