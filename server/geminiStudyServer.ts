import { GoogleGenAI, Type } from '@google/genai';
import { sanitizeLatexFields } from './latexSanitizer.js';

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

  return sanitizeLatexFields({
    subject: subjectName,
    documentTitle: payload.documentTitle,
    topics: cleanedTopics,
    rejectedItems,
  });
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
  focusQuestionText?: string;
  focusCorrectAnswer?: string;
  includePracticePack?: boolean;
}

interface OriginalWorkedExampleRaw {
  title: string;
  problem: string;
  teacherThinking: string;
  solutionSteps: string[];
  finalAnswer: string;
  sanityCheck: string;
}

interface GeminiLectureRaw {
  title: string;
  overview: string;
  shortSummary: string;
  lecturerIntro: string;
  lessons: {
    topicTitle: string;
    humanAnalogyAndIntuition: string;
    deepReasoningWalkthrough: string;
    conceptExplanation: string;
    keyFormulas: string[];
    originalWorkedExamples: OriginalWorkedExampleRaw[];
    whyStudentsGetConfused: string;
    commonMisconceptions: string;
    examinerTricks: string;
    realLifeApplications: string;
    studyTips: string;
  }[];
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

const WORKED_EXAMPLE_SCHEMA = {
  type: Type.OBJECT,
  required: [
    'title',
    'problem',
    'teacherThinking',
    'solutionSteps',
    'finalAnswer',
    'sanityCheck',
  ],
  properties: {
    title: {
      type: Type.STRING,
      description: 'Short, memorable title for this original worked example.',
    },
    problem: {
      type: Type.STRING,
      description:
        'A brand-new, clearly stated problem created by the teacher (never copied verbatim from the uploaded PDF).',
    },
    teacherThinking: {
      type: Type.STRING,
      description:
        'What to Notice First: explain how a master lecturer reads the clues, picks the right principle/formula, and checks units or sign conventions before calculating.',
    },
    solutionSteps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Detailed step-by-step reasoning and calculations from start to finish, explaining WHY each step is performed.',
    },
    finalAnswer: {
      type: Type.STRING,
      description: 'Clean final answer with appropriate units and direction if applicable.',
    },
    sanityCheck: {
      type: Type.STRING,
      description:
        "Teacher's Sanity Check: quick physical, dimensional, or logical verification confirming the final answer makes sense.",
    },
  },
};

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

  const isFocusedScope =
    payload.scope === 'specific-topic' || payload.scope === 'specific-subtopic';
  const includePracticePack = Boolean(payload.includePracticePack);

  const missedQuestionBlock = payload.focusQuestionText?.trim()
    ? [
        '',
        'MISSED CBT QUESTION THE STUDENT WANTS TO MASTER:',
        `Question: ${payload.focusQuestionText.trim().slice(0, 1200)}`,
        payload.focusCorrectAnswer?.trim()
          ? `Official Correct Answer: ${payload.focusCorrectAnswer.trim().slice(0, 400)}`
          : '',
        'Directly resolve the misconception behind this exact question in your lesson, worked examples, flashcards, and mastery check.',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const sourceBlock = payload.fullText?.trim()
    ? [
        'Uploaded Syllabus / Anchor Material Excerpt:',
        extractScopedExcerpt(
          payload.fullText,
          payload.scope,
          payload.topicTitle,
          payload.subtopicTitle,
          24000
        ),
      ].join('\n')
    : `No uploaded PDF was provided. Teach the official Nigerian ${payload.classLevel || 'SS3'} ${payload.subject} syllabus topic "${payload.topicTitle || payload.subject}" thoroughly for WAEC, NECO, JAMB, and first-year University mastery.${missedQuestionBlock}`;

  const lectureRequired = [
    'title',
    'overview',
    'shortSummary',
    'lecturerIntro',
    'lessons',
    'keyTakeaways',
    'revisionChecklist',
    'examTips',
    ...(includePracticePack ? ['quickFlashcards', 'masteryQuiz'] : []),
  ];

  const lectureProperties: Record<string, unknown> = {
    title: { type: Type.STRING },
    overview: { type: Type.STRING },
    shortSummary: { type: Type.STRING },
    lecturerIntro: {
      type: Type.STRING,
      description:
        'Warm, personal opening welcome from the lecturer framing why this topic matters and how we will master it together.',
    },
    lessons: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: [
          'topicTitle',
          'humanAnalogyAndIntuition',
          'deepReasoningWalkthrough',
          'conceptExplanation',
          'keyFormulas',
          'originalWorkedExamples',
          'whyStudentsGetConfused',
          'commonMisconceptions',
          'examinerTricks',
          'realLifeApplications',
          'studyTips',
        ],
        properties: {
          topicTitle: { type: Type.STRING },
          humanAnalogyAndIntuition: {
            type: Type.STRING,
            description:
              'Plain-English mental model and vivid everyday analogy explaining the core idea intuitively BEFORE formal theory.',
          },
          deepReasoningWalkthrough: {
            type: Type.STRING,
            description:
              'Thorough multi-paragraph conversational walkthrough explaining WHY the principles and formulas work from first principles.',
          },
          conceptExplanation: {
            type: Type.STRING,
            description:
              'Structured, comprehensive multi-paragraph formal explanation connecting the intuition to exam-ready theory and derivations.',
          },
          keyFormulas: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          originalWorkedExamples: {
            type: Type.ARRAY,
            items: WORKED_EXAMPLE_SCHEMA,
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
  };

  if (includePracticePack) {
    lectureProperties.quickFlashcards = {
      type: Type.ARRAY,
      description: 'Exactly 5–6 high-retention active-recall flashcards for this exact topic.',
      items: {
        type: Type.OBJECT,
        required: ['frontPrompt', 'backAnswer', 'topic'],
        properties: {
          frontPrompt: { type: Type.STRING },
          backAnswer: { type: Type.STRING },
          topic: { type: Type.STRING },
        },
      },
    };
    lectureProperties.masteryQuiz = {
      type: Type.ARRAY,
      description: 'Exactly 5 targeted WAEC/JAMB mastery check objective questions for this topic.',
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
          difficulty: { type: Type.STRING, description: 'easy, medium, or hard' },
          questionText: { type: Type.STRING },
          optionA: { type: Type.STRING },
          optionB: { type: Type.STRING },
          optionC: { type: Type.STRING },
          optionD: { type: Type.STRING },
          correctOption: { type: Type.STRING, description: 'A, B, C, or D' },
          explanation: { type: Type.STRING },
        },
      },
    };
  }

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        `Subject: ${payload.subject}`,
        `Target Scope: ${scopeLabel}`,
        `Depth Mode: ${
          isFocusedScope
            ? 'DEEP MASTERCLASS — give an exhaustive, multi-paragraph human lecture with 2 brand-new original worked examples.'
            : 'COMPREHENSIVE MULTI-LESSON LECTURE — cover 3 to 4 major lessons deeply, each with at least 1–2 brand-new original worked examples.'
        }`,
        includePracticePack
          ? 'ALSO INCLUDE: 5–6 high-retention active-recall flashcards in `quickFlashcards` AND exactly 5 mastery check questions in `masteryQuiz`.'
          : '',
        '',
        sourceBlock,
      ]
        .filter(Boolean)
        .join('\n'),
      config: {
        temperature: 0.6,
        maxOutputTokens: 8192,
        systemInstruction: [
          'You are a passionate, world-class Nigerian WAEC/JAMB/University master lecturer sitting one-on-one with an eager student in front of you.',
          'Your mission is to make the student truly UNDERSTAND the subject deeply—not memorize shallow notes.',
          '',
          'CORE TEACHING RULES (FOLLOW STRICTLY):',
          '1. DO NOT merely summarize or paraphrase the uploaded PDF. Use the PDF strictly as your syllabus/anchor, then bring your own deep subject knowledge, physical/logical intuition, first-principles derivations, and vivid human reasoning.',
          '2. TEACH FROM FIRST PRINCIPLES: Before dropping a formula, explain the "why" behind the concept so the equation feels inevitable and obvious.',
          '3. VIVID EVERYDAY ANALOGIES (`humanAnalogyAndIntuition`): Start every lesson with a warm, plain-English mental model and relatable everyday analogy (e.g., everyday scenes students recognize immediately—commuting, football, cooking, water flow, market trade, electricity at home) BEFORE introducing formal theory.',
          '4. CONVERSATIONAL, MULTI-PARAGRAPH DEPTH (`deepReasoningWalkthrough` and `conceptExplanation`): Speak directly to the student ("Notice what happens when...", "Think of it this way..."). Write thorough, multi-paragraph explanations separated by blank lines (\\n\\n)—NEVER 2-sentence blurbs—especially when a Specific Topic or Specific Subtopic is selected.',
          '5. INVENT 1 TO 2 BRAND-NEW ORIGINAL WORKED EXAMPLES PER LESSON (`originalWorkedExamples`): Create your OWN fresh problems (do NOT copy examples from the PDF). Walk through the full human thought process: Problem -> What to Notice First (`teacherThinking`) -> Step-by-Step Reasoning & Math (`solutionSteps`) -> Final Answer (`finalAnswer`) -> Teacher\'s Sanity Check (`sanityCheck`).',
          '6. MATHEMATICAL & CHEMICAL FORMATTING: Wrap inline math/chemistry in `$...$` and display equations in `$$...$$`. CRITICAL JSON ESCAPING RULE: Double-escape EVERY LaTeX backslash inside JSON strings (e.g. `\\\\frac`, `\\\\times`, `\\\\text`, `\\\\rightarrow`, `\\\\downarrow`, `\\\\theta`, `\\\\beta`) so JSON parsing never strips backslashes.',
          '7. EXAM MASTERY: In `whyStudentsGetConfused`, `commonMisconceptions`, `examinerTricks`, `realLifeApplications`, and `studyTips`, give specific, honest WAEC/NECO/JAMB coaching that saves marks in real exams.',
        ].join('\n'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: lectureRequired,
          properties: lectureProperties,
        },
      },
    })
  );

  const parsed = sanitizeLatexFields(
    parseJsonResponse<GeminiLectureRaw>(response.text)
  );
  return {
    ...parsed,
    scope: payload.scope,
    scopeLabel,
    subject: payload.subject,
  };
}

