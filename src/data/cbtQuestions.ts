import {
  CBTQuestion,
  CBTSubjectConfig,
  CBTSubjectId,
  CBTOptionKey,
  ClassLevelId,
  QuestionDifficulty,
} from '../types';
import {
  NAPPS_CURRICULUM_SYLLABUS,
  RawSubjectSyllabus,
  VALID_CLASS_LEVELS,
} from './curriculumData';

export interface DifficultyDistribution {
  easy: number;
  medium: number;
  hard: number;
}

export function getDifficultyDistributionForClass(
  classLevel: ClassLevelId
): DifficultyDistribution {
  if (classLevel.startsWith('JSS')) {
    return { easy: 0.2, medium: 0.5, hard: 0.3 };
  }
  return { easy: 0.1, medium: 0.2, hard: 0.7 };
}

function assignDifficultyForIndex(
  classLevel: ClassLevelId,
  qIndexZeroBased: number
): QuestionDifficulty {
  const slot = qIndexZeroBased % 10;
  if (classLevel.startsWith('JSS')) {
    if (slot < 2) return 'easy';
    if (slot < 7) return 'medium';
    return 'hard';
  }
  if (slot === 0) return 'easy';
  if (slot < 3) return 'medium';
  return 'hard';
}

export function calculateEstimatedTimeSeconds(
  classLevel: ClassLevelId,
  subject: CBTSubjectId,
  difficulty: QuestionDifficulty
): number {
  const isQuantitative =
    subject === 'Mathematics' ||
    subject === 'Further Mathematics' ||
    subject === 'Physics' ||
    subject === 'Chemistry' ||
    subject === 'Basic Electricity' ||
    subject === 'Financial Accounting' ||
    subject === 'Bookkeeping' ||
    subject === 'Economics';

  const baseSeconds = classLevel.startsWith('SS')
    ? isQuantitative
      ? 55
      : 40
    : isQuantitative
    ? 45
    : 35;

  const difficultyAdder =
    difficulty === 'hard' ? 25 : difficulty === 'medium' ? 10 : 0;

  return baseSeconds + difficultyAdder;
}

function makeOptions(
  correctValue: string,
  distractors: [string, string, string],
  seedIndex: number,
  cycleSalt = 1
): {
  options: Record<CBTOptionKey, string>;
  correctOption: CBTOptionKey;
  correctAnswer: CBTOptionKey;
} {
  const keys: CBTOptionKey[] = ['A', 'B', 'C', 'D'];
  const hash =
    ((seedIndex * 7 + cycleSalt * 13 + Math.floor(seedIndex / 3) * 5) % 4 + 4) %
    4;
  const correctKey = keys[hash];

  const rotatedDistractors: [string, string, string] = [
    distractors[(seedIndex + cycleSalt) % 3],
    distractors[(seedIndex + cycleSalt + 1) % 3],
    distractors[(seedIndex + cycleSalt + 2) % 3],
  ];

  const result: Partial<Record<CBTOptionKey, string>> = {};
  let dIdx = 0;

  for (const k of keys) {
    if (k === correctKey) {
      result[k] = correctValue;
    } else {
      result[k] = rotatedDistractors[dIdx++];
    }
  }

  return {
    options: result as Record<CBTOptionKey, string>,
    correctOption: correctKey,
    correctAnswer: correctKey,
  };
}

function buildTeachingExplanation(
  coreExplanation: string,
  correctOption: CBTOptionKey,
  correctValue: string,
  distractorReasons: string
): string {
  return `Correct Answer (${correctOption} — ${correctValue}): ${coreExplanation} Why other options fail: ${distractorReasons}`;
}

function matchCuratedTopic(
  desiredTopic: string,
  syllabusTopics: string[]
): string {
  if (syllabusTopics.includes(desiredTopic)) return desiredTopic;
  const keywords = desiredTopic
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 3);

  for (const candidate of syllabusTopics) {
    const lower = candidate.toLowerCase();
    if (keywords.some((kw) => lower.includes(kw))) {
      return candidate;
    }
  }
  return syllabusTopics[0] || desiredTopic;
}

interface RawCuratedSeed {
  subject: string;
  topic: string;
  difficulty: QuestionDifficulty;
  questionText: string;
  correctValue: string;
  distractors: [string, string, string];
  coreExplanation: string;
  distractorAnalysis: string;
}

