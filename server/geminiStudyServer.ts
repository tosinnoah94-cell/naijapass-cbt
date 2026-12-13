import { GoogleGenAI, Type } from '@google/genai';

const GEMINI_MODEL = 'gemini-3.5-flash-lite';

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
    throw new Error('Gemini returned an empty response. Please try again.');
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
    throw new Error(
      'Gemini returned an unreadable response format. Please retry.'
    );
  }
}

async function generateWithRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 3
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        /\b(429|500|502|503|504|UNAVAILABLE|DEADLINE_EXCEEDED|fetch failed|ECONNRESET)\b/i.test(
          msg
        );
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

export function formatGeminiError(err: unknown): {
  status: number;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err);

  if (/GEMINI_API_KEY is not configured/i.test(raw)) {
    return {
      status: 500,
      message:
        'Gemini API key is not configured. Open Settings > Secrets to attach your GEMINI_API_KEY.',
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(raw)) {
    return {
      status: 403,
      message:
        'Your Gemini API key was rejected (403/API_KEY_INVALID). Please check or select a valid key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|\b429\b/i.test(raw)) {
    return {
      status: 429,
      message:
        'Gemini quota temporarily reached (429). Please wait a moment and try again, or attach a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (/NOT_FOUND|\b404\b/i.test(raw)) {
    return {
      status: 404,
      message: `Requested Gemini model (${GEMINI_MODEL}) was not found. ${raw}`,
    };
  }
  return {
    status: 500,
    message: raw || 'Unexpected error communicating with Gemini.',
  };
}

function sampleDocumentText(fullText: string, maxChars = 28000): string {
  const normalized = fullText.replace(/\r\n/g, '\n').trim();
  if (normalized.length <= maxChars) return normalized;

  const headSize = Math.floor(maxChars * 0.45);
  const midSize = Math.floor(maxChars * 0.3);
  const tailSize = maxChars - headSize - midSize;
  const midStart = Math.max(
    headSize,
    Math.floor((normalized.length - midSize) / 2)
  );

  return [
    normalized.slice(0, headSize),
    '\n\n[... middle section of document ...]\n\n',
    normalized.slice(midStart, midStart + midSize),
    '\n\n[... later section of document ...]\n\n',
    normalized.slice(normalized.length - tailSize),
  ].join('');
}

function extractScopedExcerpt(
  fullText: string,
  scope: 'entire-document' | 'specific-topic' | 'specific-subtopic',
  topicTitle?: string,
  subtopicTitle?: string,
  maxChars = 22000
): string {
  const normalized = fullText.replace(/\r\n/g, '\n').trim();
  if (scope === 'entire-document' || (!topicTitle && !subtopicTitle)) {
    return sampleDocumentText(normalized, maxChars);
  }

  const queryTerms = [subtopicTitle, topicTitle]
    .filter((v): v is string => Boolean(v && v.trim()))
    .flatMap((phrase) =>
      phrase
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 3)
    );

  const uniqueTerms = Array.from(new Set(queryTerms));
  if (uniqueTerms.length === 0) {
    return sampleDocumentText(normalized, maxChars);
  }

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length <= 6) {
    return sampleDocumentText(normalized, maxChars);
  }

  const scored = paragraphs.map((text, idx) => {
    const lower = text.toLowerCase();
    let score = 0;
    if (subtopicTitle && lower.includes(subtopicTitle.toLowerCase())) {
      score += 12;
    }
    if (topicTitle && lower.includes(topicTitle.toLowerCase())) {
      score += 8;
    }
    for (const term of uniqueTerms) {
      if (lower.includes(term)) score += 2;
    }
    return { idx, text, score };
  });

  const matchedIndices = new Set<number>();
  scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 18)
    .forEach((item) => {
      matchedIndices.add(item.idx);
      if (item.idx > 0) matchedIndices.add(item.idx - 1);
      if (item.idx + 1 < paragraphs.length) matchedIndices.add(item.idx + 1);
    });

  if (matchedIndices.size === 0) {
    return sampleDocumentText(normalized, maxChars);
  }

  const ordered = Array.from(matchedIndices)
    .sort((a, b) => a - b)
    .map((idx) => paragraphs[idx]);

  const combined = ordered.join('\n\n');
  return combined.length > maxChars ? combined.slice(0, maxChars) : combined;
}

