import {
  ActiveExamSessionDraft,
  CBTOptionKey,
  CBTQuestion,
  ClassLevelId,
  CompletedExamRecord,
  MistakeBankItem,
  MistakeTopicAggregate,
  StudentDepartment,
  StudentOnboardingProfile,
  SubjectPerformanceAggregate,
  SubscriptionTier,
  TopicMasteryRecord,
  TopicMasteryTier,
  TopicRecoveryRecord,
  TopicRecoveryStatus,
  UploadedStudyFile,
  StudySummaryRecord,
  StudyFlashcard,
  StudyFlashcardDeck,
  StudyPracticeSetRecord,
  StudySessionRecord,
} from '../types';
import { NAPPS_CURRICULUM_SYLLABUS } from '../data/curriculumData';
import {
  clampDailyGoalQuestions,
  getDefaultExamDateForPreset,
  getDefaultStudyGoalSettings,
  parseLocalDateKey,
  type StudyGoalSettings,
} from '../utils/studyStreak';

export const STORAGE_KEYS = {
  STUDENT_PROFILE: 'naijapass_cbt_student_profile_v1',
  EXAM_HISTORY: 'naijapass_cbt_exam_history_v2',
  PERFORMANCE_ANALYTICS: 'naijapass_cbt_performance_analytics_v2',
  DASHBOARD_STATS: 'naijapass_cbt_dashboard_stats_v2',
  BOOKMARKS: 'naijapass_cbt_bookmarks_v2',
  COMPLETED_TASKS: 'naijapass_cbt_completed_tasks_v2',
  STUDY_FILES: 'naijapass_cbt_study_files_v1',
  STUDY_SUMMARIES: 'naijapass_cbt_study_summaries_v1',
  STUDY_FLASHCARDS: 'naijapass_cbt_study_flashcards_v1',
  STUDY_FLASHCARD_DECKS: 'naijapass_cbt_study_flashcard_decks_v1',
  STUDY_PRACTICE_SETS: 'naijapass_cbt_study_practice_sets_v1',
  STUDY_SESSIONS: 'naijapass_cbt_study_sessions_v1',
  ACTIVE_EXAM_SESSION: 'naijapass_cbt_active_exam_session_v1',
  MISTAKE_BANK: 'naijapass_cbt_mistake_bank_v2',
  TOPIC_RECOVERY: 'naijapass_cbt_topic_recovery_v2',
  SEEN_QUESTION_STEMS: 'naijapass_cbt_seen_question_stems_v1',
  SEEN_ALOC_QUESTION_IDS: 'naijapass_cbt_seen_aloc_ids_v1',
  STUDY_GOAL_SETTINGS: 'naijapass_cbt_study_goal_settings_v1',
} as const;

export interface PersistedPerformanceAnalytics {
  updatedAtIso: string;
  topicScores: TopicMasteryRecord[];
  strongTopics: TopicMasteryRecord[];
  weakTopics: TopicMasteryRecord[];
  subjectPerformance: SubjectPerformanceAggregate[];
}

export interface PersistedDashboardStats {
  updatedAtIso: string;
  totalExamsTaken: number;
  averageScorePercentage: number;
  bestScorePercentage: number;
  currentStreakDays: number;
  totalQuestionsAnswered: number;
  recentActivity: CompletedExamRecord[];
}

export function getDefaultSubjectsForDepartment(
  classLevel: ClassLevelId,
  department: StudentDepartment
): string[] {
  const catalog = NAPPS_CURRICULUM_SYLLABUS[classLevel] || {};
  const available = Object.keys(catalog);

  const preferredByDept: Record<StudentDepartment, string[]> = {
    'Junior Secondary': [
      'English Studies',
      'Mathematics',
      'Basic Science',
      'Business Studies',
    ],
    Science: ['Use of English', 'Mathematics', 'Physics', 'Chemistry', 'Biology'],
    Arts: [
      'Use of English',
      'Literature-in-English',
      'Government',
      'Christian Religious Studies (CRS)',
    ],
    Commercial: [
      'Use of English',
      'Mathematics',
      'Economics',
      'Commerce',
      'Financial Accounting',
    ],
  };

  const candidates = (preferredByDept[department] || []).filter((s) =>
    available.includes(s)
  );

  if (candidates.length >= 4) {
    return candidates.slice(0, 4);
  }

  for (const sub of available) {
    if (!candidates.includes(sub)) {
      candidates.push(sub);
    }
    if (candidates.length >= 4) break;
  }

  return candidates;
}

export function normalizeSubscriptionTier(raw: unknown): SubscriptionTier {
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'free' || normalized === 'beta' || normalized === 'pro') {
      return normalized;
    }
  }
  return 'free';
}

const UNCONFIGURED_STUDENT_PROFILE: StudentOnboardingProfile = {
  studentName: 'Student',
  classLevel: 'SS1',
  department: 'Science',
  targetSubjects: ['Use of English', 'Mathematics', 'Biology', 'Chemistry'],
  academicGoal: 'Prepare for JAMB',
  completedOnboarding: false,
  updatedAtIso: new Date().toISOString(),
  subscriptionTier: 'free',
  subscriptionPlan: 'free',
  subscriptionExpiresAt: null,
};