const CURATED_SEEDS: Record<string, RawCuratedSeed[]> = {
  'Use of English': [
    {
      subject: 'Use of English',
      topic:
        'Vocabulary Development: Synonyms, Antonyms, Idioms, Registers (Agriculture, Medicine, Law, Stock Exchange, Politics, Religion)',
      difficulty: 'medium',
      questionText:
        'Read the extract and infer the contextual meaning of the capitalized word: "Although the defence counsel pleaded for leniency on account of the defendant’s youth, the appellate tribunal enforced a STRINGENT statutory penalty."',
      correctValue: 'Rigorous and uncompromising',
      distractors: [
        'Provisional and subject to probation',
        'Arbitrary and vindictive',
        'Nominal and restorative',
      ],
      coreExplanation:
        'Contrasted with "leniency" via the concession marker "Although", "stringent" means strict, severe, and leaving no room for relaxation.',
      distractorAnalysis:
        '"Provisional" means temporary; "arbitrary" implies lack of legal basis (whereas the penalty was "statutory"); "nominal" means minimal in name only.',
    },
    {
      subject: 'Use of English',
      topic: 'Grammatical Accuracy: Rules of Concord (Subject-Verb Agreement)',
      difficulty: 'hard',
      questionText:
        'Select the option that satisfies standard English concord: "Neither the chief laboratory technologist nor the research assistants ______ able to explain why the equipment together with its backup batteries ______ malfunctioning yesterday."',
      correctValue: 'were / was',
      distractors: ['was / were', 'were / were', 'has been / is'],
      coreExplanation:
        'First blank: "Neither...nor" follows proximity concord with the nearer plural noun "assistants" → "were". Second blank: "together with" is a parenthetical accompaniment, so the verb agrees with the singular head noun "equipment" → "was".',
      distractorAnalysis:
        '"was / were" reverses both rules; "were / were" treats "equipment" or "together with" as plural; "has been / is" violates the past time marker "yesterday".',
    },
    {
      subject: 'Use of English',
      topic:
        'Structure: Phrases, Clauses (Noun, Adjectival, Adverbial), Phrasal Verbs and Adjuncts',
      difficulty: 'hard',
      questionText:
        'Determine the grammatical name and function of the bracketed expression: "The audit committee rejected the claim [that the warehouse inventory perished before the policy expired]."',
      correctValue: 'Noun clause in apposition to the noun "claim"',
      distractors: [
        'Defining relative (adjectival) clause qualifying the noun "claim"',
        'Adverbial clause of reason modifying the verb "rejected"',
        'Noun phrase acting as the direct object of "rejected"',
      ],
      coreExplanation:
        'Here "that" is a subordinating conjunction (not a relative pronoun because it plays no subject/object role inside the bracketed clause) introducing a content clause that restates the abstract noun "claim".',
      distractorAnalysis:
        'Candidates often misclassify it as an adjectival clause simply because it follows a noun, or as a noun phrase despite containing finite verbs ("perished", "expired").',
    },
    {
      subject: 'Use of English',
      topic:
        'Speech: Consonant Sounds, Clusters, Syllabic Consonants, Word Stress & Emphatic Stress',
      difficulty: 'medium',
      questionText:
        'In the utterance: "The EXTERNAL auditor queried the third-quarter disbursement," which question is directly answered when contrastive stress falls on EXTERNAL?',
      correctValue:
        'Did the internal auditor query the third-quarter disbursement?',
      distractors: [
        'Did the external auditor approve the third-quarter disbursement?',
        'Did the external auditor query the fourth-quarter disbursement?',
        'Did the external accountant query the third-quarter disbursement?',
      ],
      coreExplanation:
        'Emphatic stress on "EXTERNAL" contrasts that specific modifier with an alternative adjective ("internal") while keeping the verb, noun, and object unchanged.',
      distractorAnalysis:
        'Options questioning "approve", "fourth-quarter", or "accountant" shift the contrastive focus away from the capitalized word EXTERNAL.',
    },
    {
      subject: 'Use of English',
      topic:
        'Comprehension & Summary: Contextual Meaning, Writer’s Mood/Tone, Note-Making and Topic Sentences',
      difficulty: 'hard',
      questionText:
        'An editorial argues: "To celebrate a marginal drop in food inflation while transport tariffs triple is to applaud a bucket of water thrown on a burning warehouse." What tone and rhetorical device are combined here?',
      correctValue: 'Sardonic tone using analogy to expose policy inadequacy',
      distractors: [
        'Optimistic tone using hyperbole to praise incremental reform',
        'Nostalgic tone using personification to lament urban growth',
        'Detached tone using litotes to summarize fiscal data',
      ],
      coreExplanation:
        'Comparing a minor inflation drop amid soaring transport costs to throwing a bucket of water on a burning warehouse is a critical analogy delivered in a sardonic/ironic tone.',
      distractorAnalysis:
        'The writer is clearly critical rather than optimistic, nostalgic, or detached, and no non-human object is personified.',
    },
  ],
  Mathematics: [
    {
      subject: 'Mathematics',
      topic: 'Indices, Standard Form and Indicial Equations',
      difficulty: 'hard',
      questionText:
        'Solve for x in the exponential equation: 9^(x + 1) = 27^(x - 1).',
      correctValue: 'x = 5',
      distractors: ['x = 3', 'x = 2', 'x = -1'],
      coreExplanation:
        'Expressing both sides in base 3 gives (3²)^(x + 1) = (3³)^(x - 1) → 3^(2x + 2) = 3^(3x - 3). Equating powers: 2x + 2 = 3x - 3 → x = 5.',
      distractorAnalysis:
        'x = 3 comes from forgetting to multiply the +1 and -1 constants by the exponents 2 and 3 (2x + 1 = 3x - 1 → x = 2); x = -1 comes from sign errors when transposing.',
    },
    {
      subject: 'Mathematics',
      topic: 'Number Bases and Modular Arithmetic',
      difficulty: 'hard',
      questionText:
        'A warehouse records 234 in base n cartons in stock, which equals 94 cartons in base 10. Determine the number base n used.',
      correctValue: 'n = 6',
      distractors: ['n = 5', 'n = 7', 'n = 8'],
      coreExplanation:
        'Expanding in base n: 2n² + 3n + 4 = 94 → 2n² + 3n - 90 = 0 → (2n + 15)(n - 6) = 0. Since base n > 4 (the largest digit present), n = 6.',
      distractorAnalysis:
        'n = 5 gives 2(25)+3(5)+4 = 69 ≠ 94; n = 7 gives 2(49)+21+4 = 123 ≠ 94.',
    },
    {
      subject: 'Mathematics',
      topic: 'Quadratic Expressions, Factorization and Graphical Solutions',
      difficulty: 'hard',
      questionText:
        'If α and β are the roots of the quadratic equation 2x² - 7x + 3 = 0, evaluate α² + β².',
      correctValue: '37/4',
      distractors: ['49/4', '55/4', '19/2'],
      coreExplanation:
        'From the equation, α + β = -(-7)/2 = 7/2 and αβ = 3/2. Using α² + β² = (α + β)² - 2αβ = (7/2)² - 2(3/2) = 49/4 - 12/4 = 37/4.',
      distractorAnalysis:
        '49/4 forgets to subtract 2αβ; 55/4 adds +2αβ instead of subtracting; 19/2 forgets to divide the coefficients by the leading coefficient 2.',
    },
    {
      subject: 'Mathematics',
      topic: 'Logarithms and Antilogarithms',
      difficulty: 'hard',
      questionText:
        'Solve for x in the logarithmic equation: log₁₀(3x - 1) - log₁₀(x - 2) = 1.',
      correctValue: 'x = 19/7',
      distractors: ['x = 1', 'x = 21/7', 'x = 11/3'],
      coreExplanation:
        'Applying the quotient law: log₁₀((3x - 1)/(x - 2)) = 1 → (3x - 1)/(x - 2) = 10¹ = 10 → 3x - 1 = 10x - 20 → 7x = 19 → x = 19/7.',
      distractorAnalysis:
        'x = 1 arises from setting (3x - 1)/(x - 2) = 1 instead of 10¹; x = 21/7 comes from sign error 10(-2) + 1 = 21.',
    },
    {
      subject: 'Mathematics',
      topic:
        'Sets, Set Notation, Set Operations and Venn Diagrams (Up to 3 Sets)',
      difficulty: 'medium',
      questionText:
        'In a final-year science class of 60 students, 38 offer Physics, 34 offer Chemistry, and 8 offer neither Physics nor Chemistry. How many students offer Physics ONLY?',
      correctValue: '18 students',
      distractors: ['20 students', '14 students', '30 students'],
      coreExplanation:
        'n(P ∪ C) = 60 - 8 = 52. Intersection n(P ∩ C) = 38 + 34 - 52 = 20. Physics ONLY = n(P) - n(P ∩ C) = 38 - 20 = 18 students.',
      distractorAnalysis:
        '20 is the number offering BOTH subjects; 14 is Chemistry ONLY (34 - 20); 30 comes from subtracting 8 directly from 38.',
    },
  ],
  Biology: [
    {
      subject: 'Biology',
      topic:
        'Cellular Nutrition, Aerobic/Anaerobic Respiration (Krebs Cycle) and Excretion',
      difficulty: 'hard',
      questionText:
        'A variegated leaf on a destarched potted plant is enclosed in a glass flask containing potassium hydroxide (KOH) pellets and exposed to sunlight for 6 hours. When tested with iodine solution, neither the green nor the white region turns blue-black. Which deduction is valid?',
      correctValue:
        'Carbon(IV) oxide is indispensable for starch synthesis even when light and chlorophyll are available',
      distractors: [
        'Potassium hydroxide chemically bleaches chlorophyll in the palisade layer',
        'Variegated leaves cannot open their stomata inside transparent glass flasks',
        'Iodine solution only reacts with simple reducing sugars like glucose',
      ],
      coreExplanation:
        'KOH absorbs all CO₂ inside the flask. Even though the green leaf tissue had chlorophyll and sunlight, photosynthesis could not proceed without CO₂.',
      distractorAnalysis:
        'KOH does not touch or bleach the leaf; glass transmits light freely; iodine specifically tests for starch (amylose), not reducing sugars.',
    },
    {
      subject: 'Biology',
      topic:
        'The Cell: Structure, Functions, Diffusion, Osmosis, Plasmolysis and Haemolysis',
      difficulty: 'hard',
      questionText:
        'Three identical 50 mm potato cylinders are immersed for 1 hour in solutions X, Y, and Z. Their final lengths are: X = 54 mm (rigid), Y = 50 mm (unchanged), and Z = 45 mm (flaccid). How are solutions X, Y, and Z classified relative to the potato cell sap?',
      correctValue: 'X = Hypotonic, Y = Isotonic, Z = Hypertonic',
      distractors: [
        'X = Hypertonic, Y = Isotonic, Z = Hypotonic',
        'X = Isotonic, Y = Hypotonic, Z = Hypertonic',
        'X = Hypotonic, Y = Hypertonic, Z = Isotonic',
      ],
      coreExplanation:
        'Water enters the cell by endosmosis from a hypotonic medium (lengthening X to 54 mm), shows zero net movement in an isotonic medium (Y = 50 mm), and leaves the cell by exosmosis into a hypertonic medium (shrinking Z to 45 mm).',
      distractorAnalysis:
        'Reversing X and Z confuses the external solution concentration with internal turgor gain.',
    },
    {
      subject: 'Biology',
      topic:
        'Growth (Mitosis), Irritability (Tropic, Nastic, Taxis Responses), Movement and Reproduction (Meiosis)',
      difficulty: 'hard',
      questionText:
        'A woman with normal vision whose father was red-green colour-blind marries a colour-blind man. Given that colour blindness is an X-linked recessive trait (X^c), what is the probability that their first SON will be colour-blind?',
      correctValue: '50% (1/2)',
      distractors: ['100% (1)', '25% (1/4)', '0% (0)'],
      coreExplanation:
        'The woman is an obligate carrier (X^C X^c) because she inherited X^c from her father. A son inherits his Y chromosome from his father and either X^C (50%) or X^c (50%) from his mother.',
      distractorAnalysis:
        '25% is the probability across ALL children (boys and girls combined), whereas among sons specifically it is 1 out of 2 (50%); 100% wrongly assumes the father passes his X^c to his son.',
    },
  ],
  Chemistry: [
    {
      subject: 'Chemistry',
      topic:
        'Gas Laws: Boyle’s, Charles’, General Gas, Ideal Gas, Gay-Lussac’s, Avogadro’s, Graham’s Law and Mole Concept',
      difficulty: 'hard',
      questionText:
        '60 cm³ of hydrogen gas diffuses through a porous partition in 15 seconds. Under identical temperature and pressure, how long will it take 90 cm³ of oxygen gas to diffuse through the same partition? [H = 1, O = 16]',
      correctValue: '90.0 seconds',
      distractors: ['60.0 seconds', '37.5 seconds', '22.5 seconds'],
      coreExplanation:
        'Rate of H₂ = 60/15 = 4 cm³/s. By Graham’s Law, R(H₂)/R(O₂) = √(M_O₂ / M_H₂) = √(32/2) = 4, so R(O₂) = 4 / 4 = 1 cm³/s. Time for 90 cm³ of O₂ = 90 / 1 = 90.0 seconds.',
      distractorAnalysis:
        '60.0 s forgets to scale from 60 cm³ to 90 cm³; 22.5 s divides by 4 instead of multiplying time by 4.',
    },
    {
      subject: 'Chemistry',
      topic:
        'Acids, Bases and Salts: pH Scale, Indicators, Deliquescence, Efflorescence and Hygroscopy',
      difficulty: 'hard',
      questionText:
        'In an acid-base titration, 25.0 cm³ of 0.12 mol/dm³ Na₂CO₃ solution required 30.0 cm³ of HCl solution for complete neutralization: Na₂CO₃ + 2HCl → 2NaCl + H₂O + CO₂. Calculate the molar concentration of the HCl.',
      correctValue: '0.20 mol/dm³',
      distractors: ['0.10 mol/dm³', '0.05 mol/dm³', '0.24 mol/dm³'],
      coreExplanation:
        'From (C_A V_A)/(C_B V_B) = n_A/n_B = 2/1: C_A = (2 × 0.12 × 25.0) / 30.0 = 6.0 / 30.0 = 0.20 mol/dm³.',
      distractorAnalysis:
        '0.10 mol/dm³ ignores the 2:1 stoichiometric mole ratio; 0.05 mol/dm³ inverts the mole ratio to 1:2.',
    },
  ],
  Physics: [
    {
      subject: 'Physics',
      topic:
        'Current Electricity: Electric Circuits, Ohm’s Law, Electrical Work and Power',
      difficulty: 'hard',
      questionText:
        'A battery of e.m.f. 12.0 V and internal resistance 1.5 Ω is connected to an external load resistor of 4.5 Ω. Calculate the terminal potential difference across the load and the potential drop ("lost volts") inside the battery.',
      correctValue: 'Terminal p.d. = 9.0 V, Lost volts = 3.0 V',
      distractors: [
        'Terminal p.d. = 12.0 V, Lost volts = 0.0 V',
        'Terminal p.d. = 10.5 V, Lost volts = 1.5 V',
        'Terminal p.d. = 8.0 V, Lost volts = 4.0 V',
      ],
      coreExplanation:
        'Total circuit resistance = 4.5 + 1.5 = 6.0 Ω. Current I = 12.0 / 6.0 = 2.0 A. Terminal p.d. V = IR = 2.0 × 4.5 = 9.0 V; Lost volts v = Ir = 2.0 × 1.5 = 3.0 V.',
      distractorAnalysis:
        '12.0 V ignores internal resistance under load; 10.5 V subtracts 1.5 Ω directly from 12.0 V without multiplying by the 2.0 A current.',
    },
    {
      subject: 'Physics',
      topic:
        'Equilibrium of Forces (Moments, Centre of Gravity), Archimedes’ Principle and Law of Floatation',
      difficulty: 'hard',
      questionText:
        'A solid metal block weighs 80 N in air, 60 N when completely immersed in water, and 64 N when completely immersed in an unknown liquid X. Calculate the relative density of liquid X.',
      correctValue: '0.80',
      distractors: ['1.25', '0.75', '1.07'],
      coreExplanation:
        'Upthrust in liquid X = 80 - 64 = 16 N. Upthrust in water = 80 - 60 = 20 N. Relative density of liquid X = Upthrust in liquid / Upthrust in water = 16 / 20 = 0.80.',
      distractorAnalysis:
        '1.25 inverts the ratio (20/16); 1.07 divides apparent weights (64/60) instead of upthrusts.',
    },
  ],
};