function isInvalidHeadingNoise(title: string): boolean {
  const trimmed = title.trim();
  if (trimmed.length < 3) return true;
  if (/^(example|theorem|proof|solution|note|exercise|question|figure|table|page)\s*\d*[:.]?$/i.test(trimmed)) {
    return true;
  }
  // Reject variable legend patterns like "u: Initial velocity", "v = final velocity", "t - time"
  if (
    /^(?:where\s+)?[a-zA-Z](?:_[a-zA-Z0-9]+|[0-9])?\s*[:=\-—]\s*[A-Za-z]/.test(
      trimmed
    )
  ) {
    return true;
  }
  // Reject raw equation fragments like "= a, OB" or "F = ma"
  if (/^[=+\-*/<>]/.test(trimmed) || (/[=]/.test(trimmed) && trimmed.split(/\s+/).length <= 5)) {
    return true;
  }
  // Reject lowercase continuations or long prose sentences
  if (/^[a-z]/.test(trimmed) || trimmed.length > 110) {
    return true;
  }
  return false;
}

export interface HierarchyRequestPayload {
  fullText: string;
  documentTitle: string;
  pageCount?: number;
}

interface GeminiHierarchyRaw {
  subject: string;
  topics: {
    title: string;
    academicCategory: string;
    estimatedLocationLabel: string;
    concepts: { title: string; explanation: string }[];
    formulas: {
      expression: string;
      description: string;
      variables: { symbol: string; meaning: string }[];
    }[];
    workedExamples: {
      problemStatement: string;
      solutionSteps: string[];
    }[];
    subtopics: {
      title: string;
      concepts: { title: string; explanation: string }[];
      formulas: {
        expression: string;
        description: string;
        variables: { symbol: string; meaning: string }[];
      }[];
      workedExamples: {
        problemStatement: string;
        solutionSteps: string[];
      }[];
    }[];
  }[];
  rejectedNoiseExamples?: string[];
}