function formatDateLabel(date: Date): string {
  return date.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted browsing contexts
  }
}

type MistakeBankListener = (items: MistakeBankItem[]) => void;
type StorageSyncListener = () => void;

export interface CloudSyncBridge {
  onExamRecorded?: (record: CompletedExamRecord) => void;
  onMistakesUpserted?: (items: MistakeBankItem[]) => void;
  onMistakeDeleted?: (mistakeId: string) => void;
  onMistakesBatchDeleted?: (mistakeIds: string[]) => void;
  onMistakesCleared?: () => void;
  onStudySummarySaved?: (summary: StudySummaryRecord) => void;
  onStudySummaryDeleted?: (summaryId: string) => void;
  onAllProgressCleared?: () => void;
}

const mistakeBankListeners = new Set<MistakeBankListener>();
const storageSyncListeners = new Set<StorageSyncListener>();
let cloudSyncBridge: CloudSyncBridge = {};

function notifyMistakeBankListeners(items: MistakeBankItem[]): void {
  mistakeBankListeners.forEach((listener) => {
    try {
      listener(items);
    } catch {
      // Ignore individual subscriber errors
    }
  });
}

function notifyStorageSyncListeners(): void {
  storageSyncListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore individual subscriber errors
    }
  });
}

export const storageService = {
  registerCloudSyncBridge(bridge: CloudSyncBridge): void {
    cloudSyncBridge = bridge;
  },

  subscribeStorageSync(listener: StorageSyncListener): () => void {
    storageSyncListeners.add(listener);
    return () => {
      storageSyncListeners.delete(listener);
    };
  },

  notifySyncUpdated(): void {
    notifyMistakeBankListeners(this.getMistakeBank());
    notifyStorageSyncListeners();
  },
  // =========================================================
  // PERSONALIZED STUDENT ONBOARDING PROFILE
  // =========================================================
  hasCompletedOnboarding(): boolean {
    const stored = safeReadJson<StudentOnboardingProfile | null>(
      STORAGE_KEYS.STUDENT_PROFILE,
      null
    );
    return Boolean(
      stored &&
        stored.completedOnboarding &&
        stored.studentName &&
        Array.isArray(stored.targetSubjects) &&
        stored.targetSubjects.length > 0
    );
  },

  getStudentProfile(): StudentOnboardingProfile {
    const stored = safeReadJson<StudentOnboardingProfile | null>(
      STORAGE_KEYS.STUDENT_PROFILE,
      null
    );
    if (
      !stored ||
      !stored.classLevel ||
      !Array.isArray(stored.targetSubjects) ||
      stored.targetSubjects.length === 0
    ) {
      return UNCONFIGURED_STUDENT_PROFILE;
    }

    const catalog = NAPPS_CURRICULUM_SYLLABUS[stored.classLevel] || {};
    const validSubjects = stored.targetSubjects.filter((s) =>
      Boolean(catalog[s])
    );

    const resolvedTier = normalizeSubscriptionTier(stored.subscriptionTier);

    return {
      ...stored,
      targetSubjects:
        validSubjects.length > 0
          ? validSubjects
          : getDefaultSubjectsForDepartment(
              stored.classLevel,
              stored.department
            ),
      subscriptionTier: resolvedTier,
      subscriptionPlan:
        typeof stored.subscriptionPlan === 'string' && stored.subscriptionPlan.trim()
          ? stored.subscriptionPlan.trim()
          : resolvedTier === 'free'
          ? 'free'
          : null,
      subscriptionExpiresAt:
        typeof stored.subscriptionExpiresAt === 'string' &&
        stored.subscriptionExpiresAt.trim()
          ? stored.subscriptionExpiresAt.trim()
          : null,
    };
  },

  saveStudentProfile(
    profile: StudentOnboardingProfile
  ): StudentOnboardingProfile {
    const existing = safeReadJson<StudentOnboardingProfile | null>(
      STORAGE_KEYS.STUDENT_PROFILE,
      null
    );
    const catalog = NAPPS_CURRICULUM_SYLLABUS[profile.classLevel] || {};
    const validSubjects = profile.targetSubjects.filter((s) =>
      Boolean(catalog[s])
    );
    const resolvedTier = normalizeSubscriptionTier(
      profile.subscriptionTier ?? existing?.subscriptionTier
    );
    const normalized: StudentOnboardingProfile = {
      ...profile,
      studentName: profile.studentName.trim() || 'Student',
      targetSubjects:
        validSubjects.length > 0
          ? validSubjects
          : getDefaultSubjectsForDepartment(
              profile.classLevel,
              profile.department
            ),
      completedOnboarding: true,
      updatedAtIso: new Date().toISOString(),
      subscriptionTier: resolvedTier,
      subscriptionPlan:
        profile.subscriptionPlan !== undefined
          ? profile.subscriptionPlan
          : existing?.subscriptionPlan ?? (resolvedTier === 'free' ? 'free' : null),
      subscriptionExpiresAt:
        profile.subscriptionExpiresAt !== undefined
          ? profile.subscriptionExpiresAt
          : existing?.subscriptionExpiresAt ?? null,
    };
    safeWriteJson(STORAGE_KEYS.STUDENT_PROFILE, normalized);
    return normalized;
  },

  // =========================================================
  // EXAM COUNTDOWN & DAILY STUDY GOAL SETTINGS
  // =========================================================
  getStudyGoalSettings(): StudyGoalSettings {
    const profile = this.getStudentProfile();
    const defaults = getDefaultStudyGoalSettings(profile.academicGoal);
    const stored = safeReadJson<Partial<StudyGoalSettings> | null>(
      STORAGE_KEYS.STUDY_GOAL_SETTINGS,
      null
    );
    if (!stored) return defaults;

    const targetExamName =
      typeof stored.targetExamName === 'string' && stored.targetExamName.trim()
        ? stored.targetExamName.trim()
        : defaults.targetExamName;

    const targetExamDate =
      typeof stored.targetExamDate === 'string' &&
      parseLocalDateKey(stored.targetExamDate)
        ? stored.targetExamDate.trim()
        : getDefaultExamDateForPreset(targetExamName);

    return {
      targetExamName,
      targetExamDate,
      dailyGoalQuestions: clampDailyGoalQuestions(stored.dailyGoalQuestions),
      updatedAtIso:
        typeof stored.updatedAtIso === 'string' && stored.updatedAtIso
          ? stored.updatedAtIso
          : defaults.updatedAtIso,
    };
  },

  saveStudyGoalSettings(
    settings: Partial<StudyGoalSettings>
  ): StudyGoalSettings {
    const current = this.getStudyGoalSettings();
    const targetExamName =
      typeof settings.targetExamName === 'string' &&
      settings.targetExamName.trim()
        ? settings.targetExamName.trim()
        : current.targetExamName;
    const targetExamDate =
      typeof settings.targetExamDate === 'string' &&
      parseLocalDateKey(settings.targetExamDate)
        ? settings.targetExamDate.trim()
        : current.targetExamDate;
    const dailyGoalQuestions =
      settings.dailyGoalQuestions !== undefined
        ? clampDailyGoalQuestions(settings.dailyGoalQuestions)
        : current.dailyGoalQuestions;

    const normalized: StudyGoalSettings = {
      targetExamName,
      targetExamDate,
      dailyGoalQuestions,
      updatedAtIso: new Date().toISOString(),
    };
    safeWriteJson(STORAGE_KEYS.STUDY_GOAL_SETTINGS, normalized);
    notifyStorageSyncListeners();
    return normalized;
  },

  // =========================================================
  // ACTIVE EXAM SESSION RECOVERY
  // =========================================================
  getActiveExamSession(): ActiveExamSessionDraft | null {
    const draft = safeReadJson<ActiveExamSessionDraft | null>(
      STORAGE_KEYS.ACTIVE_EXAM_SESSION,
      null
    );
    if (
      !draft ||
      !Array.isArray(draft.questions) ||
      draft.questions.length === 0 ||
      !draft.config
    ) {
      return null;
    }
    return draft;
  },

  saveActiveExamSession(draft: ActiveExamSessionDraft): void {
    safeWriteJson(STORAGE_KEYS.ACTIVE_EXAM_SESSION, draft);
  },

  clearActiveExamSession(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(STORAGE_KEYS.ACTIVE_EXAM_SESSION);
      }
    } catch {
      // Ignore storage errors
    }
  },

  // =========================================================
  // CLOSED-LOOP TOPIC RECOVERY PROGRESS (Starts Empty)
  // =========================================================
  getTopicRecoveryRecords(): TopicRecoveryRecord[] {
    const stored = safeReadJson<TopicRecoveryRecord[]>(
      STORAGE_KEYS.TOPIC_RECOVERY,
      []
    );
    if (!Array.isArray(stored)) return [];
    return stored.map((r) => ({
      ...r,
      initialWeakAccuracy: r.initialWeakAccuracy ?? 0,
      masteryChecksCompleted: r.masteryChecksCompleted ?? 0,
      lastPracticedAt: r.lastPracticedAt || r.updatedAtIso,
    }));
  },

  saveTopicRecoveryRecords(records: TopicRecoveryRecord[]): void {
    safeWriteJson(STORAGE_KEYS.TOPIC_RECOVERY, records);
    notifyStorageSyncListeners();
  },

  upsertTopicRecoveryProgress(params: {
    classLevel: ClassLevelId;
    subject: string;
    topic: string;
    initialWeakAccuracy?: number;
    currentAccuracy: number;
    masteryCheckScore?: number | null;
    passedMasteryCheck?: boolean;
    promotedTier?: TopicMasteryTier;
    lastPracticedAt?: string;
    forceStatus?: TopicRecoveryStatus;
  }): TopicRecoveryRecord {
    const {
      classLevel,
      subject,
      topic,
      initialWeakAccuracy,
      currentAccuracy,
      masteryCheckScore,
      passedMasteryCheck,
      promotedTier,
      lastPracticedAt,
      forceStatus,
    } = params;

    const existingList = this.getTopicRecoveryRecords();
    const key = `${subject}::${topic}`;
    const prev = existingList.find((r) => r.key === key);
    const now = new Date();
    const nowIso = lastPracticedAt || now.toISOString();
    const dateLabel = formatDateLabel(now);
    const shortTopic = topic.split(':')[0].split(',')[0].trim();

    const baselineWeak =
      prev?.initialWeakAccuracy ?? initialWeakAccuracy ?? currentAccuracy;

    const checksDone =
      (prev?.masteryChecksCompleted || 0) +
      (masteryCheckScore !== undefined && masteryCheckScore !== null ? 1 : 0);

    let nextStatus: TopicRecoveryStatus = prev?.status || 'Recovering';

    if (forceStatus) {
      nextStatus = forceStatus;
    } else if (
      promotedTier === 'Mastered' ||
      currentAccuracy >= 85 ||
      (passedMasteryCheck && checksDone >= 2 && currentAccuracy >= 80)
    ) {
      nextStatus = 'Mastered';
    } else if (passedMasteryCheck || currentAccuracy >= 65) {
      nextStatus = 'Improved';
    } else {
      nextStatus = 'Recovering';
    }

    const updatedRecord: TopicRecoveryRecord = {
      key,
      classLevel,
      subject,
      topic,
      shortTopic,
      initialWeakAccuracy: baselineWeak,
      currentAccuracy,
      lastMasteryCheckScore:
        masteryCheckScore !== undefined
          ? masteryCheckScore
          : prev?.lastMasteryCheckScore ?? null,
      masteryChecksCompleted: checksDone,
      status: nextStatus,
      promotedTier: promotedTier ?? prev?.promotedTier,
      lastPracticedAt: nowIso,
      updatedAtIso: nowIso,
      updatedDateLabel: dateLabel,
    };

    const filtered = existingList.filter((r) => r.key !== key);
    const updatedList = [updatedRecord, ...filtered];
    this.saveTopicRecoveryRecords(updatedList);
    return updatedRecord;
  },

  // =========================================================
  // MISTAKE BANK & SPACED REPETITION (Starts Empty: 0 Mistakes)
  // =========================================================
  getMistakeBank(): MistakeBankItem[] {
    const stored = safeReadJson<MistakeBankItem[]>(
      STORAGE_KEYS.MISTAKE_BANK,
      []
    );
    return Array.isArray(stored) ? stored : [];
  },

  saveMistakeBank(items: MistakeBankItem[]): void {
    safeWriteJson(STORAGE_KEYS.MISTAKE_BANK, items);
    notifyMistakeBankListeners(items);
    notifyStorageSyncListeners();
  },

  subscribeMistakeBank(listener: MistakeBankListener): () => void {
    mistakeBankListeners.add(listener);
    return () => {
      mistakeBankListeners.delete(listener);
    };
  },

  removeMistake(mistakeId: string): MistakeBankItem[] {
    const remaining = this.getMistakeBank().filter(
      (item: MistakeBankItem) => item.questionId !== mistakeId
    );
    this.saveMistakeBank(remaining);
    cloudSyncBridge.onMistakeDeleted?.(mistakeId);
    return remaining;
  },

  clearMistakesByIds(mistakeIds: string[]): MistakeBankItem[] {
    const idSet = new Set(mistakeIds);
    const remaining = this.getMistakeBank().filter(
      (item: MistakeBankItem) => !idSet.has(item.questionId)
    );
    this.saveMistakeBank(remaining);
    cloudSyncBridge.onMistakesBatchDeleted?.(mistakeIds);
    return remaining;
  },

  clearAllMistakes(): MistakeBankItem[] {
    this.saveMistakeBank([]);
    cloudSyncBridge.onMistakesCleared?.();
    return [];
  },

  resolveTopicMistakes(subject: string, topic: string): number {
    const normSub = (subject || '').trim().toLowerCase();
    const normTopic = (topic || '').trim().toLowerCase();
    const shortTopic = normTopic.split(':')[0].split(',')[0].trim();
    if (!normSub || !normTopic) return 0;

    const bank = this.getMistakeBank();
    const matchingIds = bank
      .filter((item: MistakeBankItem) => {
        const itemSub = (item.subject || '').trim().toLowerCase();
        if (itemSub !== normSub) return false;
        const itemTopic = (item.topic || '').trim().toLowerCase();
        const itemShort = itemTopic.split(':')[0].split(',')[0].trim();
        return (
          itemTopic === normTopic ||
          (shortTopic.length >= 4 &&
            (itemShort === shortTopic ||
              itemTopic.includes(shortTopic) ||
              normTopic.includes(itemShort)))
        );
      })
      .map((item: MistakeBankItem) => item.questionId);

    if (matchingIds.length === 0) return 0;
    this.clearMistakesByIds(matchingIds);
    return matchingIds.length;
  },

  captureExamMistakes(
    questions: CBTQuestion[],
    answers: Record<string, CBTOptionKey>
  ): MistakeBankItem[] {
    const existing = this.getMistakeBank();
    const map = new Map<string, MistakeBankItem>();
    existing.forEach((item: MistakeBankItem) =>
      map.set(item.questionId, item)
    );

    const now = new Date();
    const nowIso = now.toISOString();
    const dateLabel = formatDateLabel(now);

    const touchedItems: MistakeBankItem[] = [];

    questions.forEach((q: CBTQuestion) => {
      const userAns = answers[q.id];
      const isCorrect = userAns === q.correctOption;

      if (isCorrect) {
        return;
      }

      const failureReason: 'incorrect' | 'unanswered' = userAns
        ? 'incorrect'
        : 'unanswered';
      const prev = map.get(q.id);

      if (prev) {
        const nextItem: MistakeBankItem = {
          ...prev,
          question: q,
          failureReason,
          lastSelectedOption: userAns || null,
          timesMissed: prev.timesMissed + 1,
          consecutiveCorrectReviews: 0,
          lastAttemptedIso: nowIso,
          lastAttemptedDateLabel: dateLabel,
        };
        map.set(q.id, nextItem);
        touchedItems.push(nextItem);
      } else {
        const nextItem: MistakeBankItem = {
          questionId: q.id,
          question: q,
          classLevel: q.classLevel,
          subject: q.subject,
          topic: q.topic,
          failureReason,
          lastSelectedOption: userAns || null,
          timesMissed: 1,
          consecutiveCorrectReviews: 0,
          firstMissedIso: nowIso,
          lastAttemptedIso: nowIso,
          lastAttemptedDateLabel: dateLabel,
        };
        map.set(q.id, nextItem);
        touchedItems.push(nextItem);
      }
    });

    const updated = Array.from(map.values()).sort(
      (a, b) =>
        b.timesMissed - a.timesMissed ||
        b.lastAttemptedIso.localeCompare(a.lastAttemptedIso)
    );
    this.saveMistakeBank(updated);
    if (touchedItems.length > 0) {
      cloudSyncBridge.onMistakesUpserted?.(touchedItems);
    }
    return updated;
  },

  recordMistakeReviewAttempt(params: {
    questionId: string;
    selectedOption: CBTOptionKey;
    reviewSessionId: string;
  }): {
    updatedBank: MistakeBankItem[];
    isCorrect: boolean;
    graduatedFromBank: boolean;
    newConsecutiveCount: number;
  } {
    const { questionId, selectedOption, reviewSessionId } = params;
    const bank = this.getMistakeBank();
    const target = bank.find(
      (m: MistakeBankItem) => m.questionId === questionId
    );

    if (!target) {
      return {
        updatedBank: bank,
        isCorrect: false,
        graduatedFromBank: false,
        newConsecutiveCount: 0,
      };
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const dateLabel = formatDateLabel(now);
    const isCorrect = selectedOption === target.question.correctOption;

    if (isCorrect) {
      const isNewSession = target.lastReviewedSessionId !== reviewSessionId;
      const nextConsecutive = isNewSession
        ? target.consecutiveCorrectReviews + 1
        : target.consecutiveCorrectReviews;

      if (nextConsecutive >= 2) {
        const remaining = bank.filter(
          (m: MistakeBankItem) => m.questionId !== questionId
        );
        this.saveMistakeBank(remaining);
        cloudSyncBridge.onMistakeDeleted?.(questionId);
        return {
          updatedBank: remaining,
          isCorrect: true,
          graduatedFromBank: true,
          newConsecutiveCount: 2,
        };
      }

      let updatedItem: MistakeBankItem | null = null;
      const updatedBank = bank.map((m: MistakeBankItem) => {
        if (m.questionId === questionId) {
          updatedItem = {
            ...m,
            consecutiveCorrectReviews: nextConsecutive,
            lastReviewedSessionId: reviewSessionId,
            lastAttemptedIso: nowIso,
            lastAttemptedDateLabel: dateLabel,
          };
          return updatedItem;
        }
        return m;
      });
      this.saveMistakeBank(updatedBank);
      if (updatedItem) {
        cloudSyncBridge.onMistakesUpserted?.([updatedItem]);
      }
      return {
        updatedBank,
        isCorrect: true,
        graduatedFromBank: false,
        newConsecutiveCount: nextConsecutive,
      };
    } else {
      let updatedItem: MistakeBankItem | null = null;
      const updatedBank = bank.map((m: MistakeBankItem) => {
        if (m.questionId === questionId) {
          updatedItem = {
            ...m,
            failureReason: 'incorrect' as const,
            lastSelectedOption: selectedOption,
            timesMissed: m.timesMissed + 1,
            consecutiveCorrectReviews: 0,
            lastReviewedSessionId: reviewSessionId,
            lastAttemptedIso: nowIso,
            lastAttemptedDateLabel: dateLabel,
          };
          return updatedItem;
        }
        return m;
      });
      this.saveMistakeBank(updatedBank);
      if (updatedItem) {
        cloudSyncBridge.onMistakesUpserted?.([updatedItem]);
      }
      return {
        updatedBank,
        isCorrect: false,
        graduatedFromBank: false,
        newConsecutiveCount: 0,
      };
    }
  },

  getMostMissedTopics(): MistakeTopicAggregate[] {
    const bank = this.getMistakeBank();
    const map = new Map<string, MistakeTopicAggregate>();

    bank.forEach((item: MistakeBankItem) => {
      const key = `${item.subject}::${item.topic}`;
      const shortTopic = item.topic.split(':')[0].split(',')[0].trim();
      const existing = map.get(key) || {
        key,
        subject: item.subject,
        topic: item.topic,
        shortTopic,
        mistakeCount: 0,
        totalMissOccurrences: 0,
      };
      existing.mistakeCount += 1;
      existing.totalMissOccurrences += item.timesMissed;
      map.set(key, existing);
    });

    return Array.from(map.values()).sort(
      (a, b) =>
        b.totalMissOccurrences - a.totalMissOccurrences ||
        b.mistakeCount - a.mistakeCount
    );
  },

  // =========================================================
  // EXAM HISTORY & ANALYTICS (Starts Empty: 0 Exams, 0 Analytics)
  // =========================================================
  getExamHistory(): CompletedExamRecord[] {
    const stored = safeReadJson<CompletedExamRecord[]>(
      STORAGE_KEYS.EXAM_HISTORY,
      []
    );
    return Array.isArray(stored) ? stored : [];
  },

  saveExamHistory(records: CompletedExamRecord[]): void {
    safeWriteJson(STORAGE_KEYS.EXAM_HISTORY, records);
    notifyStorageSyncListeners();
  },

  appendExamRecord(record: CompletedExamRecord): CompletedExamRecord[] {
    const current = this.getExamHistory();
    const updated = [...current, record];
    this.saveExamHistory(updated);
    cloudSyncBridge.onExamRecorded?.(record);
    return updated;
  },

  getPerformanceAnalytics(): PersistedPerformanceAnalytics | null {
    return safeReadJson<PersistedPerformanceAnalytics | null>(
      STORAGE_KEYS.PERFORMANCE_ANALYTICS,
      null
    );
  },

  savePerformanceAnalytics(analytics: PersistedPerformanceAnalytics): void {
    safeWriteJson(STORAGE_KEYS.PERFORMANCE_ANALYTICS, analytics);
  },

  getDashboardStats(): PersistedDashboardStats | null {
    return safeReadJson<PersistedDashboardStats | null>(
      STORAGE_KEYS.DASHBOARD_STATS,
      null
    );
  },

  saveDashboardStats(stats: PersistedDashboardStats): void {
    safeWriteJson(STORAGE_KEYS.DASHBOARD_STATS, stats);
  },

  getBookmarks(): string[] {
    return safeReadJson<string[]>(STORAGE_KEYS.BOOKMARKS, []);
  },

  saveBookmarks(bookmarks: string[]): void {
    safeWriteJson(STORAGE_KEYS.BOOKMARKS, bookmarks);
  },

  getCompletedTasks(): string[] {
    return safeReadJson<string[]>(STORAGE_KEYS.COMPLETED_TASKS, []);
  },

  saveCompletedTasks(taskIds: string[]): void {
    safeWriteJson(STORAGE_KEYS.COMPLETED_TASKS, taskIds);
  },

  getUploadedStudyFiles(): UploadedStudyFile[] {
    const raw = safeReadJson<UploadedStudyFile[]>(STORAGE_KEYS.STUDY_FILES, []);
    return raw.map((f) => ({
      ...f,
      title: f.title || f.fileName,
      content: f.content || f.extractedTextPreview || '',
    }));
  },

  saveUploadedStudyFile(fileRecord: UploadedStudyFile): UploadedStudyFile[] {
    const existing = this.getUploadedStudyFiles().filter(
      (f) => f.id !== fileRecord.id
    );
    const updated = [fileRecord, ...existing].slice(0, 25);
    safeWriteJson(STORAGE_KEYS.STUDY_FILES, updated);
    return updated;
  },

  deleteUploadedStudyFile(fileId: string): UploadedStudyFile[] {
    const updated = this.getUploadedStudyFiles().filter((f) => f.id !== fileId);
    safeWriteJson(STORAGE_KEYS.STUDY_FILES, updated);
    return updated;
  },

  getStudySummaries(): StudySummaryRecord[] {
    const raw = safeReadJson<StudySummaryRecord[]>(
      STORAGE_KEYS.STUDY_SUMMARIES,
      []
    );
    return raw.map((s) => ({
      ...s,
      shortSummary: s.shortSummary || s.overview || '',
      revisionChecklist: Array.isArray(s.revisionChecklist)
        ? s.revisionChecklist
        : s.examTips || [],
    }));
  },

  saveStudySummaries(summaries: StudySummaryRecord[]): StudySummaryRecord[] {
    const bounded = summaries.slice(0, 30);
    safeWriteJson(STORAGE_KEYS.STUDY_SUMMARIES, bounded);
    notifyStorageSyncListeners();
    return bounded;
  },

  saveStudySummary(summaryRecord: StudySummaryRecord): StudySummaryRecord[] {
    const existing = this.getStudySummaries().filter(
      (s) => s.id !== summaryRecord.id
    );
    const updated = [summaryRecord, ...existing].slice(0, 30);
    safeWriteJson(STORAGE_KEYS.STUDY_SUMMARIES, updated);
    notifyStorageSyncListeners();
    cloudSyncBridge.onStudySummarySaved?.(summaryRecord);
    return updated;
  },

  deleteStudySummary(summaryId: string): StudySummaryRecord[] {
    const updated = this.getStudySummaries().filter((s) => s.id !== summaryId);
    safeWriteJson(STORAGE_KEYS.STUDY_SUMMARIES, updated);
    notifyStorageSyncListeners();
    cloudSyncBridge.onStudySummaryDeleted?.(summaryId);
    return updated;
  },

  getStudyFlashcards(): StudyFlashcard[] {
    return safeReadJson<StudyFlashcard[]>(STORAGE_KEYS.STUDY_FLASHCARDS, []);
  },

  saveStudyFlashcards(cards: StudyFlashcard[]): StudyFlashcard[] {
    safeWriteJson(STORAGE_KEYS.STUDY_FLASHCARDS, cards);
    return cards;
  },

  getStudyFlashcardDecks(): StudyFlashcardDeck[] {
    return safeReadJson<StudyFlashcardDeck[]>(
      STORAGE_KEYS.STUDY_FLASHCARD_DECKS,
      []
    );
  },

  saveStudyFlashcardDeck(deck: StudyFlashcardDeck): StudyFlashcardDeck[] {
    const existing = this.getStudyFlashcardDecks().filter(
      (d) => d.id !== deck.id
    );
    const updated = [deck, ...existing].slice(0, 25);
    safeWriteJson(STORAGE_KEYS.STUDY_FLASHCARD_DECKS, updated);
    return updated;
  },

  getStudyPracticeSets(): StudyPracticeSetRecord[] {
    return safeReadJson<StudyPracticeSetRecord[]>(
      STORAGE_KEYS.STUDY_PRACTICE_SETS,
      []
    );
  },

  saveStudyPracticeSet(
    practiceSet: StudyPracticeSetRecord
  ): StudyPracticeSetRecord[] {
    const existing = this.getStudyPracticeSets().filter(
      (p) => p.id !== practiceSet.id
    );
    const updated = [practiceSet, ...existing].slice(0, 25);
    safeWriteJson(STORAGE_KEYS.STUDY_PRACTICE_SETS, updated);
    return updated;
  },

  getStudySessions(): StudySessionRecord[] {
    return safeReadJson<StudySessionRecord[]>(STORAGE_KEYS.STUDY_SESSIONS, []);
  },

  saveStudySession(session: StudySessionRecord): StudySessionRecord[] {
    const existing = this.getStudySessions().filter((s) => s.id !== session.id);
    const updated = [session, ...existing].slice(0, 25);
    safeWriteJson(STORAGE_KEYS.STUDY_SESSIONS, updated);
    return updated;
  },

  // =========================================================
  // QUESTION-HISTORY ANTI-REPEAT MEMORY (Up to 150 stems / subject)
  // =========================================================
  getSeenQuestionStemsMap(): Record<string, string[]> {
    const raw = safeReadJson<Record<string, string[]>>(
      STORAGE_KEYS.SEEN_QUESTION_STEMS,
      {}
    );
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return {};
    }
    return raw;
  },

  getSeenQuestionStemsForSubjects(
    subjects: string[],
    maxPerSubject = 40
  ): Record<string, string[]> {
    const map = this.getSeenQuestionStemsMap();
    const result: Record<string, string[]> = {};
    subjects.forEach((subject) => {
      const list = map[subject];
      if (Array.isArray(list) && list.length > 0) {
        result[subject] = list.slice(0, maxPerSubject);
      }
    });
    return result;
  },

  recordSeenQuestionStems(
    questions: Pick<CBTQuestion, 'subject' | 'questionText'>[],
    maxPerSubject = 150
  ): void {
    if (!Array.isArray(questions) || questions.length === 0) return;

    const map = this.getSeenQuestionStemsMap();
    const bySubject: Record<string, string[]> = { ...map };

    questions.forEach((q) => {
      const subject = (q.subject || '').trim();
      const stem = (q.questionText || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 180);
      if (!subject || stem.length < 10) return;

      const existing = Array.isArray(bySubject[subject])
        ? bySubject[subject]
        : [];
      const stemLower = stem.toLowerCase();
      const deduped = existing.filter((s) => s.toLowerCase() !== stemLower);
      bySubject[subject] = [stem, ...deduped].slice(0, maxPerSubject);
    });

    safeWriteJson(STORAGE_KEYS.SEEN_QUESTION_STEMS, bySubject);
  },

  clearSeenQuestionStems(): void {
    safeWriteJson(STORAGE_KEYS.SEEN_QUESTION_STEMS, {});
  },

  getSeenAlocIdsForSubject(subject: string, maxIds = 150): string[] {
    const raw = safeReadJson<Record<string, string[]>>(
      STORAGE_KEYS.SEEN_ALOC_QUESTION_IDS,
      {}
    );
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
    const list = raw[subject];
    return Array.isArray(list) ? list.slice(0, maxIds) : [];
  },

  recordSeenAlocIds(subject: string, questionIds: string[], maxIds = 200): void {
    if (!subject || !Array.isArray(questionIds) || questionIds.length === 0) {
      return;
    }
    const raw = safeReadJson<Record<string, string[]>>(
      STORAGE_KEYS.SEEN_ALOC_QUESTION_IDS,
      {}
    );
    const map: Record<string, string[]> =
      raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
    const existing = Array.isArray(map[subject]) ? map[subject] : [];
    const incoming = questionIds.filter((id) => id.startsWith('aloc-'));
    if (incoming.length === 0) return;

    const merged = Array.from(new Set([...incoming, ...existing])).slice(
      0,
      maxIds
    );
    map[subject] = merged;
    safeWriteJson(STORAGE_KEYS.SEEN_ALOC_QUESTION_IDS, map);
  },

  clearSeenAlocIds(): void {
    safeWriteJson(STORAGE_KEYS.SEEN_ALOC_QUESTION_IDS, {});
  },

  clearAllStudentData(): void {
    this.clearActiveExamSession();
    this.clearSeenQuestionStems();
    this.clearSeenAlocIds();
    this.saveExamHistory([]);
    this.saveMistakeBank([]);
    this.saveTopicRecoveryRecords([]);
    this.saveBookmarks([]);
    this.saveCompletedTasks([]);
    this.savePerformanceAnalytics({
      updatedAtIso: new Date().toISOString(),
      topicScores: [],
      strongTopics: [],
      weakTopics: [],
      subjectPerformance: [],
    });
    this.saveDashboardStats({
      updatedAtIso: new Date().toISOString(),
      totalExamsTaken: 0,
      averageScorePercentage: 0,
      bestScorePercentage: 0,
      currentStreakDays: 0,
      totalQuestionsAnswered: 0,
      recentActivity: [],
    });
    cloudSyncBridge.onAllProgressCleared?.();
  },

  /**
   * Clears cached local records on Sign Out WITHOUT deleting any rows from Supabase.
   * Ensures a different student signing in on the same device never inherits prior local history.
   */
  clearLocalUserCacheOnSignOut(): void {
    this.clearActiveExamSession();
    this.clearSeenQuestionStems();
    this.clearSeenAlocIds();
    safeWriteJson(STORAGE_KEYS.EXAM_HISTORY, []);
    safeWriteJson(STORAGE_KEYS.MISTAKE_BANK, []);
    safeWriteJson(STORAGE_KEYS.TOPIC_RECOVERY, []);
    safeWriteJson(STORAGE_KEYS.BOOKMARKS, []);
    safeWriteJson(STORAGE_KEYS.COMPLETED_TASKS, []);
    safeWriteJson(STORAGE_KEYS.STUDY_SUMMARIES, []);
    safeWriteJson(STORAGE_KEYS.STUDY_FILES, []);
    safeWriteJson(STORAGE_KEYS.STUDY_FLASHCARDS, []);
    safeWriteJson(STORAGE_KEYS.STUDY_FLASHCARD_DECKS, []);
    safeWriteJson(STORAGE_KEYS.STUDY_PRACTICE_SETS, []);
    safeWriteJson(STORAGE_KEYS.STUDY_SESSIONS, []);
    safeWriteJson(STORAGE_KEYS.PERFORMANCE_ANALYTICS, {
      updatedAtIso: new Date().toISOString(),
      topicScores: [],
      strongTopics: [],
      weakTopics: [],
      subjectPerformance: [],
    });
    safeWriteJson(STORAGE_KEYS.DASHBOARD_STATS, {
      updatedAtIso: new Date().toISOString(),
      totalExamsTaken: 0,
      averageScorePercentage: 0,
      bestScorePercentage: 0,
      currentStreakDays: 0,
      totalQuestionsAnswered: 0,
      recentActivity: [],
    });
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(STORAGE_KEYS.STUDENT_PROFILE);
      }
    } catch {
      // Ignore storage errors
    }
    notifyMistakeBankListeners([]);
    notifyStorageSyncListeners();
  },
};