// Natural Nigerian place/institution contexts so non-quantitative stems remain 100% unique without artificial "#qNumber" metadata
const NIGERIAN_CONTEXTS = [
  'a Lagos metropolitan school',
  'an Abuja municipal council',
  'a Kano agro-processing cooperative',
  'a Port Harcourt industrial facility',
  'an Ibadan research institute',
  'an Enugu regional directorate',
  'a Kaduna technical college',
  'a Calabar coastal municipality',
  'an Ilorin commercial enterprise',
  'a Jos highland community',
  'an Abeokuta civic forum',
  'a Benin cultural heritage centre',
  'an Akure agricultural extension unit',
  'a Maiduguri regional board',
  'an Owerri educational foundation',
  'a Sokoto trade association',
  'a Warri maritime terminal',
  'an Osogbo artisan guild',
  'a Lokoja riverine transport hub',
  'an Uyo community health centre',
];

const QUESTION_BANK_CACHE: Record<string, CBTQuestion[]> = {};

export function getSubjectQuestionBank(
  classLevel: ClassLevelId,
  subject: CBTSubjectId
): CBTQuestion[] {
  const cacheKey = `${classLevel}::${subject}`;
  if (QUESTION_BANK_CACHE[cacheKey]) {
    return QUESTION_BANK_CACHE[cacheKey];
  }

  const classCatalog = NAPPS_CURRICULUM_SYLLABUS[classLevel] || {};
  const syllabus: RawSubjectSyllabus | undefined = classCatalog[subject];
  const topics =
    syllabus && syllabus.topics.length > 0
      ? syllabus.topics
      : [`${subject} Core Curriculum`];

  const targetBankSize = Math.max(100, topics.length * 10);

  const prefix = `${classLevel.toLowerCase()}-${(
    syllabus?.code || subject.slice(0, 3)
  ).toLowerCase()}`;
  const bank: CBTQuestion[] = [];
  const usedTexts = new Set<string>();

  const pushUniqueQuestion = (q: CBTQuestion, fallbackContextIndex: number) => {
    let finalQuestionText = q.questionText;
    if (usedTexts.has(finalQuestionText)) {
      const ctx =
        NIGERIAN_CONTEXTS[fallbackContextIndex % NIGERIAN_CONTEXTS.length];
      finalQuestionText = `In a case involving ${ctx} (${
        fallbackContextIndex + 2
      } participants): ${q.questionText}`;
    }
    usedTexts.add(finalQuestionText);
    bank.push({
      ...q,
      correctAnswer: q.correctOption,
      questionText: finalQuestionText,
    });
  };

  const curatedKey =
    subject === 'English Studies'
      ? 'Use of English'
      : subject === 'Literature in English'
      ? 'Literature-in-English'
      : subject;

  const curatedList = CURATED_SEEDS[curatedKey] || [];
  for (let i = 0; i < curatedList.length && bank.length < targetBankSize; i++) {
    const seed = curatedList[i];
    const qIdx = bank.length + 1;
    const difficulty = assignDifficultyForIndex(classLevel, bank.length);
    const { options, correctOption, correctAnswer } = makeOptions(
      seed.correctValue,
      seed.distractors,
      qIdx,
      i + 3
    );

    pushUniqueQuestion(
      {
        id: `${prefix}-${qIdx}`,
        classLevel,
        subject,
        topic: matchCuratedTopic(seed.topic, topics),
        difficulty,
        estimatedTime: calculateEstimatedTimeSeconds(
          classLevel,
          subject,
          difficulty
        ),
        questionText: seed.questionText,
        options,
        correctOption,
        correctAnswer,
        explanation: buildTeachingExplanation(
          seed.coreExplanation,
          correctOption,
          seed.correctValue,
          seed.distractorAnalysis
        ),
      },
      qIdx
    );
  }

  while (bank.length < targetBankSize) {
    const qNumber = bank.length + 1;
    const difficulty = assignDifficultyForIndex(classLevel, bank.length);
    const estimatedTime = calculateEstimatedTimeSeconds(
      classLevel,
      subject,
      difficulty
    );
    const topicIndex = (qNumber - 1) % topics.length;
    const cycleNumber = Math.floor((qNumber - 1) / topics.length) + 1;
    const currentTopic = topics[topicIndex];
    const topicLower = currentTopic.toLowerCase();
    const otherTopic1 =
      topics[(topicIndex + 1) % topics.length] || 'Applied Systems';
    const variant = (qNumber + cycleNumber * 3) % 10;
    const localContext =
      NIGERIAN_CONTEXTS[(qNumber + cycleNumber) % NIGERIAN_CONTEXTS.length];

    // =========================================================================
    // 1. MATHEMATICS & FURTHER MATHEMATICS (Zero Metadata Tags in Question Text)
    // =========================================================================
    if (subject === 'Mathematics' || subject === 'Further Mathematics') {
      if (
        topicLower.includes('base') ||
        topicLower.includes('binary') ||
        topicLower.includes('modular')
      ) {
        const a = qNumber + 15;
        const b = (cycleNumber % 7) + 6;
        const diffDec = a - b;
        const correctVal = `${diffDec.toString(2)}₂`;
        const d1 = `${(a + b).toString(2)}₂`;
        const d2 = `${(diffDec + 2).toString(2)}₂`;
        const d3 = `${(diffDec - 1).toString(2)}₂`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `A digital logic counter holds the binary value ${a.toString(
              2
            )}₂. After subtracting ${b.toString(
              2
            )}₂ during an arithmetic cycle, what binary value remains?`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Converting to base 10: ${a.toString(2)}₂ = ${a}₁₀ and ${b.toString(
                2
              )}₂ = ${b}₁₀. Subtracting gives ${a} - ${b} = ${diffDec}₁₀ = ${correctVal}.`,
              correctOption,
              correctVal,
              `${d1} results from adding instead of subtracting; ${d2} and ${d3} arise from a 1-bit borrow error in the twos/units column.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('indices') ||
        topicLower.includes('standard form')
      ) {
        const base = (cycleNumber % 3) + 2;
        const xVal = (qNumber % 4) + 2;
        const offset = (cycleNumber % 3) + 1;
        const coeff = (qNumber % 3) + 2;
        const power = coeff * xVal - offset;
        const rhs = Math.pow(base, power);
        const correctVal = `x = ${xVal}`;
        const d1 = `x = ${(power / coeff).toFixed(1)}`;
        const d2 = `x = ${xVal - offset}`;
        const d3 = `x = ${xVal + 1}`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `Find the value of x that satisfies the indicial equation: ${base}^(${coeff}x - ${offset}) = ${rhs}.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Express ${rhs} as a power of ${base}: ${rhs} = ${base}^${power}. Equating indices gives ${coeff}x - ${offset} = ${power} → ${coeff}x = ${
                coeff * xVal
              } → x = ${xVal}.`,
              correctOption,
              correctVal,
              `${d1} forgets to add ${offset} before dividing by ${coeff}; ${d2} subtracts ${offset} instead of adding it to ${power}.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('logarithm') ||
        topicLower.includes('surd')
      ) {
        const k = (qNumber % 6) + 2;
        const m = [2, 3, 5, 6, 7, 10][cycleNumber % 6];
        const c2 = (cycleNumber % 3) + 2;
        const val1 = k * k * m;
        const val2 = c2 * c2 * m;
        const sumCoeff = k + c2;
        const correctVal = `${sumCoeff}√${m}`;
        const d1 = `√${val1 + val2}`;
        const d2 = `${k * c2}√${m}`;
        const d3 = `${sumCoeff}√${2 * m}`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `Simplify the surd expression √${val1} + √${val2} into its simplest form a√b.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Factor out perfect squares: √${val1} = √(${
                k * k
              } × ${m}) = ${k}√${m}, and √${val2} = √(${
                c2 * c2
              } × ${m}) = ${c2}√${m}. Adding like surds gives (${k} + ${c2})√${m} = ${correctVal}.`,
              correctOption,
              correctVal,
              `${d1} commits the common algebraic error √a + √b = √(a+b); ${d2} multiplies the coefficients instead of adding; ${d3} adds the radicands (${m}+${m}=${
                2 * m
              }).`
            ),
          },
          qNumber
        );
      } else if (topicLower.includes('set') || topicLower.includes('venn')) {
        const total = qNumber + 50;
        const neither = (cycleNumber % 6) + 4;
        const nA = Math.floor(total * 0.62);
        const nB = Math.floor(total * 0.54);
        const union = total - neither;
        const both = nA + nB - union;
        const exactlyOne = nA - both + (nB - both);
        const correctVal = `${exactlyOne} candidates`;
        const d1 = `${both} candidates`;
        const d2 = `${union} candidates`;
        const d3 = `${nA + nB - total} candidates`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `In a survey of ${total} candidates, ${nA} registered for Mathematics, ${nB} registered for Biology, and ${neither} registered for neither subject. How many candidates registered for EXACTLY ONE of the two subjects?`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `n(M ∪ B) = ${total} - ${neither} = ${union}. Both n(M ∩ B) = ${nA} + ${nB} - ${union} = ${both}. Candidates taking exactly one subject = (${nA} - ${both}) + (${nB} - ${both}) = ${exactlyOne}.`,
              correctOption,
              correctVal,
              `${d1} is the intersection n(M ∩ B) (both subjects); ${d2} is the union n(M ∪ B) (at least one subject); ${d3} forgets to subtract the ${neither} candidates taking neither.`
            ),
          },
          qNumber
        );
      } else if (topicLower.includes('quadratic')) {
        const width = (qNumber % 8) + 4;
        const diff = (cycleNumber % 5) + 3;
        const length = width + diff;
        const area = length * width;
        const perimeter = 2 * (length + width);
        const correctVal = `${perimeter} m`;
        const d1 = `${length + width} m`;
        const d2 = `${width} m`;
        const d3 = `${2 * (width + diff)} m`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `A rectangular solar farm at ${localContext} is ${diff} m longer than it is wide. If its area is ${area} m², calculate the total perimeter of fencing required to enclose it.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Let width = w, so length = w + ${diff}. Area = w(w + ${diff}) = ${area} → w² + ${diff}w - ${area} = 0 → (w - ${width})(w + ${length}) = 0. Thus width = ${width} m, length = ${length} m, and Perimeter = 2(${length} + ${width}) = ${perimeter} m.`,
              correctOption,
              correctVal,
              `${d1} is the semi-perimeter (L + W) without doubling; ${d2} stops after finding the width w = ${width} m.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('approximation') ||
        topicLower.includes('estimation') ||
        topicLower.includes('fraction') ||
        topicLower.includes('percentage')
      ) {
        const markedPrice = (qNumber + 10) * 1000;
        const discountedPrice = markedPrice * 0.9;
        const finalPaid = discountedPrice * 1.05;
        const wrongNetPct = markedPrice * 0.95;
        const correctVal = `₦${finalPaid.toLocaleString()}`;
        const d1 = `₦${wrongNetPct.toLocaleString()}`;
        const d2 = `₦${discountedPrice.toLocaleString()}`;
        const d3 = `₦${(markedPrice * 1.05).toLocaleString()}`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `An inverter system has a list price of ₦${markedPrice.toLocaleString()}. A dealer grants a 10% trade discount on the list price and then adds 5% VAT on the discounted invoice. How much does the buyer pay?`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Discounted price = 0.90 × ₦${markedPrice.toLocaleString()} = ₦${discountedPrice.toLocaleString()}. Adding 5% VAT on the discounted amount = 1.05 × ₦${discountedPrice.toLocaleString()} = ${correctVal}.`,
              correctOption,
              correctVal,
              `${d1} wrongly nets the percentages (10% - 5% = 5% discount); ${d2} omits the 5% VAT step; ${d3} omits the 10% discount.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('mensuration') ||
        topicLower.includes('perimeter') ||
        topicLower.includes('area') ||
        topicLower.includes('volume') ||
        topicLower.includes('3d')
      ) {
        const diameter = 14;
        const height = qNumber + 6;
        const correctVol = 22 * 7 * height;
        const diameterTrapVol = 22 * 14 * 14 * height;
        const curvedAreaTrap = 2 * 22 * height;
        const correctVal = `${correctVol.toLocaleString()} cm³`;
        const d1 = `${diameterTrapVol.toLocaleString()} cm³`;
        const d2 = `${curvedAreaTrap.toLocaleString()} cm³`;
        const d3 = `${(correctVol / 2).toLocaleString()} cm³`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `A cylindrical storage vessel has an internal DIAMETER of ${diameter} cm and a height of ${height} cm. Calculate its maximum volume capacity [Take π = 22/7].`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Radius r = Diameter / 2 = 7 cm. Volume V = πr²h = (22/7) × 7² × ${height} = 154 × ${height} = ${correctVal}.`,
              correctOption,
              correctVal,
              `${d1} substitutes the full diameter (14 cm) for r in πr²h; ${d2} computes curved surface area (2πrh) instead of volume.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('polygon') ||
        topicLower.includes('angle') ||
        topicLower.includes('triangle') ||
        topicLower.includes('construction') ||
        topicLower.includes('proof')
      ) {
        const extAngle = [15, 18, 20, 24, 30, 36, 40, 45][qNumber % 8];
        const nSides = 360 / extAngle;
        const intAngle = 180 - extAngle;
        const sumInterior = (nSides - 2) * 180;
        const correctVal = `${nSides} sides (Sum of interior angles = ${sumInterior}°)`;
        const d1 = `${nSides + 2} sides (Sum of interior angles = ${
          nSides * 180
        }°)`;
        const d2 = `${Math.round(
          360 / intAngle
        )} sides (Sum of interior angles = 360°)`;
        const d3 = `${nSides - 2} sides (Sum of interior angles = ${
          (nSides - 4) * 180
        }°)`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `Each interior angle of a regular polygon in an architectural blueprint for ${localContext} measures ${intAngle}°. Determine the number of sides and the sum of its interior angles.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Each exterior angle = 180° - ${intAngle}° = ${extAngle}°. Number of sides n = 360° / ${extAngle}° = ${nSides}. Sum of interior angles = (n - 2) × 180° = ${sumInterior}°.`,
              correctOption,
              correctVal,
              `${d1} uses n × 180° instead of (n - 2) × 180°; ${d2} divides 360° by the interior angle instead of the exterior angle.`
            ),
          },
          qNumber
        );
      } else if (topicLower.includes('trigonometr')) {
        const towerHeight = (qNumber + 4) * 6;
        const horizDist = (towerHeight * 1.732).toFixed(1);
        const multTrap = (towerHeight / 1.732).toFixed(1);
        const correctVal = `${horizDist} m`;
        const d1 = `${multTrap} m`;
        const d2 = `${towerHeight.toFixed(1)} m`;
        const d3 = `${(towerHeight * 2).toFixed(1)} m`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `From the top of a cliff ${towerHeight} m high, the angle of depression of a buoy at sea is 30°. Calculate the horizontal distance of the buoy from the foot of the cliff [Take √3 = 1.732].`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Angle of elevation from the buoy = angle of depression = 30°. tan(30°) = Opposite / Adjacent = ${towerHeight} / x → x = ${towerHeight} / (1/√3) = ${towerHeight} × 1.732 = ${correctVal}.`,
              correctOption,
              correctVal,
              `${d1} multiplies by tan(30°) instead of dividing; ${d2} assumes a 45° angle; ${d3} uses sin(30°) = 0.5 (which gives the slant hypotenuse, not horizontal distance).`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('statistic') ||
        topicLower.includes('data') ||
        topicLower.includes('location') ||
        topicLower.includes('dispersion')
      ) {
        const nA = 20;
        const meanA = qNumber + 48;
        const nB = 30;
        const meanB = meanA + 10;
        const combinedMean = (
          (nA * meanA + nB * meanB) /
          (nA + nB)
        ).toFixed(1);
        const unweightedTrap = ((meanA + meanB) / 2).toFixed(1);
        const correctVal = `${combinedMean}`;
        const d1 = `${unweightedTrap}`;
        const d2 = `${meanB.toFixed(1)}`;
        const d3 = `${(meanA + 2).toFixed(1)}`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `In a joint assessment, Section A (${nA} students) recorded a mean score of ${meanA} while Section B (${nB} students) recorded a mean score of ${meanB}. Calculate the weighted mean score for all 50 students combined.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Total score = (${nA} × ${meanA}) + (${nB} × ${meanB}) = ${
                nA * meanA + nB * meanB
              }. Combined mean = Total / 50 = ${correctVal}.`,
              correctOption,
              correctVal,
              `${d1} is the unweighted average (${meanA} + ${meanB})/2, which ignores the fact that Section B has more students than Section A.`
            ),
          },
          qNumber
        );
      } else {
        const adultCost = (qNumber + 5) * 100;
        const childCost = adultCost / 2;
        const nAdults = (cycleNumber % 4) + 2;
        const nChildren = (cycleNumber % 5) + 3;
        const totalBill = nAdults * adultCost + nChildren * childCost;
        const correctVal = `₦${adultCost.toLocaleString()}`;
        const d1 = `₦${childCost.toLocaleString()}`;
        const d2 = `₦${Math.round(
          totalBill / (nAdults + nChildren)
        ).toLocaleString()}`;
        const d3 = `₦${(adultCost + 150).toLocaleString()}`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `An adult commuter fare is twice a student's fare. A group of ${nAdults} adults and ${nChildren} students paid a total fare of ₦${totalBill.toLocaleString()}. Determine the fare paid by ONE adult.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Let student fare = s, so adult fare = 2s. Total = ${nAdults}(2s) + ${nChildren}s = ₦${totalBill.toLocaleString()} → ${
                2 * nAdults + nChildren
              }s = ₦${totalBill.toLocaleString()} → s = ₦${childCost}. Adult fare = 2s = ${correctVal}.`,
              correctOption,
              correctVal,
              `${d1} stops after solving for the student fare s without doubling it for the adult fare; ${d2} divides total fare equally among all passengers.`
            ),
          },
          qNumber
        );
      }

    // =========================================================================
    // 2. PHYSICS & BASIC ELECTRICITY (Zero Metadata Tags in Question Text)
    // =========================================================================
    } else if (subject === 'Physics' || subject === 'Basic Electricity') {
      if (
        topicLower.includes('fundamental') ||
        topicLower.includes('derived') ||
        topicLower.includes('measuring')
      ) {
        const emptyG = 20 + (cycleNumber % 6);
        const waterFillG = emptyG + 50;
        const liquidFillG = emptyG + 35 + (qNumber % 28);
        const mWater = waterFillG - emptyG;
        const mLiquid = liquidFillG - emptyG;
        const rd = (mLiquid / mWater).toFixed(2);
        const grossTrap = (liquidFillG / waterFillG).toFixed(2);
        const invertedTrap = (mWater / mLiquid).toFixed(2);
        const { options, correctOption, correctAnswer } = makeOptions(
          rd,
          [grossTrap, invertedTrap, `${(Number(rd) + 0.25).toFixed(2)}`],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `An empty density bottle weighs ${emptyG} g. It weighs ${waterFillG} g when filled with water and ${liquidFillG} g when filled with oil. Calculate the relative density of the oil.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Mass of oil = ${liquidFillG} - ${emptyG} = ${mLiquid} g; Mass of equal volume of water = ${waterFillG} - ${emptyG} = ${mWater} g. Relative density = ${mLiquid}/${mWater} = ${rd}.`,
              correctOption,
              rd,
              `${grossTrap} fails to subtract the empty bottle mass (${emptyG} g); ${invertedTrap} inverts the ratio (water mass / oil mass).`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('friction') ||
        topicLower.includes('types of forces')
      ) {
        const mass = qNumber + 6;
        const mu = 0.25;
        const applied = mass * 10 * 0.45;
        const friction = mass * 10 * mu;
        const acc = ((applied - friction) / mass).toFixed(1);
        const noFrictionTrap = (applied / mass).toFixed(1);
        const addedFrictionTrap = ((applied + friction) / mass).toFixed(1);
        const correctVal = `${acc} m/s²`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [
            `${noFrictionTrap} m/s²`,
            `${addedFrictionTrap} m/s²`,
            `${(friction / mass).toFixed(1)} m/s²`,
          ],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `A horizontal force of ${applied.toFixed(
              1
            )} N pulls a ${mass} kg crate across a rough floor of coefficient of kinetic friction μ = 0.25 [g = 10 m/s²]. Calculate the acceleration of the crate.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Frictional force F_r = μmg = 0.25 × ${mass} × 10 = ${friction.toFixed(
                1
              )} N. Net force F_net = ${applied.toFixed(1)} - ${friction.toFixed(
                1
              )} = ${(applied - friction).toFixed(
                1
              )} N. Acceleration a = F_net / m = ${correctVal}.`,
              correctOption,
              correctVal,
              `${noFrictionTrap} m/s² completely ignores friction (F/m); ${addedFrictionTrap} m/s² adds friction to the pulling force instead of subtracting.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('kinematics') ||
        topicLower.includes('acceleration')
      ) {
        const u = (qNumber + 5) * 2;
        const maxH = ((u * u) / 20).toFixed(1);
        const forgotTwoTrap = ((u * u) / 10).toFixed(1);
        const timeFlight = ((2 * u) / 10).toFixed(1);
        const correctVal = `${maxH} m`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [
            `${forgotTwoTrap} m`,
            `${timeFlight} m`,
            `${(u / 10).toFixed(1)} m`,
          ],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `A projectile is launched vertically upwards with an initial speed of ${u} m/s [g = 10 m/s²]. Neglecting air resistance, calculate the maximum vertical height reached.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `At maximum height, final velocity v = 0. From v² = u² - 2gH: H = u² / (2g) = ${u}² / 20 = ${correctVal}.`,
              correctOption,
              correctVal,
              `${forgotTwoTrap} m divides by g (10) instead of 2g (20); ${timeFlight} m calculates the time of flight (2u/g) instead of height.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('vectors') ||
        topicLower.includes('scalars')
      ) {
        const k = qNumber + 2;
        const v1 = 3 * k;
        const v2 = 4 * k;
        const res = 5 * k;
        const correctVal = `${res} N`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [`${v1 + v2} N`, `${v2 - v1} N`, `${res + 10} N`],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `Two perpendicular forces of ${v1} N East and ${v2} N North act simultaneously on a body. Determine the magnitude of their resultant force.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Because the forces act at 90° to each other, Resultant R = √(${v1}² + ${v2}²) = ${correctVal}.`,
              correctOption,
              correctVal,
              `${v1 + v2} N treats perpendicular vectors as collinear (0°); ${
                v2 - v1
              } N treats them as antiparallel (180°).`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('work') ||
        topicLower.includes('energy') ||
        topicLower.includes('power')
      ) {
        const mass = qNumber + 10;
        const height = (cycleNumber % 5 + 2) * 4;
        const time = 8;
        const usefulPower = (mass * 10 * height) / time;
        const inputPower = (usefulPower / 0.8).toFixed(1);
        const multTrap = (usefulPower * 0.8).toFixed(1);
        const correctVal = `${inputPower} W`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [
            `${usefulPower.toFixed(1)} W`,
            `${multTrap} W`,
            `${(mass * 10 * height).toFixed(1)} W`,
          ],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `An electric hoist of 80% efficiency lifts a ${mass} kg load through a vertical height of ${height} m in ${time} s [g = 10 m/s²]. Calculate the total electrical power input to the motor.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Useful mechanical power output = mgh / t = (${mass} × 10 × ${height}) / ${time} = ${usefulPower.toFixed(
                1
              )} W. Since Efficiency = Output / Input = 0.80, Power Input = ${usefulPower.toFixed(
                1
              )} / 0.80 = ${correctVal}.`,
              correctOption,
              correctVal,
              `${usefulPower.toFixed(
                1
              )} W ignores the 80% efficiency loss; ${multTrap} W multiplies useful power by 0.80 instead of dividing.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('heat') ||
        topicLower.includes('thermal')
      ) {
        const powerW = (qNumber + 4) * 25;
        const timeMin = 3;
        const timeSec = timeMin * 60;
        const massKg = 2;
        const shc = 900;
        const deltaT = ((powerW * timeSec) / (massKg * shc)).toFixed(1);
        const minTrap = ((powerW * timeMin) / (massKg * shc)).toFixed(2);
        const correctVal = `${deltaT}°C`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [
            `${minTrap}°C`,
            `${((powerW * timeSec) / shc).toFixed(1)}°C`,
            `${(Number(deltaT) * 2).toFixed(1)}°C`,
          ],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `A ${powerW} W electric heater heats a ${massKg} kg aluminium block for ${timeMin} MINUTES. Assuming negligible heat loss, calculate the rise in temperature [c = 900 J/(kg·K)].`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Time in seconds t = ${timeMin} × 60 = ${timeSec} s. Equating Pt = mcΔθ gives Δθ = (${powerW} × ${timeSec}) / (${massKg} × 900) = ${correctVal}.`,
              correctOption,
              correctVal,
              `${minTrap}°C forgets to convert ${timeMin} minutes into ${timeSec} seconds; ${((powerW * timeSec) / shc).toFixed(
                1
              )}°C omits the ${massKg} kg mass from the denominator.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('current electricity') ||
        topicLower.includes('ohm') ||
        topicLower.includes('circuit')
      ) {
        const emf = 12;
        const rInternal = 1;
        const rExternal = qNumber + 3;
        const current = emf / (rExternal + rInternal);
        const terminalV = (current * rExternal).toFixed(2);
        const lostVolts = (current * rInternal).toFixed(2);
        const correctVal = `${terminalV} V`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [
            `12.00 V`,
            `${lostVolts} V`,
            `${(emf / rExternal).toFixed(2)} V`,
          ],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `A 12.0 V battery of internal resistance 1.0 Ω is connected to a ${rExternal}.0 Ω external load. Calculate the terminal potential difference across the load when current flows.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Current I = E / (R + r) = 12.0 / (${rExternal} + 1) = ${current.toFixed(
                2
              )} A. Terminal p.d. V = IR = ${terminalV} V.`,
              correctOption,
              correctVal,
              `12.00 V ignores the internal voltage drop Ir; ${lostVolts} V is the "lost volts" inside the battery rather than the terminal p.d. across the load.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('hooke') ||
        topicLower.includes('elastic') ||
        topicLower.includes('surface tension')
      ) {
        const l0 = 20;
        const f1 = 15;
        const l1 = 23;
        const ext1 = l1 - l0;
        const f2 = (qNumber + 3) * 5;
        const ext2 = (f2 * ext1) / f1;
        const totalL2 = (l0 + ext2).toFixed(1);
        const correctVal = `${totalL2} cm`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [
            `${ext2.toFixed(1)} cm`,
            `${((f2 * l1) / f1).toFixed(1)} cm`,
            `${(l0 + ext1 + 5).toFixed(1)} cm`,
          ],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `A spring of natural length ${l0}.0 cm extends to ${l1}.0 cm under a load of ${f1} N. What is the TOTAL length of the spring when a load of ${f2} N is applied within the elastic limit?`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Extension for ${f1} N is e₁ = ${l1} - ${l0} = ${ext1} cm (k = 5 N/cm). For ${f2} N, extension e₂ = ${f2} / 5 = ${ext2.toFixed(
                1
              )} cm. Total length = ${l0} + ${ext2.toFixed(1)} = ${correctVal}.`,
              correctOption,
              correctVal,
              `${ext2.toFixed(1)} cm is only the extension e₂ (forgetting to add the natural length ${l0} cm); ${((f2 * l1) / f1).toFixed(
                1
              )} cm wrongly applies proportion to total length instead of extension.`
            ),
          },
          qNumber
        );
      } else {
        const pivotCm = 40;
        const loadN = (qNumber + 2) * 5;
        const loadPosCm = 10;
        const ruleWeight = (loadN * (pivotCm - loadPosCm)) / (50 - pivotCm);
        const posTrap = (loadN * loadPosCm) / (50 - pivotCm);
        const correctVal = `${ruleWeight} N`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [
            `${posTrap} N`,
            `${loadN} N`,
            `${(loadN * 30) / 50} N`,
          ],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `A uniform metre rule balances horizontally on a knife-edge at the 40 cm mark when a ${loadN} N weight hangs from the 10 cm mark. Determine the weight of the metre rule.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `The weight W of a uniform metre rule acts at its 50 cm midpoint (10 cm from the 40 cm pivot). Taking moments about the 40 cm pivot: W × (50 - 40) = ${loadN} × (40 - 10) → 10W = ${
                loadN * 30
              } → W = ${correctVal}.`,
              correctOption,
              correctVal,
              `${posTrap} N uses the 10 cm scale reading instead of the 30 cm moment arm from the pivot; ${(
                (loadN * 30) /
                50
              )} N divides by 50 cm instead of the 10 cm distance from pivot to the 50 cm mark.`
            ),
          },
          qNumber
        );
      }

    // =========================================================================
    // 3. CHEMISTRY (Zero Metadata Tags in Question Text)
    // =========================================================================
    } else if (subject === 'Chemistry') {
      if (
        topicLower.includes('gas law') ||
        topicLower.includes('boyle') ||
        topicLower.includes('kinetic')
      ) {
        const v1 = (qNumber + 12) * 10;
        const t1C = 27;
        const t2C = 177;
        const v2 = ((v1 * (t2C + 273)) / (t1C + 273)).toFixed(1);
        const celsiusTrap = ((v1 * t2C) / t1C).toFixed(1);
        const invertedTrap = ((v1 * 300) / 450).toFixed(1);
        const correctVal = `${v2} cm³`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [`${celsiusTrap} cm³`, `${invertedTrap} cm³`, `${v1 + 150}.0 cm³`],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `A fixed mass of gas occupies ${v1} cm³ at 27°C. Calculate its volume at 177°C if the pressure remains constant.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Convert to absolute Kelvin scale: T₁ = 27 + 273 = 300 K; T₂ = 177 + 273 = 450 K. By Charles' Law (V₁/T₁ = V₂/T₂): V₂ = ${v1} × (450/300) = ${correctVal}.`,
              correctOption,
              correctVal,
              `${celsiusTrap} cm³ uses Celsius temperatures (177/27) without converting to Kelvin; ${invertedTrap} cm³ inverts the temperature ratio (300/450).`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('acid') ||
        topicLower.includes('base') ||
        topicLower.includes('ph')
      ) {
        const pH1 = (cycleNumber % 3) + 1;
        const pH2 = pH1 + (qNumber % 4) + 2;
        const factor = Math.pow(10, pH2 - pH1);
        const correctVal = `Solution X has ${factor.toLocaleString()} times the [H⁺] concentration of Solution Y`;
        const d1 = `Solution X has ${
          pH2 - pH1
        } times the [H⁺] concentration of Solution Y`;
        const d2 = `Solution Y has ${factor.toLocaleString()} times the [H⁺] concentration of Solution X`;
        const d3 = `Solution X has ${(pH2 / pH1).toFixed(
          1
        )} times lower [H⁺] concentration than Solution Y`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `In a water quality test at ${localContext}, Solution X has a pH of ${pH1} while Solution Y has a pH of ${pH2}. Compare the hydrogen ion concentration [H⁺] of Solution X with that of Solution Y.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `pH = -log₁₀[H⁺], so [H⁺]_X = 10^-${pH1} mol/dm³ and [H⁺]_Y = 10^-${pH2} mol/dm³. Ratio = 10^-${pH1} / 10^-${pH2} = 10^(${
                pH2 - pH1
              }) = ${factor.toLocaleString()} times higher.`,
              correctOption,
              correctVal,
              `Treating pH as a linear scale (${
                pH2 - pH1
              } times) or thinking higher pH means higher [H⁺] (Solution Y higher) are common student errors.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('atomic') ||
        topicLower.includes('particulate') ||
        topicLower.includes('periodic')
      ) {
        const z = qNumber + 6;
        const charge = cycleNumber % 2 === 0 ? 2 : -1;
        const electrons = z - charge;
        const neutrons = z + (cycleNumber % 5) + 1;
        const massNum = z + neutrons;
        const chargeLabel = charge > 0 ? `+${charge}` : `${charge}`;
        const correctVal = `${electrons} electrons and ${neutrons} neutrons`;
        const d1 = `${z + charge} electrons and ${neutrons} neutrons`;
        const d2 = `${z} electrons and ${massNum} neutrons`;
        const d3 = `${electrons} electrons and ${massNum - electrons} neutrons`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `An ion M^(${chargeLabel}) has an atomic number of ${z} and a mass number of ${massNum}. Determine the number of electrons and neutrons present in the ion.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Protons = ${z}. For ionic charge ${chargeLabel}, electrons = ${z} - (${charge}) = ${electrons}. Neutrons = Mass Number (${massNum}) - Atomic Number (${z}) = ${neutrons}.`,
              correctOption,
              correctVal,
              `${d1} reverses the ionic charge sign rule (adding for a cation or subtracting for an anion); ${d2} confuses mass number (${massNum}) with neutron count.`
            ),
          },
          qNumber
        );
      } else {
        const caco3Mass = (qNumber + 2) * 5;
        const moles = caco3Mass / 100;
        const co2VolDm3 = (moles * 22.4).toFixed(2);
        const massTrap = (moles * 44).toFixed(2);
        const doubleTrap = (moles * 44.8).toFixed(2);
        const correctVal = `${co2VolDm3} dm³`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [
            `${massTrap} dm³`,
            `${doubleTrap} dm³`,
            `${(caco3Mass * 0.224).toFixed(2)} cm³`,
          ],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `Calculate the volume of carbon(IV) oxide liberated at s.t.p. when ${caco3Mass} g of pure CaCO₃ undergoes complete thermal decomposition: CaCO₃(s) → CaO(s) + CO₂(g). [Ca = 40, C = 12, O = 16; Molar gas volume at s.t.p. = 22.4 dm³]`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Molar mass of CaCO₃ = 40 + 12 + 48 = 100 g/mol. Moles = ${caco3Mass}/100 = ${moles} mol. Volume of CO₂ at s.t.p. = ${moles} × 22.4 dm³ = ${correctVal}.`,
              correctOption,
              correctVal,
              `${massTrap} dm³ multiplies moles by the molar mass of CO₂ (44 g/mol) instead of molar volume (22.4 dm³); ${doubleTrap} dm³ assumes a 1:2 mole ratio.`
            ),
          },
          qNumber
        );
      }

    // =========================================================================
    // 4. BIOLOGY, BASIC SCIENCE, AGRIC & PHE (Zero Metadata Tags)
    // =========================================================================
    } else if (
      subject === 'Biology' ||
      subject === 'Basic Science' ||
      subject === 'Agricultural Science' ||
      subject === 'Physical and Health Education' ||
      subject === 'Physical Education' ||
      subject === 'Health Education'
    ) {
      if (
        topicLower.includes('ecolog') ||
        topicLower.includes('trophic') ||
        topicLower.includes('habitat') ||
        topicLower.includes('pollution') ||
        topicLower.includes('weed') ||
        topicLower.includes('pest')
      ) {
        const quadratArea = 2;
        const nThrows = 10;
        const totalPlants = (qNumber + 6) * 4;
        const fieldArea = 200;
        const sampledArea = quadratArea * nThrows;
        const density = (totalPlants / sampledArea).toFixed(2);
        const estPop = (totalPlants / sampledArea) * fieldArea;
        const forgotAreaTrap = (totalPlants / nThrows).toFixed(2);
        const correctVal = `Density = ${density}/m², Estimated population = ${estPop}`;
        const d1 = `Density = ${forgotAreaTrap}/m², Estimated population = ${
          totalPlants * 20
        }`;
        const d2 = `Density = ${(totalPlants / quadratArea).toFixed(
          1
        )}/m², Estimated population = ${totalPlants * fieldArea}`;
        const d3 = `Density = ${density}/m², Estimated population = ${totalPlants}`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `In an ecological survey of a 200 m² pasture, a ${quadratArea} m² quadrat is tossed ${nThrows} times at random, yielding a total count of ${totalPlants} individuals of a weed species. Determine the population density and the estimated total population on the pasture.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Total area sampled = ${quadratArea} m² × ${nThrows} tosses = ${sampledArea} m². Density = ${totalPlants} / ${sampledArea} = ${density}/m². Total population in 200 m² = ${density} × 200 = ${estPop}.`,
              correctOption,
              correctVal,
              `${d1} divides by the number of throws (${nThrows}) instead of the total sampled area (${sampledArea} m²); ${d3} reports only the sample count (${totalPlants}) as the entire field population.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('cell') ||
        topicLower.includes('osmosis') ||
        topicLower.includes('living') ||
        topicLower.includes('matter')
      ) {
        const initialG = 20.0;
        const lossG = ((qNumber % 15) + 1) * 0.5;
        const finalG = (initialG - lossG).toFixed(1);
        const pctLoss = ((lossG / initialG) * 100).toFixed(1);
        const correctVal = `${pctLoss}% mass decrease caused by exosmosis into the hypertonic salt solution`;
        const d1 = `${pctLoss}% mass increase caused by endosmosis from a hypotonic salt solution`;
        const d2 = `${pctLoss}% mass decrease caused by active transport of starch out of the cells`;
        const d3 = `0% net mass change because plant cell walls prevent water movement`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `A fresh yam strip of initial mass ${initialG.toFixed(
              1
            )} g is immersed in a concentrated salt solution for ${
              qNumber + 30
            } minutes, blotted, and reweighed at ${finalG} g. Calculate the percentage change in mass and identify the physiological mechanism.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Percentage mass loss = ((${initialG.toFixed(
                1
              )} - ${finalG}) / ${initialG.toFixed(
                1
              )}) × 100% = ${pctLoss}%. Because the external salt solution has a lower water potential (hypertonic), water diffused out of the yam vacuoles by exosmosis.`,
              correctOption,
              correctVal,
              `${d1} confuses hypertonic with hypotonic; ${d2} attributes water loss to active transport of insoluble starch.`
            ),
          },
          qNumber
        );
      } else {
        const incubationMins = qNumber + 12;
        const correctVal =
          'Tube A turns yellowish-brown (starch hydrolyzed) while Tube B turns blue-black because boiling at 100°C denatured the salivary amylase active site';
        const d1 =
          'Tube B hydrolyzes starch faster than Tube A because boiling increases the kinetic energy of the enzyme permanently';
        const d2 =
          'Both tubes turn blue-black because salivary amylase only digests proteins in an acidic medium';
        const d3 =
          'Tube A turns blue-black while Tube B remains colourless because boiling converts starch directly into amino acids';
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `In a laboratory investigation at ${localContext}, equal volumes of starch suspension are placed in Tubes A and B at 37°C. Fresh unboiled saliva is added to Tube A, while saliva boiled at 100°C and cooled is added to Tube B. After ${incubationMins} minutes, drops of iodine are added to both tubes. Which result and explanation are valid?`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Unboiled ptyalin (salivary amylase) in Tube A hydrolyzes starch to maltose (no blue-black colour with iodine). Boiling at 100°C breaks hydrogen bonds and denatures the enzyme in Tube B, leaving starch intact (blue-black with iodine).`,
              correctOption,
              correctVal,
              `Option "${d1}" ignores thermal denaturation above 60°C; "${d2}" confuses amylase (starch enzyme at pH ~6.8) with pepsin (protein enzyme at pH 2).`
            ),
          },
          qNumber
        );
      }

    // =========================================================================
    // 5. COMMERCIAL SUBJECTS (Zero Metadata Tags in Question Text)
    // =========================================================================
    } else if (
      subject === 'Economics' ||
      subject === 'Financial Accounting' ||
      subject === 'Bookkeeping' ||
      subject === 'Commerce' ||
      subject === 'Business Studies' ||
      subject === 'Marketing' ||
      subject === 'Insurance' ||
      subject === 'Office Practice'
    ) {
      if (
        topicLower.includes('bank') ||
        topicLower.includes('reconciliation') ||
        topicLower.includes('cash book')
      ) {
        const cashBookBal = (qNumber + 10) * 2000;
        const unpresented = (cycleNumber + 2) * 1500;
        const uncredited = (cycleNumber + 1) * 1000;
        const bankStmtBal = cashBookBal + unpresented - uncredited;
        const reversedTrap = cashBookBal - unpresented + uncredited;
        const correctVal = `₦${bankStmtBal.toLocaleString()}`;
        const d1 = `₦${reversedTrap.toLocaleString()}`;
        const d2 = `₦${(
          cashBookBal +
          unpresented +
          uncredited
        ).toLocaleString()}`;
        const d3 = `₦${(
          cashBookBal -
          unpresented -
          uncredited
        ).toLocaleString()}`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `An adjusted Cash Book shows a debit balance of ₦${cashBookBal.toLocaleString()}. Unpresented cheques total ₦${unpresented.toLocaleString()} and uncredited lodgements total ₦${uncredited.toLocaleString()}. Calculate the balance on the Bank Statement.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Starting from a favourable (debit) Cash Book balance: Bank Statement Balance = Cash Book Balance + Unpresented Cheques - Uncredited Lodgements = ₦${cashBookBal.toLocaleString()} + ₦${unpresented.toLocaleString()} - ₦${uncredited.toLocaleString()} = ${correctVal}.`,
              correctOption,
              correctVal,
              `${d1} reverses the signs (treating a favourable balance like an overdraft); ${d2} adds uncredited lodgements that have not yet cleared at the bank.`
            ),
          },
          qNumber
        );
      } else if (
        topicLower.includes('demand') ||
        topicLower.includes('supply') ||
        topicLower.includes('price') ||
        topicLower.includes('market')
      ) {
        const p1 = 100;
        const p2 = 120;
        const q1 = 500 + qNumber * 10;
        const q2 = q1 - ((cycleNumber % 4) + 1) * 25;
        const pctP = 20;
        const pctQ = (((q1 - q2) / q1) * 100).toFixed(1);
        const ped = (Number(pctQ) / pctP).toFixed(2);
        const rev1 = p1 * q1;
        const rev2 = p2 * q2;
        const correctVal = `PED = ${ped}; Total revenue changes from ₦${rev1.toLocaleString()} to ₦${rev2.toLocaleString()}`;
        const d1 = `PED = ${(pctP / Number(pctQ)).toFixed(
          2
        )}; Total revenue rises regardless of elasticity`;
        const d2 = `PED = ${(
          (q1 - q2) /
          (p2 - p1)
        ).toFixed(2)}; Demand is perfectly elastic`;
        const d3 = `PED = ${ped}; Total revenue remains constant at ₦${rev1.toLocaleString()}`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `When unit price rises from ₦${p1} to ₦${p2}, weekly quantity demanded falls from ${q1} units to ${q2} units. Calculate the Price Elasticity of Demand (PED) and the resulting Total Revenue.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `%ΔQ = ((${q1}-${q2})/${q1})×100 = ${pctQ}%; %ΔP = 20%. PED = %ΔQ / %ΔP = ${pctQ}/20 = ${ped}. Revenue changes from ₦${rev1.toLocaleString()} to ₦${rev2.toLocaleString()}.`,
              correctOption,
              correctVal,
              `${d1} inverts the formula (%ΔP / %ΔQ); ${d2} computes absolute slope ΔQ/ΔP instead of percentage elasticity.`
            ),
          },
          qNumber
        );
      } else {
        const sales = (qNumber + 20) * 5000;
        const openingStock = (cycleNumber + 2) * 4000;
        const purchases = (qNumber + 10) * 3500;
        const closingStock = (cycleNumber + 3) * 3000;
        const cogs = openingStock + purchases - closingStock;
        const grossProfit = sales - cogs;
        const expenses = (cycleNumber + 1) * 2500;
        const netProfit = grossProfit - expenses;
        const correctVal = `COGS = ₦${cogs.toLocaleString()}, Gross Profit = ₦${grossProfit.toLocaleString()}, Net Profit = ₦${netProfit.toLocaleString()}`;
        const d1 = `COGS = ₦${(
          openingStock +
          purchases +
          closingStock
        ).toLocaleString()}, Gross Profit = ₦${(
          sales -
          (openingStock + purchases + closingStock)
        ).toLocaleString()}, Net Profit = ₦${netProfit.toLocaleString()}`;
        const d2 = `COGS = ₦${purchases.toLocaleString()}, Gross Profit = ₦${(
          sales - purchases
        ).toLocaleString()}, Net Profit = ₦${(
          sales -
          purchases -
          expenses
        ).toLocaleString()}`;
        const d3 = `COGS = ₦${cogs.toLocaleString()}, Gross Profit = ₦${netProfit.toLocaleString()}, Net Profit = ₦${grossProfit.toLocaleString()}`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `A trading enterprise at ${localContext} reports the following figures: Sales = ₦${sales.toLocaleString()}, Opening Stock = ₦${openingStock.toLocaleString()}, Net Purchases = ₦${purchases.toLocaleString()}, Closing Stock = ₦${closingStock.toLocaleString()}, and Operating Expenses = ₦${expenses.toLocaleString()}. Determine Cost of Goods Sold (COGS), Gross Profit, and Net Profit.`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `COGS = Opening Stock + Purchases - Closing Stock = ₦${cogs.toLocaleString()}. Gross Profit = Sales - COGS = ₦${grossProfit.toLocaleString()}. Net Profit = Gross Profit - Expenses = ₦${netProfit.toLocaleString()}.`,
              correctOption,
              correctVal,
              `${d1} adds Closing Stock instead of deducting it; ${d2} ignores inventory adjustments; ${d3} swaps Gross Profit and Net Profit.`
            ),
          },
          qNumber
        );
      }

    // =========================================================================
    // 6. HUMANITIES, LANGUAGES, TECH & ARTS (Natural Scenarios — Zero Metadata Tags)
    // =========================================================================
    } else {
      const stemOpeners = [
        `At ${localContext}, a team of ${
          qNumber + 12
        } practitioners evaluating "${currentTopic}" encounters a conflict between speed and procedural accuracy.`,
        `An independent review at ${localContext} covering ${
          qNumber + 8
        } operational units of "${currentTopic}" reveals that a foundational verification step was bypassed.`,
        `During a ${subject} field assessment at ${localContext} involving ${
          qNumber + 15
        } participants on "${currentTopic}", two contrasting interpretations are presented.`,
        `A policy brief prepared for ${localContext} (${
          qNumber + 5
        } wards) examines how "${currentTopic}" interacts with "${otherTopic1}" in practice.`,
        `In a practical evaluation at ${localContext} across ${
          qNumber + 6
        } test stations, candidates must diagnose a recurring error within "${currentTopic}".`,
        `An inspection panel at ${localContext} reviewing ${
          qNumber + 10
        } submissions on "${currentTopic}" notes a common conceptual oversight.`,
        `When applying "${currentTopic}" to resolve a real-world challenge at ${localContext} (${
          qNumber + 4
        } departments), which criterion separates a valid intervention from a flawed one?`,
        `A committee overseeing ${subject} standards at ${localContext} (${
          qNumber + 9
        } members) investigates why an initiative under "${currentTopic}" fell short of its objective.`,
        `In an empirical inquiry at ${localContext} (${
          qNumber + 7
        } sample groups), what evidence confirms that the principles of "${currentTopic}" have been properly executed?`,
        `Compare the operational demands of "${currentTopic}" and "${otherTopic1}" during a ${
          qNumber + 3
        }-week project at ${localContext}.`,
      ];

      const opener = stemOpeners[variant];

      if (variant % 3 === 0) {
        const correctVal = `Adhering strictly to the verification criteria of "${currentTopic}" before drawing conclusions or executing the final stage`;
        const d1 = `Bypassing the intermediate rules of "${currentTopic}" whenever an approximate outcome appears plausible`;
        const d2 = `Substituting the framework of "${otherTopic1}" without checking whether its assumptions hold in "${currentTopic}"`;
        const d3 = `Relying on rote memorization of headings rather than diagnosing the specific constraints of "${currentTopic}"`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `${opener} Which course of action demonstrates sound mastery of the principle?`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Mastery of "${currentTopic}" in ${subject} requires systematic verification against the unit's governing principles prior to final execution.`,
              correctOption,
              correctVal,
              `Bypassing intermediate rules, blindly transplanting "${otherTopic1}", or relying on rote recall leads to diagnostic errors penalized in examinations.`
            ),
          },
          qNumber
        );
      } else if (variant % 3 === 1) {
        const correctVal = `A structural breakdown in "${currentTopic}" that compromises validity across subsequent stages of "${otherTopic1}"`;
        const d1 = `An automatic improvement in efficiency with zero effect on quality or compliance in ${subject}`;
        const d2 = `A minor stylistic variation that makes verification in "${currentTopic}" unnecessary`;
        const d3 = `A complete replacement of "${currentTopic}" by informal guesswork`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `${opener} What is the most logical consequence if the core requirement of this principle is violated?`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `Because "${currentTopic}" forms a structural link in ${subject}, violating its core requirement cascades into errors in related areas such as "${otherTopic1}".`,
              correctOption,
              correctVal,
              `Assuming zero quality impact or treating mandatory requirements of "${currentTopic}" as optional stylistic choices contradicts ${subject} standards.`
            ),
          },
          qNumber
        );
      } else {
        const correctVal = `"${currentTopic}" establishes the primary analytical framework, while "${otherTopic1}" addresses the complementary application phase`;
        const d1 = `"${currentTopic}" and "${otherTopic1}" are mutually exclusive and can never be applied within the same ${subject} task`;
        const d2 = `"${currentTopic}" renders "${otherTopic1}" obsolete across the entire ${subject} discipline`;
        const d3 = `Neither "${currentTopic}" nor "${otherTopic1}" requires empirical evidence or structured reasoning`;
        const { options, correctOption, correctAnswer } = makeOptions(
          correctVal,
          [d1, d2, d3],
          qNumber,
          cycleNumber
        );
        pushUniqueQuestion(
          {
            id: `${prefix}-${qNumber}`,
            classLevel,
            subject,
            topic: currentTopic,
            difficulty,
            estimatedTime,
            questionText: `${opener} Which statement accurately distinguishes and connects these concepts?`,
            options,
            correctOption,
            correctAnswer,
            explanation: buildTeachingExplanation(
              `In ${subject}, "${currentTopic}" and "${otherTopic1}" operate as interconnected, complementary stages rather than isolated definitions.`,
              correctOption,
              correctVal,
              `Treating related units as mutually exclusive or obsolete ignores the integrated nature of ${subject}.`
            ),
          },
          qNumber
        );
      }
    }
  }

  QUESTION_BANK_CACHE[cacheKey] = bank;
  return bank;
}

