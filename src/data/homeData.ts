import {
  SubjectCategory,
  FeatureItem,
  StepItem,
  StudentBenefitCard,
} from '../types';

export const EXAM_BENEFITS: FeatureItem[] = [
  {
    id: 'timer',
    title: 'Authentic CBT Timing',
    description:
      'Practise under realistic countdown conditions to master your pacing across single subjects or full 4-subject mock combinations.',
    iconName: 'Clock',
  },
  {
    id: 'shortcuts',
    title: '8-Key CBT Navigation',
    description:
      'Build exam-hall muscle memory using standard A, B, C, D, N, P, and R keyboard shortcuts alongside an interactive question palette.',
    iconName: 'Keyboard',
  },
  {
    id: 'analytics',
    title: 'Topic-by-Topic Breakdown',
    description:
      'Spot weak syllabus units early with instant post-test scoring, accuracy trends, and clear step-by-step explanations.',
    iconName: 'BarChart3',
  },
];

export const SUBJECT_CATEGORIES: SubjectCategory[] = [
  {
    id: 'compulsory',
    title: 'General & Compulsory',
    department: 'Compulsory',
    subjects: [
      'Use of English',
      'English Studies',
      'Mathematics',
      'Civic Education',
    ],
    questionFormat: 'JSS 1 – SS 3 Curriculum • Core foundational subjects',
  },
  {
    id: 'sciences',
    title: 'Sciences & Technology',
    department: 'Sciences',
    subjects: [
      'Mathematics',
      'Further Mathematics',
      'Physics',
      'Chemistry',
      'Biology',
      'Agricultural Science',
    ],
    questionFormat: 'Multi-step calculations • Experimental & analytical items',
  },
  {
    id: 'commercial',
    title: 'Management & Commercial',
    department: 'Commercial',
    subjects: [
      'Economics',
      'Commerce',
      'Financial Accounting',
      'Bookkeeping',
      'Marketing',
    ],
    questionFormat: 'Case-study scenarios • Syllabus-aligned practice',
  },
  {
    id: 'arts',
    title: 'Arts & Humanities',
    department: 'Arts & Humanities',
    subjects: [
      'Literature-in-English',
      'Government',
      'CRS / IRS',
      'History',
    ],
    questionFormat: 'Critical reasoning • Passage & literary appreciation drills',
  },
];

export const HOW_IT_WORKS_STEPS: StepItem[] = [
  {
    stepNumber: '01',
    title: 'Select Your Class & Subjects',
    description:
      'Choose your class level (JSS 1 to SS 3) and pick either a single subject, specific syllabus topics, or a 4-subject UTME mock combination.',
  },
  {
    stepNumber: '02',
    title: 'Take a Timed CBT Simulation',
    description:
      'Experience a distraction-free exam screen with live countdown timing, question palettes, review flagging, and keyboard shortcuts.',
  },
  {
    stepNumber: '03',
    title: 'Track Mastery & Improve',
    description:
      'Study detailed explanations for every question, identify weak topics, and watch your mastery progress from Beginner to Mastered.',
  },
];

export const WHY_CHOOSE_FEATURES: FeatureItem[] = [
  {
    id: 'syllabus',
    title: 'Structured by Syllabus Topics',
    description:
      'Filter practice sessions by official curriculum topics across JSS 1–SS 3 so you can focus your study time where it counts.',
    iconName: 'BookOpen',
  },
  {
    id: 'distraction-free',
    title: 'Calm, High-Focus Interface',
    description:
      'Designed to eliminate exam anxiety with clean typography, high contrast, and intuitive progress tracking.',
    iconName: 'ShieldCheck',
  },
  {
    id: 'fast',
    title: 'Lightweight & Responsive',
    description:
      'Works smoothly across laptops, tablets, and smartphones even on low-bandwidth mobile connections.',
    iconName: 'Zap',
  },
];

export const WHY_STUDENTS_CHOOSE_CARDS: StudentBenefitCard[] = [
  {
    id: 'curriculum-aligned',
    badge: 'JSS 1 – SS 3 Syllabus',
    title: 'Curriculum-Aligned Learning',
    description:
      'Every practice question and topic drill is mapped directly to official Nigerian Junior and Senior Secondary schemes of work, preparing students systematically for BECE, WASSCE, NECO, and JAMB UTME.',
    highlightMetric: '6 Class Levels • 60+ Subjects • Topic-by-Topic Filtering',
    iconName: 'BookOpen',
  },
  {
    id: 'real-cbt-experience',
    badge: 'Authentic Exam Interface',
    title: 'Real CBT Examination Experience',
    description:
      'Practise in a distraction-free examination environment featuring colour-coded question palettes, review flagging, tabular countdown timers, and A/B/C/D/N/P/R keyboard navigation.',
    highlightMetric: 'Timed Mock & Untimed Study Modes • Keyboard Shortcuts',
    iconName: 'Clock',
  },
  {
    id: 'detailed-analytics',
    badge: 'Actionable Feedback',
    title: 'Detailed Performance Analytics',
    description:
      'Turn every completed test into measurable academic growth with instant topic accuracy breakdowns, mastery tiers from Beginner to Mastered, and targeted revision recommendations.',
    highlightMetric: 'Topic Mastery Tracking • Step-by-Step Explanations',
    iconName: 'BarChart3',
  },
];