export async function generateLearningHierarchy(
  payload: HierarchyRequestPayload
) {
  const ai = getGeminiClient();
  const excerpt = sampleDocumentText(payload.fullText, 30000);
  const pageHint = payload.pageCount ? ` (${payload.pageCount} pages)` : '';

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        `Document Title: ${payload.documentTitle}${pageHint}`,
        '',
        'Extracted Document Text:',
        excerpt,
      ].join('\n'),
      config: {
        systemInstruction: [
          'You are an expert Nigerian WAEC/NECO/JAMB curriculum architect.',
          'Analyze the extracted academic document and organize it into a clean, rigorous learning hierarchy: Subject -> Topics -> Subtopics.',
          'CRITICAL FILTERING RULES:',
          '- Every Topic and Subtopic title MUST be a genuine, self-contained academic topic or subtopic (e.g. "Vector Addition and Resolution", "Equations of Uniformly Accelerated Motion", "Newton\'s Laws of Motion").',
          '- STRICTLY REJECT formula variable definitions (e.g. "u: Initial velocity", "v = final velocity", "t: time taken") as topic or subtopic titles. Put variable definitions inside the formula\'s `variables` array instead.',
          '- STRICTLY REJECT generic structural labels ("Theorem", "Example 1", "Proof", "Solution", "Exercise", "Introduction") and raw equation or sentence fragments ("= a, OB", "where a is acceleration") as topic or subtopic titles.',
          '- Produce 3 to 10 high-value Topics (or 1 to 5 for short notes), each with 2 to 5 clear Subtopics when warranted by the text.',
          '- Attach relevant formulas (with symbol/meaning variables), key concepts, and worked examples to their matching Topic or Subtopic.',
          '- Keep every field strictly grounded in the uploaded document text.',
        ].join('\n'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['subject', 'topics'],
          properties: {
            subject: {
              type: Type.STRING,
              description:
                'Canonical academic subject name (e.g. Physics, Mathematics, Chemistry, Biology, Economics, Government).',
            },
            topics: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: [
                  'title',
                  'academicCategory',
                  'estimatedLocationLabel',
                  'subtopics',
                  'concepts',
                  'formulas',
                  'workedExamples',
                ],
                properties: {
                  title: { type: Type.STRING },
                  academicCategory: {
                    type: Type.STRING,
                    description:
                      'One of: Concept, Topic, Principle, Law, Theory, Process, Model',
                  },
                  estimatedLocationLabel: {
                    type: Type.STRING,
                    description: 'e.g. Pages 1-4 or Early Section',
                  },
                  concepts: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      required: ['title', 'explanation'],
                      properties: {
                        title: { type: Type.STRING },
                        explanation: { type: Type.STRING },
                      },
                    },
                  },
                  formulas: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      required: ['expression', 'description', 'variables'],
                      properties: {
                        expression: { type: Type.STRING },
                        description: { type: Type.STRING },
                        variables: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            required: ['symbol', 'meaning'],
                            properties: {
                              symbol: { type: Type.STRING },
                              meaning: { type: Type.STRING },
                            },
                          },
                        },
                      },
                    },
                  },
                  workedExamples: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      required: ['problemStatement', 'solutionSteps'],
                      properties: {
                        problemStatement: { type: Type.STRING },
                        solutionSteps: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                      },
                    },
                  },
                  subtopics: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      required: [
                        'title',
                        'concepts',
                        'formulas',
                        'workedExamples',
                      ],
                      properties: {
                        title: { type: Type.STRING },
                        concepts: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            required: ['title', 'explanation'],
                            properties: {
                              title: { type: Type.STRING },
                              explanation: { type: Type.STRING },
                            },
                          },
                        },
                        formulas: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            required: ['expression', 'description', 'variables'],
                            properties: {
                              expression: { type: Type.STRING },
                              description: { type: Type.STRING },
                              variables: {
                                type: Type.ARRAY,
                                items: {
                                  type: Type.OBJECT,
                                  required: ['symbol', 'meaning'],
                                  properties: {
                                    symbol: { type: Type.STRING },
                                    meaning: { type: Type.STRING },
                                  },
                                },
                              },
                            },
                          },
                        },
                        workedExamples: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            required: ['problemStatement', 'solutionSteps'],
                            properties: {
                              problemStatement: { type: Type.STRING },
                              solutionSteps: {
                                type: Type.ARRAY,
                                items: { type: Type.STRING },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            rejectedNoiseExamples: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                'Optional list of formula variable labels or fragments ignored from the raw text.',
            },
          },
        },
      },
    })
  );

  const parsed = parseJsonResponse<GeminiHierarchyRaw>(response.text);
  const validCategories = new Set([
    'Concept',
    'Topic',
    'Principle',
    'Law',
    'Theory',
    'Process',
    'Model',
  ]);
  const subjectName = parsed.subject?.trim() || 'Academic Study';

  const rejectedItems: {
    rawText: string;
    rejectionReason: string;
    confidenceScore: number;
  }[] = (parsed.rejectedNoiseExamples || []).slice(0, 12).map((item) => ({
    rawText: item,
    rejectionReason: 'Filtered non-topic fragment or variable legend',
    confidenceScore: 25,
  }));

  const cleanedTopics = (parsed.topics || [])
    .filter((t) => {
      if (!t?.title || isInvalidHeadingNoise(t.title)) {
        if (t?.title) {
          rejectedItems.push({
            rawText: t.title,
            rejectionReason: 'Rejected formula variable or sentence fragment',
            confidenceScore: 20,
          });
        }
        return false;
      }
      return true;
    })
    .map((t, tIdx) => {
      const topicId = `ai-topic-${tIdx + 1}-${t.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32)}`;

      const subtopics = (t.subtopics || [])
        .filter((s) => s?.title && !isInvalidHeadingNoise(s.title))
        .map((s, sIdx) => ({
          id: `${topicId}-sub-${sIdx + 1}`,
          title: s.title.trim(),
          parentTopicId: topicId,
          concepts: (s.concepts || []).map((c, cIdx) => ({
            id: `${topicId}-sub-${sIdx + 1}-c-${cIdx + 1}`,
            title: c.title.trim(),
            explanation: c.explanation.trim(),
          })),
          formulas: (s.formulas || []).map((f, fIdx) => ({
            id: `${topicId}-sub-${sIdx + 1}-f-${fIdx + 1}`,
            expression: f.expression.trim(),
            description: f.description.trim(),
            variables: (f.variables || []).map((v) => ({
              symbol: v.symbol.trim(),
              meaning: v.meaning.trim(),
            })),
          })),
          workedExamples: (s.workedExamples || []).map((ex, eIdx) => ({
            id: `${topicId}-sub-${sIdx + 1}-ex-${eIdx + 1}`,
            problemStatement: ex.problemStatement.trim(),
            solutionSteps: (ex.solutionSteps || []).map((step) => step.trim()),
          })),
        }));

      const category = validCategories.has(t.academicCategory)
        ? t.academicCategory
        : 'Topic';

      return {
        id: topicId,
        title: t.title.trim(),
        parentSubject: subjectName,
        academicCategory: category,
        confidenceScore: 95,
        semanticValidationPassed: true,
        estimatedLocationLabel:
          t.estimatedLocationLabel?.trim() || `Section ${tIdx + 1}`,
        subtopics,
        concepts: (t.concepts || []).map((c, cIdx) => ({
          id: `${topicId}-c-${cIdx + 1}`,
          title: c.title.trim(),
          explanation: c.explanation.trim(),
        })),
        formulas: (t.formulas || []).map((f, fIdx) => ({
          id: `${topicId}-f-${fIdx + 1}`,
          expression: f.expression.trim(),
          description: f.description.trim(),
          variables: (f.variables || []).map((v) => ({
            symbol: v.symbol.trim(),
            meaning: v.meaning.trim(),
          })),
        })),
        workedExamples: (t.workedExamples || []).map((ex, eIdx) => ({
          id: `${topicId}-ex-${eIdx + 1}`,
          problemStatement: ex.problemStatement.trim(),
          solutionSteps: (ex.solutionSteps || []).map((step) => step.trim()),
        })),
      };
    });

  return {
    subject: subjectName,
    documentTitle: payload.documentTitle,
    topics: cleanedTopics,
    rejectedItems,
  };
}