export interface ExplainDeeperRequestPayload {
  subject: string;
  topicTitle: string;
  subtopicTitle?: string;
  classLevel?: string;
  fullText?: string;
  studentQuestion?: string;
  existingExampleTitles?: string[];
}

interface GeminiDeepDiveRaw {
  deeperExplanation: string;
  newWorkedExample: OriginalWorkedExampleRaw;
}

export async function generateLessonDeepDive(
  payload: ExplainDeeperRequestPayload
) {
  const ai = getGeminiClient();
  const focusLabel = payload.subtopicTitle
    ? `${payload.topicTitle} → ${payload.subtopicTitle}`
    : payload.topicTitle;

  const anchorExcerpt = payload.fullText?.trim()
    ? [
        'Anchor Document Context (for syllabus alignment only—go much deeper using your own mastery):',
        extractScopedExcerpt(
          payload.fullText,
          payload.subtopicTitle ? 'specific-subtopic' : 'specific-topic',
          payload.topicTitle,
          payload.subtopicTitle,
          14000
        ),
      ].join('\n')
    : '';

  const avoidList =
    payload.existingExampleTitles && payload.existingExampleTitles.length > 0
      ? `Previously shown example titles (DO NOT repeat these—invent a completely different scenario & numbers): ${payload.existingExampleTitles.join(
          '; '
        )}`
      : '';

  const studentPrompt = payload.studentQuestion?.trim()
    ? `Student's Specific Question: "${payload.studentQuestion.trim()}"`
    : 'The student asked you to explain this topic even more deeply from first principles and walk through another brand-new worked example with a fresh angle or slightly richer exam twist.';

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        `Subject: ${payload.subject} (${payload.classLevel || 'SS3'})`,
        `Lesson Focus: ${focusLabel}`,
        studentPrompt,
        avoidList,
        '',
        anchorExcerpt,
      ]
        .filter(Boolean)
        .join('\n'),
      config: {
        temperature: 0.65,
        maxOutputTokens: 4096,
        systemInstruction: [
          'You are a passionate Nigerian WAEC/JAMB/University master lecturer answering a student who just raised their hand and asked you to explain a topic even deeper and show another worked example.',
          '1. In `deeperExplanation`, speak warmly and directly to the student in 2–4 rich paragraphs (separated by \\n\\n). Answer their exact question if provided, unpack the deeper "why", illuminate edge cases or derivations, and use a fresh everyday analogy.',
          '2. In `newWorkedExample`, invent ONE completely original, never-seen-before worked example with fresh numbers/scenario showing Problem -> What to Notice First (`teacherThinking`) -> Step-by-Step Reasoning & Math (`solutionSteps`) -> Final Answer (`finalAnswer`) -> Teacher\'s Sanity Check (`sanityCheck`).',
          '3. Wrap inline math in `$...$` and display equations in `$$...$$`, and ALWAYS double-escape EVERY LaTeX backslash inside JSON strings (`\\\\frac`, `\\\\times`, `\\\\text`, `\\\\rightarrow`, `\\\\downarrow`).',
        ].join('\n'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['deeperExplanation', 'newWorkedExample'],
          properties: {
            deeperExplanation: {
              type: Type.STRING,
              description:
                'Multi-paragraph deep human-teacher explanation answering the student question or exploring deeper intuition and derivations.',
            },
            newWorkedExample: WORKED_EXAMPLE_SCHEMA,
          },
        },
      },
    })
  );

  return sanitizeLatexFields(parseJsonResponse<GeminiDeepDiveRaw>(response.text));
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
          'Ground every flashcard strictly in the provided scope. Wrap inline math/chemistry in `$...$` and double-escape ALL LaTeX backslashes inside JSON strings (`\\\\frac`, `\\\\times`, `\\\\text`, `\\\\rightarrow`, `\\\\downarrow`).',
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

  const parsed = sanitizeLatexFields(
    parseJsonResponse<GeminiFlashcardsRaw>(response.text)
  );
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
          'Wrap inline math/chemistry in `$...$` and ALWAYS double-escape ALL LaTeX backslashes inside JSON strings (`\\\\frac`, `\\\\times`, `\\\\text`, `\\\\rightarrow`, `\\\\downarrow`).',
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

  const parsed = sanitizeLatexFields(
    parseJsonResponse<GeminiQuizRaw>(response.text)
  );
  return parsed.questions || [];
}