export function getSubjectQuestionsForTopics(
  classLevel: ClassLevelId,
  subject: CBTSubjectId,
  selectedTopics?: Record<CBTSubjectId, string[]>
): CBTQuestion[] {
  const fullBank = getSubjectQuestionBank(classLevel, subject);
  const subjectTopics = selectedTopics?.[subject];

  if (!subjectTopics || subjectTopics.length === 0) {
    return fullBank;
  }

  const topicSet = new Set(subjectTopics);
  const filtered = fullBank.filter((q) => topicSet.has(q.topic));
  return filtered.length > 0 ? filtered : fullBank;
}

export function getSubjectsForClass(
  classLevel: ClassLevelId
): CBTSubjectConfig[] {
  const classCatalog = NAPPS_CURRICULUM_SYLLABUS[classLevel] || {};

  return Object.entries(classCatalog).map(([subjectName, syllabus]) => ({
    id: subjectName,
    classLevel,
    code: syllabus.code,
    category: syllabus.category,
    description: syllabus.description,
    topics: syllabus.topics,
    topicCount: syllabus.topics.length,
    availableQuestions: getSubjectQuestionBank(classLevel, subjectName).length,
  }));
}

export function getAvailablePoolCount(
  classLevel: ClassLevelId,
  selectedSubjects: CBTSubjectId[],
  selectedTopics?: Record<CBTSubjectId, string[]>
): number {
  return selectedSubjects.reduce(
    (sum, subject) =>
      sum +
      getSubjectQuestionsForTopics(classLevel, subject, selectedTopics).length,
    0
  );
}

