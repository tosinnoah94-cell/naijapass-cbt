import React, { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Play,
  Clock,
  BookOpen,
  Award,
  ChevronRight,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Bookmark,
  Flame,
  Target,
  Settings,
  BarChart3,
  TrendingUp,
  AlertTriangle,
  CheckSquare,
  Trash2,
  UserCheck,
  Edit3,
  Mail,
  MessageCircle,
  Zap,
  Lock,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { getSupportContacts } from '../utils/supportConfig';
import {
  CLASS_LEVEL_METADATA,
  NAPPS_CURRICULUM_SYLLABUS,
  isValidClassLevel,
} from '../data/curriculumData';
import {
  buildStudentGrowthReport,
  clearExamHistory,
  getDaysSinceIso,
} from '../services/progressStorage';
import {
  storageService,
  getDefaultSubjectsForDepartment,
  normalizeSubscriptionTier,
} from '../services/storageService';
import {
  AcademicGoalOption,
  DashboardNavId,
  DashboardSubjectCard,
  ClassLevelId,
  TopicMasteryTier,
  TopicMasteryRecord,
  TopicRecoveryRecord,
  TopicRecoveryStatus,
  SubjectPerformanceAggregate,
  CompletedExamRecord,
  StudyAssistantContext,
  StudentDepartment,
  StudentOnboardingProfile,
  StudentProfileDemo,
  SubscriptionTier,
} from '../types';
import SkeletonLoader from '../components/SkeletonLoader';
import ExamCountdownStreakCard from '../components/ExamCountdownStreakCard';
import OnboardingWizard from '../components/OnboardingWizard';
import AuthModal, { AuthModalTab } from '../components/AuthModal';
import BackButton from '../components/BackButton';
import UpgradePromptModal from '../components/UpgradePromptModal';
import ReferralHubPanel, {
  ReferralMiniCard,
} from '../components/ReferralHubPanel';
import {
  OfflineQuestionPack,
  deleteOfflinePack,
  getOfflinePacks,
  subscribeOfflinePacks,
} from '../services/offlinePackService';
import {
  normalizeDepartmentToApp,
  useAuth,
} from '../context/AuthContext';

const StudyAssistantPanel = lazy(
  () => import('../components/StudyAssistantPanel')
);
const MistakeBankPanel = lazy(() => import('../components/MistakeBankPanel'));
const CompeteLeaderboardPanel = lazy(
  () => import('../components/CompeteLeaderboardPanel')
);
const SubscriptionPanel = lazy(() => import('../components/SubscriptionPanel'));
const SavedOfflinePacksSection = lazy(
  () => import('../components/cbt/SavedOfflinePacksSection')
);

function DashboardPanelFallback({ label }: { label: string }) {
  return (
    <SkeletonLoader type="card" count={2} message={label} />
  );
}

const NAV_SECTION_LABELS: Record<DashboardNavId, string> = {
  dashboard: 'Dashboard Overview',
  'practice-cbt': 'Practice CBT',
  compete: 'Compete Leaderboard',
  'invite-earn': 'Invite & Earn',
  'mistake-bank': 'Clear My Mistakes',
  'study-assistant': 'Study Assistant',
  subjects: 'Subjects',
  'my-results': 'My Results',
  bookmarks: 'Bookmarks',
  subscription: 'Subscription',
  settings: 'Settings',
};

const CARD_COLOR_PALETTE = [
  {
    bg: 'liquid-glass hover:border-emerald-400 dark:hover:border-emerald-500/40',
    border: 'border-emerald-300 dark:border-emerald-500/20',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35',
    badgeText: 'text-emerald-700 dark:text-emerald-400',
    progressBar: 'bg-emerald-600 dark:bg-emerald-500',
  },
  {
    bg: 'liquid-glass hover:border-emerald-400 dark:hover:border-emerald-500/40',
    border: 'border-emerald-300 dark:border-emerald-500/20',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
    progressBar: 'bg-emerald-600 dark:bg-emerald-500',
  },
  {
    bg: 'liquid-glass hover:border-amber-400 dark:hover:border-amber-500/40',
    border: 'border-amber-300 dark:border-amber-500/20',
    badgeBg: 'bg-amber-50 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/35',
    badgeText: 'text-amber-700 dark:text-amber-300',
    progressBar: 'bg-amber-500 dark:bg-amber-400',
  },
  {
    bg: 'liquid-glass hover:border-emerald-400 dark:hover:border-emerald-500/40',
    border: 'border-zinc-300 dark:border-white/15',
    badgeBg: 'bg-zinc-100 dark:bg-white/[0.08] border border-zinc-300 dark:border-white/15',
    badgeText: 'text-zinc-700 dark:text-zinc-300',
    progressBar: 'bg-zinc-900 dark:bg-zinc-200',
  },
];

const MASTERY_TIER_BADGES: Record<
  TopicMasteryTier,
  { badgeClass: string; barClass: string }
> = {
  Mastered: {
    badgeClass: 'bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
    barClass: 'bg-emerald-600 dark:bg-emerald-500',
  },
  Proficient: {
    badgeClass: 'bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400',
    barClass: 'bg-emerald-600 dark:bg-emerald-500',
  },
  Improving: {
    badgeClass: 'bg-amber-50 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/35 text-amber-700 dark:text-amber-300',
    barClass: 'bg-amber-500 dark:bg-amber-400',
  },
  Beginner: {
    badgeClass: 'bg-red-50 dark:bg-red-500/20 border border-red-300 dark:border-red-500/35 text-red-700 dark:text-red-400',
    barClass: 'bg-red-600 dark:bg-red-500',
  },
};

const RECOVERY_STATUS_STYLES: Record<
  TopicRecoveryStatus,
  { badgeClass: string; barClass: string; cardBorder: string }
> = {
  Recovering: {
    badgeClass: 'bg-amber-50 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/35 text-amber-700 dark:text-amber-300',
    barClass: 'bg-amber-500 dark:bg-amber-400',
    cardBorder: 'border-amber-300 dark:border-amber-500/25 bg-amber-50 dark:bg-amber-500/[0.06]',
  },
  Improved: {
    badgeClass: 'bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400',
    barClass: 'bg-emerald-600 dark:bg-emerald-500',
    cardBorder: 'border-emerald-300 dark:border-emerald-500/25 bg-emerald-50 dark:bg-emerald-500/[0.06]',
  },
  Mastered: {
    badgeClass: 'bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
    barClass: 'bg-emerald-600 dark:bg-emerald-500',
    cardBorder: 'border-emerald-300 dark:border-emerald-500/25 bg-emerald-50 dark:bg-emerald-500/[0.06]',
  },
};

const DEPARTMENTS_LIST: StudentDepartment[] = [
  'Junior Secondary',
  'Science',
  'Arts',
  'Commercial',
];

const GOALS_LIST: AcademicGoalOption[] = [
  'Improve School Performance',
  'Prepare for Promotion Exams',
  'Prepare for WAEC',
  'Prepare for NECO',
  'Prepare for JAMB',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const FALLBACK_SUBJECT_CODES: Record<string, string> = {
  'use of english': 'ENG',
  'english studies': 'ENG',
  'english language': 'ENG',
  mathematics: 'MTH',
  'further mathematics': 'FTH',
  physics: 'PHY',
  chemistry: 'CHM',
  biology: 'BIO',
  economics: 'ECO',
  commerce: 'COM',
  'financial accounting': 'ACC',
  government: 'GOV',
  'literature-in-english': 'LIT',
  geography: 'GEO',
  'christian religious studies': 'CRS',
  'islamic religious studies': 'IRS',
  'civic education': 'CVE',
  'agricultural science': 'AGR',
  'computer studies': 'CMP',
  'data processing': 'DPR',
  history: 'HIS',
  'basic science': 'BSC',
  'basic technology': 'BTC',
  'business studies': 'BST',
  'social studies': 'SOS',
};

function getSubjectShortCode(
  subjectName: string,
  classLevel: ClassLevelId
): string {
  const catalogMeta = NAPPS_CURRICULUM_SYLLABUS[classLevel]?.[subjectName];
  if (catalogMeta?.code) return catalogMeta.code;
  const normalized = subjectName.trim().toLowerCase();
  if (FALLBACK_SUBJECT_CODES[normalized]) {
    return FALLBACK_SUBJECT_CODES[normalized];
  }
  return subjectName
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 3)
    .toUpperCase();
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const {
    user,
    profile: authProfile,
    loading: authLoading,
    isAdmin,
    hasProAccess,
    checkSubscriptionExpiry,
    refreshProfile,
    updateProfile,
  } = useAuth();

  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('login');
  const [upgradeModal, setUpgradeModal] = useState<{
    title: string;
    description: string;
  } | null>(null);

  const openUpgradeModal = (title: string, description: string) => {
    setUpgradeModal({ title, description });
  };

  const navigateToSubscriptionTab = () => {
    setReviewStudyPayload(null);
    setSearchParams({ tab: 'subscription' }, { replace: true });
    setActiveNav('subscription');
  };

  const navigateToInviteTab = () => {
    setReviewStudyPayload(null);
    setSearchParams({ tab: 'invite-earn' }, { replace: true });
    setActiveNav('invite-earn');
  };

  const [studentProfile, setStudentProfile] =
    useState<StudentOnboardingProfile>(() =>
      storageService.getStudentProfile()
    );
  const [showOnboardingModal, setShowOnboardingModal] = useState<boolean>(
    () => !storageService.hasCompletedOnboarding()
  );
  const [settingsSavedNotice, setSettingsSavedNotice] = useState<string | null>(
    null
  );

  const [activeNav, setActiveNav] = useState<DashboardNavId>(
    initialTabParam === 'study-assistant'
      ? 'study-assistant'
      : initialTabParam === 'mistake-bank'
      ? 'mistake-bank'
      : initialTabParam === 'compete'
      ? 'compete'
      : initialTabParam === 'invite-earn' || initialTabParam === 'invite'
      ? 'invite-earn'
      : initialTabParam === 'subscription'
      ? 'subscription'
      : 'dashboard'
  );
  const [isRefreshingData, setIsRefreshingData] = useState<boolean>(false);
  const [historyVersion, setHistoryVersion] = useState<number>(0);
  const [leaderboardSyncKey, setLeaderboardSyncKey] = useState<number>(0);
  const [offlinePacks, setOfflinePacks] = useState<OfflineQuestionPack[]>(() =>
    getOfflinePacks()
  );
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );
  const [curriculumClass, setCurriculumClass] = useState<ClassLevelId>(
    () => storageService.getStudentProfile().classLevel
  );
  const [browsedSubject, setBrowsedSubject] = useState<string>(
    () =>
      storageService.getStudentProfile().targetSubjects[0] || 'Use of English'
  );
  const [masteryTierFilter, setMasteryTierFilter] = useState<
    TopicMasteryTier | 'ALL'
  >('ALL');
  const [bookmarkedTopics, setBookmarkedTopics] = useState<string[]>(() =>
    storageService.getBookmarks()
  );

  const [editName, setEditName] = useState<string>(studentProfile.studentName);
  const [editClass, setEditClass] = useState<ClassLevelId>(
    studentProfile.classLevel
  );
  const [editDepartment, setEditDepartment] = useState<StudentDepartment>(
    studentProfile.department
  );
  const [editSubjects, setEditSubjects] = useState<string[]>(
    studentProfile.targetSubjects
  );
  const [editGoal, setEditGoal] = useState<AcademicGoalOption>(
    studentProfile.academicGoal
  );
  const [reviewStudyPayload, setReviewStudyPayload] =
    useState<StudyAssistantContext | null>(null);

  useEffect(() => {
    const tab = searchParams.get('tab');
    const hasPaystackReturn = Boolean(
      searchParams.get('reference') ||
        searchParams.get('trxref') ||
        searchParams.get('paystack_ref')
    );
    if (tab === 'subscription' || hasPaystackReturn) {
      setActiveNav('subscription');
    } else if (tab === 'study-assistant') {
      setActiveNav('study-assistant');
    } else if (tab === 'mistake-bank') {
      setActiveNav('mistake-bank');
    } else if (tab === 'compete') {
      setActiveNav('compete');
    } else if (tab === 'invite-earn' || tab === 'invite') {
      setActiveNav('invite-earn');
    }
  }, [searchParams]);

  useEffect(() => {
    const unsubscribeMistakes = storageService.subscribeMistakeBank(() => {
      setHistoryVersion((v) => v + 1);
    });
    const unsubscribeStorage = storageService.subscribeStorageSync(() => {
      setHistoryVersion((v) => v + 1);
      setBookmarkedTopics(storageService.getBookmarks());
    });
    const unsubscribePacks = subscribeOfflinePacks((packs) => {
      setOfflinePacks(packs);
    });
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      unsubscribeMistakes();
      unsubscribeStorage();
      unsubscribePacks();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const prevUserIdRef = React.useRef<string | null>(null);
  useEffect(() => {
    const prevId = prevUserIdRef.current;
    const nextId = user?.id ?? null;
    prevUserIdRef.current = nextId;

    // Immediately dismiss onboarding wizard whenever an account signs in or session restores
    if (nextId && prevId !== nextId) {
      setShowOnboardingModal(false);
    }

    // On sign-out, reset in-memory Dashboard profile state cleanly to Guest defaults
    if (prevId && !nextId) {
      const freshGuest = storageService.getStudentProfile();
      setStudentProfile(freshGuest);
      setCurriculumClass(freshGuest.classLevel);
      setBrowsedSubject(freshGuest.targetSubjects[0] || 'Use of English');
      setEditName(freshGuest.studentName);
      setEditClass(freshGuest.classLevel);
      setEditDepartment(freshGuest.department);
      setEditSubjects(freshGuest.targetSubjects);
      setEditGoal(freshGuest.academicGoal);
      setBookmarkedTopics(storageService.getBookmarks());
      setHistoryVersion((v) => v + 1);
    }
  }, [user]);

  useEffect(() => {
    if (!user || !authProfile) return;

    const currentLocal = storageService.getStudentProfile();
    const nextClass: ClassLevelId = isValidClassLevel(authProfile.class_level)
      ? authProfile.class_level
      : currentLocal.classLevel || 'SS1';
    const nextDept: StudentDepartment = normalizeDepartmentToApp(
      authProfile.department,
      nextClass
    );
    const nextSubjects =
      Array.isArray(authProfile.core_subjects) &&
      authProfile.core_subjects.length > 0
        ? authProfile.core_subjects
        : currentLocal.completedOnboarding &&
          currentLocal.targetSubjects.length > 0
        ? currentLocal.targetSubjects
        : getDefaultSubjectsForDepartment(nextClass, nextDept);
    const nextGoal: AcademicGoalOption = GOALS_LIST.includes(
      authProfile.target_exam as AcademicGoalOption
    )
      ? (authProfile.target_exam as AcademicGoalOption)
      : currentLocal.academicGoal || 'Prepare for JAMB';
    const nextName =
      (authProfile.full_name || '').trim() ||
      currentLocal.studentName ||
      'Student';

    const synced = storageService.saveStudentProfile({
      studentName: nextName,
      classLevel: nextClass,
      department: nextDept,
      targetSubjects: nextSubjects,
      academicGoal: nextGoal,
      completedOnboarding: true,
      updatedAtIso: new Date().toISOString(),
      subscriptionTier: normalizeSubscriptionTier(authProfile.subscription_tier),
      subscriptionPlan: authProfile.subscription_plan ?? null,
      subscriptionExpiresAt: authProfile.subscription_expires_at ?? null,
    });

    setStudentProfile(synced);
    setCurriculumClass(synced.classLevel);
    setBrowsedSubject(synced.targetSubjects[0] || 'Mathematics');
    setEditName(synced.studentName);
    setEditClass(synced.classLevel);
    setEditDepartment(synced.department);
    setEditSubjects(synced.targetSubjects);
    setEditGoal(synced.academicGoal);
    setShowOnboardingModal(false);
  }, [user, authProfile]);

  const handleOpenAuthModal = (tab: AuthModalTab = 'login') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };

  const handleSaveOnboardingProfile = async (
    updatedProfile: StudentOnboardingProfile
  ) => {
    const saved = storageService.saveStudentProfile(updatedProfile);
    setStudentProfile(saved);
    setCurriculumClass(saved.classLevel);
    setBrowsedSubject(saved.targetSubjects[0] || 'Mathematics');
    setEditName(saved.studentName);
    setEditClass(saved.classLevel);
    setEditDepartment(saved.department);
    setEditSubjects(saved.targetSubjects);
    setEditGoal(saved.academicGoal);
    setShowOnboardingModal(false);

    if (user) {
      const syncResult = await updateProfile({
        full_name: saved.studentName,
        class_level: saved.classLevel,
        department: saved.department,
        target_exam: saved.academicGoal,
        core_subjects: saved.targetSubjects,
      });

      setSettingsSavedNotice(
        syncResult.error
          ? 'Profile saved locally. Cloud sync will retry when connection is restored.'
          : 'Profile updated and synced to your NaijaPass cloud account!'
      );
    } else {
      setSettingsSavedNotice(
        'Profile updated! Your Dashboard cards and default Practice CBT configuration now match your new settings.'
      );
    }

    window.setTimeout(() => setSettingsSavedNotice(null), 3500);
  };

  const activeSubscriptionTier: SubscriptionTier = useMemo(
    () =>
      normalizeSubscriptionTier(
        user && authProfile
          ? authProfile.subscription_tier
          : studentProfile.subscriptionTier
      ),
    [user, authProfile, studentProfile.subscriptionTier]
  );

  const activeSubscriptionPlan = useMemo(
    () =>
      user && authProfile
        ? authProfile.subscription_plan ?? null
        : studentProfile.subscriptionPlan ?? null,
    [user, authProfile, studentProfile.subscriptionPlan]
  );

  const activeSubscriptionExpiresAt = useMemo(
    () =>
      user && authProfile
        ? authProfile.subscription_expires_at ?? null
        : studentProfile.subscriptionExpiresAt ?? null,
    [user, authProfile, studentProfile.subscriptionExpiresAt]
  );

  const headerStudentProfile = useMemo<StudentProfileDemo>(
    () => ({
      displayName: studentProfile.studentName,
      pathway: `${studentProfile.classLevel} • ${studentProfile.department} Pathway • ${studentProfile.academicGoal}`,
      planLabel: `${studentProfile.classLevel} (${studentProfile.department})`,
      avatarInitials: getInitials(studentProfile.studentName),
      unreadNotifications: 0,
      subscriptionTier: activeSubscriptionTier,
      subscriptionPlan: activeSubscriptionPlan,
      subscriptionExpiresAt: activeSubscriptionExpiresAt,
    }),
    [
      studentProfile,
      activeSubscriptionTier,
      activeSubscriptionPlan,
      activeSubscriptionExpiresAt,
    ]
  );

  const dynamicSubjectComboLabel = useMemo<string>(() => {
    const activeSubjects =
      user &&
      Array.isArray(authProfile?.core_subjects) &&
      authProfile.core_subjects.length > 0
        ? authProfile.core_subjects
        : studentProfile.targetSubjects;

    const codes = activeSubjects
      .slice(0, 4)
      .map((sub) => getSubjectShortCode(sub, studentProfile.classLevel));

    const prefix = studentProfile.classLevel.startsWith('JSS')
      ? `${studentProfile.classLevel} Core`
      : studentProfile.academicGoal === 'Prepare for JAMB'
      ? `UTME ${studentProfile.department} Combo`
      : `${studentProfile.classLevel} ${studentProfile.department} Combo`;

    return codes.length > 0
      ? `${prefix}: ${codes.join(' • ')}`
      : `${studentProfile.classLevel} • ${studentProfile.department}`;
  }, [
    user,
    authProfile?.core_subjects,
    studentProfile.targetSubjects,
    studentProfile.classLevel,
    studentProfile.department,
    studentProfile.academicGoal,
  ]);

  const incomingStudyContext = useMemo<StudyAssistantContext | null>(() => {
    const subj = searchParams.get('subject');
    const top = searchParams.get('topic');
    const sourceParam = searchParams.get('source');
    const parsedSource: StudyAssistantContext['source'] =
      sourceParam === 'mistake_bank' ||
      sourceParam === 'dashboard' ||
      sourceParam === 'results'
        ? sourceParam
        : undefined;

    if (reviewStudyPayload) {
      if (
        !subj ||
        !top ||
        (reviewStudyPayload.subject === subj && reviewStudyPayload.topic === top)
      ) {
        return reviewStudyPayload;
      }
    }

    if (!subj || !top) return null;

    const rawClass = searchParams.get('class');
    const cls: ClassLevelId = isValidClassLevel(rawClass)
      ? rawClass
      : studentProfile.classLevel;
    const acc = Number(searchParams.get('accuracy') || '0');
    const corr = Number(searchParams.get('correct') || '0');
    const tot = Number(searchParams.get('total') || '0');

    return {
      classLevel: cls,
      subject: subj,
      topic: top,
      source: parsedSource,
      performanceData:
        tot > 0
          ? {
              accuracyPercentage: acc,
              correctAnswers: corr,
              totalQuestions: tot,
            }
          : undefined,
    };
  }, [searchParams, studentProfile.classLevel, reviewStudyPayload]);

  const growthReport = useMemo(
    () => buildStudentGrowthReport(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeNav, historyVersion]
  );

  const examHistory = useMemo(
    () => storageService.getExamHistory(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeNav, historyVersion]
  );

  const outstandingMistakesCount = useMemo(
    () => storageService.getMistakeBank().length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeNav, historyVersion]
  );

  const dynamicSubjectCards = useMemo<DashboardSubjectCard[]>(() => {
    const classCatalog =
      NAPPS_CURRICULUM_SYLLABUS[studentProfile.classLevel] || {};
    const selectedList =
      studentProfile.targetSubjects.length > 0
        ? studentProfile.targetSubjects
        : Object.keys(classCatalog).slice(0, 4);

    return selectedList.map((subjectName: string, idx: number) => {
      const meta = classCatalog[subjectName];
      const topicsList: string[] = meta?.topics || ['General Syllabus'];
      const totalTopics = topicsList.length;

      const matchingTopicRecords = growthReport.topicMasteryList.filter(
        (t: TopicMasteryRecord) => t.subject === subjectName
      );
      const masteredCount = matchingTopicRecords.filter(
        (t: TopicMasteryRecord) => t.accuracyPercentage >= 65
      ).length;

      const subjectAgg = growthReport.subjectPerformance.find(
        (s: SubjectPerformanceAggregate) => s.subject === subjectName
      );

      const completionPct =
        subjectAgg?.averageScorePercentage ??
        (totalTopics > 0
          ? Math.min(100, Math.round((masteredCount / totalTopics) * 100))
          : 0);

      const lastTopic =
        matchingTopicRecords[0]?.topic ||
        topicsList[0] ||
        'Not practised yet';

      return {
        id: `dyn-sub-${studentProfile.classLevel}-${idx}`,
        name: subjectName,
        code: meta?.code || subjectName.slice(0, 3).toUpperCase(),
        tag: meta?.category || studentProfile.department,
        questionsCount: Math.max(100, totalTopics * 10),
        durationMinutes: 15,
        completionPercentage: completionPct,
        masteredTopics: masteredCount,
        totalTopics,
        lastTopicPractised: lastTopic,
      };
    });
  }, [
    studentProfile.classLevel,
    studentProfile.targetSubjects,
    studentProfile.department,
    growthReport.topicMasteryList,
    growthReport.subjectPerformance,
  ]);

  const filteredTopicMastery = useMemo<TopicMasteryRecord[]>(() => {
    if (masteryTierFilter === 'ALL') return growthReport.topicMasteryList;
    return growthReport.topicMasteryList.filter(
      (item: TopicMasteryRecord) => item.masteryTier === masteryTierFilter
    );
  }, [growthReport.topicMasteryList, masteryTierFilter]);

  const handleRemoveBookmark = (topicToRemove: string) => {
    setBookmarkedTopics((prev: string[]) => {
      const next = prev.filter((item: string) => item !== topicToRemove);
      storageService.saveBookmarks(next);
      return next;
    });
  };

  const handleLaunchSubjectExam = (
    subjectName: string,
    classLevel: ClassLevelId = studentProfile.classLevel,
    topicName?: string
  ) => {
    const base = `/dashboard/practice?class=${encodeURIComponent(
      classLevel
    )}&subject=${encodeURIComponent(subjectName)}`;
    navigate(
      topicName ? `${base}&topic=${encodeURIComponent(topicName)}` : base
    );
  };

  const handleOpenTopicInStudyAssistant = (
    subjectName: string,
    topicName: string,
    accuracyPercentage?: number,
    correctAnswers?: number,
    totalQuestions?: number,
    customClassLevel?: ClassLevelId,
    extra?: {
      questionText?: string;
      correctAnswer?: string;
      source?: StudyAssistantContext['source'];
    }
  ) => {
    if (!hasProAccess) {
      openUpgradeModal(
        'NaijaPass Study Assistant',
        'Upload PDFs, review weak syllabus topics with Gemini AI lectures, flashcards, and mastery quizzes. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
      );
      return;
    }
    const resolvedClass = customClassLevel || studentProfile.classLevel;
    const params: Record<string, string> = {
      tab: 'study-assistant',
      class: resolvedClass,
      subject: subjectName,
      topic: topicName,
    };
    if (extra?.source) {
      params.source = extra.source;
    }
    if (
      accuracyPercentage !== undefined &&
      correctAnswers !== undefined &&
      totalQuestions !== undefined
    ) {
      params.accuracy = String(accuracyPercentage);
      params.correct = String(correctAnswers);
      params.total = String(totalQuestions);
    }

    setReviewStudyPayload({
      classLevel: resolvedClass,
      subject: subjectName,
      topic: topicName,
      questionText: extra?.questionText,
      correctAnswer: extra?.correctAnswer,
      source: extra?.source || 'dashboard',
      performanceData:
        accuracyPercentage !== undefined &&
        correctAnswers !== undefined &&
        totalQuestions !== undefined
          ? {
              accuracyPercentage,
              correctAnswers,
              totalQuestions,
            }
          : undefined,
    });
    setSearchParams(params);
    setActiveNav('study-assistant');
  };

  const handleLaunchRetentionCheck = (
    subjectName: string,
    topicName: string,
    customClassLevel?: ClassLevelId
  ) => {
    const resolvedClass = customClassLevel || studentProfile.classLevel;
    navigate(
      `/dashboard/practice?class=${encodeURIComponent(
        resolvedClass
      )}&subject=${encodeURIComponent(subjectName)}&topic=${encodeURIComponent(
        topicName
      )}&drill=retention&count=5`
    );
  };

  const formatLastPracticedLabel = (days?: number | null): string => {
    if (days === null || days === undefined) return '';
    if (days <= 0) return 'Practiced today';
    if (days === 1) return 'Practiced yesterday';
    return `Practiced ${days}d ago`;
  };

  const handleResetAllStudentProgress = () => {
    setIsRefreshingData(true);
    clearExamHistory();
    window.setTimeout(() => {
      setHistoryVersion((v) => v + 1);
      setIsRefreshingData(false);
    }, 200);
  };

  const hasExamHistory = growthReport.totalExamsTaken > 0;

  const editClassSubjects = useMemo(() => {
    const catalog = NAPPS_CURRICULUM_SYLLABUS[editClass] || {};
    return Object.entries(catalog).map(([name, meta]) => ({
      name,
      code: meta.code,
      category: meta.category,
    }));
  }, [editClass]);

  return (
    <DashboardLayout
      activeTab={activeNav}
      onSelectTab={(navId: DashboardNavId) => {
        checkSubscriptionExpiry();
        if (navId === 'practice-cbt') {
          navigate(
            `/dashboard/practice?class=${encodeURIComponent(
              studentProfile.classLevel
            )}&subject=${encodeURIComponent(
              studentProfile.targetSubjects.join(',')
            )}`
          );
          return;
        }
        if (navId === 'compete') {
          setReviewStudyPayload(null);
          setSearchParams({ tab: 'compete' }, { replace: true });
        } else if (navId === 'invite-earn') {
          setReviewStudyPayload(null);
          setSearchParams({ tab: 'invite-earn' }, { replace: true });
        } else if (navId === 'subscription') {
          setReviewStudyPayload(null);
          setSearchParams({ tab: 'subscription' }, { replace: true });
        } else if (navId !== 'study-assistant') {
          setReviewStudyPayload(null);
          setSearchParams({}, { replace: true });
        }
        setActiveNav(navId);
      }}
      student={headerStudentProfile}
      subjectComboLabel={dynamicSubjectComboLabel}
      mistakeCount={outstandingMistakesCount}
      onOpenAuthModal={handleOpenAuthModal}
      onOfflineSyncComplete={() => {
        setHistoryVersion((v) => v + 1);
        setLeaderboardSyncKey((k) => k + 1);
      }}
    >
      {showOnboardingModal && !authModalOpen && !authLoading && (
        <OnboardingWizard
          initialProfile={studentProfile}
          onComplete={handleSaveOnboardingProfile}
          onOpenLogin={!user ? () => handleOpenAuthModal('login') : undefined}
          onCancel={
            studentProfile.completedOnboarding || Boolean(user)
              ? () => setShowOnboardingModal(false)
              : undefined
          }
        />
      )}

      <AuthModal
        isOpen={authModalOpen}
        initialTab={authModalTab}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={() => setShowOnboardingModal(false)}
      />

      <div className="space-y-6 sm:space-y-7">
        {activeNav !== 'dashboard' && activeNav !== 'subscription' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <BackButton
                label="Back to Dashboard"
                onClick={() => {
                  setReviewStudyPayload(null);
                  setSearchParams({}, { replace: true });
                  setActiveNav('dashboard');
                }}
              />
              <span className="hidden sm:inline-flex items-center gap-2 text-xs font-bold text-zinc-500 dark:text-zinc-400 truncate">
                <span className="text-zinc-300 dark:text-white/25" aria-hidden="true">
                  /
                </span>
                <span className="text-zinc-800 dark:text-zinc-200 truncate">
                  {NAV_SECTION_LABELS[activeNav]}
                </span>
              </span>
            </div>
          </div>
        )}

        {/* Top Personalised Welcome & Quick Mock Launch Banner */}
        {activeNav !== 'subscription' && (
        <section className="liquid-glass-elevated text-zinc-950 dark:text-white rounded-3xl p-5 sm:p-7 lg:p-8 relative overflow-hidden">
          <div
            className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full bg-emerald-500/[0.06] dark:bg-emerald-500/[0.12] blur-3xl"
            aria-hidden="true"
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6">
            <div className="space-y-2.5 max-w-2xl min-w-0">
              <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  {studentProfile.classLevel} · {studentProfile.department}
                </span>
                <span className="text-zinc-300 dark:text-white/25" aria-hidden="true">
                  |
                </span>
                <span className="text-zinc-700 dark:text-zinc-300 normal-case font-bold tracking-normal">
                  Goal: {studentProfile.academicGoal}
                </span>
              </p>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-zinc-950 dark:text-white">
                Welcome, {studentProfile.studentName}!
              </h1>
              <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                Target Subjects:{' '}
                <strong className="text-zinc-950 dark:text-white font-bold">
                  {studentProfile.targetSubjects.join(', ')}
                </strong>
                . Practise timed mocks, clear your Mistake Bank, or study any
                weak topic with guided explanations.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/dashboard/practice?class=${encodeURIComponent(
                      studentProfile.classLevel
                    )}&subject=${encodeURIComponent(
                      studentProfile.targetSubjects.slice(0, 4).join(',')
                    )}`
                  )
                }
                className="liquid-btn-primary inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3.5 rounded-2xl text-xs sm:text-sm font-extrabold"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>Practise My {studentProfile.classLevel} Subjects</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveNav('settings')}
                className="liquid-btn-ghost inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-3.5 rounded-2xl text-xs sm:text-sm font-extrabold"
              >
                <Edit3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Edit Profile</span>
              </button>
            </div>
          </div>
        </section>
        )}

        {isRefreshingData && (
          <SkeletonLoader
            type="profile"
            message="Updating your student performance analytics..."
          />
        )}

        {/* =========================================================
            VIEW 0: COMPETE LEADERBOARD (WEEKLY & MONTHLY CHARTS)
        ========================================================= */}
        {!isRefreshingData && activeNav === 'compete' && (
          <Suspense
            fallback={
              <DashboardPanelFallback label="Loading Compete Leaderboard..." />
            }
          >
            <CompeteLeaderboardPanel
              key={leaderboardSyncKey}
              studentProfile={studentProfile}
              onStartPractice={() =>
                navigate(
                  `/dashboard/practice?class=${encodeURIComponent(
                    studentProfile.classLevel
                  )}&subject=${encodeURIComponent(
                    studentProfile.targetSubjects.slice(0, 4).join(',')
                  )}`
                )
              }
              onOpenAuthModal={handleOpenAuthModal}
              onOpenInviteHub={() => {
                setReviewStudyPayload(null);
                setSearchParams({ tab: 'invite-earn' }, { replace: true });
                setActiveNav('invite-earn');
              }}
            />
          </Suspense>
        )}

        {/* =========================================================
            VIEW 0C: INVITE & EARN REFERRAL HUB
        ========================================================= */}
        {!isRefreshingData && activeNav === 'invite-earn' && (
          <ReferralHubPanel
            studentName={studentProfile.studentName}
            onOpenAuthModal={handleOpenAuthModal}
          />
        )}

        {/* =========================================================
            VIEW 0A: MISTAKE BANK ("CLEAR MY MISTAKES")
        ========================================================= */}
        {!isRefreshingData && activeNav === 'mistake-bank' && (
          <Suspense
            fallback={
              <DashboardPanelFallback label="Loading Mistake Bank..." />
            }
          >
            <MistakeBankPanel
              hasProAccess={hasProAccess}
              onTriggerUpgrade={openUpgradeModal}
              onOpenInStudyAssistant={(ctx: StudyAssistantContext) =>
                handleOpenTopicInStudyAssistant(
                  ctx.subject,
                  ctx.topic,
                  undefined,
                  undefined,
                  undefined,
                  ctx.classLevel,
                  {
                    questionText: ctx.questionText,
                    correctAnswer: ctx.correctAnswer,
                    source: ctx.source || 'mistake_bank',
                  }
                )
              }
              onMistakeCountChange={() => setHistoryVersion((v) => v + 1)}
            />
          </Suspense>
        )}

        {/* =========================================================
            VIEW 0B: NAIJAPASS STUDY ASSISTANT ("LEARN BETTER")
        ========================================================= */}
        {!isRefreshingData && activeNav === 'study-assistant' && (
          <Suspense
            fallback={
              <DashboardPanelFallback label="Loading Study Assistant..." />
            }
          >
            <StudyAssistantPanel
              initialContext={incomingStudyContext}
              hasProAccess={hasProAccess}
              onNavigateSubscription={navigateToSubscriptionTab}
              onNavigateInvite={navigateToInviteTab}
              onLaunchFullTopicCBT={(
                cls: ClassLevelId,
                subj: string,
                top: string
              ) => handleLaunchSubjectExam(subj, cls, top)}
              onMasteryUpdated={() => setHistoryVersion((v) => v + 1)}
            />
          </Suspense>
        )}

        {/* =========================================================
            VIEW 1: STUDENT GROWTH & PROGRESS SYSTEM DASHBOARD
        ========================================================= */}
        {!isRefreshingData && activeNav === 'dashboard' && (
          <>
            {/* 0. EXAM COUNTDOWN + DAILY STUDY STREAK & GOAL TRACKER */}
            <ExamCountdownStreakCard
              examHistory={examHistory}
              historyVersion={historyVersion}
            />

            {/* 0B. SAVED OFFLINE PACKS QUICK-ACCESS CARD */}
            {(offlinePacks.length > 0 || isOffline) && (
              <Suspense fallback={null}>
                <SavedOfflinePacksSection
                  packs={offlinePacks}
                  isOffline={isOffline}
                  compact
                  onPracticePack={(pack) =>
                    navigate(
                      `/dashboard/practice?pack=${encodeURIComponent(pack.id)}`
                    )
                  }
                  onDeletePack={(packId) => {
                    deleteOfflinePack(packId);
                    setSettingsSavedNotice(
                      'Offline question pack removed from this device.'
                    );
                    window.setTimeout(() => setSettingsSavedNotice(null), 3500);
                  }}
                  onManagePacks={() => navigate('/dashboard/practice')}
                />
              </Suspense>
            )}

            {/* 0C. INVITE FRIENDS & EARN COMPACT CARD */}
            <ReferralMiniCard
              studentName={studentProfile.studentName}
              onOpenInviteHub={() => {
                setReviewStudyPayload(null);
                setSearchParams({ tab: 'invite-earn' }, { replace: true });
                setActiveNav('invite-earn');
              }}
              onOpenAuthModal={handleOpenAuthModal}
            />

            {/* 1. STUDENT PROFILE SUMMARY (Starts at 0 Exams, 0%, 0 Mistakes for Brand-New Users) */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                  {studentProfile.studentName}’s Performance Summary (
                  {studentProfile.classLevel} • {studentProfile.department})
                </span>
                {(hasExamHistory || outstandingMistakesCount > 0) && (
                  <button
                    type="button"
                    onClick={handleResetAllStudentProgress}
                    className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold hover:text-red-600 dark:hover:text-red-300 hover:border-red-400 dark:hover:border-red-500/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Reset My Progress</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                <div className="liquid-glass p-4 rounded-2xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 truncate">
                      Total Exams
                    </p>
                    <p className="text-lg font-extrabold text-zinc-950 dark:text-white tabular-nums">
                      {growthReport.totalExamsTaken}
                    </p>
                  </div>
                </div>

                <div className="liquid-glass p-4 rounded-2xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <Target className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 truncate">
                      Average Score
                    </p>
                    <p className="text-lg font-extrabold text-zinc-950 dark:text-white tabular-nums">
                      {growthReport.averageScorePercentage}%
                    </p>
                  </div>
                </div>

                <div className="liquid-glass p-4 rounded-2xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-white/[0.05] border border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-300 flex items-center justify-center shrink-0">
                    <Award className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 truncate">
                      Best Score
                    </p>
                    <p className="text-lg font-extrabold text-zinc-950 dark:text-white tabular-nums">
                      {growthReport.bestScorePercentage}%
                    </p>
                  </div>
                </div>

                <div className="liquid-glass p-4 rounded-2xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Flame className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 truncate">
                      Current Streak
                    </p>
                    <p className="text-lg font-extrabold text-zinc-950 dark:text-white tabular-nums">
                      {growthReport.currentStreakDays}{' '}
                      {growthReport.currentStreakDays === 1 ? 'Day' : 'Days'}
                    </p>
                  </div>
                </div>

                <div className="liquid-glass p-4 rounded-2xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckSquare className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 truncate">
                      Questions Answered
                    </p>
                    <p className="text-lg font-extrabold text-zinc-950 dark:text-white tabular-nums">
                      {growthReport.totalQuestionsAnswered.toLocaleString()}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveNav('mistake-bank')}
                  className={`p-4 rounded-2xl flex items-center gap-3 text-left transition-all ${
                    outstandingMistakesCount > 0
                      ? 'liquid-glass border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 hover:border-red-400 dark:hover:border-red-500/70'
                      : 'liquid-glass hover:border-emerald-400 dark:hover:border-emerald-500/40'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                      outstandingMistakesCount > 0
                        ? 'bg-red-50 dark:bg-red-500/25 border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-400'
                        : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {outstandingMistakesCount > 0 ? (
                      <AlertTriangle className="w-5 h-5" />
                    ) : (
                      <CheckCircle2 className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-[11px] font-extrabold truncate ${
                        outstandingMistakesCount > 0
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      Outstanding Mistakes
                    </p>
                    <p className="text-xs sm:text-sm font-extrabold text-zinc-950 dark:text-white truncate tabular-nums">
                      {outstandingMistakesCount}{' '}
                      {outstandingMistakesCount === 1
                        ? 'Question'
                        : 'Questions'}
                    </p>
                  </div>
                </button>
              </div>
            </section>

            {/* LEARN BETTER: TOPIC RECOVERY PROGRESS SECTION */}
            {growthReport.topicRecoveryList.length > 0 && (
              <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-white/10">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Learn Better
                    </span>
                    <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white mt-0.5">
                      Topic Recovery Progress
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Track your topics from <strong className="text-zinc-800 dark:text-zinc-200">Recovering</strong> →{' '}
                      <strong className="text-zinc-800 dark:text-zinc-200">Improved</strong> → <strong className="text-zinc-800 dark:text-zinc-200">Mastered</strong> with
                      Quick Quizzes
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (!hasProAccess) {
                        openUpgradeModal(
                          'NaijaPass Study Assistant',
                          'Build weak-topic lectures, flashcards, and quick mastery quizzes to recover topics fast. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
                        );
                        return;
                      }
                      setActiveNav('study-assistant');
                    }}
                    className="liquid-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold"
                  >
                    {!hasProAccess ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>Learn Better</span>
                    {!hasProAccess && (
                      <span className="px-1.5 py-0.5 rounded bg-black/20 text-[10px] font-extrabold uppercase">
                        PRO
                      </span>
                    )}
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {growthReport.topicRecoveryList.map(
                    (rec: TopicRecoveryRecord) => {
                      const style = RECOVERY_STATUS_STYLES[rec.status];
                      return (
                        <div
                          key={rec.key}
                          className={`p-4 rounded-2xl border ${style.cardBorder} flex flex-col justify-between space-y-3`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-white/10 border border-zinc-200 dark:border-white/15 text-zinc-800 dark:text-zinc-200 text-[10px] font-extrabold">
                                {rec.subject}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${style.badgeClass}`}
                              >
                                {rec.status}
                              </span>
                            </div>

                            <h3 className="text-sm font-extrabold text-zinc-950 dark:text-white leading-snug">
                              {rec.shortTopic}
                            </h3>
                            <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 line-clamp-1">
                              {rec.topic}
                            </p>
                          </div>

                            <div className="space-y-2 pt-1">
                              <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                                <span className="text-zinc-500 dark:text-zinc-400">
                                  Initial: {rec.initialWeakAccuracy}%
                                </span>
                                <span className="text-zinc-950 dark:text-white">
                                  Current: {rec.currentAccuracy}%
                                </span>
                              </div>

                              <div className="w-full h-2 bg-zinc-100 dark:bg-white/10 rounded-full overflow-hidden border border-zinc-200 dark:border-white/10">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${style.barClass}`}
                                  style={{ width: `${rec.currentAccuracy}%` }}
                                />
                              </div>

                              {(() => {
                                const daysAgo = getDaysSinceIso(
                                  rec.lastPracticedAt || rec.updatedAtIso
                                );
                                const needsRetentionCheck =
                                  rec.status === 'Recovering' ||
                                  (daysAgo !== null && daysAgo >= 14);
                                return needsRetentionCheck ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleLaunchRetentionCheck(
                                        rec.subject,
                                        rec.topic,
                                        rec.classLevel
                                      )
                                    }
                                    className={`w-full py-1.5 px-3 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 border transition-colors ${
                                      daysAgo !== null && daysAgo >= 14
                                        ? 'bg-amber-50 dark:bg-amber-500/12 border-amber-400/60 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20'
                                        : 'bg-emerald-50 dark:bg-emerald-500/12 border-emerald-400/50 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20'
                                    }`}
                                  >
                                    <Zap className="w-3 h-3 shrink-0" />
                                    <span>
                                      Quick 5-Question Retention Check
                                    </span>
                                  </button>
                                ) : null;
                              })()}

                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenTopicInStudyAssistant(
                                    rec.subject,
                                    rec.topic,
                                    rec.currentAccuracy,
                                    Math.round((rec.currentAccuracy / 100) * 5),
                                    5,
                                    rec.classLevel
                                  )
                                }
                                className="liquid-btn-ghost w-full py-2 px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1"
                              >
                                <span>
                                  {rec.status === 'Mastered'
                                    ? 'Review Topic'
                                    : 'Learn Better'}
                                </span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      }
                    )}
                </div>
              </section>
            )}

            {/* DYNAMIC TARGET SUBJECT CARDS */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Personalised Subject Launchpad • {studentProfile.classLevel}{' '}
                    ({studentProfile.department})
                  </span>
                  <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white">
                    {studentProfile.studentName}’s Target Subjects (
                    {dynamicSubjectCards.length})
                  </h2>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveNav('settings')}
                    className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                  >
                    + Change Target Subjects
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveNav('subjects')}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
                  >
                    <span>Browse Full Syllabus</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {dynamicSubjectCards.map(
                  (card: DashboardSubjectCard, idx: number) => {
                    const theme =
                      CARD_COLOR_PALETTE[idx % CARD_COLOR_PALETTE.length];

                    return (
                      <div
                        key={card.id}
                        className={`rounded-3xl border ${theme.border} ${theme.bg} p-5 flex flex-col justify-between space-y-5 transition-all`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2.5 py-1 rounded-xl text-xs font-extrabold ${theme.badgeBg} ${theme.badgeText}`}
                            >
                              {studentProfile.classLevel} • {card.code}
                            </span>
                            <span className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300 bg-zinc-50 dark:bg-white/[0.06] px-2.5 py-1 rounded-full border border-zinc-200 dark:border-white/10 truncate">
                              {card.tag}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                              {card.name}
                            </h3>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-1">
                              Focus Topic: {card.lastTopicPractised}
                            </p>
                          </div>

                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span className="text-zinc-500 dark:text-zinc-400">
                                Syllabus Mastery
                              </span>
                              <span className="text-zinc-800 dark:text-zinc-200 tabular-nums">
                                {card.completionPercentage}% ({card.totalTopics}{' '}
                                Topics)
                              </span>
                            </div>
                            <div className="w-full h-2 bg-zinc-100 dark:bg-white/[0.08] rounded-full overflow-hidden border border-zinc-200 dark:border-white/10">
                              <div
                                className={`h-full rounded-full ${theme.progressBar}`}
                                style={{
                                  width: `${card.completionPercentage}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-zinc-200 dark:border-white/10 space-y-3">
                          <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                            <span className="inline-flex items-center gap-1">
                              <BookOpen className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                              {card.questionsCount}+ Questions
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              {card.durationMinutes} Mins
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              handleLaunchSubjectExam(
                                card.name,
                                studentProfile.classLevel
                              )
                            }
                            className="liquid-btn-cobalt w-full py-2.5 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5"
                          >
                            <span>Practise {card.code} (CBT)</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            </section>

            {/* PROPER EMPTY STATE FOR BRAND-NEW USERS (0 EXAMS, 0 ANALYTICS) */}
            {!hasExamHistory ? (
              <section className="liquid-glass rounded-3xl border-dashed border-zinc-200 dark:border-white/20 p-8 sm:p-10 text-center space-y-5 max-w-3xl mx-auto">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
                  <Sparkles className="w-7 h-7" />
                </div>
                <div className="space-y-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    New Student Workspace • 0 Exams Taken
                  </span>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white">
                    Ready for Your First {studentProfile.classLevel} Examination,{' '}
                    {studentProfile.studentName}?
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 max-w-xl mx-auto leading-relaxed">
                    You currently have <strong className="text-zinc-950 dark:text-white">0 completed exams</strong>,{' '}
                    <strong className="text-zinc-950 dark:text-white">0 mistakes</strong>, and{' '}
                    <strong className="text-zinc-950 dark:text-white">0 analytics records</strong>. Complete your first
                    CBT practice session in{' '}
                    <strong className="text-zinc-950 dark:text-white">{studentProfile.targetSubjects.join(', ')}</strong>{' '}
                    to generate your real performance charts and topic mastery
                    report.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleLaunchSubjectExam(
                        studentProfile.targetSubjects[0] || 'Mathematics',
                        studentProfile.classLevel
                      )
                    }
                    className="liquid-btn-primary inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl text-xs sm:text-sm font-extrabold"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Take Your First CBT Exam</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasProAccess) {
                        openUpgradeModal(
                          'NaijaPass Study Assistant',
                          'Upload PDFs, generate AI summaries, active-recall flashcards, and topic mastery checks. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
                        );
                        return;
                      }
                      setActiveNav('study-assistant');
                    }}
                    className="liquid-btn-ghost inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl text-xs sm:text-sm font-extrabold"
                  >
                    {!hasProAccess ? (
                      <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    )}
                    <span>Open Study Assistant</span>
                    {!hasProAccess && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase">
                        PRO
                      </span>
                    )}
                  </button>
                </div>
              </section>
            ) : (
              <>
                {/* 2. VISUAL CHARTS: Score Trend Chart & Subject Performance Chart */}
                <section className="grid lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-7 liquid-glass rounded-3xl p-5 sm:p-6 flex flex-col justify-between space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-zinc-200 dark:border-white/10">
                      <div>
                        <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                          Visual Progress Analytics
                        </span>
                        <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white mt-0.5">
                          Examination Score Trend Chart
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Progression of your recent examination accuracy scores (%)
                        </p>
                      </div>

                      <span className="px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold tabular-nums">
                        Best: {growthReport.bestScorePercentage}%
                      </span>
                    </div>

                    <div className="pt-4 pb-2 px-1 sm:px-2">
                      <div className="h-44 flex items-end justify-between gap-2 sm:gap-3 border-b border-zinc-200 dark:border-white/10 pb-3">
                        {growthReport.scoreTrendSeries.map(
                          (point: {
                            id: string;
                            label: string;
                            subject: string;
                            scorePercentage: number;
                            dateLabel: string;
                          }) => {
                            const barColor =
                              point.scorePercentage >= 75
                                ? 'bg-emerald-600 dark:bg-emerald-500'
                                : point.scorePercentage >= 55
                                ? 'bg-emerald-600 dark:bg-emerald-500'
                                : 'bg-amber-500 dark:bg-amber-400';

                            return (
                              <div
                                key={point.id}
                                className="flex-1 flex flex-col items-center justify-end h-full"
                              >
                                <span className="text-[10px] sm:text-[11px] font-extrabold text-zinc-800 dark:text-zinc-200 mb-1.5 tabular-nums">
                                  {point.scorePercentage}%
                                </span>
                                <div className="w-full max-w-[44px] bg-zinc-50 dark:bg-white/[0.05] rounded-t-xl h-32 flex items-end overflow-hidden border border-zinc-200 dark:border-white/10">
                                  <div
                                    className={`w-full rounded-t-xl transition-all duration-500 ${barColor}`}
                                    style={{
                                      height: `${Math.max(
                                        12,
                                        point.scorePercentage
                                      )}%`,
                                    }}
                                    title={`${point.subject}: ${point.scorePercentage}% (${point.dateLabel})`}
                                  />
                                </div>
                              </div>
                            );
                          }
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 sm:gap-3 pt-2.5">
                        {growthReport.scoreTrendSeries.map(
                          (point: {
                            id: string;
                            label: string;
                            subject: string;
                            scorePercentage: number;
                            dateLabel: string;
                          }) => (
                            <div
                              key={`${point.id}-label`}
                              className="flex-1 text-center min-w-0"
                            >
                              <p className="text-[10px] sm:text-[11px] font-extrabold text-zinc-800 dark:text-zinc-200 truncate">
                                {point.subject}
                              </p>
                              <p className="text-[9px] sm:text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 truncate">
                                {point.dateLabel}
                              </p>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right 5 Cols: Subject Performance Chart */}
                  <div className="lg:col-span-5 liquid-glass rounded-3xl p-5 sm:p-6 flex flex-col justify-between space-y-5">
                    <div className="pb-4 border-b border-zinc-200 dark:border-white/10">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Subject Comparison
                      </span>
                      <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white mt-0.5">
                        Subject Performance Chart
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Cumulative accuracy across practised subjects
                      </p>
                    </div>

                    <div className="space-y-4 my-auto">
                      {growthReport.subjectPerformance.map(
                        (subj: SubjectPerformanceAggregate) => {
                          const barColor =
                            subj.averageScorePercentage >= 75
                              ? 'bg-emerald-600 dark:bg-emerald-500'
                              : subj.averageScorePercentage >= 55
                              ? 'bg-emerald-600 dark:bg-emerald-500'
                              : 'bg-amber-500 dark:bg-amber-400';

                          return (
                            <div key={subj.subject} className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs gap-2">
                                <span className="font-extrabold text-zinc-950 dark:text-white truncate">
                                  {subj.subject}
                                </span>
                                <span className="font-bold text-zinc-500 dark:text-zinc-400 shrink-0 tabular-nums">
                                  Avg:{' '}
                                  <strong className="text-zinc-950 dark:text-white">
                                    {subj.averageScorePercentage}%
                                  </strong>{' '}
                                  • Best: {subj.bestScorePercentage}%
                                </span>
                              </div>
                              <div className="w-full h-3 bg-zinc-50 dark:bg-white/[0.06] rounded-full overflow-hidden border border-zinc-200 dark:border-white/10">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                                  style={{
                                    width: `${subj.averageScorePercentage}%`,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>

                    <div className="pt-3 border-t border-zinc-200 dark:border-white/10 flex items-center justify-between text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                      <span>
                        {growthReport.subjectPerformance.length} Active Subjects
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleLaunchSubjectExam(
                            studentProfile.targetSubjects[0] || 'Mathematics',
                            studentProfile.classLevel
                          )
                        }
                        className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 font-extrabold transition-colors"
                      >
                        + Take New Subject Exam
                      </button>
                    </div>
                  </div>
                </section>

                {/* 3. LEARNING INSIGHTS (Strong Areas & Needs Attention) + SMART RECOMMENDATIONS */}
                <section className="grid lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-4 liquid-glass rounded-3xl p-5 sm:p-6 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-200 dark:border-white/10">
                        <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                          <TrendingUp className="w-4 h-4" />
                        </div>
                        <div>
                          <h2 className="text-base font-extrabold text-zinc-950 dark:text-white">
                            Strong Areas
                          </h2>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Proficient &amp; Mastered topics (≥ 65%)
                          </p>
                        </div>
                      </div>

                      {growthReport.strongAreas.length > 0 ? (
                        <ul className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                          {growthReport.strongAreas.map(
                            (item: TopicMasteryRecord) => {
                              const isRetentionDue =
                                item.daysSinceLastPracticed !== null &&
                                item.daysSinceLastPracticed !== undefined &&
                                item.daysSinceLastPracticed >= 14;
                              return (
                                <li
                                  key={item.key}
                                  className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.08] border border-emerald-300 dark:border-emerald-500/25 space-y-2 text-xs"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="font-bold text-zinc-950 dark:text-white leading-snug">
                                      <span className="mr-1.5" aria-hidden="true">
                                        ✅
                                      </span>
                                      <span>{item.topic.split(':')[0]}</span>
                                      <span className="block text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 ml-5">
                                        {item.subject} • {item.masteryTier}
                                        {item.daysSinceLastPracticed !== null &&
                                        item.daysSinceLastPracticed !== undefined
                                          ? ` • ${formatLastPracticedLabel(
                                              item.daysSinceLastPracticed
                                            )}`
                                          : ''}
                                      </span>
                                    </div>
                                    <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold shrink-0 tabular-nums">
                                      {item.accuracyPercentage}%
                                    </span>
                                  </div>

                                  {isRetentionDue && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleLaunchRetentionCheck(
                                          item.subject,
                                          item.topic
                                        )
                                      }
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-400/60 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-[10px] font-extrabold transition-colors"
                                    >
                                      <Zap className="w-3 h-3 shrink-0" />
                                      <span>
                                        Quick 5-Question Retention Check
                                      </span>
                                    </button>
                                  )}
                                </li>
                              );
                            }
                          )}
                        </ul>
                      ) : (
                        <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                          Score 65% or higher on a syllabus topic to see your
                          strong areas here.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Needs Attention */}
                  <div className="lg:col-span-4 liquid-glass rounded-3xl p-5 sm:p-6 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-200 dark:border-white/10">
                        <div className="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 flex items-center justify-center">
                          <AlertTriangle className="w-4 h-4" />
                        </div>
                        <div>
                          <h2 className="text-base font-extrabold text-zinc-950 dark:text-white">
                            Needs Attention
                          </h2>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Topics requiring targeted practice (&lt; 65%)
                          </p>
                        </div>
                      </div>

                      {growthReport.needsAttentionAreas.length > 0 ? (
                        <ul className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                          {growthReport.needsAttentionAreas.map(
                            (item: TopicMasteryRecord) => (
                              <li
                                key={item.key}
                                className="p-3 rounded-xl bg-red-50 dark:bg-red-500/[0.08] border border-red-300 dark:border-red-500/25 space-y-2 text-xs"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="font-bold text-zinc-950 dark:text-white leading-snug">
                                    <span className="mr-1.5" aria-hidden="true">
                                      ❌
                                    </span>
                                    <span>{item.topic.split(':')[0]}</span>
                                    <span className="block text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 ml-5">
                                      {item.subject} • {item.masteryTier}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenTopicInStudyAssistant(
                                        item.subject,
                                        item.topic,
                                        item.accuracyPercentage,
                                        item.correctAnswers,
                                        item.totalQuestions
                                      )
                                    }
                                    className="liquid-btn-primary px-2.5 py-1 rounded-lg text-[10px] font-extrabold shrink-0"
                                  >
                                    Study Weak Topic
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleLaunchRetentionCheck(
                                      item.subject,
                                      item.topic
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/80 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/15 text-zinc-800 dark:text-zinc-200 hover:border-emerald-400 dark:hover:border-emerald-500/45 hover:text-emerald-700 dark:hover:text-emerald-300 text-[10px] font-extrabold transition-colors"
                                >
                                  <Zap className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  <span>Quick 5-Question Retention Check</span>
                                </button>
                              </li>
                            )
                          )}
                        </ul>
                      ) : (
                        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/25 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          All attempted topics are currently at Proficient or
                          Mastered level!
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Smart Recommendations */}
                  <div className="lg:col-span-4 liquid-glass-elevated border-emerald-300 dark:border-emerald-500/25 text-zinc-950 dark:text-white rounded-3xl p-5 sm:p-6 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-200 dark:border-white/10">
                        <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                          <Sparkles className="w-4 h-4" />
                        </div>
                        <div>
                          <h2 className="text-base font-extrabold text-zinc-950 dark:text-white">
                            Smart Recommendations
                          </h2>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Tailored for {studentProfile.academicGoal}
                          </p>
                        </div>
                      </div>

                      {growthReport.smartRecommendations.length > 0 ? (
                        <ul className="space-y-3 text-xs">
                          {growthReport.smartRecommendations.map(
                            (rec: string, idx: number) => (
                              <li
                                key={idx}
                                className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/10 leading-relaxed font-semibold text-zinc-800 dark:text-zinc-200"
                              >
                                &ldquo;{rec}&rdquo;
                              </li>
                            )
                          )}
                        </ul>
                      ) : (
                        <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                          Great job on your exams so far! Keep practising new
                          topics in {studentProfile.targetSubjects.join(', ')}{' '}
                          to build complete syllabus mastery.
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveNav('mistake-bank')}
                        className="liquid-btn-ghost py-2.5 px-3 rounded-xl text-xs font-extrabold"
                      >
                        Clear Mistakes ({outstandingMistakesCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const firstWeak =
                            growthReport.needsAttentionAreas[0];
                          if (firstWeak) {
                            handleOpenTopicInStudyAssistant(
                              firstWeak.subject,
                              firstWeak.topic,
                              firstWeak.accuracyPercentage,
                              firstWeak.correctAnswers,
                              firstWeak.totalQuestions
                            );
                          } else {
                            setActiveNav('study-assistant');
                          }
                        }}
                        className="liquid-btn-primary py-2.5 px-3 rounded-xl text-xs font-extrabold"
                      >
                        Learn Better
                      </button>
                    </div>
                  </div>
                </section>

                {/* 4. TOPIC MASTERY TRACKER */}
                <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Cumulative Syllabus Mastery
                      </span>
                      <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white mt-0.5">
                        Topic Mastery Levels (Beginner → Mastered)
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Upgrades automatically when you score ≥ 80% on a Quick
                        Quiz
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(
                        [
                          'ALL',
                          'Mastered',
                          'Proficient',
                          'Improving',
                          'Beginner',
                        ] as const
                      ).map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => setMasteryTierFilter(tier)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all border ${
                            masteryTierFilter === tier
                              ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/45'
                              : 'bg-zinc-50 dark:bg-white/[0.04] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-white/10 hover:text-zinc-950 dark:hover:text-white hover:border-zinc-300 dark:hover:border-white/25'
                          }`}
                        >
                          {tier === 'ALL' ? 'All Tiers' : tier}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5 max-h-[420px] overflow-y-auto pr-1">
                    {filteredTopicMastery.map((item: TopicMasteryRecord) => {
                      const style = MASTERY_TIER_BADGES[item.masteryTier];
                      const isOverdueMastered =
                        (item.masteryTier === 'Proficient' ||
                          item.masteryTier === 'Mastered') &&
                        item.daysSinceLastPracticed !== null &&
                        item.daysSinceLastPracticed !== undefined &&
                        item.daysSinceLastPracticed >= 14;
                      const isRecoveringWeak =
                        item.recoveryStatus === 'Recovering' ||
                        item.masteryTier === 'Beginner' ||
                        item.masteryTier === 'Improving';
                      const showRetentionPill =
                        isOverdueMastered || isRecoveringWeak;
                      const practicedLabel = formatLastPracticedLabel(
                        item.daysSinceLastPracticed
                      );

                      return (
                        <div
                          key={item.key}
                          className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 flex flex-col justify-between space-y-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-extrabold">
                                {item.subject}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${style.badgeClass}`}
                              >
                                {item.masteryTier}
                              </span>
                            </div>

                            <h3 className="text-xs font-extrabold text-zinc-950 dark:text-white leading-snug line-clamp-2">
                              {item.topic}
                            </h3>
                          </div>

                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                              <span className="text-zinc-500 dark:text-zinc-400">
                                {item.correctAnswers}/{item.totalQuestions}{' '}
                                Correct
                              </span>
                              <span className="text-zinc-950 dark:text-white">
                                {item.accuracyPercentage}%
                                {item.improvementDelta !== null &&
                                  item.improvementDelta !== 0 && (
                                    <span
                                      className={`ml-1 ${
                                        item.improvementDelta > 0
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-red-700 dark:text-red-400'
                                      }`}
                                    >
                                      ({item.improvementDelta > 0 ? '+' : ''}
                                      {item.improvementDelta}%)
                                    </span>
                                  )}
                              </span>
                            </div>

                            <div className="w-full h-2 bg-zinc-100 dark:bg-white/10 rounded-full overflow-hidden border border-zinc-200 dark:border-white/10">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${style.barClass}`}
                                style={{ width: `${item.accuracyPercentage}%` }}
                              />
                            </div>

                            <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                              {practicedLabel && (
                                <span
                                  className={`text-[10px] font-bold tabular-nums ${
                                    isOverdueMastered
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-zinc-500 dark:text-zinc-400'
                                  }`}
                                >
                                  {practicedLabel}
                                </span>
                              )}

                              {showRetentionPill && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleLaunchRetentionCheck(
                                      item.subject,
                                      item.topic
                                    )
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold border transition-colors ${
                                    isOverdueMastered
                                      ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-400/60 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25'
                                      : 'bg-emerald-50 dark:bg-emerald-500/12 border-emerald-400/50 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20'
                                  }`}
                                >
                                  <Zap className="w-3 h-3 shrink-0" />
                                  <span>Quick 5-Question Retention Check</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* 5. RECENT PERFORMANCE (Last 5 Real Examinations) */}
                <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Recent Performance
                      </span>
                      <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white mt-0.5">
                        Last 5 Examinations
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Date, class, subject combination, score, percentage, and
                        time spent
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveNav('my-results')}
                      className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                    >
                      View Full History →
                    </button>
                  </div>

                  <div className="space-y-3">
                    {growthReport.lastFiveExams.map(
                      (exam: CompletedExamRecord) => {
                        const mins = Math.floor(exam.timeSpentSeconds / 60);
                        const secs = exam.timeSpentSeconds % 60;
                        return (
                          <div
                            key={exam.id}
                            className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 hover:border-zinc-300 dark:hover:border-white/20 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-extrabold">
                                  {exam.classLevel} • {exam.primarySubject}
                                </span>
                                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                  {exam.mode === 'timed_mock'
                                    ? 'Timed Mock CBT'
                                    : 'Practice / Quick Quiz'}
                                </span>
                                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-semibold tabular-nums">
                                  • {exam.dateLabel} • {mins}m {secs}s
                                </span>
                              </div>
                              <h3 className="text-sm font-extrabold text-zinc-950 dark:text-white">
                                {exam.subjects.join(', ')} ({exam.correctAnswers}
                                /{exam.totalQuestions} Correct)
                              </h3>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                              <div className="text-right">
                                <span className="text-base font-extrabold text-zinc-950 dark:text-white block tabular-nums">
                                  {exam.scorePercentage}%
                                </span>
                                <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                                  Score
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  handleLaunchSubjectExam(
                                    exam.subjects[0],
                                    exam.classLevel
                                  )
                                }
                                className="liquid-btn-ghost px-3.5 py-2 rounded-xl text-xs font-extrabold"
                              >
                                Retake
                              </button>
                            </div>
                          </div>
                        );
                      }
                    )}
                  </div>
                </section>
              </>
            )}
          </>
        )}

        {/* =========================================================
            VIEW 2: CURRICULUM-DRIVEN SUBJECT & TOPIC BROWSER (JSS1 - SS3)
        ========================================================= */}
        {!isRefreshingData &&
          activeNav === 'subjects' &&
          (() => {
            const classSubjectsMap =
              NAPPS_CURRICULUM_SYLLABUS[curriculumClass] || {};
            const subjectEntries = Object.entries(classSubjectsMap);
            const activeSubjectKey = classSubjectsMap[browsedSubject]
              ? browsedSubject
              : subjectEntries[0]?.[0] || '';
            const activeSubjectData = classSubjectsMap[activeSubjectKey];

            return (
              <div className="space-y-6">
                <div className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Curriculum Navigation • Class → Subject → Topics
                      </span>
                      <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5">
                        Select Academic Class Level (JSS 1 – SS 3)
                      </h2>
                    </div>
                    <span className="liquid-pill px-3.5 py-1.5 rounded-xl text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
                      {curriculumClass} • {subjectEntries.length} Subjects
                    </span>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                    {CLASS_LEVEL_METADATA.map((cls) => {
                      const isSelected = cls.id === curriculumClass;
                      const count = Object.keys(
                        NAPPS_CURRICULUM_SYLLABUS[cls.id] || {}
                      ).length;
                      return (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => {
                            setCurriculumClass(cls.id);
                            const firstSub =
                              Object.keys(
                                NAPPS_CURRICULUM_SYLLABUS[cls.id] || {}
                              )[0] || '';
                            setBrowsedSubject(firstSub);
                          }}
                          className={`p-3 rounded-2xl border text-left transition-all ${
                            isSelected
                              ? 'border-emerald-300 dark:border-emerald-500/60 bg-emerald-50 dark:bg-emerald-500/15 text-zinc-950 dark:text-white shadow-emerald-glow'
                              : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.04] hover:border-zinc-300 dark:hover:border-white/25 text-zinc-800 dark:text-zinc-200'
                          }`}
                        >
                          <span className="text-sm font-extrabold text-zinc-950 dark:text-white block">
                            {cls.label}
                          </span>
                          <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                            {count} Subjects
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5 liquid-glass rounded-3xl p-5 space-y-3">
                    <div className="flex items-center justify-between pb-2.5 border-b border-zinc-200 dark:border-white/10">
                      <h3 className="text-sm font-extrabold text-zinc-950 dark:text-white uppercase tracking-wider">
                        {curriculumClass} Subjects ({subjectEntries.length})
                      </h3>
                      <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                        Click to view topics
                      </span>
                    </div>

                    <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                      {subjectEntries.map(([subjectName, syllabus]) => {
                        const isCurrent = subjectName === activeSubjectKey;
                        return (
                          <button
                            key={`${curriculumClass}-${subjectName}`}
                            type="button"
                            onClick={() => setBrowsedSubject(subjectName)}
                            className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 ${
                              isCurrent
                                ? 'border-emerald-300 dark:border-emerald-500/55 bg-emerald-50 dark:bg-emerald-500/15'
                                : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] hover:border-zinc-300 dark:hover:border-white/25'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-extrabold">
                                  {syllabus.code}
                                </span>
                                <span className="text-xs font-extrabold text-zinc-950 dark:text-white truncate">
                                  {subjectName}
                                </span>
                              </div>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-1">
                                {syllabus.category}
                              </p>
                            </div>

                            <span
                              className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold shrink-0 ${
                                isCurrent
                                  ? 'bg-emerald-500 text-white'
                                  : 'bg-zinc-50 dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-white/10'
                              }`}
                            >
                              {syllabus.topics.length} Topics
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="lg:col-span-7 liquid-glass rounded-3xl p-5 sm:p-6 space-y-5">
                    {activeSubjectData && (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-white/10">
                          <div>
                            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                              {curriculumClass} → {activeSubjectKey} →{' '}
                              {activeSubjectData.topics.length} Topics
                            </span>
                            <h3 className="text-xl font-extrabold text-zinc-950 dark:text-white mt-0.5">
                              {activeSubjectKey} ({activeSubjectData.code})
                            </h3>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                              {activeSubjectData.description}
                            </p>
                          </div>

                          <Link
                            to={`/dashboard/practice?class=${encodeURIComponent(
                              curriculumClass
                            )}&subject=${encodeURIComponent(activeSubjectKey)}`}
                            className="liquid-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold shrink-0"
                          >
                            <span>Practise Full Subject</span>
                            <ArrowRight className="w-4 h-4" />
                          </Link>
                        </div>

                        <div className="grid sm:grid-cols-2 gap-3 max-h-[430px] overflow-y-auto pr-1">
                          {activeSubjectData.topics.map(
                            (topic: string, idx: number) => (
                              <div
                                key={`${activeSubjectKey}-${idx}`}
                                className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 flex flex-col justify-between gap-3"
                              >
                                <div className="flex items-start gap-3">
                                  <span className="w-6 h-6 rounded-lg bg-emerald-50 dark:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                                    {idx + 1}
                                  </span>
                                  <div>
                                    <p className="text-xs font-bold text-zinc-950 dark:text-white leading-snug">
                                      {topic}
                                    </p>
                                    <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                                      Syllabus Topic {idx + 1} of{' '}
                                      {activeSubjectData.topics.length}
                                    </span>
                                  </div>
                                </div>

                                <div className="pt-2 border-t border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenTopicInStudyAssistant(
                                        activeSubjectKey,
                                        topic,
                                        undefined,
                                        undefined,
                                        undefined,
                                        curriculumClass
                                      )
                                    }
                                    className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300"
                                  >
                                    Learn Better
                                  </button>
                                  <Link
                                    to={`/dashboard/practice?class=${encodeURIComponent(
                                      curriculumClass
                                    )}&subject=${encodeURIComponent(
                                      activeSubjectKey
                                    )}&topic=${encodeURIComponent(topic)}`}
                                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-zinc-800 dark:text-zinc-200 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                                  >
                                    <span>Practise Topic</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </Link>
                                </div>
                              </div>
                            )
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

        {/* =========================================================
            VIEW 3: MY RESULTS (CUMULATIVE EXAM HISTORY)
        ========================================================= */}
        {!isRefreshingData && activeNav === 'my-results' && (
          <section className="liquid-glass rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white">
                    {studentProfile.studentName}’s CBT Performance History (
                    {growthReport.totalExamsTaken} Exams)
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Average Score: {growthReport.averageScorePercentage}% • Best
                    Score: {growthReport.bestScorePercentage}% • Total Answered:{' '}
                    {growthReport.totalQuestionsAnswered}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  handleLaunchSubjectExam(
                    studentProfile.targetSubjects[0] || 'Mathematics',
                    studentProfile.classLevel
                  )
                }
                className="liquid-btn-primary px-4 py-2.5 rounded-xl text-xs font-extrabold"
              >
                New CBT Exam
              </button>
            </div>

            {growthReport.lastFiveExams.length > 0 ? (
              <div className="space-y-3">
                {growthReport.lastFiveExams.map((exam: CompletedExamRecord) => {
                  const mins = Math.floor(exam.timeSpentSeconds / 60);
                  const secs = exam.timeSpentSeconds % 60;
                  return (
                    <div
                      key={exam.id}
                      className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 flex items-center justify-between gap-4"
                    >
                      <div>
                        <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                          {exam.classLevel} • {exam.subjects.join(', ')} •{' '}
                          {exam.mode === 'timed_mock'
                            ? 'Timed Mock CBT'
                            : 'Practice / Quick Quiz'}
                        </span>
                        <h3 className="text-sm font-extrabold text-zinc-950 dark:text-white mt-0.5">
                          {exam.correctAnswers} / {exam.totalQuestions} Correct
                          Answers
                        </h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {exam.dateLabel} • Time Spent: {mins}m {secs}s
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-extrabold text-zinc-950 dark:text-white block tabular-nums">
                          {exam.scorePercentage}%
                        </span>
                        <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold tabular-nums">
                          {exam.answeredQuestions}/{exam.totalQuestions}{' '}
                          Answered
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-center space-y-3">
                <p className="text-sm font-extrabold text-zinc-950 dark:text-white">
                  No CBT examinations recorded yet (0 Exams Taken).
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  Start your first examination session to begin recording your
                  scores, accuracy trends, and topic breakdowns here.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    handleLaunchSubjectExam(
                      studentProfile.targetSubjects[0] || 'Mathematics',
                      studentProfile.classLevel
                    )
                  }
                  className="liquid-btn-primary px-5 py-2.5 rounded-xl text-xs font-extrabold"
                >
                  Take Your First CBT Exam
                </button>
              </div>
            )}
          </section>
        )}

        {/* =========================================================
            VIEW 4: BOOKMARKS
        ========================================================= */}
        {!isRefreshingData && activeNav === 'bookmarks' && (
          <section className="liquid-glass rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                <Bookmark className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white">
                  Saved Syllabus Topics &amp; Bookmarks
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Quickly revisit topics you flagged for deeper revision
                </p>
              </div>
            </div>

            {bookmarkedTopics.length > 0 ? (
              <div className="grid sm:grid-cols-2 gap-3">
                {bookmarkedTopics.map((topic: string, idx: number) => (
                  <div
                    key={topic}
                    className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 text-xs font-extrabold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-extrabold text-zinc-950 dark:text-white">
                        {topic}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveBookmark(topic)}
                      className="text-xs font-bold text-red-700 dark:text-red-400 hover:text-red-600 dark:hover:text-red-300"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-center space-y-2">
                <p className="text-sm font-extrabold text-zinc-950 dark:text-white">
                  No bookmarked syllabus topics yet.
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Browse the JSS 1 – SS 3 curriculum or practise CBT questions
                  to bookmark topics for revision.
                </p>
              </div>
            )}
          </section>
        )}

        {/* =========================================================
            VIEW 5: SUBSCRIPTION (STAGE 1 MONETIZATION)
        ========================================================= */}
        {!isRefreshingData && activeNav === 'subscription' && (
          <Suspense
            fallback={
              <DashboardPanelFallback label="Loading Subscription Plans..." />
            }
          >
            <SubscriptionPanel
              tier={activeSubscriptionTier}
              planName={activeSubscriptionPlan}
              expiresAt={activeSubscriptionExpiresAt}
              isAdmin={isAdmin}
              userId={user?.id ?? null}
              studentProfile={studentProfile}
              userEmail={user?.email ?? null}
              isSignedIn={Boolean(user)}
              onBackToDashboard={() => {
                setReviewStudyPayload(null);
                setSearchParams({}, { replace: true });
                setActiveNav('dashboard');
              }}
              onOpenAuthModal={handleOpenAuthModal}
              onRefreshProfile={refreshProfile}
            />
          </Suspense>
        )}

        {/* =========================================================
            VIEW 6: PROFILE SETTINGS
        ========================================================= */}
        {!isRefreshingData && activeNav === 'settings' && (
          <section className="liquid-glass rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                  <Settings className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Personalised Pathway Configuration
                  </span>
                  <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white">
                    Profile Settings
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Update your Name, Class Level, Department, Target Subjects,
                    and Academic Goal
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowOnboardingModal(true)}
                className="liquid-btn-ghost inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Re-open 5-Step Setup Wizard</span>
              </button>
            </div>

            {settingsSavedNotice && (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/35 flex items-center gap-2.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{settingsSavedNotice}</span>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
              {user ? (
                <div className="space-y-0.5">
                  <p className="font-extrabold text-zinc-950 dark:text-white">
                    Cloud Account Connected ({user.email})
                  </p>
                  <p className="text-zinc-500 dark:text-zinc-400">
                    Changes to your class level, department, and core subjects
                    automatically sync to your NaijaPass profile.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-0.5">
                    <p className="font-extrabold text-zinc-950 dark:text-white">
                      Studying in Guest Mode (Saved on this browser only)
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400">
                      Create a free student account to save your profile and
                      access your setup from any device.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenAuthModal('login')}
                    className="liquid-btn-primary px-4 py-2 rounded-xl text-xs font-extrabold shrink-0"
                  >
                    Sign In / Save Progress
                  </button>
                </>
              )}
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label
                  htmlFor="settings-student-name"
                  className="block text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  1. Student Name
                </label>
                <input
                  id="settings-student-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="liquid-input w-full px-4 py-3 rounded-xl text-sm font-bold"
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="settings-academic-goal"
                  className="block text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  2. Academic Goal
                </label>
                <select
                  id="settings-academic-goal"
                  value={editGoal}
                  onChange={(e) =>
                    setEditGoal(e.target.value as AcademicGoalOption)
                  }
                  className="liquid-input w-full px-4 py-3 rounded-xl text-sm font-bold"
                >
                  {GOALS_LIST.map((goal) => (
                    <option key={goal} value={goal}>
                      {goal}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  3. Class Level (JSS 1 – SS 3)
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {CLASS_LEVEL_METADATA.map((cls) => {
                    const isSelected = editClass === cls.id;
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => {
                          setEditClass(cls.id);
                          const isJss =
                            cls.id === 'JSS1' ||
                            cls.id === 'JSS2' ||
                            cls.id === 'JSS3';
                          const nextDept: StudentDepartment = isJss
                            ? 'Junior Secondary'
                            : editDepartment === 'Junior Secondary'
                            ? 'Science'
                            : editDepartment;
                          setEditDepartment(nextDept);
                          setEditSubjects(
                            getDefaultSubjectsForDepartment(cls.id, nextDept)
                          );
                        }}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-all ${
                          isSelected
                            ? 'bg-emerald-50 dark:bg-emerald-500/25 text-zinc-950 dark:text-white border-emerald-300 dark:border-emerald-500/60 shadow-cobalt-glow'
                            : 'bg-zinc-50 dark:bg-white/[0.04] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-white/10 hover:border-zinc-300 dark:hover:border-white/25 hover:text-zinc-950 dark:hover:text-white'
                        }`}
                      >
                        {cls.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  4. Department
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {DEPARTMENTS_LIST.map((dept) => {
                    const isSelected = editDepartment === dept;
                    return (
                      <button
                        key={dept}
                        type="button"
                        onClick={() => {
                          setEditDepartment(dept);
                          setEditSubjects(
                            getDefaultSubjectsForDepartment(editClass, dept)
                          );
                        }}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-all ${
                          isSelected
                            ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/55'
                            : 'bg-zinc-50 dark:bg-white/[0.04] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-white/10 hover:border-zinc-300 dark:hover:border-white/25 hover:text-zinc-950 dark:hover:text-white'
                        }`}
                      >
                        {dept}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-white/10">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  5. Target Subjects for {editClass} ({editSubjects.length}{' '}
                  Selected)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setEditSubjects(
                      getDefaultSubjectsForDepartment(editClass, editDepartment)
                    )
                  }
                  className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300"
                >
                  Reset to Recommended {editDepartment} Subjects
                </button>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
                {editClassSubjects.map((sub) => {
                  const isPicked = editSubjects.includes(sub.name);
                  return (
                    <button
                      key={sub.name}
                      type="button"
                      onClick={() =>
                        setEditSubjects((prev: string[]) => {
                          if (prev.includes(sub.name)) {
                            if (prev.length <= 1) return prev;
                            return prev.filter((s: string) => s !== sub.name);
                          }
                          return [...prev, sub.name];
                        })
                      }
                      className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                        isPicked
                          ? 'border-emerald-300 dark:border-emerald-500/55 bg-emerald-50 dark:bg-emerald-500/15 text-zinc-950 dark:text-white'
                          : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] hover:border-zinc-300 dark:hover:border-white/25 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-extrabold mr-1.5">
                          {sub.code}
                        </span>
                        <span className="text-xs font-extrabold text-zinc-950 dark:text-white truncate">
                          {sub.name}
                        </span>
                      </div>
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          isPicked ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400 dark:text-zinc-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-200 dark:border-white/10 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() =>
                  handleSaveOnboardingProfile({
                    studentName: editName,
                    classLevel: editClass,
                    department: editDepartment,
                    targetSubjects: editSubjects,
                    academicGoal: editGoal,
                    completedOnboarding: true,
                    updatedAtIso: new Date().toISOString(),
                  })
                }
                className="liquid-btn-primary px-6 py-3 rounded-xl text-xs sm:text-sm font-extrabold"
              >
                Save Profile Settings
              </button>
            </div>
          </section>
        )}

        {!isRefreshingData &&
          activeNav === 'settings' &&
          (() => {
            const support = getSupportContacts();
            const whatsappHref = support.buildStudentWhatsAppUrl({
              studentName: studentProfile.studentName,
              classLevel: studentProfile.classLevel,
              section: 'Settings',
            });
            const emailHref = support.buildStudentEmailUrl({
              studentName: studentProfile.studentName,
              classLevel: studentProfile.classLevel,
              section: 'Settings',
            });

            return (
              <section className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
                      Need a Fast Reply? Direct Student Support
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                      Need help with your account, past questions, or UTME mock
                      settings? Reach the NaijaPass team directly on WhatsApp or
                      email.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="liquid-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>Chat on WhatsApp</span>
                    </a>
                    <a
                      href={emailHref}
                      className="liquid-btn-ghost inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold"
                    >
                      <Mail className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Email Support</span>
                    </a>
                  </div>
                </div>
              </section>
            );
          })()}
      </div>

      <UpgradePromptModal
        isOpen={Boolean(upgradeModal)}
        onClose={() => setUpgradeModal(null)}
        featureTitle={upgradeModal?.title || 'Unlock NaijaPass Pro'}
        description={
          upgradeModal?.description ||
          'Upgrade to NaijaPass Pro from ₦1,000/week or invite a friend for +1 Hour Free Pro.'
        }
        onNavigateSubscription={navigateToSubscriptionTab}
        onNavigateInvite={navigateToInviteTab}
      />

      {settingsSavedNotice && (
        <div
          role="status"
          className="animate-toast-in fixed bottom-5 right-4 sm:right-5 z-50 max-w-sm liquid-glass-elevated border-emerald-300 dark:border-emerald-500/35 text-zinc-950 dark:text-white px-4 py-3 rounded-2xl flex items-center gap-2.5 text-xs font-bold"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{settingsSavedNotice}</span>
        </div>
      )}
    </DashboardLayout>
  );
}