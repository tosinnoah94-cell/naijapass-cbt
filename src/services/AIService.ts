import {
  AIProviderId,
  AIProviderMetadata,
  CBTQuestion,
  CBTOptionKey,
  HumanLecturerGuide,
  MistakeBankItem,
  StudyAssistantContext,
  StudyFlashcard,
  StudySummaryRecord,
  UploadedStudyFile,
} from '../types';
import { documentKnowledgeService } from './documentKnowledgeService';

export const SUPPORTED_AI_PROVIDERS: AIProviderMetadata[] = [
  {
    id: 'gemini',
    name: 'Gemini',
    vendor: 'Google',
    modelLabel: 'gemini-2.5-flash',
    personaTagline: 'Official Google Gemini Reasoning Engine',
  },
];

export interface SummariseNotesInput {
  context?: StudyAssistantContext;
  rawNotesText: string;
  uploadedFile?: UploadedStudyFile | null;
  scope?: 'entire-document' | 'specific-topic' | 'specific-subtopic';
  targetTopicId?: string;
  targetTopicTitle?: string;
  targetSubtopicTitle?: string;
}

export interface SourceMaterialGenerationOptions {
  sourceFile?: UploadedStudyFile | null;
  rawNotesText?: string;
  count?: number;
  scope?: 'entire-document' | 'specific-topic' | 'specific-subtopic';
  targetTopicId?: string;
  targetTopicTitle?: string;
  targetSubtopicTitle?: string;
}

const PROVIDER_API_KEY_STORAGE_PREFIX = 'naijapass_ai_provider_key_';
const GEMINI_STUDY_LIBRARY_KEY = 'naijapass_gemini_study_library_v1';
const GEMINI_MISTAKE_BANK_KEY = 'naijapass_gemini_mistake_bank_v1';

function getEnvGeminiApiKey(): string {
  try {
    const envObj = (import.meta as unknown as { env?: Record<string, string> })
      .env;
    if (envObj?.VITE_GEMINI_API_KEY) {
      return envObj.VITE_GEMINI_API_KEY.trim();
    }
  } catch {
    // Ignore env access error
  }
  return '';
}