export interface StudyImageInput {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  data: string;
}

export interface AnalyzeStudyImagesPayload {
  images: StudyImageInput[];
  subject?: string;
  classLevel?: string;
  topic?: string;
}

interface GeminiImageLectureRaw extends GeminiLectureRaw {
  unreadable: boolean;
  unreadableReason?: string;
  detectedSubject: string;
  detectedTopic: string;
}

export type AnalyzeStudyImagesResult =
  | {
      unreadable: true;
      reason: string;
    }
  | {
      unreadable: false;
      lecture: GeminiLectureRaw & {
        scope: 'entire-document';
        scopeLabel: string;
        subject: string;
        detectedSubject: string;
        detectedTopic: string;
      };
    };

export async function analyzeStudyImagesWithGemini(
  payload: AnalyzeStudyImagesPayload
): Promise<AnalyzeStudyImagesResult> {
  const ai = getGeminiClient();

  const subjectHint = payload.subject?.trim() || '';
  const classLevelHint = payload.classLevel?.trim() || 'SS3';
  const topicHint = payload.topic?.trim() || '';
  const pageCount = payload.images.length;

  const imageParts = payload.images.map((img) => ({
    inlineData: {
      mimeType: img.mimeType,
      data: img.data,
    },
  }));

  const promptText = [
    `The student uploaded ${pageCount} study ${pageCount === 1 ? 'image' : 'images'} (photo of notebook/textbook/whiteboard or screenshot).`,
    subjectHint
      ? `Student Subject Hint: ${subjectHint}`
      : 'Student Subject Hint: Auto-detect from the image(s).',
    `Student Class Level: ${classLevelHint}`,
    topicHint
      ? `Student Topic Hint: ${topicHint}`
      : 'Student Topic Hint: Auto-detect the main topic(s) from the image(s).',
    '',
    'STEP 1 — READABILITY CHECK:',
    'Carefully inspect every attached image. Read all printed text, screenshots, diagrams, tables, chemical equations, mathematical formulas, or neat handwritten notes across all pages.',
    'If the image(s) are too blurry, dark, blank, heavily obstructed, or contain no readable academic/study material, set `unreadable: true` and write a polite, specific `unreadableReason` telling the student how to retake a clearer photo (e.g., hold steady in brighter light, crop closer to the page).',
    '',
    'STEP 2 — FULL MASTER LECTURER LESSON + PRACTICE PACK (when readable):',
    'Set `unreadable: false`, fill in accurate Nigerian WAEC/NECO/JAMB `detectedSubject` and `detectedTopic`, and build a complete, deeply engaging Study Assistant lesson covering everything shown across the image(s):',
    '- 1 to 3 rich `lessons` (multi-paragraph human intuition, deep reasoning walkthrough, formal exam-ready explanation, key formulas, 1–2 brand-new original worked examples per lesson, misconceptions, examiner tricks, real-life applications, and study tips).',
    '- `keyTakeaways`, `revisionChecklist`, and `examTips`.',
    '- `quickFlashcards`: 5–6 high-retention active-recall flashcards.',
    '- `masteryQuiz`: 5 targeted WAEC/JAMB objective questions (options A–D, unambiguous correctOption, step-by-step explanation).',
  ].join('\n');

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: 'user',
          parts: [...imageParts, { text: promptText }],
        },
      ],
      config: {
        temperature: 0.55,
        maxOutputTokens: 8192,
        systemInstruction: [
          'You are a passionate, world-class Nigerian WAEC/NECO/JAMB/University master lecturer reviewing photos of a student’s notebook, textbook, whiteboard, or study screenshot.',
          'Your mission is to read every visible note, diagram, chemical equation, table, or math formula accurately and turn it into a crystal-clear, deep interactive lesson.',
          '',
          'STRICT RULES:',
          '1. HONEST READABILITY CHECK: Never hallucinate notes if an image is illegible, pitch dark, severely blurred, or unrelated to studying (e.g., an empty floor or random selfie). In that case, set `unreadable: true` and explain kindly in `unreadableReason`.',
          '2. TEACH DEEPLY FROM WHAT IS SHOWN: Do not merely transcribe the photo word-for-word. Use the content in the image(s) as the anchor, correct any minor handwritten slips gently if noticed, explain every concept from first principles with vivid everyday Nigerian analogies, and connect it directly to WAEC/NECO/JAMB exam expectations.',
          '3. INVENT BRAND-NEW WORKED EXAMPLES (`originalWorkedExamples`): Create 1–2 fresh exam-style worked problems per lesson (with `teacherThinking`, `solutionSteps`, `finalAnswer`, and `sanityCheck`).',
          '4. MATHEMATICAL & CHEMICAL FORMATTING: Wrap inline math/chemistry in `$...$` and display equations in `$$...$$`. CRITICAL JSON ESCAPING RULE: Double-escape EVERY LaTeX backslash inside JSON strings (e.g. `\\\\frac`, `\\\\times`, `\\\\text`, `\\\\rightarrow`, `\\\\downarrow`, `\\\\theta`, `\\\\sqrt`, `\\\\alpha`) so JSON parsing never strips backslashes.',
          '5. PRACTICE PACK: Always produce 5–6 crisp `quickFlashcards` and exactly 5 unambiguous `masteryQuiz` questions (clean optionA..optionD text with NO "A."/"B." prefixes) when `unreadable` is `false`.',
        ].join('\n'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: [
            'unreadable',
            'unreadableReason',
            'detectedSubject',
            'detectedTopic',
            'title',
            'overview',
            'shortSummary',
            'lecturerIntro',
            'lessons',
            'keyTakeaways',
            'revisionChecklist',
            'examTips',
            'quickFlashcards',
            'masteryQuiz',
          ],
          properties: {
            unreadable: {
              type: Type.BOOLEAN,
              description:
                'True ONLY if the uploaded image(s) are too blurry, dark, blank, or contain no readable study material.',
            },
            unreadableReason: {
              type: Type.STRING,
              description:
                'Helpful, polite explanation when unreadable is true; empty string when readable.',
            },
            detectedSubject: {
              type: Type.STRING,
              description:
                'Official Nigerian school subject detected from the image(s), e.g., Physics, Chemistry, Mathematics, Biology, Economics, Government, English Language.',
            },
            detectedTopic: {
              type: Type.STRING,
              description:
                'Concise primary topic title detected from the image(s).',
            },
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
                  'humanAnalogyAndIntuition',
                  'deepReasoningWalkthrough',
                  'conceptExplanation',
                  'keyFormulas',
                  'originalWorkedExamples',
                  'whyStudentsGetConfused',
                  'commonMisconceptions',
                  'examinerTricks',
                  'realLifeApplications',
                  'studyTips',
                ],
                properties: {
                  topicTitle: { type: Type.STRING },
                  humanAnalogyAndIntuition: { type: Type.STRING },
                  deepReasoningWalkthrough: { type: Type.STRING },
                  conceptExplanation: { type: Type.STRING },
                  keyFormulas: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  originalWorkedExamples: {
                    type: Type.ARRAY,
                    items: WORKED_EXAMPLE_SCHEMA,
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
            quickFlashcards: {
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
            masteryQuiz: {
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
                    description: 'easy, medium, or hard',
                  },
                  questionText: { type: Type.STRING },
                  optionA: { type: Type.STRING },
                  optionB: { type: Type.STRING },
                  optionC: { type: Type.STRING },
                  optionD: { type: Type.STRING },
                  correctOption: {
                    type: Type.STRING,
                    description: 'A, B, C, or D',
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

  const parsed = sanitizeLatexFields(
    parseJsonResponse<GeminiImageLectureRaw>(response.text)
  );

  if (
    parsed.unreadable ||
    !Array.isArray(parsed.lessons) ||
    parsed.lessons.length === 0
  ) {
    return {
      unreadable: true,
      reason:
        parsed.unreadableReason?.trim() ||
        'We could not read clear study notes or formulas from your photo. Please retake a sharper, well-lit image with the page centered.',
    };
  }

  const resolvedSubject =
    subjectHint || parsed.detectedSubject?.trim() || 'General Studies';
  const resolvedTopic =
    topicHint ||
    parsed.detectedTopic?.trim() ||
    parsed.lessons[0]?.topicTitle?.trim() ||
    parsed.title?.trim() ||
    'Photo Study Lesson';

  return {
    unreadable: false,
    lecture: {
      title: parsed.title?.trim() || resolvedTopic,
      overview: parsed.overview || '',
      shortSummary: parsed.shortSummary || '',
      lecturerIntro: parsed.lecturerIntro || '',
      lessons: parsed.lessons,
      keyTakeaways: parsed.keyTakeaways || [],
      revisionChecklist: parsed.revisionChecklist || [],
      examTips: parsed.examTips || [],
      quickFlashcards: parsed.quickFlashcards || [],
      masteryQuiz: parsed.masteryQuiz || [],
      scope: 'entire-document',
      scopeLabel: `Photo Notes: ${resolvedTopic}`,
      subject: resolvedSubject,
      detectedSubject: resolvedSubject,
      detectedTopic: resolvedTopic,
    },
  };
}

