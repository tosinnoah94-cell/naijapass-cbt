import {
  CBTOptionKey,
  CBTQuestion,
  ClassLevelId,
  LessonDeepDiveNote,
  OriginalWorkedExample,
  QuestionDifficulty,
  StudyFlashcard,
  StudyScopeType,
  StudySummaryRecord,
  StudyTeacherLecture,
  SubjectLearningHierarchy,
  UploadedStudyFile,
} from '../types';
import { storageService } from './storageService';
import {
  formatFriendlyAiError,
  FRIENDLY_AI_BUSY_MESSAGE,
  FRIENDLY_AI_TIMEOUT_MESSAGE,
} from '../utils/aiErrorFormatting';

async function postStudyApi<T>(
  endpoint: string,
  payload: Record<string, unknown>
): Promise<T> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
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
      if (response.status === 504 || response.status === 408) {
        throw new Error(FRIENDLY_AI_TIMEOUT_MESSAGE);
      }
      if (response.status === 413) {
        throw new Error(
          'Your uploaded photo(s) exceed the server upload limit. Please attach up to 3 photos or retake a clearer shot.'
        );
      }
      if (response.status === 429) {
        throw new Error(
          'Too many requests. Please wait a moment before trying again.'
        );
      }
      if (!response.ok) {
        throw new Error(
          formatFriendlyAiError(rawText, {
            statusCode: response.status,
            fallbackMessage:
              'AI Teacher is temporarily unavailable — please tap Retry in a few seconds.',
          })
        );
      }
      throw new Error(
        'Study server returned an unexpected non-JSON response. Please refresh and try again.'
      );
    }
  }

  if (response.status === 503) {
    throw new Error(FRIENDLY_AI_BUSY_MESSAGE);
  }

  if (response.status === 504 || response.status === 408) {
    throw new Error(FRIENDLY_AI_TIMEOUT_MESSAGE);
  }

  if (response.status === 429) {
    const retrySeconds =
      parsed && typeof parsed.retryAfterSeconds === 'number'
        ? Math.max(1, Math.ceil(parsed.retryAfterSeconds))
        : Number(response.headers.get('Retry-After') || '0');
    const baseMsg = formatFriendlyAiError(
      parsed && typeof parsed.error === 'string' ? parsed.error : '',
      {
        fallbackMessage:
          'Too many requests. Please wait a moment before trying again.',
      }
    );
    if (retrySeconds > 0) {
      const waitLabel =
        retrySeconds >= 60
          ? `about ${Math.ceil(retrySeconds / 60)} minute${
              Math.ceil(retrySeconds / 60) === 1 ? '' : 's'
            }`
          : `${retrySeconds} second${retrySeconds === 1 ? '' : 's'}`;
      throw new Error(`${baseMsg} (Try again in ${waitLabel}.)`);
    }
    throw new Error(baseMsg);
  }

  if (!response.ok) {
    const cleanErr = formatFriendlyAiError(
      parsed?.error ?? parsed ?? rawText,
      {
        statusCode: response.status,
        fallbackMessage:
          'AI Teacher could not complete this request right now. Please tap Retry in a few seconds.',
      }
    );
    throw new Error(cleanErr);
  }

  if (!parsed) {
    throw new Error('Study server returned an empty response.');
  }

  return parsed as T;
}