export interface StudyScopeRequestPayload {
  fullText?: string;
  documentTitle?: string;
  subject: string;
  classLevel?: string;
  scope: 'entire-document' | 'specific-topic' | 'specific-subtopic';
  topicTitle?: string;
  subtopicTitle?: string;
  count?: number;
}

interface GeminiLectureRaw {
  title: string;
  overview: string;
  shortSummary: string;
  lecturerIntro: string;
  lessons: {
    topicTitle: string;
    conceptExplanation: string;
    keyFormulas: string[];
    whyStudentsGetConfused: string;
    commonMisconceptions: string;
    examinerTricks: string;
    realLifeApplications: string;
    studyTips: string;
  }[];
  keyTakeaways: string[];
  revisionChecklist: string[];
  examTips: string[];
}

export async function generateTeacherLecture(
  payload: StudyScopeRequestPayload
) {
  const ai = getGeminiClient();
  const scopeLabel =
    payload.scope === 'specific-subtopic' && payload.subtopicTitle
      ? `Subtopic: ${payload.subtopicTitle} (under ${payload.topicTitle || payload.subject})`
      : payload.scope === 'specific-topic' && payload.topicTitle
      ? `Topic: ${payload.topicTitle}`
      : `Entire Document: ${payload.documentTitle || payload.subject}`;

  const sourceBlock = payload.fullText?.trim()
    ? [
        'Source Study Material Excerpt:',
        extractScopedExcerpt(
          payload.fullText,
          payload.scope,
          payload.topicTitle,
          payload.subtopicTitle,
          24000
        ),
      ].join('\n')
    : `No uploaded PDF was provided. Teach the official Nigerian ${payload.classLevel || 'SS3'} ${payload.subject} syllabus topic "${payload.topicTitle || payload.subject}" thoroughly for WAEC, NECO, and JAMB.`;

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        `Subject: ${payload.subject}`,
        `Target Scope: ${scopeLabel}`,
        '',
        sourceBlock,
      ].join('\n'),
      config: {
        systemInstruction: [
          'You are an acclaimed Nigerian senior secondary school teacher and WAEC/NECO/JAMB chief examiner.',
          'Deliver a warm, crystal-clear, exam-focused live teacher lecture strictly focused on the selected scope.',
          'For each lesson unit in the selected scope, provide:',
          '1. conceptExplanation: clear step-by-step teaching with worked reasoning.',
          '2. keyFormulas: key equations/rules with symbol meanings (or empty array if non-mathematical).',
          '3. whyStudentsGetConfused: the exact mental hurdle students hit.',
          '4. commonMisconceptions: frequent wrong beliefs and how to correct them.',
          '5. examinerTricks: specific WAEC/NECO/JAMB traps, distractors, and wording tricks.',
          '6. realLifeApplications: relatable Nigerian and everyday real-world examples.',
          '7. studyTips: actionable memory hooks and revision strategies.',
          'If teaching a specific topic or subtopic, go deep on 1 to 2 focused lessons. If teaching an entire document, cover the 3 to 5 most important lessons cleanly.',
        ].join('\n'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: [
            'title',
            'overview',
            'shortSummary',
            'lecturerIntro',
            'lessons',
            'keyTakeaways',
            'revisionChecklist',
            'examTips',
          ],
          properties: {
            title: { type: Type.STRING },
            overview: { type: Type.STRING },
            shortSummary: { type: Type.STRING },
            lecturerIntro: { type: Type.STRING },
            lessons: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: [
                  'topicTitle',
                  'conceptExplanation',
                  'keyFormulas',
                  'whyStudentsGetConfused',
                  'commonMisconceptions',
                  'examinerTricks',
                  'realLifeApplications',
                  'studyTips',
                ],
                properties: {
                  topicTitle: { type: Type.STRING },
                  conceptExplanation: { type: Type.STRING },
                  keyFormulas: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  whyStudentsGetConfused: { type: Type.STRING },
                  commonMisconceptions: { type: Type.STRING },
                  examinerTricks: { type: Type.STRING },
                  realLifeApplications: { type: Type.STRING },
                  studyTips: { type: Type.STRING },
                },
              },
            },
            keyTakeaways: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            revisionChecklist: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            examTips: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
        },
      },
    })
  );

  const parsed = parseJsonResponse<GeminiLectureRaw>(response.text);
  return {
    ...parsed,
    scope: payload.scope,
    scopeLabel,
    subject: payload.subject,
  };
}