function shuffleQuestions(items: CBTQuestion[]): CBTQuestion[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

function interleaveQuestionsByTopic(questions: CBTQuestion[]): CBTQuestion[] {
  if (questions.length <= 2) return questions;

  const byTopic: Record<string, CBTQuestion[]> = {};
  questions.forEach((q) => {
    if (!byTopic[q.topic]) byTopic[q.topic] = [];
    byTopic[q.topic].push(q);
  });

  const topicKeys = shuffleQuestions(
    Object.keys(byTopic).map((k) => ({ id: k } as unknown as CBTQuestion))
  ).map((item) => item.id);

  const interleaved: CBTQuestion[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const topicKey of topicKeys) {
      const bucket = byTopic[topicKey];
      if (bucket && bucket.length > 0) {
        interleaved.push(bucket.shift()!);
        added = true;
      }
    }
  }

  return interleaved;
}

function sampleByDifficultyDistribution(
  pool: CBTQuestion[],
  countToTake: number,
  classLevel: ClassLevelId
): CBTQuestion[] {
  if (countToTake >= pool.length) {
    return interleaveQuestionsByTopic(shuffleQuestions(pool));
  }

  const dist = getDifficultyDistributionForClass(classLevel);
  const easyPool = shuffleQuestions(
    pool.filter((q) => q.difficulty === 'easy')
  );
  const mediumPool = shuffleQuestions(
    pool.filter((q) => q.difficulty === 'medium')
  );
  const hardPool = shuffleQuestions(
    pool.filter((q) => q.difficulty === 'hard')
  );

  let targetEasy = Math.round(countToTake * dist.easy);
  let targetMedium = Math.round(countToTake * dist.medium);
  let targetHard = countToTake - targetEasy - targetMedium;

  if (targetHard < 0) {
    targetHard = 0;
    targetMedium = Math.max(0, countToTake - targetEasy);
  }

  const selected: CBTQuestion[] = [
    ...easyPool.slice(0, targetEasy),
    ...mediumPool.slice(0, targetMedium),
    ...hardPool.slice(0, targetHard),
  ];

  if (selected.length < countToTake) {
    const pickedIds = new Set(selected.map((q) => q.id));
    const remaining = shuffleQuestions(
      pool.filter((q) => !pickedIds.has(q.id))
    );
    selected.push(...remaining.slice(0, countToTake - selected.length));
  }

  return interleaveQuestionsByTopic(
    shuffleQuestions(selected.slice(0, countToTake))
  );
}

