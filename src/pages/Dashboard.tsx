import React, { useState, useMemo, useEffect } from 'react';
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
  CreditCard,
  BarChart3,
  TrendingUp,
  AlertTriangle,
  CheckSquare,
  Trash2,
  UserCheck,
  Edit3,
  Mail,
  MessageCircle,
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
} from '../services/progressStorage';
import {
  storageService,
  getDefaultSubjectsForDepartment,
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
} from '../types';
import SkeletonLoader from '../components/SkeletonLoader';
import StudyAssistantPanel from '../components/StudyAssistantPanel';
import MistakeBankPanel from '../components/MistakeBankPanel';
import CompeteLeaderboardPanel from '../components/CompeteLeaderboardPanel';
import ExamCountdownStreakCard from '../components/ExamCountdownStreakCard';
import OnboardingWizard from '../components/OnboardingWizard';
import AuthModal, { AuthModalTab } from '../components/AuthModal';
import {
  normalizeDepartmentToApp,
  useAuth,
} from '../context/AuthContext';

const CARD_COLOR_PALETTE = [
  {
    bg: 'bg-blue-50/70',
    border: 'border-blue-200/80',
    badgeBg: 'bg-brand-navy',
    badgeText: 'text-white',
    progressBar: 'bg-brand-navy',
  },
  {
    bg: 'bg-emerald-50/70',
    border: 'border-emerald-200/80',
    badgeBg: 'bg-brand-green',
    badgeText: 'text-white',
    progressBar: 'bg-brand-green',
  },
  {
    bg: 'bg-amber-50/70',
    border: 'border-amber-200/80',
    badgeBg: 'bg-amber-600',
    badgeText: 'text-white',
    progressBar: 'bg-amber-500',
  },
  {
    bg: 'bg-purple-50/70',
    border: 'border-purple-200/80',
    badgeBg: 'bg-purple-700',
    badgeText: 'text-white',
    progressBar: 'bg-purple-600',
  },
];

const MASTERY_TIER_BADGES: Record<
  TopicMasteryTier,
  { badgeClass: string; barClass: string }
> = {
  Mastered: {
    badgeClass: 'bg-brand-green text-white',
    barClass: 'bg-brand-green',
  },
  Proficient: {
    badgeClass: 'bg-blue-600 text-white',
    barClass: 'bg-blue-600',
  },
  Improving: {
    badgeClass: 'bg-amber-500 text-white',
    barClass: 'bg-amber-500',
  },
  Beginner: {
    badgeClass: 'bg-rose-600 text-white',
    barClass: 'bg-rose-500',
  },
};

const RECOVERY_STATUS_STYLES: Record<
  TopicRecoveryStatus,
  { badgeClass: string; barClass: string; cardBorder: string }