interface GeminiFlashcardsRaw {
  cards: {
    frontPrompt: string;
    backAnswer: string;
    topic: string;
  }[];
}

export async function generateActiveRecallFlashcards(
  payload: StudyScopeRequestPayload
) {
  const ai = getGeminiClient();
  const cardCount = Math.min(Math.max(payload.count || 8, 4), 12);
  const scopeLabel =
    payload.scope === 'specific-subtopic' && payload.subtopicTitle
      ? `Subtopic: ${payload.subtopicTitle}`
      : payload.scope === 'specific-topic' && payload.topicTitle
      ? `Topic: ${payload.topicTitle}`
      : `Entire Document: ${payload.documentTitle || payload.subject}`;

  const sourceBlock = payload.fullText?.trim()
    ? [
        'Source Study Material Excerpt:',
        extractScopedExcerpt(
          payload.fullText,
          payload.scope,
          payload.topicTitle,
          payload.subtopicTitle,
          20000
        ),
      ].join('\n')
    : `Generate flashcards for Nigerian ${payload.classLevel || 'SS3'} ${payload.subject} — ${payload.topicTitle || payload.subject}.`;

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        `Subject: ${payload.subject}`,
        `Target Scope: ${scopeLabel}`,
        `Number of flashcards: ${cardCount}`,
        '',
        sourceBlock,
      ].join('\n'),
      config: {
        systemInstruction: [
          'You are an expert WAEC/NECO/JAMB tutor creating high-retention active-recall flashcards.',
          'Each frontPrompt must be a crisp, testable question, formula recall prompt, or concept challenge.',
          'Each backAnswer must be a clear, accurate, concise answer (2-4 sentences max) with key formula or exam cue where helpful.',
          'Ground every flashcard strictly in the provided scope.',
        ].join('\n'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['cards'],
          properties: {
            cards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ['frontPrompt', 'backAnswer', 'topic'],
                properties: {
                  frontPrompt: { type: Type.STRING },
                  backAnswer: { type: Type.STRING },
                  topic: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    })
  );

  const parsed = parseJsonResponse<GeminiFlashcardsRaw>(response.text);
  return parsed.cards || [];
}