function stableHash(input: string): string {
  let hash = 2166136261;
  const normalized = input.toLowerCase().replace(/\s+/g, ' ').trim();
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function normalizeOptionKey(raw: string): CBTOptionKey {
  const upper = (raw || 'A').trim().toUpperCase().charAt(0);
  if (upper === 'A' || upper === 'B' || upper === 'C' || upper === 'D') {
    return upper;
  }
  return 'A';
}

function normalizeDifficulty(raw: string): QuestionDifficulty {
  const lower = (raw || 'medium').trim().toLowerCase();
  if (lower === 'easy' || lower === 'medium' || lower === 'hard') {
    return lower;
  }
  return 'medium';
}

interface HierarchyApiResponse {
  hierarchy: SubjectLearningHierarchy;
}

interface LectureApiResponse {
  lecture: {
    title: string;
    overview: string;
    shortSummary: string;
    lecturerIntro: string;
    scope: StudyScopeType;
    scopeLabel: string;
    subject: string;
    lessons: StudyTeacherLecture['lessons'];
    keyTakeaways: string[];
    revisionChecklist: string[];
    examTips: string[];
    quickFlashcards?: {
      frontPrompt: string;
      backAnswer: string;
      topic: string;
    }[];
    masteryQuiz?: {
      topic: string;
      difficulty: string;
      questionText: string;
      optionA: string;
      optionB: string;
      optionC: string;
      optionD: string;
      correctOption: string;
      explanation: string;
    }[];
  };
}

interface FlashcardsApiResponse {
  cards: {
    frontPrompt: string;
    backAnswer: string;
    topic: string;
  }[];
}

interface QuizApiResponse {
  questions: {
    topic: string;
    difficulty: string;
    questionText: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctOption: string;
    explanation: string;
  }[];
}

export interface StudyScopeRequest {
  sourceFile?: UploadedStudyFile | null;
  subject: string;
  classLevel?: ClassLevelId;
  scope: StudyScopeType;
  topicTitle?: string;
  subtopicTitle?: string;
  count?: number;
  focusQuestionText?: string;
  focusCorrectAnswer?: string;
  includePracticePack?: boolean;
}

export const studyGeminiClient = {
  async extractLearningHierarchy(params: {
    fullText: string;
    documentTitle: string;
    pageCount?: number;
  }): Promise<SubjectLearningHierarchy> {
    const data = await postStudyApi<HierarchyApiResponse>(
      '/api/study/hierarchy',
      {
        fullText: params.fullText,
        documentTitle: params.documentTitle,
        pageCount: params.pageCount,
      }
    );
    if (!data.hierarchy || !Array.isArray(data.hierarchy.topics)) {
      throw new Error('Gemini did not return a valid topic hierarchy.');
    }
    return data.hierarchy;
  },

  async generateLecture(params: StudyScopeRequest): Promise<{
    summaryRecord: StudySummaryRecord;
    savedLibrary: StudySummaryRecord[];
    quickFlashcards: StudyFlashcard[];
    masteryQuiz: CBTQuestion[];
  }> {
    const data = await postStudyApi<LectureApiResponse>('/api/study/lecture', {
      fullText: params.sourceFile?.content,
      documentTitle: params.sourceFile?.title,
      subject: params.subject,
      classLevel: params.classLevel || 'SS3',
      scope: params.scope,
      topicTitle: params.topicTitle,
      subtopicTitle: params.subtopicTitle,
      focusQuestionText: params.focusQuestionText,
      focusCorrectAnswer: params.focusCorrectAnswer,
      includePracticePack: params.includePracticePack,
    });

    const lecture = data.lecture;
    const isDocument = Boolean(params.sourceFile);
    const nowIso = new Date().toISOString();
    const classLevel: ClassLevelId = params.classLevel || 'SS3';

    const summaryRecord: StudySummaryRecord = {
      id: `study-lec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      mode:
        params.scope === 'entire-document'
          ? 'note-summary'
          : 'topic-explanation',
      studyMode: isDocument ? 'document' : 'curriculum',
      classLevel,
      subject: lecture.subject || params.subject,
      topic:
        params.subtopicTitle ||
        params.topicTitle ||
        params.sourceFile?.title ||
        params.subject,
      detectedSubject: lecture.subject || params.subject,
      detectedTopics: lecture.lessons.map((l) => l.topicTitle),
      sourceFileId: params.sourceFile?.id,
      sourceFileTitle: params.sourceFile?.title,
      title: lecture.title || `${params.subject} Study Lecture`,
      overview: lecture.overview || lecture.shortSummary || '',
      shortSummary: lecture.shortSummary || lecture.overview || '',
      teacherLecture: {
        scope: lecture.scope,
        scopeLabel: lecture.scopeLabel,
        subject: lecture.subject || params.subject,
        lecturerIntro: lecture.lecturerIntro || '',
        lessons: lecture.lessons || [],
      },
      keyTakeaways: Array.isArray(lecture.keyTakeaways)
        ? lecture.keyTakeaways
        : [],
      detailedSections: (lecture.lessons || []).map((lesson) => ({
        heading: lesson.topicTitle,
        body: lesson.conceptExplanation,
      })),
      revisionChecklist: Array.isArray(lecture.revisionChecklist)
        ? lecture.revisionChecklist
        : [],
      examTips: Array.isArray(lecture.examTips) ? lecture.examTips : [],
      createdAtIso: nowIso,
    };

    const quickFlashcards: StudyFlashcard[] = (
      lecture.quickFlashcards || []
    ).map((card, idx) => ({
      id: `ai-card-${Date.now()}-${idx}`,
      studyMode: isDocument ? 'document' : 'curriculum',
      classLevel,
      subject: params.subject,
      topic:
        card.topic ||
        params.subtopicTitle ||
        params.topicTitle ||
        params.subject,
      detectedSubject: params.subject,
      sourceFileId: params.sourceFile?.id,
      sourceFileTitle: params.sourceFile?.title,
      frontPrompt: card.frontPrompt,
      backAnswer: card.backAnswer,
      confidenceLevel: 'learning',
      createdAtIso: nowIso,
    }));

    const masteryQuiz: CBTQuestion[] = (lecture.masteryQuiz || []).map(
      (raw) => {
        const topic =
          raw.topic?.trim() ||
          params.subtopicTitle ||
          params.topicTitle ||
          params.subject;
        const correctOption = normalizeOptionKey(raw.correctOption);
        const id = `study-cbt-${stableHash(
          `${classLevel}|${params.subject}|${topic}|${raw.questionText}`
        )}`;
        return {
          id,
          classLevel,
          subject: params.subject,
          topic,
          difficulty: normalizeDifficulty(raw.difficulty),
          estimatedTime: 45,
          questionText: raw.questionText.trim(),
          options: {
            A: raw.optionA.trim(),
            B: raw.optionB.trim(),
            C: raw.optionC.trim(),
            D: raw.optionD.trim(),
          },
          correctOption,
          correctAnswer: correctOption,
          explanation: raw.explanation.trim(),
        };
      }
    );

    const savedLibrary = storageService.saveStudySummary(summaryRecord);
    return { summaryRecord, savedLibrary, quickFlashcards, masteryQuiz };
  },

  async analyzeStudyImages(params: {
    images: Array<{
      mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
      data: string;
    }>;
    subject?: string;
    classLevel?: ClassLevelId;
    topic?: string;
    sourceLabel?: string;
  }): Promise<{
    summaryRecord: StudySummaryRecord;
    savedLibrary: StudySummaryRecord[];
    quickFlashcards: StudyFlashcard[];
    masteryQuiz: CBTQuestion[];
    detectedSubject: string;
    detectedTopic: string;
  }> {
    const data = await postStudyApi<{
      lecture: StudyTeacherLecture & {
        title: string;
        overview: string;
        shortSummary: string;
        keyTakeaways: string[];
        revisionChecklist: string[];
        examTips: string[];
        detectedSubject?: string;
        detectedTopic?: string;
        quickFlashcards?: {
          frontPrompt: string;
          backAnswer: string;
          topic: string;
        }[];
        masteryQuiz?: {
          topic: string;
          difficulty: string;
          questionText: string;
          optionA: string;
          optionB: string;
          optionC: string;
          optionD: string;
          correctOption: string;
          explanation: string;
        }[];
      };
    }>('/api/study/analyze-images', {
      images: params.images,
      subject: params.subject?.trim() || undefined,
      classLevel: params.classLevel || 'SS3',
      topic: params.topic?.trim() || undefined,
    });

    const lecture = data.lecture;
    const nowIso = new Date().toISOString();
    const classLevel: ClassLevelId = params.classLevel || 'SS3';
    const resolvedSubject =
      lecture.detectedSubject?.trim() ||
      lecture.subject?.trim() ||
      params.subject?.trim() ||
      'General Studies';
    const resolvedTopic =
      lecture.detectedTopic?.trim() ||
      params.topic?.trim() ||
      lecture.lessons?.[0]?.topicTitle?.trim() ||
      lecture.title?.trim() ||
      'Photo Study Notes';
    const sourceTitle =
      params.sourceLabel?.trim() ||
      (params.images.length === 1
        ? 'Photo / Screenshot Notes (1 image)'
        : `Photo / Screenshot Notes (${params.images.length} images)`);

    // Save strictly text-based lesson summary — never store raw base64 images in localStorage
    const summaryRecord: StudySummaryRecord = {
      id: `study-img-lec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      mode: 'note-summary',
      studyMode: 'document',
      classLevel,
      subject: resolvedSubject,
      topic: resolvedTopic,
      detectedSubject: resolvedSubject,
      detectedTopics: (lecture.lessons || []).map((l) => l.topicTitle),
      sourceFileTitle: sourceTitle,
      title: lecture.title || `${resolvedSubject}: ${resolvedTopic}`,
      overview: lecture.overview || lecture.shortSummary || '',
      shortSummary: lecture.shortSummary || lecture.overview || '',
      teacherLecture: {
        scope: 'entire-document',
        scopeLabel: lecture.scopeLabel || `Photo Notes: ${resolvedTopic}`,
        subject: resolvedSubject,
        lecturerIntro: lecture.lecturerIntro || '',
        lessons: lecture.lessons || [],
      },
      keyTakeaways: Array.isArray(lecture.keyTakeaways)
        ? lecture.keyTakeaways
        : [],
      detailedSections: (lecture.lessons || []).map((lesson) => ({
        heading: lesson.topicTitle,
        body: lesson.conceptExplanation,
      })),
      revisionChecklist: Array.isArray(lecture.revisionChecklist)
        ? lecture.revisionChecklist
        : [],
      examTips: Array.isArray(lecture.examTips) ? lecture.examTips : [],
      createdAtIso: nowIso,
    };

    const quickFlashcards: StudyFlashcard[] = (
      lecture.quickFlashcards || []
    ).map((card, idx) => ({
      id: `ai-img-card-${Date.now()}-${idx}`,
      studyMode: 'document',
      classLevel,
      subject: resolvedSubject,
      topic: card.topic || resolvedTopic,
      detectedSubject: resolvedSubject,
      sourceFileTitle: sourceTitle,
      frontPrompt: card.frontPrompt,
      backAnswer: card.backAnswer,
      confidenceLevel: 'learning',
      createdAtIso: nowIso,
    }));

    const masteryQuiz: CBTQuestion[] = (lecture.masteryQuiz || []).map(
      (raw) => {
        const topic = raw.topic?.trim() || resolvedTopic;
        const correctOption = normalizeOptionKey(raw.correctOption);
        const id = `study-img-cbt-${stableHash(
          `${classLevel}|${resolvedSubject}|${topic}|${raw.questionText}`
        )}`;
        return {
          id,
          classLevel,
          subject: resolvedSubject,
          topic,
          difficulty: normalizeDifficulty(raw.difficulty),
          estimatedTime: 45,
          questionText: raw.questionText.trim(),
          options: {
            A: raw.optionA.trim(),
            B: raw.optionB.trim(),
            C: raw.optionC.trim(),
            D: raw.optionD.trim(),
          },
          correctOption,
          correctAnswer: correctOption,
          explanation: raw.explanation.trim(),
        };
      }
    );

    const savedLibrary = storageService.saveStudySummary(summaryRecord);
    return {
      summaryRecord,
      savedLibrary,
      quickFlashcards,
      masteryQuiz,
      detectedSubject: resolvedSubject,
      detectedTopic: resolvedTopic,
    };
  },

  async explainLessonDeeper(params: {
    subject: string;
    topicTitle: string;
    subtopicTitle?: string;
    classLevel?: ClassLevelId;
    sourceFile?: UploadedStudyFile | null;
    studentQuestion?: string;
    existingExampleTitles?: string[];
  }): Promise<LessonDeepDiveNote> {
    const data = await postStudyApi<{
      deepDive: {
        deeperExplanation: string;
        newWorkedExample: OriginalWorkedExample;
      };
    }>('/api/study/explain-deeper', {
      subject: params.subject,
      topicTitle: params.topicTitle,
      subtopicTitle: params.subtopicTitle,
      classLevel: params.classLevel || 'SS3',
      fullText: params.sourceFile?.content,
      studentQuestion: params.studentQuestion,
      existingExampleTitles: params.existingExampleTitles,
    });

    if (!data.deepDive?.deeperExplanation || !data.deepDive?.newWorkedExample) {
      throw new Error('Gemini did not return a complete deeper explanation.');
    }

    return {
      id: `deep-dive-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      studentQuestion: params.studentQuestion?.trim() || undefined,
      deeperExplanation: data.deepDive.deeperExplanation,
      newWorkedExample: data.deepDive.newWorkedExample,
      createdAtIso: new Date().toISOString(),
    };
  },

  saveUpdatedLecture(summaryRecord: StudySummaryRecord): StudySummaryRecord[] {
    return storageService.saveStudySummary(summaryRecord);
  },

  async generateFlashcards(
    params: StudyScopeRequest
  ): Promise<StudyFlashcard[]> {
    const data = await postStudyApi<FlashcardsApiResponse>(
      '/api/study/flashcards',
      {
        fullText: params.sourceFile?.content,
        documentTitle: params.sourceFile?.title,
        subject: params.subject,
        classLevel: params.classLevel || 'SS3',
        scope: params.scope,
        topicTitle: params.topicTitle,
        subtopicTitle: params.subtopicTitle,
        count: params.count || 8,
      }
    );

    const isDocument = Boolean(params.sourceFile);
    const nowIso = new Date().toISOString();

    return (data.cards || []).map((card, idx) => ({
      id: `ai-card-${Date.now()}-${idx}`,
      studyMode: isDocument ? 'document' : 'curriculum',
      classLevel: params.classLevel || 'SS3',
      subject: params.subject,
      topic:
        card.topic ||
        params.subtopicTitle ||
        params.topicTitle ||
        params.sourceFile?.title ||
        params.subject,
      detectedSubject: params.subject,
      sourceFileId: params.sourceFile?.id,
      sourceFileTitle: params.sourceFile?.title,
      frontPrompt: card.frontPrompt,
      backAnswer: card.backAnswer,
      confidenceLevel: 'learning',
      createdAtIso: nowIso,
    }));
  },

  async generatePracticeQuiz(
    params: StudyScopeRequest
  ): Promise<CBTQuestion[]> {
    const data = await postStudyApi<QuizApiResponse>('/api/study/quiz', {
      fullText: params.sourceFile?.content,
      documentTitle: params.sourceFile?.title,
      subject: params.subject,
      classLevel: params.classLevel || 'SS3',
      scope: params.scope,
      topicTitle: params.topicTitle,
      subtopicTitle: params.subtopicTitle,
      count: params.count || 6,
    });

    const classLevel: ClassLevelId = params.classLevel || 'SS3';
    const subject = params.subject;

    return (data.questions || []).map((raw) => {
      const topic =
        raw.topic?.trim() ||
        params.subtopicTitle ||
        params.topicTitle ||
        params.sourceFile?.title ||
        subject;
      const correctOption = normalizeOptionKey(raw.correctOption);
      const id = `study-cbt-${stableHash(
        `${classLevel}|${subject}|${topic}|${raw.questionText}`
      )}`;

      return {
        id,
        classLevel,
        subject,
        topic,
        difficulty: normalizeDifficulty(raw.difficulty),
        estimatedTime: 45,
        questionText: raw.questionText.trim(),
        options: {
          A: raw.optionA.trim(),
          B: raw.optionB.trim(),
          C: raw.optionC.trim(),
          D: raw.optionD.trim(),
        },
        correctOption,
        correctAnswer: correctOption,
        explanation: raw.explanation.trim(),
      };
    });
  },

  recordQuizMistake(question: CBTQuestion, selectedOption: CBTOptionKey): void {
    if (selectedOption === question.correctOption) {
      return;
    }
    storageService.captureExamMistakes([question], {
      [question.id]: selectedOption,
    });
  },
};