async function callGeminiGenerateContent<T>(
  apiKey: string,
  systemInstruction: string,
  userPrompt: string
): Promise<T> {
  if (!apiKey || apiKey.trim().length < 10) {
    throw new Error(
      'Please enter your Google Gemini API key in the Study Assistant header (or set VITE_GEMINI_API_KEY in your .env file) so Gemini can teach this material.'
    );
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    apiKey.trim()
  )}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.3,
      },
    }),
  });

  if (!response.ok) {
    let errDetail = `HTTP ${response.status}`;
    try {
      const errJson = await response.json();
      errDetail = errJson?.error?.message || errDetail;
    } catch {
      // Ignore json parse error
    }
    throw new Error(`Gemini API Error: ${errDetail}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error('Gemini API returned an empty response.');
  }

  return JSON.parse(rawText) as T;
}

class AIServiceController {
  private activeProviderId: AIProviderId = 'gemini';

  getSupportedProviders(): AIProviderMetadata[] {
    return SUPPORTED_AI_PROVIDERS;
  }

  getActiveProviderId(): AIProviderId {
    return this.activeProviderId;
  }

  setActiveProvider(providerId: AIProviderId): void {
    this.activeProviderId = providerId;
  }

  getProviderApiKey(providerId: AIProviderId = 'gemini'): string {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem(
          `${PROVIDER_API_KEY_STORAGE_PREFIX}${providerId}`
        );
        if (saved && saved.trim()) return saved.trim();
      }
    } catch {
      // Ignore storage errors
    }
    return getEnvGeminiApiKey();
  }

  setProviderApiKey(providerId: AIProviderId, apiKey: string): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (apiKey.trim()) {
          window.localStorage.setItem(
            `${PROVIDER_API_KEY_STORAGE_PREFIX}${providerId}`,
            apiKey.trim()
          );
        } else {
          window.localStorage.removeItem(
            `${PROVIDER_API_KEY_STORAGE_PREFIX}${providerId}`
          );
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  hasConfiguredApiKey(): boolean {
    return this.getProviderApiKey('gemini').length >= 10;
  }

  // Platform Study Library Persistence
  getSavedStudyLibrary(): StudySummaryRecord[] {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(GEMINI_STUDY_LIBRARY_KEY);
        if (raw) return JSON.parse(raw) as StudySummaryRecord[];
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  }

  saveToStudyLibrary(record: StudySummaryRecord): StudySummaryRecord[] {
    const existing = this.getSavedStudyLibrary();
    const updated = [
      record,
      ...existing.filter((item) => item.id !== record.id),
    ].slice(0, 25);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          GEMINI_STUDY_LIBRARY_KEY,
          JSON.stringify(updated)
        );
      }
    } catch {
      // Ignore storage errors
    }
    return updated;
  }

  // Platform Mistake Bank Persistence for Gemini CBT Quizzes
  recordMistakeQuestion(
    question: CBTQuestion,
    selectedOption: CBTOptionKey
  ): MistakeBankItem[] {
    let existing: MistakeBankItem[] = [];
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(GEMINI_MISTAKE_BANK_KEY);
        if (raw) existing = JSON.parse(raw) as MistakeBankItem[];
      }
    } catch {
      // Ignore storage errors
    }

    const nowIso = new Date().toISOString();
    const dateLabel = new Date().toLocaleDateString();
    const idx = existing.findIndex((m) => m.questionId === question.id);

    if (idx >= 0) {
      existing[idx] = {
        ...existing[idx],
        lastSelectedOption: selectedOption,
        timesMissed: existing[idx].timesMissed + 1,
        lastAttemptedIso: nowIso,
        lastAttemptedDateLabel: dateLabel,
      };
    } else {
      existing.unshift({
        questionId: question.id,
        question,
        classLevel: question.classLevel,
        subject: question.subject,
        topic: question.topic,
        failureReason: 'incorrect',
        lastSelectedOption: selectedOption,
        timesMissed: 1,
        consecutiveCorrectReviews: 0,
        firstMissedIso: nowIso,
        lastAttemptedIso: nowIso,
        lastAttemptedDateLabel: dateLabel,
      });
    }

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          GEMINI_MISTAKE_BANK_KEY,
          JSON.stringify(existing.slice(0, 100))
        );
      }
    } catch {
      // Ignore storage errors
    }
    return existing;
  }

  private resolveVerifiedFile(
    uploadedFile?: UploadedStudyFile | null,
    rawNotesText?: string
  ): UploadedStudyFile {
    if (uploadedFile) {
      const diag =
        uploadedFile.extractionDiagnostics ||
        documentKnowledgeService.evaluateExtractionDiagnostics(
          uploadedFile.content
        );
      if (!diag.passed) {
        throw new Error(diag.failureReason || 'Document extraction failed.');
      }
      return {
        ...uploadedFile,
        extractionDiagnostics: diag,
      };
    }

    if (rawNotesText && rawNotesText.trim().length > 0) {
      const { fileRecord, diagnostics } =
        documentKnowledgeService.createVerifiedTextDocument(rawNotesText);
      if (!diagnostics.passed) {
        throw new Error(
          diagnostics.failureReason || 'Document extraction failed.'
        );
      }
      return fileRecord;
    }

    throw new Error(
      'Document extraction failed. No verified document content is available.'
    );
  }

  // 1. Send Selected Scope Directly to Gemini for Live Teaching
  async summariseNotes(
    input: SummariseNotesInput
  ): Promise<StudySummaryRecord> {
    const verifiedFile = this.resolveVerifiedFile(
      input.uploadedFile,
      input.rawNotesText
    );
    const apiKey = this.getProviderApiKey('gemini');

    const selectedTopicObj = verifiedFile.allDetectedTopics?.find(
      (t) => t.id === input.targetTopicId
    );
    const targetTopicTitle =
      input.targetTopicTitle || selectedTopicObj?.title || '';
    const targetSubtopicTitle = input.targetSubtopicTitle || '';

    const { scopeLabel, selectedTextContent, hierarchyContextSummary } =
      documentKnowledgeService.extractScopedContentForGemini(verifiedFile, {
        scope: input.scope,
        targetTopicTitle,
        targetSubtopicTitle,
      });

    const systemInstruction = `You are an expert university and secondary school lecturer teaching a student on the NaijaPass learning platform.
Your job is to genuinely teach the selected material so the student understands it better than the raw notes.
Do NOT merely parrot or copy-paste the raw text. Think beyond the notes:
1. Explain the core concepts clearly and intuitively.
2. Explain why students commonly get confused and what misconceptions they hold.
3. Expose examiner tricks and traps that appear in WAEC, NECO, JAMB, and university exams.
4. Give concrete real-life applications and comparisons between look-alike concepts.
5. Include "teacherInsights" that provide high-value insights beyond the literal wording of the notes.

Return a valid JSON object matching this exact schema:
{
  "lecturerIntro": "Welcoming overview of what you are teaching in this session.",
  "topicLessons": [
    {
      "topicId": "string",
      "topicTitle": "string",
      "academicCategory": "Concept",
      "conceptExplanation": "Thorough, clear explanation teaching the concept, governing principles, and formulas.",
      "keyFormulasAndDerivations": ["Formula or key rule 1", "Formula or key rule 2"],
      "whyStudentsGetConfused": "Why students struggle with or misread this concept.",
      "commonMisconceptions": "False assumptions students make and the truth.",
      "examinerTricks": "How exam questions set traps or distractors on this topic.",
      "realLifeApplications": "Concrete real-world example illustrating how this works.",
      "whatCanAppearInExams": "Specific question types and scenarios to expect in exams.",
      "compareSimilarConcepts": "Direct side-by-side contrast with a similar or easily confused concept.",
      "studyTips": "Actionable study tip or problem-solving strategy."
    }
  ],
  "teacherInsights": [
    {
      "topic": "string",
      "beyondTheNotesInsights": [
        "Deep insight 1 beyond the literal wording of the notes",
        "Deep insight 2 beyond the literal wording of the notes"
      ]
    }
  ]
}`;

    const userPrompt = `Document Title: ${verifiedFile.title}
Detected Subject: ${verifiedFile.detectedSubject || 'Academic Study'}
Selected Teaching Scope: ${scopeLabel}

Document Learning Hierarchy Context:
${hierarchyContextSummary}

Selected Content from Document to Teach:
${selectedTextContent}`;

    const geminiResult = await callGeminiGenerateContent<{
      lecturerIntro: string;
      topicLessons: HumanLecturerGuide['topicLessons'];
      teacherInsights: HumanLecturerGuide['teacherInsights'];
    }>(apiKey, systemInstruction, userPrompt);

    const lecturerGuide: HumanLecturerGuide = {
      teachingScope: input.scope || 'entire-document',
      selectedTopicId: input.targetTopicId,
      lecturerIntro: geminiResult.lecturerIntro,
      topicLessons: (geminiResult.topicLessons || []).map((lesson, idx) => ({
        ...lesson,
        topicId:
          lesson.topicId || input.targetTopicId || `gemini-topic-${idx + 1}`,
        parentSubject: verifiedFile.detectedSubject,
      })),
      teacherInsights: geminiResult.teacherInsights || [],
    };

    return {
      id: `sum-gemini-${Date.now()}`,
      mode: 'note-summary',
      studyMode: 'document',
      providerId: 'gemini',
      detectedSubject: verifiedFile.detectedSubject,
      detectedTopics: lecturerGuide.topicLessons.map((t) => t.topicTitle),
      sourceFileId: verifiedFile.id,
      sourceFileTitle: verifiedFile.title,
      title: `${verifiedFile.title} — ${scopeLabel}`,
      overview: `Taught live by Google Gemini (gemini-2.5-flash) • ${scopeLabel}`,
      shortSummary: lecturerGuide.lecturerIntro,
      lecturerGuide,
      keyTakeaways: lecturerGuide.topicLessons.map(
        (t) => `${t.topicTitle}: ${t.studyTips}`
      ),
      detailedSections: lecturerGuide.topicLessons.map((t) => ({
        heading: t.topicTitle,
        body: t.conceptExplanation,
      })),
      revisionChecklist: lecturerGuide.topicLessons.map((t) => t.studyTips),
      examTips: lecturerGuide.topicLessons.map((t) => t.examinerTricks),
      createdAtIso: new Date().toISOString(),
    };
  }

  // 2. Send Selected Scope Directly to Gemini for CBT Practice Questions
  async generatePracticeQuestions(
    _context: StudyAssistantContext,
    options?: SourceMaterialGenerationOptions
  ): Promise<CBTQuestion[]> {
    const verifiedFile = this.resolveVerifiedFile(
      options?.sourceFile,
      options?.rawNotesText
    );
    const apiKey = this.getProviderApiKey('gemini');
    const count = options?.count ?? 6;

    const selectedTopicObj = verifiedFile.allDetectedTopics?.find(
      (t) => t.id === options?.targetTopicId
    );
    const targetTopicTitle =
      options?.targetTopicTitle || selectedTopicObj?.title || '';
    const targetSubtopicTitle = options?.targetSubtopicTitle || '';

    const { scopeLabel, selectedTextContent } =
      documentKnowledgeService.extractScopedContentForGemini(verifiedFile, {
        scope: options?.scope,
        targetTopicTitle,
        targetSubtopicTitle,
      });

    const systemInstruction = `You are an expert examination setter for WAEC, JAMB, and university CBT exams.
Based on the provided study material (${scopeLabel}), generate ${count} high-quality multiple-choice CBT questions that test conceptual understanding, problem-solving, and common examiner traps.
Return a strict JSON object matching this exact schema:
{
  "questions": [
    {
      "topic": "Specific topic name",
      "difficulty": "medium",
      "questionText": "Clear, rigorous exam question stem",
      "options": {
        "A": "Option A text",
        "B": "Option B text",
        "C": "Option C text",
        "D": "Option D text"
      },
      "correctOption": "A",
      "explanation": "Detailed teacher explanation of why the correct option is right and why common distractors are wrong."
    }
  ]
}`;

    const userPrompt = `Subject: ${verifiedFile.detectedSubject || 'Academic Study'}
Scope: ${scopeLabel}
Number of Questions: ${count}

Source Material:
${selectedTextContent}`;

    const res = await callGeminiGenerateContent<{
      questions: {
        topic: string;
        difficulty?: 'easy' | 'medium' | 'hard';
        questionText: string;
        options: Record<CBTOptionKey, string>;
        correctOption: CBTOptionKey;
        explanation: string;
      }[];
    }>(apiKey, systemInstruction, userPrompt);

    return (res.questions || []).map((q, idx) => ({
      id: `gem-cbt-${Date.now()}-${idx + 1}`,
      classLevel: 'SS3',
      subject: verifiedFile.detectedSubject || verifiedFile.title,
      topic:
        q.topic ||
        targetSubtopicTitle ||
        targetTopicTitle ||
        verifiedFile.title,
      difficulty: q.difficulty || 'medium',
      estimatedTime: 60,
      questionText: q.questionText,
      options: q.options,
      correctOption: q.correctOption,
      correctAnswer: q.correctOption,
      explanation: q.explanation,
    }));
  }

  // 3. Send Selected Scope Directly to Gemini for Active-Recall Flashcards
  async generateFlashcards(
    _context: StudyAssistantContext,
    options?: SourceMaterialGenerationOptions
  ): Promise<StudyFlashcard[]> {
    const verifiedFile = this.resolveVerifiedFile(
      options?.sourceFile,
      options?.rawNotesText
    );
    const apiKey = this.getProviderApiKey('gemini');
    const count = options?.count ?? 8;

    const selectedTopicObj = verifiedFile.allDetectedTopics?.find(
      (t) => t.id === options?.targetTopicId
    );
    const targetTopicTitle =
      options?.targetTopicTitle || selectedTopicObj?.title || '';
    const targetSubtopicTitle = options?.targetSubtopicTitle || '';

    const { scopeLabel, selectedTextContent } =
      documentKnowledgeService.extractScopedContentForGemini(verifiedFile, {
        scope: options?.scope,
        targetTopicTitle,
        targetSubtopicTitle,
      });

    const systemInstruction = `You are an expert tutor creating active-recall flashcards for a student studying ${scopeLabel}.
Create ${count} flashcards that test deep conceptual understanding, real-world application, concept comparisons, and exam traps.
Return a strict JSON object matching this exact schema:
{
  "cards": [
    {
      "frontPrompt": "Clear active-recall question or scenario prompt",
      "backAnswer": "Concise, insightful teacher explanation"
    }
  ]
}`;

    const userPrompt = `Subject: ${verifiedFile.detectedSubject || 'Academic Study'}
Scope: ${scopeLabel}
Number of Flashcards: ${count}

Source Material:
${selectedTextContent}`;

    const res = await callGeminiGenerateContent<{
      cards: { frontPrompt: string; backAnswer: string }[];
    }>(apiKey, systemInstruction, userPrompt);

    const nowIso = new Date().toISOString();
    return (res.cards || []).map((c, idx) => ({
      id: `gem-fc-${Date.now()}-${idx + 1}`,
      studyMode: 'document',
      providerId: 'gemini',
      detectedSubject: verifiedFile.detectedSubject,
      topic: targetSubtopicTitle || targetTopicTitle || verifiedFile.title,
      sourceFileId: verifiedFile.id,
      sourceFileTitle: verifiedFile.title,
      frontPrompt: c.frontPrompt,
      backAnswer: c.backAnswer,
      confidenceLevel: 'learning',
      createdAtIso: nowIso,
    }));
  }

  async explainTopic(
    context: StudyAssistantContext,
    sourceFile?: UploadedStudyFile | null
  ): Promise<StudySummaryRecord> {
    return this.summariseNotes({
      context,
      rawNotesText: sourceFile?.content || '',
      uploadedFile: sourceFile,
      scope: 'specific-topic',
      targetTopicTitle: context.topic,
    });
  }

  async generateRevisionNotes(
    context: StudyAssistantContext,
    sourceFile?: UploadedStudyFile | null
  ): Promise<StudySummaryRecord> {
    return this.summariseNotes({
      context,
      rawNotesText: sourceFile?.content || '',
      uploadedFile: sourceFile,
      scope: 'entire-document',
    });
  }
}

export const aiService = new AIServiceController();