interface GeminiQuizRaw {
  questions: {
    topic: string;
    difficulty: 'easy' | 'medium' | 'hard';
    questionText: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctOption: 'A' | 'B' | 'C' | 'D';
    explanation: string;
  }[];
}

export async function generateCBTPracticeQuiz(
  payload: StudyScopeRequestPayload
) {
  const ai = getGeminiClient();
  const questionCount = Math.min(Math.max(payload.count || 6, 4), 10);
  const scopeLabel =
    payload.scope === 'specific-subtopic' && payload.subtopicTitle
      ? `Subtopic: ${payload.subtopicTitle}`
      : payload.scope === 'specific-topic' && payload.topicTitle
      ? `Topic: ${payload.topicTitle}`
      : `Entire Document: ${payload.documentTitle || payload.subject}`;

  const sourceBlock = payload.fullText?.trim()
    ? [
        'Source Study Material Excerpt:',
        extractScopedExcerpt(
          payload.fullText,
          payload.scope,
          payload.topicTitle,
          payload.subtopicTitle,
          20000
        ),
      ].join('\n')
    : `Generate WAEC/JAMB CBT objective questions for Nigerian ${payload.classLevel || 'SS3'} ${payload.subject} — ${payload.topicTitle || payload.subject}.`;

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        `Subject: ${payload.subject}`,
        `Target Scope: ${scopeLabel}`,
        `Number of questions: ${questionCount}`,
        '',
        sourceBlock,
      ].join('\n'),
      config: {
        systemInstruction: [
          'You are a WAEC, NECO, and JAMB CBT examiner.',
          'Create authentic, unambiguous multiple-choice questions (options A, B, C, D) grounded in the provided scope.',
          'Include a balanced mix of conceptual understanding, calculation/application, and common exam-trap checks.',
          'Ensure exactly ONE option (A, B, C, or D) is unambiguously correct, and write a clear step-by-step explanation showing why the correct answer is right and why distractors fail.',
          'Do not prefix optionA..optionD with "A." or "B." — provide the clean option text only.',
        ].join('\n'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['questions'],
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: [
                  'topic',
                  'difficulty',
                  'questionText',
                  'optionA',
                  'optionB',
                  'optionC',
                  'optionD',
                  'correctOption',
                  'explanation',
                ],
                properties: {
                  topic: { type: Type.STRING },
                  difficulty: {
                    type: Type.STRING,
                    description: 'One of: easy, medium, hard',
                  },
                  questionText: { type: Type.STRING },
                  optionA: { type: Type.STRING },
                  optionB: { type: Type.STRING },
                  optionC: { type: Type.STRING },
                  optionD: { type: Type.STRING },
                  correctOption: {
                    type: Type.STRING,
                    description: 'Must be exactly A, B, C, or D',
                  },
                  explanation: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    })
  );

  const parsed = parseJsonResponse<GeminiQuizRaw>(response.text);
  return parsed.questions || [];
}