> = {
  Recovering: {
    badgeClass: 'bg-amber-500 text-white',
    barClass: 'bg-amber-500',
    cardBorder: 'border-amber-200 bg-amber-50/40',
  },
  Improved: {
    badgeClass: 'bg-blue-600 text-white',
    barClass: 'bg-blue-600',
    cardBorder: 'border-blue-200 bg-blue-50/40',
  },
  Mastered: {
    badgeClass: 'bg-brand-green text-white',
    barClass: 'bg-brand-green',
    cardBorder: 'border-brand-green/30 bg-brand-green/5',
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
    updateProfile,
  } = useAuth();

  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('login');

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
      : 'dashboard'
  );
  const [isRefreshingData, setIsRefreshingData] = useState<boolean>(false);
  const [historyVersion, setHistoryVersion] = useState<number>(0);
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

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'study-assistant') {
      setActiveNav('study-assistant');
    } else if (tab === 'mistake-bank') {
      setActiveNav('mistake-bank');
    } else if (tab === 'compete') {
      setActiveNav('compete');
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
    return () => {
      unsubscribeMistakes();
      unsubscribeStorage();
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

  const headerStudentProfile = useMemo<StudentProfileDemo>(
    () => ({
      displayName: studentProfile.studentName,
      pathway: `${studentProfile.classLevel} • ${studentProfile.department} Pathway • ${studentProfile.academicGoal}`,
      planLabel: `${studentProfile.classLevel} (${studentProfile.department})`,
      avatarInitials: getInitials(studentProfile.studentName),
      unreadNotifications: 0,
    }),
    [studentProfile]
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
      performanceData:
        tot > 0
          ? {
              accuracyPercentage: acc,
              correctAnswers: corr,
              totalQuestions: tot,
            }
          : undefined,
    };
  }, [searchParams, studentProfile.classLevel]);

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
    customClassLevel?: ClassLevelId
  ) => {
    const params: Record<string, string> = {
      tab: 'study-assistant',
      class: customClassLevel || studentProfile.classLevel,
      subject: subjectName,
      topic: topicName,
    };
    if (
      accuracyPercentage !== undefined &&
      correctAnswers !== undefined &&
      totalQuestions !== undefined
    ) {
      params.accuracy = String(accuracyPercentage);
      params.correct = String(correctAnswers);
      params.total = String(totalQuestions);
    }
    setSearchParams(params);
    setActiveNav('study-assistant');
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
          setSearchParams({ tab: 'compete' }, { replace: true });
        } else if (navId !== 'study-assistant') {
          setSearchParams({}, { replace: true });
        }
        setActiveNav(navId);
      }}
      student={headerStudentProfile}
      subjectComboLabel={dynamicSubjectComboLabel}
      mistakeCount={outstandingMistakesCount}
      onOpenAuthModal={handleOpenAuthModal}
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
        {/* Top Personalised Welcome & Quick Mock Launch Banner */}
        <section className="bg-gradient-to-br from-[#123D83] to-[#0B2757] text-white rounded-3xl p-5 sm:p-7 lg:p-8 shadow-sm border border-white/10 relative overflow-hidden">
          <div
            className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full bg-[#19A66A]/15 blur-2xl"
            aria-hidden="true"
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6">
            <div className="space-y-2.5 max-w-2xl min-w-0">
              <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  {studentProfile.classLevel} · {studentProfile.department}
                </span>
                <span className="text-white/40" aria-hidden="true">
                  |
                </span>
                <span className="text-slate-200 normal-case font-bold tracking-normal">
                  Goal: {studentProfile.academicGoal}
                </span>
              </p>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                Welcome, {studentProfile.studentName}!
              </h1>
              <p className="text-xs sm:text-sm text-slate-200/95 leading-relaxed">
                Target Subjects:{' '}
                <strong className="text-white font-bold">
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
                className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3.5 rounded-2xl text-xs sm:text-sm font-extrabold text-white bg-[#19A66A] hover:bg-[#148857] shadow-sm transition-colors"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>Practise My {studentProfile.classLevel} Subjects</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveNav('settings')}
                className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-3.5 rounded-2xl text-xs sm:text-sm font-extrabold text-white bg-white/10 hover:bg-white/20 border border-white/15 transition-colors"
              >
                <Edit3 className="w-4 h-4 text-[#34D399] shrink-0" />
                <span>Edit Profile</span>
              </button>
            </div>
          </div>
        </section>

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
          <CompeteLeaderboardPanel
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
          />
        )}

        {/* =========================================================
            VIEW 0A: MISTAKE BANK ("CLEAR MY MISTAKES")
        ========================================================= */}
        {!isRefreshingData && activeNav === 'mistake-bank' && (
          <MistakeBankPanel
            onOpenInStudyAssistant={(
              cls: ClassLevelId,
              subj: string,
              top: string
            ) =>
              handleOpenTopicInStudyAssistant(
                subj,
                top,
                undefined,
                undefined,
                undefined,
                cls
              )
            }
            onMistakeCountChange={() => setHistoryVersion((v) => v + 1)}
          />
        )}

        {/* =========================================================
            VIEW 0B: NAIJAPASS STUDY ASSISTANT ("LEARN BETTER")
        ========================================================= */}
        {!isRefreshingData && activeNav === 'study-assistant' && (
          <StudyAssistantPanel
            initialContext={incomingStudyContext}
            onLaunchFullTopicCBT={(
              cls: ClassLevelId,
              subj: string,
              top: string
            ) => handleLaunchSubjectExam(subj, cls, top)}
            onMasteryUpdated={() => setHistoryVersion((v) => v + 1)}
          />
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

            {/* 1. STUDENT PROFILE SUMMARY (Starts at 0 Exams, 0%, 0 Mistakes for Brand-New Users) */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                  {studentProfile.studentName}’s Performance Summary (
                  {studentProfile.classLevel} • {studentProfile.department})
                </span>
                {(hasExamHistory || outstandingMistakesCount > 0) && (
                  <button
                    type="button"
                    onClick={handleResetAllStudentProgress}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-bold text-slate-600 hover:text-rose-600 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Reset My Progress</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brand-navy/10 text-brand-navy flex items-center justify-center shrink-0">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-500 truncate">
                      Total Exams
                    </p>
                    <p className="text-lg font-extrabold text-brand-navy tabular-nums">
                      {growthReport.totalExamsTaken}
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brand-green/15 text-brand-green flex items-center justify-center shrink-0">
                    <Target className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-500 truncate">
                      Average Score
                    </p>
                    <p className="text-lg font-extrabold text-brand-navy tabular-nums">
                      {growthReport.averageScorePercentage}%
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                    <Award className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-500 truncate">
                      Best Score
                    </p>
                    <p className="text-lg font-extrabold text-brand-navy tabular-nums">
                      {growthReport.bestScorePercentage}%
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <Flame className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-500 truncate">
                      Current Streak
                    </p>
                    <p className="text-lg font-extrabold text-brand-navy tabular-nums">
                      {growthReport.currentStreakDays}{' '}
                      {growthReport.currentStreakDays === 1 ? 'Day' : 'Days'}
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <CheckSquare className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-500 truncate">
                      Questions Answered
                    </p>
                    <p className="text-lg font-extrabold text-brand-navy tabular-nums">
                      {growthReport.totalQuestionsAnswered.toLocaleString()}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveNav('mistake-bank')}
                  className={`p-4 rounded-2xl border shadow-2xs flex items-center gap-3 text-left transition-colors ${
                    outstandingMistakesCount > 0
                      ? 'bg-rose-50/80 hover:bg-rose-100/80 border-rose-200'
                      : 'bg-white hover:bg-slate-50 border-slate-200/80'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      outstandingMistakesCount > 0
                        ? 'bg-rose-600 text-white'
                        : 'bg-brand-green/15 text-brand-green'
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
                          ? 'text-rose-800'
                          : 'text-slate-500'
                      }`}
                    >
                      Outstanding Mistakes
                    </p>
                    <p className="text-xs sm:text-sm font-extrabold text-brand-navy truncate">
                      {outstandingMistakesCount}{' '}
                      {outstandingMistakesCount === 1
                        ? 'Question'
                        : 'Questions'}
                    </p>
                  </div>
                </button>
              </div>
            </section>

            {/* LEARN BETTER: TOPIC RECOVERY PROGRESS SECTION (Only shown when real recovery records exist) */}
            {growthReport.topicRecoveryList.length > 0 && (
              <section className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                      Learn Better
                    </span>
                    <h2 className="text-lg font-extrabold text-brand-navy mt-0.5">
                      Topic Recovery Progress
                    </h2>
                    <p className="text-xs text-slate-500">
                      Track your topics from <strong>Recovering</strong> →{' '}
                      <strong>Improved</strong> → <strong>Mastered</strong> with
                      Quick Quizzes
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveNav('study-assistant')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-green text-white text-xs font-extrabold transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-brand-green" />
                    <span>Learn Better</span>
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
                              <span className="px-2 py-0.5 rounded bg-brand-navy text-white text-[10px] font-extrabold">
                                {rec.subject}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${style.badgeClass}`}
                              >
                                {rec.status}
                              </span>
                            </div>

                            <h3 className="text-sm font-extrabold text-brand-navy leading-snug">
                              {rec.shortTopic}
                            </h3>
                            <p className="text-[11px] font-semibold text-slate-600 line-clamp-1">
                              {rec.topic}
                            </p>
                          </div>

                          <div className="space-y-2 pt-1">
                            <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                              <span className="text-slate-500">
                                Initial: {rec.initialWeakAccuracy}%
                              </span>
                              <span className="text-brand-navy">
                                Current: {rec.currentAccuracy}%
                              </span>
                            </div>

                            <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-slate-200/70">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${style.barClass}`}
                                style={{ width: `${rec.currentAccuracy}%` }}
                              />
                            </div>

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
                              className="w-full py-2 px-3 rounded-xl bg-white hover:bg-brand-navy hover:text-white text-brand-navy border border-slate-200 text-[11px] font-extrabold transition-colors flex items-center justify-center gap-1"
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
                  <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                    Personalised Subject Launchpad • {studentProfile.classLevel}{' '}
                    ({studentProfile.department})
                  </span>
                  <h2 className="text-xl font-extrabold text-brand-navy">
                    {studentProfile.studentName}’s Target Subjects (
                    {dynamicSubjectCards.length})
                  </h2>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveNav('settings')}
                    className="text-xs font-extrabold text-brand-green hover:underline"
                  >
                    + Change Target Subjects
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveNav('subjects')}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-brand-navy hover:text-brand-green transition-colors"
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
                        className={`rounded-3xl border ${theme.border} ${theme.bg} p-5 flex flex-col justify-between space-y-5 shadow-2xs transition-all hover:shadow-md`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2.5 py-1 rounded-xl text-xs font-extrabold ${theme.badgeBg} ${theme.badgeText}`}
                            >
                              {studentProfile.classLevel} • {card.code}
                            </span>
                            <span className="text-[11px] font-bold text-slate-600 bg-white/80 px-2.5 py-1 rounded-full border border-slate-200/60 truncate">
                              {card.tag}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-lg font-extrabold text-brand-navy">
                              {card.name}
                            </h3>
                            <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">
                              Focus Topic: {card.lastTopicPractised}
                            </p>
                          </div>

                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span className="text-slate-600">
                                Syllabus Mastery
                              </span>
                              <span className="text-brand-navy tabular-nums">
                                {card.completionPercentage}% ({card.totalTopics}{' '}
                                Topics)
                              </span>
                            </div>
                            <div className="w-full h-2 bg-white/90 rounded-full overflow-hidden border border-slate-200/60">
                              <div
                                className={`h-full rounded-full ${theme.progressBar}`}
                                style={{
                                  width: `${card.completionPercentage}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-200/60 space-y-3">
                          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                            <span className="inline-flex items-center gap-1">
                              <BookOpen className="w-3.5 h-3.5 text-brand-navy" />
                              {card.questionsCount}+ Questions
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-brand-green" />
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
                            className="w-full py-2.5 px-4 rounded-xl bg-brand-navy hover:bg-brand-green text-white text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5"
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
              <section className="bg-white rounded-3xl border-2 border-dashed border-slate-300 p-8 sm:p-10 text-center space-y-5 max-w-3xl mx-auto">
                <div className="w-14 h-14 rounded-2xl bg-brand-green/15 text-brand-green flex items-center justify-center mx-auto">
                  <Sparkles className="w-7 h-7" />
                </div>
                <div className="space-y-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                    New Student Workspace • 0 Exams Taken
                  </span>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-brand-navy">
                    Ready for Your First {studentProfile.classLevel} Examination,{' '}
                    {studentProfile.studentName}?
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
                    You currently have <strong>0 completed exams</strong>,{' '}
                    <strong>0 mistakes</strong>, and{' '}
                    <strong>0 analytics records</strong>. Complete your first
                    CBT practice session in{' '}
                    <strong>{studentProfile.targetSubjects.join(', ')}</strong>{' '}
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
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-brand-green hover:bg-brand-greenDark text-white text-xs sm:text-sm font-extrabold shadow-xs transition-all"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Take Your First CBT Exam</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveNav('study-assistant')}
                    className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-brand-bg hover:bg-slate-200/80 text-brand-navy text-xs sm:text-sm font-extrabold border border-slate-200 transition-all"
                  >
                    <Sparkles className="w-4 h-4 text-brand-green" />
                    <span>Open Study Assistant</span>
                  </button>
                </div>
              </section>
            ) : (
              <>
                {/* 2. VISUAL CHARTS: Score Trend Chart & Subject Performance Chart */}
                <section className="grid lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs flex flex-col justify-between space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
                      <div>
                        <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                          Visual Progress Analytics
                        </span>
                        <h2 className="text-lg font-extrabold text-brand-navy mt-0.5">
                          Examination Score Trend Chart
                        </h2>
                        <p className="text-xs text-slate-500">
                          Progression of your recent examination accuracy scores
                          (%)
                        </p>
                      </div>

                      <span className="px-3 py-1 rounded-xl bg-brand-green/10 text-brand-green text-xs font-extrabold">
                        Best: {growthReport.bestScorePercentage}%
                      </span>
                    </div>

                    <div className="pt-4 pb-2 px-1 sm:px-2">
                      <div className="h-44 flex items-end justify-between gap-2 sm:gap-3 border-b border-slate-200 pb-3">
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
                                ? 'bg-brand-green'
                                : point.scorePercentage >= 55
                                ? 'bg-brand-navy'
                                : 'bg-amber-500';

                            return (
                              <div
                                key={point.id}
                                className="flex-1 flex flex-col items-center justify-end h-full"
                              >
                                <span className="text-[10px] sm:text-[11px] font-extrabold text-brand-navy mb-1.5 tabular-nums">
                                  {point.scorePercentage}%
                                </span>
                                <div className="w-full max-w-[44px] bg-brand-bg rounded-t-xl h-32 flex items-end overflow-hidden border border-slate-200/60">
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
                              <p className="text-[10px] sm:text-[11px] font-extrabold text-brand-navy truncate">
                                {point.subject}
                              </p>
                              <p className="text-[9px] sm:text-[10px] font-semibold text-slate-400 truncate">
                                {point.dateLabel}
                              </p>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right 5 Cols: Subject Performance Chart */}
                  <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs flex flex-col justify-between space-y-5">
                    <div className="pb-4 border-b border-slate-100">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                        Subject Comparison
                      </span>
                      <h2 className="text-lg font-extrabold text-brand-navy mt-0.5">
                        Subject Performance Chart
                      </h2>
                      <p className="text-xs text-slate-500">
                        Cumulative accuracy across practised subjects
                      </p>
                    </div>

                    <div className="space-y-4 my-auto">
                      {growthReport.subjectPerformance.map(
                        (subj: SubjectPerformanceAggregate) => {
                          const barColor =
                            subj.averageScorePercentage >= 75
                              ? 'bg-brand-green'
                              : subj.averageScorePercentage >= 55
                              ? 'bg-brand-navy'
                              : 'bg-amber-500';

                          return (
                            <div key={subj.subject} className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs gap-2">
                                <span className="font-extrabold text-brand-navy truncate">
                                  {subj.subject}
                                </span>
                                <span className="font-bold text-slate-600 shrink-0 tabular-nums">
                                  Avg:{' '}
                                  <strong className="text-brand-navy">
                                    {subj.averageScorePercentage}%
                                  </strong>{' '}
                                  • Best: {subj.bestScorePercentage}%
                                </span>
                              </div>
                              <div className="w-full h-3 bg-brand-bg rounded-full overflow-hidden border border-slate-200/70">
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

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-slate-500">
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
                        className="text-brand-green hover:underline font-extrabold"
                      >
                        + Take New Subject Exam
                      </button>
                    </div>
                  </div>
                </section>

                {/* 3. LEARNING INSIGHTS (Strong Areas & Needs Attention) + SMART RECOMMENDATIONS */}
                <section className="grid lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                        <div className="w-8 h-8 rounded-xl bg-brand-green/15 text-brand-green flex items-center justify-center">
                          <TrendingUp className="w-4 h-4" />
                        </div>
                        <div>
                          <h2 className="text-base font-extrabold text-brand-navy">
                            Strong Areas
                          </h2>
                          <p className="text-[11px] text-slate-500">
                            Proficient & Mastered topics (≥ 65%)
                          </p>
                        </div>
                      </div>

                      {growthReport.strongAreas.length > 0 ? (
                        <ul className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                          {growthReport.strongAreas.map(
                            (item: TopicMasteryRecord) => (
                              <li
                                key={item.key}
                                className="p-3 rounded-xl bg-brand-green/5 border border-brand-green/25 flex items-start justify-between gap-2 text-xs"
                              >
                                <div className="font-bold text-brand-navy leading-snug">
                                  <span className="mr-1.5" aria-hidden="true">
                                    ✅
                                  </span>
                                  <span>{item.topic.split(':')[0]}</span>
                                  <span className="block text-[10px] font-semibold text-slate-500 ml-5">
                                    {item.subject} • {item.masteryTier}
                                  </span>
                                </div>
                                <span className="px-2 py-0.5 rounded bg-brand-green text-white text-[11px] font-extrabold shrink-0 tabular-nums">
                                  {item.accuracyPercentage}%
                                </span>
                              </li>
                            )
                          )}
                        </ul>
                      ) : (
                        <div className="p-4 rounded-2xl bg-brand-bg/50 text-xs font-semibold text-slate-500">
                          Score 65% or higher on a syllabus topic to see your
                          strong areas here.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Needs Attention */}
                  <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                        <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
                          <AlertTriangle className="w-4 h-4" />
                        </div>
                        <div>
                          <h2 className="text-base font-extrabold text-brand-navy">
                            Needs Attention
                          </h2>
                          <p className="text-[11px] text-slate-500">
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
                                className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/80 flex items-start justify-between gap-2 text-xs"
                              >
                                <div className="font-bold text-slate-800 leading-snug">
                                  <span className="mr-1.5" aria-hidden="true">
                                    ❌
                                  </span>
                                  <span>{item.topic.split(':')[0]}</span>
                                  <span className="block text-[10px] font-semibold text-slate-500 ml-5">
                                    {item.subject} • {item.masteryTier}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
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
                                    className="px-2.5 py-1 rounded bg-brand-navy hover:bg-brand-green text-white text-[10px] font-extrabold transition-colors"
                                  >
                                    Study Weak Topic
                                  </button>
                                </div>
                              </li>
                            )
                          )}
                        </ul>
                      ) : (
                        <div className="p-4 rounded-2xl bg-brand-green/10 text-xs font-bold text-brand-navy">
                          All attempted topics are currently at Proficient or
                          Mastered level!
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Smart Recommendations */}
                  <div className="lg:col-span-4 bg-brand-navy text-white rounded-3xl p-5 sm:p-6 shadow-2xs flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2.5 pb-3 border-b border-white/15">
                        <div className="w-8 h-8 rounded-xl bg-brand-green text-white flex items-center justify-center">
                          <Sparkles className="w-4 h-4" />
                        </div>
                        <div>
                          <h2 className="text-base font-extrabold text-white">
                            Smart Recommendations
                          </h2>
                          <p className="text-[11px] text-slate-300">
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
                                className="p-3.5 rounded-2xl bg-white/10 border border-white/10 leading-relaxed font-semibold text-slate-100"
                              >
                                "{rec}"
                              </li>
                            )
                          )}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-300 leading-relaxed">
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
                        className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold transition-colors"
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
                        className="py-2.5 px-3 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-xs font-extrabold transition-colors"
                      >
                        Learn Better
                      </button>
                    </div>
                  </div>
                </section>

                {/* 4. TOPIC MASTERY TRACKER */}
                <section className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                        Cumulative Syllabus Mastery
                      </span>
                      <h2 className="text-lg font-extrabold text-brand-navy mt-0.5">
                        Topic Mastery Levels (Beginner → Mastered)
                      </h2>
                      <p className="text-xs text-slate-500">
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
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors ${
                            masteryTierFilter === tier
                              ? 'bg-brand-navy text-white'
                              : 'bg-brand-bg text-slate-600 hover:text-brand-navy'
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
                      return (
                        <div
                          key={item.key}
                          className="p-4 rounded-2xl bg-brand-bg/50 border border-slate-200/80 flex flex-col justify-between space-y-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2 py-0.5 rounded bg-brand-navy text-white text-[10px] font-extrabold">
                                {item.subject}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${style.badgeClass}`}
                              >
                                {item.masteryTier}
                              </span>
                            </div>

                            <h3 className="text-xs font-extrabold text-brand-navy leading-snug line-clamp-2">
                              {item.topic}
                            </h3>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                              <span className="text-slate-500">
                                {item.correctAnswers}/{item.totalQuestions}{' '}
                                Correct
                              </span>
                              <span className="text-brand-navy">
                                {item.accuracyPercentage}%
                                {item.improvementDelta !== null &&
                                  item.improvementDelta !== 0 && (
                                    <span
                                      className={`ml-1 ${
                                        item.improvementDelta > 0
                                          ? 'text-brand-green'
                                          : 'text-rose-600'
                                      }`}
                                    >
                                      ({item.improvementDelta > 0 ? '+' : ''}
                                      {item.improvementDelta}%)
                                    </span>
                                  )}
                              </span>
                            </div>

                            <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-slate-200/70">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${style.barClass}`}
                                style={{ width: `${item.accuracyPercentage}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* 5. RECENT PERFORMANCE (Last 5 Real Examinations) */}
                <section className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                        Recent Performance
                      </span>
                      <h2 className="text-lg font-extrabold text-brand-navy mt-0.5">
                        Last 5 Examinations
                      </h2>
                      <p className="text-xs text-slate-500">
                        Date, class, subject combination, score, percentage, and
                        time spent
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveNav('my-results')}
                      className="text-xs font-extrabold text-brand-navy hover:text-brand-green"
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
                            className="p-4 rounded-2xl bg-brand-bg/60 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-2.5 py-0.5 rounded-md bg-brand-navy text-white text-[10px] font-extrabold">
                                  {exam.classLevel} • {exam.primarySubject}
                                </span>
                                <span className="text-[11px] font-bold text-brand-green">
                                  {exam.mode === 'timed_mock'
                                    ? 'Timed Mock CBT'
                                    : 'Practice / Quick Quiz'}
                                </span>
                                <span className="text-[11px] text-slate-500 font-semibold">
                                  • {exam.dateLabel} • {mins}m {secs}s
                                </span>
                              </div>
                              <h3 className="text-sm font-extrabold text-brand-navy">
                                {exam.subjects.join(', ')} ({exam.correctAnswers}
                                /{exam.totalQuestions} Correct)
                              </h3>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                              <div className="text-right">
                                <span className="text-base font-extrabold text-brand-navy block tabular-nums">
                                  {exam.scorePercentage}%
                                </span>
                                <span className="text-[10px] font-semibold text-slate-500">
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
                                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-brand-navy text-xs font-extrabold text-brand-navy transition-colors"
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
                <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                        Curriculum Navigation • Class → Subject → Topics
                      </span>
                      <h2 className="text-xl font-extrabold text-brand-navy mt-0.5">
                        Select Academic Class Level (JSS 1 – SS 3)
                      </h2>
                    </div>
                    <span className="px-3.5 py-1.5 rounded-xl bg-brand-navy text-white text-xs font-extrabold">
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
                          className={`p-3 rounded-2xl border-2 text-left transition-all ${
                            isSelected
                              ? 'border-brand-green bg-brand-green/10 text-brand-navy'
                              : 'border-slate-200 bg-brand-bg/40 hover:border-brand-navy/40'
                          }`}
                        >
                          <span className="text-sm font-extrabold text-brand-navy block">
                            {cls.label}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500">
                            {count} Subjects
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <h3 className="text-sm font-extrabold text-brand-navy uppercase tracking-wider">
                        {curriculumClass} Subjects ({subjectEntries.length})
                      </h3>
                      <span className="text-[11px] font-bold text-slate-400">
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
                                ? 'border-brand-green bg-brand-green/10 text-brand-navy shadow-2xs'
                                : 'border-slate-200/80 bg-brand-bg/30 hover:border-brand-navy/30'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-brand-navy text-white text-[10px] font-extrabold">
                                  {syllabus.code}
                                </span>
                                <span className="text-xs font-extrabold text-brand-navy truncate">
                                  {subjectName}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 truncate mt-1">
                                {syllabus.category}
                              </p>
                            </div>

                            <span
                              className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold shrink-0 ${
                                isCurrent
                                  ? 'bg-brand-green text-white'
                                  : 'bg-white text-brand-navy border border-slate-200'
                              }`}
                            >
                              {syllabus.topics.length} Topics
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-5">
                    {activeSubjectData && (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
                          <div>
                            <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                              {curriculumClass} → {activeSubjectKey} →{' '}
                              {activeSubjectData.topics.length} Topics
                            </span>
                            <h3 className="text-xl font-extrabold text-brand-navy mt-0.5">
                              {activeSubjectKey} ({activeSubjectData.code})
                            </h3>
                            <p className="text-xs text-slate-500 mt-1">
                              {activeSubjectData.description}
                            </p>
                          </div>

                          <Link
                            to={`/dashboard/practice?class=${encodeURIComponent(
                              curriculumClass
                            )}&subject=${encodeURIComponent(activeSubjectKey)}`}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold text-white bg-brand-green hover:bg-brand-greenDark transition-colors shrink-0"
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
                                className="p-3.5 rounded-2xl bg-brand-bg/60 border border-slate-200/80 flex flex-col justify-between gap-3"
                              >
                                <div className="flex items-start gap-3">
                                  <span className="w-6 h-6 rounded-lg bg-brand-navy text-white font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                                    {idx + 1}
                                  </span>
                                  <div>
                                    <p className="text-xs font-bold text-brand-navy leading-snug">
                                      {topic}
                                    </p>
                                    <span className="text-[10px] font-semibold text-slate-500">
                                      Syllabus Topic {idx + 1} of{' '}
                                      {activeSubjectData.topics.length}
                                    </span>
                                  </div>
                                </div>

                                <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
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
                                    className="text-[10px] font-extrabold text-brand-green hover:underline"
                                  >
                                    Learn Better
                                  </button>
                                  <Link
                                    to={`/dashboard/practice?class=${encodeURIComponent(
                                      curriculumClass
                                    )}&subject=${encodeURIComponent(
                                      activeSubjectKey
                                    )}&topic=${encodeURIComponent(topic)}`}
                                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-brand-navy hover:text-brand-green transition-colors"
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
          <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-navy/10 text-brand-navy flex items-center justify-center">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-brand-navy">
                    {studentProfile.studentName}’s CBT Performance History (
                    {growthReport.totalExamsTaken} Exams)
                  </h2>
                  <p className="text-xs text-slate-500">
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
                className="px-4 py-2.5 rounded-xl bg-brand-green text-white text-xs font-extrabold hover:bg-brand-greenDark transition-colors"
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
                      className="p-4 rounded-2xl bg-brand-bg/60 border border-slate-200/80 flex items-center justify-between gap-4"
                    >
                      <div>
                        <span className="text-xs font-extrabold text-brand-green">
                          {exam.classLevel} • {exam.subjects.join(', ')} •{' '}
                          {exam.mode === 'timed_mock'
                            ? 'Timed Mock CBT'
                            : 'Practice / Quick Quiz'}
                        </span>
                        <h3 className="text-sm font-extrabold text-brand-navy">
                          {exam.correctAnswers} / {exam.totalQuestions} Correct
                          Answers
                        </h3>
                        <p className="text-xs text-slate-500">
                          {exam.dateLabel} • Time Spent: {mins}m {secs}s
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-extrabold text-brand-navy block tabular-nums">
                          {exam.scorePercentage}%
                        </span>
                        <span className="text-xs text-brand-green font-bold">
                          {exam.answeredQuestions}/{exam.totalQuestions}{' '}
                          Answered
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-brand-bg/50 text-center space-y-3">
                <p className="text-sm font-extrabold text-brand-navy">
                  No CBT examinations recorded yet (0 Exams Taken).
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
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
                  className="px-5 py-2.5 rounded-xl bg-brand-green text-white text-xs font-extrabold hover:bg-brand-greenDark transition-colors"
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
          <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs space-y-5">
            <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Bookmark className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-brand-navy">
                  Saved Syllabus Topics & Bookmarks
                </h2>
                <p className="text-xs text-slate-500">
                  Quickly revisit topics you flagged for deeper revision
                </p>
              </div>
            </div>

            {bookmarkedTopics.length > 0 ? (
              <div className="grid sm:grid-cols-2 gap-3">
                {bookmarkedTopics.map((topic: string, idx: number) => (
                  <div
                    key={topic}
                    className="p-4 rounded-2xl bg-brand-bg/60 border border-slate-200/80 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-lg bg-brand-navy text-white text-xs font-extrabold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-extrabold text-brand-navy">
                        {topic}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveBookmark(topic)}
                      className="text-xs font-bold text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-brand-bg/50 text-center space-y-2">
                <p className="text-sm font-extrabold text-brand-navy">
                  No bookmarked syllabus topics yet.
                </p>
                <p className="text-xs text-slate-500">
                  Browse the JSS 1 – SS 3 curriculum or practise CBT questions
                  to bookmark topics for revision.
                </p>
              </div>
            )}
          </section>
        )}

        {/* =========================================================
            VIEW 5: SUBSCRIPTION
        ========================================================= */}
        {!isRefreshingData && activeNav === 'subscription' && (
          <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-brand-navy/10 text-brand-navy flex items-center justify-center">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-brand-navy">
                  Subscription Plan
                </h2>
                <p className="text-xs text-slate-500">
                  Active Plan: {headerStudentProfile.planLabel} • All JSS 1 – SS
                  3 subjects unlocked.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* =========================================================
            VIEW 6: PROFILE SETTINGS
        ========================================================= */}
        {!isRefreshingData && activeNav === 'settings' && (
          <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-brand-navy/10 text-brand-navy flex items-center justify-center">
                  <Settings className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                    Personalised Pathway Configuration
                  </span>
                  <h2 className="text-xl font-extrabold text-brand-navy">
                    Profile Settings
                  </h2>
                  <p className="text-xs text-slate-500">
                    Update your Name, Class Level, Department, Target Subjects,
                    and Academic Goal
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowOnboardingModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-bg border border-slate-200 text-xs font-extrabold text-brand-navy hover:bg-slate-200/70 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-brand-green" />
                <span>Re-open 5-Step Setup Wizard</span>
              </button>
            </div>

            {settingsSavedNotice && (
              <div className="p-4 rounded-2xl bg-brand-green/10 border border-brand-green/30 flex items-center gap-2.5 text-xs font-extrabold text-brand-navy">
                <UserCheck className="w-4 h-4 text-brand-green shrink-0" />
                <span>{settingsSavedNotice}</span>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-brand-bg/70 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
              {user ? (
                <div className="space-y-0.5">
                  <p className="font-extrabold text-brand-navy">
                    Cloud Account Connected ({user.email})
                  </p>
                  <p className="text-slate-600">
                    Changes to your class level, department, and core subjects
                    automatically sync to your NaijaPass profile.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-0.5">
                    <p className="font-extrabold text-brand-navy">
                      Studying in Guest Mode (Saved on this browser only)
                    </p>
                    <p className="text-slate-600">
                      Create a free student account to save your profile and
                      access your setup from any device.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenAuthModal('login')}
                    className="px-4 py-2 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-xs font-extrabold transition-colors shrink-0"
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
                  className="block text-xs font-extrabold uppercase tracking-wider text-slate-500"
                >
                  1. Student Name
                </label>
                <input
                  id="settings-student-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-brand-bg border border-slate-200 text-sm font-bold text-brand-navy focus:bg-white"
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="settings-academic-goal"
                  className="block text-xs font-extrabold uppercase tracking-wider text-slate-500"
                >
                  2. Academic Goal
                </label>
                <select
                  id="settings-academic-goal"
                  value={editGoal}
                  onChange={(e) =>
                    setEditGoal(e.target.value as AcademicGoalOption)
                  }
                  className="w-full px-4 py-3 rounded-xl bg-brand-bg border border-slate-200 text-sm font-bold text-brand-navy"
                >
                  {GOALS_LIST.map((goal) => (
                    <option key={goal} value={goal}>
                      {goal}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500">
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
                            ? 'bg-brand-navy text-white border-brand-navy'
                            : 'bg-brand-bg text-brand-navy border-slate-200 hover:border-brand-navy'
                        }`}
                      >
                        {cls.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500">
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
                            ? 'bg-brand-green text-white border-brand-green'
                            : 'bg-brand-bg text-brand-navy border-slate-200 hover:border-brand-navy'
                        }`}
                      >
                        {dept}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500">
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
                  className="text-xs font-extrabold text-brand-green hover:underline"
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
                          ? 'border-brand-green bg-brand-green/10 text-brand-navy'
                          : 'border-slate-200 bg-brand-bg/40 hover:border-brand-navy'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="px-2 py-0.5 rounded bg-brand-navy text-white text-[10px] font-extrabold mr-1.5">
                          {sub.code}
                        </span>
                        <span className="text-xs font-extrabold text-brand-navy truncate">
                          {sub.name}
                        </span>
                      </div>
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          isPicked ? 'text-brand-green' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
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
                className="px-6 py-3 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-xs sm:text-sm font-extrabold shadow-xs transition-colors"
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
              <section className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="text-base sm:text-lg font-extrabold text-[#123D83]">
                      Need a Fast Reply? Direct Student Support
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600">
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
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#19A66A] hover:bg-[#148857] text-white text-xs sm:text-sm font-extrabold transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>Chat on WhatsApp</span>
                    </a>
                    <a
                      href={emailHref}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#123D83]/5 border border-[#123D83]/25 text-[#123D83] text-xs sm:text-sm font-extrabold transition-colors"
                    >
                      <Mail className="w-4 h-4 text-[#123D83] shrink-0" />
                      <span>Email Support</span>
                    </a>
                  </div>
                </div>
              </section>
            );
          })()}
      </div>

      {settingsSavedNotice && (
        <div
          role="status"
          className="animate-toast-in fixed bottom-5 right-4 sm:right-5 z-50 max-w-sm bg-[#123D83] text-white px-4 py-3 rounded-2xl shadow-xl border border-white/15 flex items-center gap-2.5 text-xs font-bold"
        >
          <CheckCircle2 className="w-4 h-4 text-[#19A66A] shrink-0" />
          <span>{settingsSavedNotice}</span>
        </div>
      )}
    </DashboardLayout>
  );
}