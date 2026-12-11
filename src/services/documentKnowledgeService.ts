import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AcceptedAcademicTopicType,
  ClassifiedDocumentBlock,
  DetectedDocumentTopic,
  DocumentContentType,
  DocumentExtractionDiagnostics,
  DocumentStructureSummary,
  FormulaVariableComponent,
  HierarchyConceptNode,
  HierarchyFormulaNode,
  HierarchySubtopicNode,
  HierarchyTopicNode,
  HierarchyWorkedExampleNode,
  RejectedTopicAuditItem,
  SubjectLearningHierarchy,
  UploadedStudyFile,
} from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const TOPIC_CONFIDENCE_THRESHOLD = 75;

function cleanDocumentTitle(fileName: string): string {
  return fileName
    .replace(/\.(pdf|txt|md)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function countWordsInText(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed
    .split(/\s+/)
    .filter((token) => /[A-Za-z0-9]/.test(token)).length;
}

function isTitleOrMetadataNoise(line: string, docTitle: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 4) return true;
  const lower = trimmed.toLowerCase();
  const normTitle = docTitle.toLowerCase();

  if (lower === normTitle || lower === `${normTitle}.pdf`) return true;
  if (
    /^(course\s*(code|title)|lecturer|instructor|department\s+of|faculty\s+of|copyright|all\s+rights\s+reserved|page\s+\d+|table\s+of\s+contents)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  if (
    /^[A-Z]{3}\s*[-_]?\s*\d{3}\b/.test(trimmed) &&
    countWordsInText(trimmed) <= 8
  ) {
    return true;
  }
  return false;
}

export function isFormulaVariableLegend(line: string): {
  isVariable: boolean;
  symbol?: string;
  meaning?: string;
} {
  const trimmed = line.replace(/^[-*•]\s*/, '').trim();

  const varMatch = trimmed.match(
    /^(?:where\s+)?([a-zA-Z](?:_[a-zA-Z0-9]+|[0-9])?|[αβγθλμρΔω])\s*(?::|=|-|—|\s+is\s+the\s+|\s+is\s+|\s+represents\s+|\s+denotes\s+)\s*([A-Za-z].{2,65})$/i
  );

  if (varMatch) {
    return {
      isVariable: true,
      symbol: varMatch[1].trim(),
      meaning: varMatch[2].trim(),
    };
  }

  const reverseVarMatch = trimmed.match(
    /^((?:the\s+)?(?:initial|final|bouncing|average|constant|uniform|vertical|horizontal|total|maximum)?\s*(?:velocity|speed|acceleration|displacement|distance|time|taken|height|mass|momentum|force|impulse|energy))\s+([uvstafpmghV])\b[:.]?$/i
  );

  if (reverseVarMatch) {
    return {
      isVariable: true,
      symbol: reverseVarMatch[2].trim(),
      meaning: reverseVarMatch[1].trim(),
    };
  }

  return { isVariable: false };
}

export function isSentenceFragmentOrMidParagraphSplit(line: string): {
  isFragment: boolean;
  reason?: string;
} {
  const trimmed = line.trim();

  if (/[a-z0-9][.!?]\s+[A-Za-z]/.test(trimmed)) {
    return {
      isFragment: true,
      reason: 'Mid-paragraph sentence split containing internal punctuation',
    };
  }

  if (/^[a-z]/.test(trimmed)) {
    return {
      isFragment: true,
      reason: 'Lowercase line continuation fragment',
    };
  }

  if (/,\s*[A-Za-z](?:_[A-Za-z0-9]+|[0-9])?[.!]?$/.test(trimmed)) {
    return {
      isFragment: true,
      reason: 'Clause fragment ending in trailing variable symbol',
    };
  }

  const firstWord = trimmed
    .split(/\s+/)[0]
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  const allowedIngNouns = new Set([
    'phishing',
    'hashing',
    'tunneling',
    'spoofing',
    'computing',
    'networking',
    'programming',
    'engineering',
    'accounting',
    'marketing',
    'banking',
  ]);
  if (firstWord.endsWith('ing') && !allowedIngNouns.has(firstWord)) {
    return {
      isFragment: true,
      reason: `Participle/gerund clause fragment ("${firstWord}...")`,
    };
  }

  if (
    /\b(?:is|are|was|were|will|would|can|could|should|must|may|might|has|have|had|does|did|hits|falls|moves|reaches|strikes|bounces|throws|drops|starts|stops|becomes|equals|gives)\b/i.test(
      trimmed
    )
  ) {
    return {
      isFragment: true,
      reason: 'Contains conjugated clause verb (prose sentence fragment)',
    };
  }

  return { isFragment: false };
}

const REJECTED_STRUCTURAL_HEADER_PATTERNS: {
  pattern: RegExp;
  reason: string;
}[] = [
  {
    pattern:
      /^(?:note|notes|n\.?b\.?|remark|remarks|take\s+note|important\s+note|please\s+note)\b[:\-—.]?.*$/i,
    reason: 'Document callout ("Note"), not a learning topic',
  },
  {
    pattern:
      /^(?:therefore|thus|hence|where|with|without|consequently|subsequently|furthermore|moreover|however|nevertheless|meanwhile|otherwise|instead|similarly|likewise|finally|secondly|firstly|thirdly)\b[:\-—.,]?.*$/i,
    reason: 'Discourse transition marker, not a learning topic',
  },
  {
    pattern:
      /^(?:worked\s+examples?|examples?|illustrations?|sample\s+problems?)\s*(?:\d+|[IVX]+|[a-d])?\b[:\-—.]?.*$/i,
    reason: 'Worked example header, not a learning topic',
  },
  {
    pattern:
      /^(?:solutions?|soln|solution\s+steps?|steps?\s*\d+|method\s*\d+|approach\s*\d+)\b[:\-—.]?.*$/i,
    reason: 'Solution block header, not a learning topic',
  },
  {
    pattern:
      /^(?:discussion\s+questions?|review\s+questions?|practice\s+questions?|exam\s+questions?|exercises?|assignments?|quizzes?|questions?|problems?|self[- ]assessment|test\s+yourself)\b[:\-—.]?.*$/i,
    reason: 'Assessment section header, not a learning topic',
  },
  {
    pattern:
      /^(?:case|scenario|situation|condition|instance|part|stage|phase|step)\s*(?:\d+|[IVX]+|[a-d])\b[:\-—.]?.*$/i,
    reason: 'Numbered case/sub-division, not a standalone topic',
  },
  {
    pattern:
      /^(?:in\s+these\s+cases|in\s+this\s+case|in\s+such\s+cases|in\s+other\s+words|in\s+particular|in\s+general|in\s+summary|in\s+conclusion|in\s+addition|in\s+contrast|in\s+practice|in\s+fact|on\s+the\s+other\s+hand|for\s+example|for\s+instance|as\s+a\s+result|as\s+shown\s+in|from\s+the\s+above|by\s+definition|at\s+this\s+point|under\s+these\s+conditions)\b.*$/i,
    reason: 'Transitional discourse phrase, not a learning topic',
  },
  {
    pattern:
      /^(?:introduction|overview|summary|conclusion|conclusions|references|bibliography|appendix|acknowledgements|objectives|learning\s+objectives|course\s+outline|syllabus|table\s+of\s+contents)\b[:\-—.]?$/i,
    reason: 'Generic document section divider',
  },
];

const ACADEMIC_TAXONOMY_RULES: {
  category: AcceptedAcademicTopicType;
  pattern: RegExp;
  confidenceBoost: number;
}[] = [
  {
    category: 'Law',
    pattern:
      /\b(law|laws|newton|ohm|boyle|charles|hooke|faraday|coulomb|kirchhoff|thermodynamics|gravitation)\b/i,
    confidenceBoost: 24,
  },
  {
    category: 'Principle',
    pattern:
      /\b(principle|principles|conservation|archimedes|bernoulli|le\s+chatelier|uncertainty|superposition|least\s+privilege|cia\s+triad|confidentiality|integrity)\b/i,
    confidenceBoost: 24,
  },
  {
    category: 'Theory',
    pattern:
      /\b(theory|theorem|theorems|kinetic\s+theory|atomic\s+theory|quantum|relativity|set\s+theory|probability|cryptography)\b/i,
    confidenceBoost: 22,
  },
  {
    category: 'Model',
    pattern:
      /\b(model|models|equations?\s+of\s+motion|architecture|framework|osi|tcp\/ip|zero\s+trust|shared\s+responsibility|bohr|rutherford)\b/i,
    confidenceBoost: 22,
  },
  {
    category: 'Process',
    pattern:
      /\b(process|processes|mechanism|encryption|decryption|authentication|authorization|hashing|tunneling|collisions?|propagation|acceleration|projection|mitosis|meiosis|osmosis|photosynthesis|electrolysis|titration)\b/i,
    confidenceBoost: 20,
  },
  {
    category: 'Concept',
    pattern:
      /\b(momentum|impulse|force|inertia|gravity|projectile|energy|work|power|friction|tension|elasticity|phishing|malware|ransomware|firewall|vpn|cloud|privacy|footprint|hygiene|security|vulnerability)\b/i,
    confidenceBoost: 20,
  },
];

function isSolutionStepOrSubHeading(line: string): boolean {
  const trimmed = line.trim();
  if (isFormulaVariableLegend(trimmed).isVariable) return true;
  if (
    /^(?:[IVX]{1,4}\.|[ivx]{1,4}[.)]|\([a-z0-9ivx]+\)|[a-d][.)])\s+/i.test(
      trimmed
    )
  ) {
    return true;
  }
  if (
    /^(?:solution|soln|given|data|step\s*\d+|case\s*\d+|to\s+find|find\s+the|required|recall\s+that|using\s+equation|from\s+equation|substituting|hence|therefore|thus|where|in\s+these\s+cases|in\s+this\s+case|ans(?:wer)?\s*[:=])\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  if (
    /\b\d+(?:\.\d+)?\s*(?:m\/s2?|ms-1|ms-2|km\/h|kg|g\b|N\b|Ns\b|J\b|W\b|Hz|seconds?|mins?|hours?|meters?|metres?)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  return false;
}

function isFormulaLine(line: string): boolean {
  const trimmed = line.trim();
  if (isFormulaVariableLegend(trimmed).isVariable) return true;
  if (/[=∝∞±≈⇒]/.test(trimmed)) {
    const wc = countWordsInText(trimmed);
    if (wc <= 15) return true;
    if (
      /\b(?:v\s*=\s*u|s\s*=\s*ut|v2\s*=\s*u2|v²\s*=\s*u²|f\s*=\s*ma|p\s*=\s*mv|ft\s*=|mv\s*[-–—]\s*mu|m1u1|½|1\/2|Δ|√)\b/i.test(
        trimmed
      )
    ) {
      return true;
    }
  }
  if (
    /\([A-Za-z0-9\s+\-–—]+\)\s*\/\s*(?:time|t\b|2g\b|m\b|a\b)/i.test(trimmed)
  ) {
    return true;
  }
  return false;
}

function isDerivationLine(line: string): boolean {
  const trimmed = line.trim();
  return /\b(?:derivation|derive|proof|prove\s+that|substituting\s+equation|from\s+equation\s*\(\d+\)|eliminate\s+t|multiplying\s+both\s+sides|dividing\s+through\s+by|integrating|differentiating)\b/i.test(
    trimmed
  );
}

function isWorkedExampleLine(line: string): boolean {
  const trimmed = line.trim();
  if (
    /^(?:worked\s+examples?|examples?\s*\d*|problems?\s*\d*|sample\s+problems?|illustrations?\s*\d*)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  if (
    /^(?:a\s+(?:ball|car|stone|body|particle|bullet|train|truck|block|object|projectile|man|boy|girl|rocket|trolley)\s+(?:of\s+mass|travelling|moving|is\s+thrown|is\s+projected|is\s+dropped|starts\s+from\s+rest))\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  return false;
}

function isExamQuestionLine(line: string): boolean {
  const trimmed = line.trim();
  if (
    /^(?:exercises?|discussion\s+questions?|practice\s+questions?|exam\s+questions?|review\s+questions?|test\s+yourself|assignments?|quizzes?|questions?\s*\d+)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  if (
    trimmed.endsWith('?') ||
    /^(?:calculate|determine|find|evaluate|state\s+and\s+explain|differentiate\s+between|what\s+is\s+the)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  return false;
}

function isDefinitionLine(line: string): boolean {
  const trimmed = line.trim();
  if (isFormulaVariableLegend(trimmed).isVariable) return false;
  return (
    /\b(?:is\s+defined\s+as|states\s+that|refers\s+to|is\s+the\s+rate\s+of|is\s+the\s+product\s+of|is\s+the\s+property\s+of|denotes|means\s+that)\b/i.test(
      trimmed
    ) || /^[A-Z][A-Za-z0-9\s()-]{3,40}:\s+[A-Z]/.test(trimmed)
  );
}

export function evaluateTopicQualityAndConfidence(
  rawCandidate: string,
  docTitle = ''
): {
  accepted: boolean;
  semanticValidationPassed: boolean;
  cleanedTitle: string;
  academicCategory: AcceptedAcademicTopicType;
  confidenceScore: number;
  rejectionReason?: string;
} {
  const cleaned = rawCandidate
    .replace(
      /^(?:module|chapter|unit|section|topic|part|lecture)\s+\d+\s*[:\-—.]?\s*/i,
      ''
    )
    .replace(/^[\d.]+\s+/, '')
    .replace(/[:\-—.;,]+$/, '')
    .trim();

  if (cleaned.length < 4 || isTitleOrMetadataNoise(cleaned, docTitle)) {
    return {
      accepted: false,
      semanticValidationPassed: false,
      cleanedTitle: cleaned,
      academicCategory: 'Topic',
      confidenceScore: 0,
      rejectionReason: 'Metadata or insufficient length',
    };
  }

  const varCheck = isFormulaVariableLegend(rawCandidate);
  const cleanedVarCheck = isFormulaVariableLegend(cleaned);
  if (
    varCheck.isVariable ||
    cleanedVarCheck.isVariable ||
    /^[a-zA-Z]\s*[:=\-—]\s*/.test(rawCandidate.trim())
  ) {
    return {
      accepted: false,
      semanticValidationPassed: false,
      cleanedTitle: rawCandidate.trim(),
      academicCategory: 'Concept',
      confidenceScore: 8,
      rejectionReason: `Formula variable component ("${rawCandidate.trim()}"), not a standalone topic`,
    };
  }

  const fragCheck = isSentenceFragmentOrMidParagraphSplit(rawCandidate);
  if (fragCheck.isFragment) {
    return {
      accepted: false,
      semanticValidationPassed: false,
      cleanedTitle: rawCandidate.trim(),
      academicCategory: 'Topic',
      confidenceScore: 12,
      rejectionReason: fragCheck.reason || 'Sentence fragment',
    };
  }

  for (const rule of REJECTED_STRUCTURAL_HEADER_PATTERNS) {
    if (rule.pattern.test(cleaned) || rule.pattern.test(rawCandidate.trim())) {
      return {
        accepted: false,
        semanticValidationPassed: false,
        cleanedTitle: cleaned,
        academicCategory: 'Topic',
        confidenceScore: 15,
        rejectionReason: rule.reason,
      };
    }
  }

  if (
    isSolutionStepOrSubHeading(rawCandidate) ||
    isSolutionStepOrSubHeading(cleaned) ||
    isFormulaLine(rawCandidate) ||
    isFormulaLine(cleaned) ||
    isWorkedExampleLine(rawCandidate) ||
    isWorkedExampleLine(cleaned) ||
    isDerivationLine(rawCandidate) ||
    isDerivationLine(cleaned) ||
    isExamQuestionLine(rawCandidate) ||
    isExamQuestionLine(cleaned)
  ) {
    return {
      accepted: false,
      semanticValidationPassed: false,
      cleanedTitle: cleaned,
      academicCategory: 'Topic',
      confidenceScore: 15,
      rejectionReason: 'Formula, Worked Example, or Solution Step',
    };
  }

  if (
    cleaned.includes(':') ||
    /^(?:these|those|this|that|it|they|we|you|he|she|where|when|while|although|because|since|if|unless|however|moreover|furthermore|therefore|thus|hence|consequently|subsequently|accordingly|meanwhile|nonetheless|nevertheless|instead|otherwise|rather|indeed|certainly|obviously|clearly|simply|merely|only|just|even|also|too|very|quite|rather|almost|nearly|hardly|scarcely|barely|let|suppose|consider|assume|recall|observe|notice|see|show|find|calculate|determine|evaluate|solve|prove|state|define|explain|discuss|compare|contrast|with|without)\b/i.test(
      cleaned
    ) ||
    /\b(?:of|in|to|for|with|on|at|from|by|about|as|into|like|through|after|over|between|out|against|during|without|before|under|around|among|the|a|an|and|or|but|nor|so|yet|therefore|thus|hence)$/i.test(
      cleaned
    )
  ) {
    return {
      accepted: false,
      semanticValidationPassed: false,
      cleanedTitle: cleaned,
      academicCategory: 'Topic',
      confidenceScore: 25,
      rejectionReason: 'Failed semantic learning-unit validation',
    };
  }

  const wc = countWordsInText(cleaned);
  let score = 60;
  let detectedCategory: AcceptedAcademicTopicType = 'Topic';
  let matchedAcademicDomain = false;

  for (const taxRule of ACADEMIC_TAXONOMY_RULES) {
    if (taxRule.pattern.test(cleaned)) {
      detectedCategory = taxRule.category;
      score += taxRule.confidenceBoost;
      matchedAcademicDomain = true;
      break;
    }
  }

  if (wc >= 2 && wc <= 7) {
    score += 14;
  } else if (wc === 1 && !matchedAcademicDomain) {
    score -= 20;
  } else if (wc > 7) {
    score -= 20;
  }

  const words = cleaned.split(/\s+/);
  const capitalizedCount = words.filter((w) => /^[A-Z]/.test(w)).length;
  const titleCaseRatio = capitalizedCount / Math.max(1, words.length);
  if (titleCaseRatio >= 0.5) {
    score += 6;
  }

  const finalScore = Math.max(0, Math.min(99, score));
  const semanticValidationPassed =
    matchedAcademicDomain || (wc >= 2 && wc <= 6 && titleCaseRatio >= 0.6);
  const accepted =
    semanticValidationPassed && finalScore >= TOPIC_CONFIDENCE_THRESHOLD;

  return {
    accepted,
    semanticValidationPassed,
    cleanedTitle: cleaned,
    academicCategory: detectedCategory,
    confidenceScore: finalScore,
    rejectionReason: accepted
      ? undefined
      : !semanticValidationPassed
      ? 'Failed semantic learning-unit validation'
      : `Below ${TOPIC_CONFIDENCE_THRESHOLD}% confidence threshold`,
  };
}

export function classifyDocumentStructure(
  fullText: string,
  docTitle: string
): {
  blocks: ClassifiedDocumentBlock[];
  summary: DocumentStructureSummary;
} {
  const rawLines = fullText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3 && !isTitleOrMetadataNoise(l, docTitle));

  const blocks: ClassifiedDocumentBlock[] = [];
  const rejectedCandidates: RejectedTopicAuditItem[] = [];
  const seenRejected = new Set<string>();

  const counts: Record<DocumentContentType, number> = {
    Topic: 0,
    Definition: 0,
    Formula: 0,
    'Worked Example': 0,
    Derivation: 0,
    'Exam Question': 0,
    'Solution Step': 0,
  };

  let currentParentTopic = docTitle;
  let exampleContextRemainingLines = 0;

  const logRejectedCandidate = (
    text: string,
    reason: string,
    score: number
  ) => {
    const norm = text.toLowerCase().trim();
    if (!seenRejected.has(norm) && rejectedCandidates.length < 18) {
      seenRejected.add(norm);
      rejectedCandidates.push({
        rawText: text.trim(),
        rejectionReason: reason,
        confidenceScore: score,
      });
    }
  };

  rawLines.forEach((line, idx) => {
    const wc = countWordsInText(line);
    let contentType: DocumentContentType | null = null;

    const varLegend = isFormulaVariableLegend(line);
    if (varLegend.isVariable) {
      logRejectedCandidate(
        line,
        `Formula variable (${varLegend.symbol} → ${varLegend.meaning}) attached to parent Formula`,
        8
      );
      contentType = 'Formula';
    }

    if (!contentType && wc <= 8 && !line.endsWith('.')) {
      const frag = isSentenceFragmentOrMidParagraphSplit(line);
      if (frag.isFragment) {
        logRejectedCandidate(
          line,
          frag.reason || 'Mid-sentence fragment',
          12
        );
        contentType =
          exampleContextRemainingLines > 0 ? 'Solution Step' : 'Definition';
      }
    }

    if (!contentType && wc <= 8 && !line.endsWith('.')) {
      for (const rule of REJECTED_STRUCTURAL_HEADER_PATTERNS) {
        if (rule.pattern.test(line)) {
          logRejectedCandidate(line, rule.reason, 15);
          break;
        }
      }
    }

    if (!contentType) {
      if (isWorkedExampleLine(line)) {
        contentType = 'Worked Example';
        exampleContextRemainingLines = 10;
      } else if (isSolutionStepOrSubHeading(line)) {
        contentType = 'Solution Step';
        if (wc <= 8) {
          logRejectedCandidate(line, 'Worked solution step', 10);
        }
        if (/^(?:solution|soln|given)\b/i.test(line)) {
          exampleContextRemainingLines = 10;
        }
      } else if (isDerivationLine(line)) {
        contentType = 'Derivation';
      } else if (isFormulaLine(line)) {
        contentType = 'Formula';
      } else if (isExamQuestionLine(line)) {
        contentType =
          exampleContextRemainingLines > 0 ? 'Solution Step' : 'Exam Question';
      } else if (isDefinitionLine(line)) {
        contentType = 'Definition';
      } else {
        if (
          exampleContextRemainingLines === 0 &&
          wc >= 1 &&
          wc <= 8 &&
          !line.endsWith('.')
        ) {
          const qualityEval = evaluateTopicQualityAndConfidence(line, docTitle);
          if (qualityEval.accepted && qualityEval.semanticValidationPassed) {
            contentType = 'Topic';
            currentParentTopic = qualityEval.cleanedTitle;
          } else {
            if (qualityEval.rejectionReason) {
              logRejectedCandidate(
                line,
                qualityEval.rejectionReason,
                qualityEval.confidenceScore
              );
            }
            contentType = 'Definition';
          }
        } else if (exampleContextRemainingLines > 0) {
          contentType = 'Solution Step';
        } else {
          contentType = 'Definition';
        }
      }
    }

    if (exampleContextRemainingLines > 0 && contentType !== 'Worked Example') {
      exampleContextRemainingLines -= 1;
    }

    counts[contentType] += 1;
    blocks.push({
      id: `blk-${idx + 1}`,
      contentType,
      text: line,
      parentTopicTitle: currentParentTopic,
    });
  });

  return {
    blocks,
    summary: {
      counts,
      sampleBlocks: blocks.slice(0, 40),
      rejectedCandidates,
      confidenceThreshold: TOPIC_CONFIDENCE_THRESHOLD,
    },
  };
}

// ============================================================================
// DYNAMIC HIERARCHY INDEXER (Organizes Navigation for Gemini API)
// ============================================================================
const CANONICAL_DOMAIN_TOPICS: {
  id: string;
  trigger: RegExp;
  title: string;
  category: AcceptedAcademicTopicType;
  subtopics: string[];
}[] = [
  {
    id: 'equations-of-motion',
    trigger: /\b(equations of motion|uniformly accelerated|suvat|kinematics)\b/i,
    title: 'Equations of Uniformly Accelerated Motion',
    category: 'Model',
    subtopics: [
      'Velocity-Time Relationship (v = u + at)',
      'Displacement-Time Relationship (s = ut + ½at²)',
      'Velocity-Displacement Relationship (v² = u² + 2as)',
    ],
  },
  {
    id: 'motion-under-gravity',
    trigger: /\b(motion under gravity|gravity|free fall|vertical projection|maximum height)\b/i,
    title: 'Motion Under Gravity',
    category: 'Concept',
    subtopics: [
      'Downward Free Fall & Acceleration Due to Gravity (g)',
      'Upward Vertical Projection & Maximum Height',
      'Time of Flight & Rebound Velocity',
    ],
  },
  {
    id: 'newtons-laws',
    trigger: /\b(newton's first law|newton's second law|newton's third law|newton’s laws|newton's laws|laws of motion|inertia)\b/i,
    title: 'Newton’s Laws of Motion',
    category: 'Law',
    subtopics: [
      'Newton’s First Law & Inertia',
      'Newton’s Second Law (F = ma & Rate of Change of Momentum)',
      'Newton’s Third Law (Action & Reaction)',
    ],
  },
  {
    id: 'linear-momentum-collisions',
    trigger: /\b(linear momentum|momentum|conservation of linear momentum|impulse|collisions?)\b/i,
    title: 'Linear Momentum, Impulse & Collisions',
    category: 'Principle',
    subtopics: [
      'Linear Momentum (p = mv) & Impulse (Ft = Δp)',
      'Principle of Conservation of Linear Momentum',
      'Elastic vs. Inelastic Collisions',
    ],
  },
  {
    id: 'vpns-network-security',
    trigger: /\b(vpn|virtual private network|tunneling|ipsec|public wi-fi|firewall|ids|ips)\b/i,
    title: 'VPNs, Firewalls & Network Security',
    category: 'Process',
    subtopics: [
      'Virtual Private Networks (VPN) & Encrypted Tunneling',
      'Firewalls, IDS & IPS Perimeter Defense',
      'Public Wi-Fi Risks & Mitigation',
    ],
  },
  {
    id: 'cloud-security',
    trigger: /\b(cloud|saas|paas|iaas|aws|azure|google drive|shared responsibility)\b/i,
    title: 'Cloud Security & Shared Responsibility',
    category: 'Model',
    subtopics: [
      'Shared Responsibility Model (Security OF vs. IN the Cloud)',
      'Cloud Service Models (IaaS, PaaS, SaaS)',
      'Cloud Access Control & Misconfiguration Prevention',
    ],
  },
  {
    id: 'data-encryption',
    trigger: /\b(encryption|cryptography|cipher|symmetric|asymmetric|public key|hashing|aes|rsa)\b/i,
    title: 'Data Encryption & Cryptography',
    category: 'Principle',
    subtopics: [
      'Symmetric Encryption (Shared Secret Key)',
      'Asymmetric Encryption (Public & Private Key Pairs)',
      'Cryptographic Hashing & Digital Signatures',
    ],
  },
  {
    id: 'phishing-social-engineering',
    trigger: /\b(phishing|social engineering|spear phishing|whaling|pretexting|vishing|smishing)\b/i,
    title: 'Phishing & Social Engineering',
    category: 'Concept',
    subtopics: [
      'Phishing, Spear Phishing & Whaling',
      'Vishing, Smishing & Pharming',
      'Human-Layer Psychological Triggers & Verification',
    ],
  },
  {
    id: 'passwords-authentication',
    trigger: /\b(password|authentication|authorization|mfa|2fa|biometric|brute force)\b/i,
    title: 'Passwords & Multi-Factor Authentication (MFA)',
    category: 'Principle',
    subtopics: [
      'Authentication vs. Authorization',
      'Multi-Factor Authentication (Know, Have, Are)',
      'Password Entropy, Salted Hashing & Credential Stuffing',
    ],
  },
  {
    id: 'malware-ransomware',
    trigger: /\b(malware|ransomware|trojan|worm|virus|spyware|rootkit|keylogger)\b/i,
    title: 'Malware & Ransomware',
    category: 'Topic',
    subtopics: [
      'Viruses, Worms & Trojan Horses',
      'Ransomware Extortion & Offline 3-2-1 Backups',
      'Spyware, Keyloggers & Endpoint Protection',
    ],
  },
  {
    id: 'email-social-privacy',
    trigger: /\b(email|spam|spoofing|social media|privacy|oversharing|osint|digital footprint)\b/i,
    title: 'Email Security & Social Media Privacy',
    category: 'Concept',
    subtopics: [
      'Email Spoofing, Malicious Attachments & Anti-Spam Protocols',
      'Digital Footprints (Active vs. Passive) & OSINT',
      'Social Media Privacy Controls & Identity Protection',
    ],
  },
];

export function buildSubjectLearningHierarchy(
  fullText: string,
  docTitle: string,
  subject: string,
  pageCount = 1
): SubjectLearningHierarchy {
  const { blocks, summary } = classifyDocumentStructure(fullText, docTitle);

  const extractedVariables: FormulaVariableComponent[] = [];
  const seenVarSymbols = new Set<string>();
  for (const blk of blocks) {
    const vCheck = isFormulaVariableLegend(blk.text);
    if (vCheck.isVariable && vCheck.symbol && vCheck.meaning) {
      if (!seenVarSymbols.has(vCheck.symbol)) {
        seenVarSymbols.add(vCheck.symbol);
        extractedVariables.push({
          symbol: vCheck.symbol,
          meaning: vCheck.meaning,
        });
      }
    }
  }

  const extractedFormulas = blocks
    .filter(
      (b) =>
        b.contentType === 'Formula' && !isFormulaVariableLegend(b.text).isVariable
    )
    .map((b) => b.text);

  const hierarchyTopics: HierarchyTopicNode[] = [];
  const seenNormalized = new Set<string>();
  const totalLen = Math.max(1, fullText.length);

  for (const dom of CANONICAL_DOMAIN_TOPICS) {
    const match = dom.trigger.exec(fullText);
    if (match) {
      const matchIndex = match.index;
      const estPage = Math.max(
        1,
        Math.min(pageCount, Math.ceil(((matchIndex + 1) / totalLen) * pageCount))
      );
      const topicId = `topic-dom-${dom.id}`;
      seenNormalized.add(dom.title.toLowerCase());

      const topicWindow = fullText.slice(
        Math.max(0, matchIndex - 300),
        Math.min(fullText.length, matchIndex + 3500)
      );
      const windowLines = topicWindow
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length >= 15);

      const concepts: HierarchyConceptNode[] = windowLines
        .filter((l) => isDefinitionLine(l) || countWordsInText(l) >= 8)
        .slice(0, 3)
        .map((l, idx) => ({
          id: `${topicId}-c-${idx + 1}`,
          title: dom.subtopics[idx] || `${dom.title} Concept #${idx + 1}`,
          explanation: l,
        }));

      const formulas: HierarchyFormulaNode[] = extractedFormulas
        .slice(0, 3)
        .map((expr, idx) => ({
          id: `${topicId}-f-${idx + 1}`,
          expression: expr,
          description: `Extracted formula under ${dom.title}`,
          variables: extractedVariables.slice(0, 5),
        }));

      const workedExamples: HierarchyWorkedExampleNode[] = blocks
        .filter((b) => b.contentType === 'Worked Example')
        .slice(0, 2)
        .map((we, idx) => ({
          id: `${topicId}-we-${idx + 1}`,
          problemStatement: we.text,
          solutionSteps: blocks
            .filter((b) => b.contentType === 'Solution Step')
            .slice(idx * 2, idx * 2 + 3)
            .map((s) => s.text),
        }));

      const subtopics: HierarchySubtopicNode[] = dom.subtopics.map(
        (stTitle, sIdx) => ({
          id: `${topicId}-sub-${sIdx + 1}`,
          title: stTitle,
          parentTopicId: topicId,
          concepts: concepts.slice(sIdx, sIdx + 1),
          formulas: formulas.slice(sIdx, sIdx + 1),
          workedExamples: sIdx === 0 ? workedExamples.slice(0, 1) : [],
        })
      );

      hierarchyTopics.push({
        id: topicId,
        title: dom.title,
        parentSubject: subject,
        academicCategory: dom.category,
        confidenceScore: 96,
        semanticValidationPassed: true,
        estimatedLocationLabel:
          pageCount > 1 ? `~Page ${estPage} of ${pageCount}` : 'Core Unit',
        subtopics,
        concepts,
        formulas,
        workedExamples,
      });
    }
  }

  const topicBlocks = blocks.filter((b) => b.contentType === 'Topic');
  for (const blk of topicBlocks) {
    if (hierarchyTopics.length >= 18) break;
    const evalRes = evaluateTopicQualityAndConfidence(blk.text, docTitle);
    if (!evalRes.accepted || !evalRes.semanticValidationPassed) continue;

    const norm = evalRes.cleanedTitle.toLowerCase();
    const overlaps = Array.from(seenNormalized).some(
      (ex) => ex.includes(norm.slice(0, 9)) || norm.includes(ex.slice(0, 9))
    );
    if (overlaps) continue;

    seenNormalized.add(norm);
    const topicId = `topic-hd-${hierarchyTopics.length + 1}`;
    const pos = fullText.indexOf(blk.text);
    const estPage =
      pos >= 0 && pageCount > 1
        ? Math.max(
            1,
            Math.min(pageCount, Math.ceil(((pos + 1) / totalLen) * pageCount))
          )
        : 1;

    const childDefs = blocks
      .filter(
        (b) =>
          b.parentTopicTitle === evalRes.cleanedTitle &&
          b.contentType === 'Definition' &&
          countWordsInText(b.text) >= 6
      )
      .slice(0, 3);

    const childFormulas = blocks
      .filter(
        (b) =>
          b.parentTopicTitle === evalRes.cleanedTitle &&
          b.contentType === 'Formula' &&
          !isFormulaVariableLegend(b.text).isVariable
      )
      .slice(0, 2);

    const childExamples = blocks
      .filter(
        (b) =>
          b.parentTopicTitle === evalRes.cleanedTitle &&
          b.contentType === 'Worked Example'
      )
      .slice(0, 1);

    const childSteps = blocks
      .filter(
        (b) =>
          b.parentTopicTitle === evalRes.cleanedTitle &&
          b.contentType === 'Solution Step'
      )
      .map((b) => b.text)
      .slice(0, 3);

    const concepts: HierarchyConceptNode[] = childDefs.map((d, cIdx) => ({
      id: `${topicId}-c-${cIdx + 1}`,
      title: `${evalRes.cleanedTitle} — Concept #${cIdx + 1}`,
      explanation: d.text,
    }));

    const formulas: HierarchyFormulaNode[] = childFormulas.map((f, fIdx) => ({
      id: `${topicId}-f-${fIdx + 1}`,
      expression: f.text,
      description: `Formula under ${evalRes.cleanedTitle}`,
      variables: extractedVariables.slice(0, 4),
    }));

    const workedExamples: HierarchyWorkedExampleNode[] = childExamples.map(
      (we, wIdx) => ({
        id: `${topicId}-we-${wIdx + 1}`,
        problemStatement: we.text,
        solutionSteps: childSteps,
      })
    );

    const subtopics: HierarchySubtopicNode[] = [
      {
        id: `${topicId}-sub-1`,
        title: `Core Principles of ${evalRes.cleanedTitle}`,
        parentTopicId: topicId,
        concepts,
        formulas,
        workedExamples,
      },
      {
        id: `${topicId}-sub-2`,
        title: `Applications & Problem Solving in ${evalRes.cleanedTitle}`,
        parentTopicId: topicId,
        concepts: [],
        formulas: [],
        workedExamples,
      },
    ];

    hierarchyTopics.push({
      id: topicId,
      title: evalRes.cleanedTitle,
      parentSubject: subject,
      academicCategory: evalRes.academicCategory,
      confidenceScore: evalRes.confidenceScore,
      semanticValidationPassed: true,
      estimatedLocationLabel:
        pageCount > 1 ? `~Page ${estPage} of ${pageCount}` : 'Core Unit',
      subtopics,
      concepts,
      formulas,
      workedExamples,
    });
  }

  return {
    subject,
    documentTitle: docTitle,
    topics: hierarchyTopics,
    rejectedItems: summary.rejectedCandidates || [],
  };
}

function classifySubjectFromExtractedText(
  fullText: string,
  fileName: string
): string {
  const len = fullText.length;
  const beginning = fullText.slice(0, 8000);
  const middle =
    len > 16000
      ? fullText.slice(Math.floor(len * 0.45), Math.floor(len * 0.45) + 8000)
      : '';
  const end = len > 24000 ? fullText.slice(Math.max(0, len - 8000)) : '';
  const sample = `${fileName} ${beginning} ${middle} ${end}`.toLowerCase();

  const subjectLexicons: { subject: string; terms: string[] }[] = [
    {
      subject: 'Physics',
      terms: [
        'newton',
        'momentum',
        'velocity',
        'acceleration',
        'equations of motion',
        'force',
        'kinetic energy',
        'potential energy',
        'projectile',
        'displacement',
        'friction',
        'gravity',
        'impulse',
        'collision',
        'bouncing',
      ],
    },
    {
      subject: 'Cyber Security & Computer Science',
      terms: [
        'cyber',
        'security',
        'malware',
        'phishing',
        'encryption',
        'firewall',
        'network',
        'password',
        'authentication',
        'vulnerability',
        'threat',
        'hacker',
        'hygiene',
        'cryptography',
        'ransomware',
        'intrusion',
        'confidentiality',
        'vpn',
        'cloud',
      ],
    },
    {
      subject: 'Chemistry',
      terms: [
        'stoichiometry',
        'molarity',
        'titration',
        'periodic table',
        'covalent',
        'electrolysis',
        'hydrocarbon',
        'alkane',
        'isotope',
        'boyle',
        'charles law',
        'oxidation',
      ],
    },
    {
      subject: 'Biology',
      terms: [
        'photosynthesis',
        'mitosis',
        'meiosis',
        'chromosome',
        'ecosystem',
        'osmosis',
        'plasmolysis',
        'chloroplast',
        'enzyme',
        'respiration',
        'genetics',
      ],
    },
    {
      subject: 'Mathematics',
      terms: [
        'quadratic',
        'logarithm',
        'trigonometry',
        'differentiation',
        'integration',
        'polynomial',
        'matrix',
        'determinant',
        'probability',
        'simultaneous',
      ],
    },
  ];

  let bestSubject = 'General Academic Study';
  let bestScore = 0;

  for (const entry of subjectLexicons) {
    let score = 0;
    for (const term of entry.terms) {
      if (sample.includes(term)) {
        score += term.includes(' ') ? 3 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestSubject = entry.subject;
    }
  }

  return bestSubject;
}

async function extractPdfPagesWithPdfJs(buffer: ArrayBuffer): Promise<{
  fullText: string;
  pageCount: number;
  pagesWithTextCount: number;
  firstPageText: string;
}> {
  const pdfBytes = new Uint8Array(buffer);

  const loadingTask = pdfjsLib.getDocument({
    data: pdfBytes,
    useSystemFonts: true,
    cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/cmaps/',
    cMapPacked: true,
    standardFontDataUrl:
      'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/standard_fonts/',
  });

  const pdfDocument = await loadingTask.promise;
  const pageCount = pdfDocument.numPages;
  const extractedPages: string[] = [];
  let pagesWithTextCount = 0;
  let firstPageText = '';

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await pdfDocument.getPage(pageNum);
    const textContent = await page.getTextContent({
      includeMarkedContent: false,
    });

    const lines: string[] = [];
    let currentLineTokens: string[] = [];
    let lastY: number | null = null;

    for (const rawItem of textContent.items) {
      if (!('str' in rawItem) || typeof rawItem.str !== 'string') {
        continue;
      }

      const str = rawItem.str;
      const currentY =
        Array.isArray(rawItem.transform) &&
        typeof rawItem.transform[5] === 'number'
          ? rawItem.transform[5]
          : null;

      if (
        lastY !== null &&
        currentY !== null &&
        Math.abs(currentY - lastY) > 3.5
      ) {
        if (currentLineTokens.length > 0) {
          lines.push(currentLineTokens.join(' ').replace(/\s+/g, ' ').trim());
          currentLineTokens = [];
        }
      }

      if (str.trim().length > 0) {
        currentLineTokens.push(str.trim());
      }

      if (rawItem.hasEOL && currentLineTokens.length > 0) {
        lines.push(currentLineTokens.join(' ').replace(/\s+/g, ' ').trim());
        currentLineTokens = [];
      }

      if (currentY !== null) {
        lastY = currentY;
      }
    }

    if (currentLineTokens.length > 0) {
      lines.push(currentLineTokens.join(' ').replace(/\s+/g, ' ').trim());
    }

    const pageText = lines.filter(Boolean).join('\n').trim();

    if (pageText.length > 0) {
      pagesWithTextCount += 1;
      extractedPages.push(pageText);
      if (!firstPageText) {
        firstPageText = pageText;
      }
    }
  }

  return {
    fullText: extractedPages.join('\n\n'),
    pageCount,
    pagesWithTextCount,
    firstPageText,
  };
}

export const documentKnowledgeService = {
  evaluateExtractionDiagnostics(
    rawText: string,
    pageCount = 1,
    pagesWithTextCount = 1,
    firstPageRaw = '',
    extractionEngine: 'pdfjs-dist' | 'text-reader' = 'pdfjs-dist',
    docTitle = 'Document'
  ): DocumentExtractionDiagnostics {
    const normalized = rawText
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .trim();

    const charCount = normalized.length;
    const wordCount = countWordsInText(normalized);
    const firstPageClean = (firstPageRaw || normalized).trim();
    const firstPagePreview = firstPageClean.slice(0, 1200);
    const first500CharsPreview = normalized.slice(0, 500);

    const hasPageText = charCount > 0 && wordCount > 0;

    if (!hasPageText) {
      return {
        pageCount,
        pagesWithTextCount: 0,
        charCount: 0,
        wordCount: 0,
        sentenceCount: 0,
        uniqueWordRatio: 0,
        qualityScore: 0,
        qualityLabel: 'Poor',
        extractionEngine,
        passed: false,
        failureReason:
          pageCount > 0
            ? `Document extraction failed. ${pageCount} page(s) were detected, but 0 selectable text characters exist (this PDF contains scanned images without an embedded text layer).`
            : 'Document extraction failed. No readable text could be found.',
        firstPagePreview: '',
        first500CharsPreview: '',
      };
    }

    const words = normalized
      .split(/\s+/)
      .map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, ''))
      .filter(Boolean);

    const uniqueWords = new Set(words);
    const uniqueWordRatio =
      words.length > 0 ? Number((uniqueWords.size / words.length).toFixed(2)) : 1;

    const segments = normalized
      .split(/\n+|(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);

    const sentenceCount = Math.max(1, segments.length);
    const qualityScore = Math.min(
      100,
      Math.max(70, Math.round(uniqueWordRatio * 40 + Math.min(60, wordCount / 2)))
    );

    const detectedSubject = classifySubjectFromExtractedText(
      normalized,
      docTitle
    );
    const { summary: structureSummary } = classifyDocumentStructure(
      normalized,
      docTitle
    );
    const learningHierarchy = buildSubjectLearningHierarchy(
      normalized,
      docTitle,
      detectedSubject,
      pageCount
    );
    structureSummary.learningHierarchy = learningHierarchy;

    return {
      pageCount: Math.max(1, pageCount),
      pagesWithTextCount: Math.max(1, pagesWithTextCount),
      charCount,
      wordCount,
      sentenceCount,
      uniqueWordRatio,
      qualityScore,
      qualityLabel: qualityScore >= 80 ? 'High' : 'Moderate',
      extractionEngine,
      passed: true,
      firstPagePreview,
      first500CharsPreview,
      structureSummary,
    };
  },

  detectAllMajorTopicsInDocument(
    fullText: string,
    fallbackTitle: string,
    pageCount = 1
  ): DetectedDocumentTopic[] {
    const subject = classifySubjectFromExtractedText(fullText, fallbackTitle);
    const hierarchy = buildSubjectLearningHierarchy(
      fullText,
      fallbackTitle,
      subject,
      pageCount
    );

    return hierarchy.topics
      .filter(
        (t) =>
          t.semanticValidationPassed &&
          t.confidenceScore >= TOPIC_CONFIDENCE_THRESHOLD
      )
      .map((t) => ({
        id: t.id,
        title: t.title,
        parentSubject: t.parentSubject,
        category: t.id.startsWith('topic-dom-') ? 'blueprint' : 'heading',
        academicCategory: t.academicCategory,
        confidenceScore: t.confidenceScore,
        semanticValidationPassed: true,
        blueprintId: t.id.startsWith('topic-dom-')
          ? t.id.replace('topic-dom-', '')
          : undefined,
        estimatedLocationLabel: t.estimatedLocationLabel,
        excerptPreview: t.concepts[0]?.explanation || t.title,
        subtopics: t.subtopics,
        concepts: t.concepts,
        associatedFormulas: t.formulas.map((f) => f.expression),
        formulaNodes: t.formulas,
        workedExampleNodes: t.workedExamples,
        associatedExamplesCount: t.workedExamples.length,
      }));
  },

  extractScopedContentForGemini(
    file: UploadedStudyFile,
    options?: {
      scope?: 'entire-document' | 'specific-topic' | 'specific-subtopic';
      targetTopicTitle?: string;
      targetSubtopicTitle?: string;
    }
  ): {
    scopeLabel: string;
    selectedTextContent: string;
    hierarchyContextSummary: string;
  } {
    const fullText = file.content || '';
    const scope = options?.scope || 'entire-document';
    const topicTitle = options?.targetTopicTitle || '';
    const subtopicTitle = options?.targetSubtopicTitle || '';

    const hierarchy =
      file.learningHierarchy ||
      buildSubjectLearningHierarchy(
        fullText,
        file.title,
        file.detectedSubject || 'Academic Study',
        file.extractionDiagnostics?.pageCount || 1
      );

    const hierarchyContextSummary = hierarchy.topics
      .map(
        (t, idx) =>
          `${idx + 1}. Topic: ${t.title} (${t.academicCategory}) -> Subtopics: ${t.subtopics
            .map((s) => s.title)
            .join(', ')}`
      )
      .join('\n');

    if (scope === 'entire-document' || (!topicTitle && !subtopicTitle)) {
      const len = fullText.length;
      const sampled =
        len <= 60000
          ? fullText
          : `${fullText.slice(0, 22000)}\n\n[...MIDDLE DOCUMENT SECTIONS...]\n\n${fullText.slice(
              Math.floor(len * 0.4),
              Math.floor(len * 0.4) + 20000
            )}\n\n[...CONCLUDING DOCUMENT SECTIONS...]\n\n${fullText.slice(
              len - 18000
            )}`;

      return {
        scopeLabel: `Entire Document: ${file.title}`,
        selectedTextContent: sampled,
        hierarchyContextSummary,
      };
    }

    const searchQuery = subtopicTitle || topicTitle;
    const keywords = searchQuery
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4);

    const paragraphs = fullText
      .split(/\n{2,}|\r?\n/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 20);

    const matchingParagraphs: string[] = [];
    for (let i = 0; i < paragraphs.length; i++) {
      const lowerP = paragraphs[i].toLowerCase();
      if (keywords.some((kw) => lowerP.includes(kw))) {
        const windowSlice = paragraphs
          .slice(Math.max(0, i - 1), Math.min(paragraphs.length, i + 8))
          .join('\n');
        matchingParagraphs.push(windowSlice);
        i += 5;
      }
      if (matchingParagraphs.join('\n\n').length >= 28000) break;
    }

    const combinedScopedText =
      matchingParagraphs.length > 0
        ? matchingParagraphs.join('\n\n---\n\n')
        : fullText.slice(0, 30000);

    const scopeLabel =
      scope === 'specific-subtopic' && subtopicTitle
        ? `Topic: ${topicTitle} → Subtopic: ${subtopicTitle}`
        : `Topic: ${topicTitle}`;

    return {
      scopeLabel,
      selectedTextContent: combinedScopedText,
      hierarchyContextSummary,
    };
  },

  async extractDocumentContent(
    file: File
  ): Promise<{
    fileRecord: UploadedStudyFile;
    diagnostics: DocumentExtractionDiagnostics;
  }> {
    const sizeKB = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel =
      sizeKB >= 1024 ? `${(sizeKB / 1024).toFixed(1)} MB` : `${sizeKB} KB`;
    const isTextOrMarkdown =
      file.type.startsWith('text/') || /\.(txt|md)$/i.test(file.name);

    let fullText = '';
    let firstPageText = '';
    let pageCount = 1;
    let pagesWithTextCount = 1;
    let engineUsed: 'pdfjs-dist' | 'text-reader' = 'pdfjs-dist';

    try {
      if (isTextOrMarkdown) {
        engineUsed = 'text-reader';
        fullText = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            resolve(
              typeof reader.result === 'string' ? reader.result.trim() : ''
            );
          reader.onerror = () => reject(new Error('Text file read error'));
          reader.readAsText(file);
        });
        firstPageText = fullText.slice(0, 2000);
        pageCount = Math.max(1, Math.ceil(fullText.length / 2500));
        pagesWithTextCount = fullText.length > 0 ? pageCount : 0;
      } else {
        engineUsed = 'pdfjs-dist';
        const arrayBuffer = await file.arrayBuffer();
        const pdfResult = await extractPdfPagesWithPdfJs(arrayBuffer);
        fullText = pdfResult.fullText;
        firstPageText = pdfResult.firstPageText;
        pageCount = pdfResult.pageCount;
        pagesWithTextCount = pdfResult.pagesWithTextCount;
      }
    } catch (err: unknown) {
      const errorMsg =
        err instanceof Error ? err.message : 'PDF parsing error.';
      const failedDiag: DocumentExtractionDiagnostics = {
        pageCount: 0,
        pagesWithTextCount: 0,
        charCount: 0,
        wordCount: 0,
        sentenceCount: 0,
        uniqueWordRatio: 0,
        qualityScore: 0,
        qualityLabel: 'Poor',
        extractionEngine: engineUsed,
        passed: false,
        failureReason: `Document extraction failed. (${errorMsg})`,
        firstPagePreview: '',
        first500CharsPreview: '',
      };

      const emptyRecord: UploadedStudyFile = {
        id: `doc-failed-${Date.now()}`,
        title: cleanDocumentTitle(file.name) || file.name,
        fileName: file.name,
        fileSizeLabel: sizeLabel,
        mimeType: file.type || 'application/pdf',
        studyMode: 'document',
        detectedTopics: [],
        allDetectedTopics: [],
        completedTopicIds: [],
        content: '',
        extractedTextPreview: '',
        extractionDiagnostics: failedDiag,
        uploadedAtIso: new Date().toISOString(),
      };

      return { fileRecord: emptyRecord, diagnostics: failedDiag };
    }

    const docTitle = cleanDocumentTitle(file.name) || 'Uploaded Document';

    const diagnostics = this.evaluateExtractionDiagnostics(
      fullText,
      pageCount,
      pagesWithTextCount,
      firstPageText,
      engineUsed,
      docTitle
    );

    const detectedSubject = diagnostics.passed
      ? classifySubjectFromExtractedText(fullText, file.name)
      : undefined;

    const allDetectedTopics = diagnostics.passed
      ? this.detectAllMajorTopicsInDocument(fullText, docTitle, pageCount)
      : [];

    const learningHierarchy =
      diagnostics.structureSummary?.learningHierarchy ||
      (diagnostics.passed
        ? buildSubjectLearningHierarchy(
            fullText,
            docTitle,
            detectedSubject || 'Academic Study',
            pageCount
          )
        : undefined);

    const explicitTopics = allDetectedTopics.map((t) => t.title);
    const storedContent = fullText.slice(0, 250000);

    const fileRecord: UploadedStudyFile = {
      id: `doc-${Date.now()}`,
      title: docTitle,
      fileName: file.name,
      fileSizeLabel: sizeLabel,
      mimeType: file.type || 'application/pdf',
      studyMode: 'document',
      detectedSubject,
      detectedTopics: explicitTopics,
      allDetectedTopics,
      learningHierarchy,
      completedTopicIds: [],
      content: storedContent,
      extractedTextPreview: diagnostics.firstPagePreview,
      extractionDiagnostics: diagnostics,
      uploadedAtIso: new Date().toISOString(),
    };

    return { fileRecord, diagnostics };
  },

  createVerifiedTextDocument(
    rawText: string,
    customTitle = 'Direct Study Text'
  ): {
    fileRecord: UploadedStudyFile;
    diagnostics: DocumentExtractionDiagnostics;
  } {
    const trimmed = rawText.trim();
    const estPages = Math.max(1, Math.ceil(trimmed.length / 2500));
    const diagnostics = this.evaluateExtractionDiagnostics(
      trimmed,
      estPages,
      trimmed.length > 0 ? estPages : 0,
      trimmed.slice(0, 2000),
      'text-reader',
      customTitle
    );

    const detectedSubject = diagnostics.passed
      ? classifySubjectFromExtractedText(trimmed, customTitle)
      : undefined;

    const allDetectedTopics = diagnostics.passed
      ? this.detectAllMajorTopicsInDocument(trimmed, customTitle, estPages)
      : [];

    const learningHierarchy =
      diagnostics.structureSummary?.learningHierarchy ||
      (diagnostics.passed
        ? buildSubjectLearningHierarchy(
            trimmed,
            customTitle,
            detectedSubject || 'Academic Study',
            estPages
          )
        : undefined);

    const explicitTopics = allDetectedTopics.map((t) => t.title);
    const sizeKB = Math.max(1, Math.round(trimmed.length / 1024));

    const fileRecord: UploadedStudyFile = {
      id: `doc-txt-${Date.now()}`,
      title: customTitle,
      fileName: `${customTitle.toLowerCase().replace(/\s+/g, '-')}.txt`,
      fileSizeLabel: `${sizeKB} KB`,
      mimeType: 'text/plain',
      studyMode: 'document',
      detectedSubject,
      detectedTopics: explicitTopics,
      allDetectedTopics,
      learningHierarchy,
      completedTopicIds: [],
      content: trimmed,
      extractedTextPreview: diagnostics.firstPagePreview,
      extractionDiagnostics: diagnostics,
      uploadedAtIso: new Date().toISOString(),
    };

    return { fileRecord, diagnostics };
  },
};