export function getQuestionsForConfiguration(
  classLevel: ClassLevelId,
  selectedSubjects: CBTSubjectId[],
  requestedCount: number,
  selectedTopics?: Record<CBTSubjectId, string[]>
): CBTQuestion[] {
  if (selectedSubjects.length === 0) return [];

  const totalAvailable = getAvailablePoolCount(
    classLevel,
    selectedSubjects,
    selectedTopics
  );
  if (totalAvailable === 0) return [];

  const targetTotal = Math.max(1, Math.min(requestedCount, totalAvailable));
  const subjectCount = selectedSubjects.length;

  const basePerSubject = Math.floor(targetTotal / subjectCount);
  let remainder = targetTotal % subjectCount;

  const allocations: Record<string, number> = {};
  selectedSubjects.forEach((subject) => {
    const poolSize = getSubjectQuestionsForTopics(
      classLevel,
      subject,
      selectedTopics
    ).length;
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder -= 1;
    allocations[subject] = Math.min(poolSize, basePerSubject + extra);
  });

  let allocatedSum = Object.values(allocations).reduce((a, b) => a + b, 0);
  if (allocatedSum < targetTotal) {
    for (const subject of selectedSubjects) {
      const poolSize = getSubjectQuestionsForTopics(
        classLevel,
        subject,
        selectedTopics
      ).length;
      const room = poolSize - allocations[subject];
      if (room > 0) {
        const add = Math.min(room, targetTotal - allocatedSum);
        allocations[subject] += add;
        allocatedSum += add;
      }
      if (allocatedSum >= targetTotal) break;
    }
  }

  const sequentialQuestions: CBTQuestion[] = [];
  selectedSubjects.forEach((subject) => {
    const filteredPool = getSubjectQuestionsForTopics(
      classLevel,
      subject,
      selectedTopics
    );
    const countToTake = allocations[subject] || 0;
    const stratifiedSample = sampleByDifficultyDistribution(
      filteredPool,
      countToTake,
      classLevel
    );
    sequentialQuestions.push(...stratifiedSample);
  });

  return sequentialQuestions;
}

let hasRunStartupAudit = false;

export function runCurriculumArchitectureAudit(): void {
  if (!import.meta.env.DEV || hasRunStartupAudit) return;
  hasRunStartupAudit = true;

  console.groupCollapsed(
    '%c[NaijaPass CBT Question Bank Audit] Coverage, Answer Balance & Clean UX Report',
    'color: #19A66A; font-weight: bold;'
  );

  VALID_CLASS_LEVELS.forEach((classLevel: ClassLevelId) => {
    const subjects = getSubjectsForClass(classLevel);
    const totalTopics = subjects.reduce((acc, s) => acc + s.topicCount, 0);
    const totalQuestions = subjects.reduce(
      (acc, s) => acc + s.availableQuestions,
      0
    );

    console.log(
      `✓ ${classLevel}: ${subjects.length} Subjects | ${totalTopics} Topics | ${totalQuestions} Clean Exam Questions`
    );
  });

  console.groupEnd();
}