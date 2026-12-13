import React, { useState, useMemo, useRef } from 'react';
import {
  GraduationCap,
  User,
  Layers,
  BookOpen,
  Target,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  LogIn,
} from 'lucide-react';
import {
  AcademicGoalOption,
  ClassLevelId,
  StudentDepartment,
  StudentOnboardingProfile,
} from '../types';
import {
  CLASS_LEVEL_METADATA,
  NAPPS_CURRICULUM_SYLLABUS,
} from '../data/curriculumData';
import { getDefaultSubjectsForDepartment } from '../services/storageService';

type WizardStepId = 'name' | 'class' | 'department' | 'subjects' | 'goal';

const WIZARD_STEPS: readonly WizardStepId[] = [
  'name',
  'class',
  'department',
  'subjects',
  'goal',
];

interface OnboardingWizardProps {
  initialProfile?: StudentOnboardingProfile;
  onComplete: (profile: StudentOnboardingProfile) => void;
  onCancel?: () => void;
  onOpenLogin?: () => void;
}

const DEPARTMENT_OPTIONS: {
  id: StudentDepartment;
  title: string;
  description: string;
  recommendedFor: string;
}[] = [
  {
    id: 'Junior Secondary',
    title: 'Junior Secondary',
    description:
      'Universal Basic Education (UBE) core curriculum covering English Studies, Mathematics, Basic Science & Technology, and National Values.',
    recommendedFor: 'JSS 1 – JSS 3',
  },
  {
    id: 'Science',
    title: 'Science',
    description:
      'STEM & Medical pathway covering Mathematics, Physics, Chemistry, Biology, Further Mathematics, and Agricultural Science.',
    recommendedFor: 'SS 1 – SS 3',
  },
  {
    id: 'Arts',
    title: 'Arts',
    description:
      'Humanities, Law & Languages pathway covering Literature-in-English, Government, History, CRS/IRS, and Nigerian Languages.',
    recommendedFor: 'SS 1 – SS 3',
  },
  {
    id: 'Commercial',
    title: 'Commercial',
    description:
      'Business, Finance & Management pathway covering Economics, Commerce, Financial Accounting, Marketing, and Bookkeeping.',
    recommendedFor: 'SS 1 – SS 3',
  },
];

const ACADEMIC_GOAL_OPTIONS: {
  id: AcademicGoalOption;
  badge: string;
  description: string;
}[] = [
  {
    id: 'Improve School Performance',
    badge: 'Continuous Assessment & Term Exams',
    description:
      'Build topic-by-topic mastery aligned with your current class scheme of work.',
  },
  {
    id: 'Prepare for Promotion Exams',
    badge: 'Terminal & JSCE / BECE Promotion',
    description:
      'Master key syllabus units to excel in end-of-session promotion examinations.',
  },
  {
    id: 'Prepare for WAEC',
    badge: 'WASSCE Senior Certificate',
    description:
      'Practise rigorous objective questions structured around West African Senior School Certificate standards.',
  },
  {
    id: 'Prepare for NECO',
    badge: 'NECO SSCE / BECE',
    description:
      'Strengthen speed and conceptual accuracy across Nigerian National Examinations Council syllabus topics.',
  },
  {
    id: 'Prepare for JAMB',
    badge: '4-Subject UTME CBT Simulator',
    description:
      'Simulate authentic 4-subject computer-based test timing, keyboard shortcuts, and topic analytics.',
  },
];

export default function OnboardingWizard({
  initialProfile,
  onComplete,
  onCancel,
  onOpenLogin,
}: OnboardingWizardProps) {
  const [stepIndex, setStepIndex] = useState<number>(0);
  const lastNavTimestampRef = useRef<number>(0);

  const totalSteps = WIZARD_STEPS.length;
  const safeStepIndex = Math.min(Math.max(stepIndex, 0), totalSteps - 1);
  const currentStepId = WIZARD_STEPS[safeStepIndex];
  const currentStepNumber = safeStepIndex + 1;

  const handleGoNext = () => {
    const now = Date.now();
    if (now - lastNavTimestampRef.current < 200) return;
    lastNavTimestampRef.current = now;
    setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
  };

  const handleGoPrev = () => {
    const now = Date.now();
    if (now - lastNavTimestampRef.current < 200) return;
    lastNavTimestampRef.current = now;
    setStepIndex((prev) => Math.max(0, prev - 1));
  };
  const [studentName, setStudentName] = useState<string>(
    initialProfile?.studentName && initialProfile.studentName !== 'Scholar'
      ? initialProfile.studentName
      : ''
  );
  const [classLevel, setClassLevel] = useState<ClassLevelId>(
    initialProfile?.classLevel || 'SS1'
  );
  const [department, setDepartment] = useState<StudentDepartment>(
    initialProfile?.department || 'Science'
  );
  const [targetSubjects, setTargetSubjects] = useState<string[]>(
    initialProfile?.targetSubjects && initialProfile.targetSubjects.length > 0
      ? initialProfile.targetSubjects
      : getDefaultSubjectsForDepartment('SS1', 'Science')
  );
  const [academicGoal, setAcademicGoal] = useState<AcademicGoalOption>(
    initialProfile?.academicGoal || 'Prepare for JAMB'
  );

  const availableSubjectsForClass = useMemo(() => {
    const catalog = NAPPS_CURRICULUM_SYLLABUS[classLevel] || {};
    return Object.entries(catalog).map(([name, meta]) => ({
      name,
      code: meta.code,
      category: meta.category,
      topicCount: meta.topics.length,
    }));
  }, [classLevel]);

  const handleSelectClassLevel = (nextClass: ClassLevelId) => {
    setClassLevel(nextClass);
    const isJss =
      nextClass === 'JSS1' || nextClass === 'JSS2' || nextClass === 'JSS3';
    const nextDept: StudentDepartment = isJss
      ? 'Junior Secondary'
      : department === 'Junior Secondary'
      ? 'Science'
      : department;
    setDepartment(nextDept);
    setTargetSubjects(getDefaultSubjectsForDepartment(nextClass, nextDept));
  };

  const handleSelectDepartment = (nextDept: StudentDepartment) => {
    setDepartment(nextDept);
    setTargetSubjects(getDefaultSubjectsForDepartment(classLevel, nextDept));
  };

  const handleToggleSubject = (subjectName: string) => {
    setTargetSubjects((prev: string[]) => {
      if (prev.includes(subjectName)) {
        if (prev.length <= 1) return prev; // Keep at least 1 subject selected
        return prev.filter((s: string) => s !== subjectName);
      }
      return [...prev, subjectName];
    });
  };

  const handleFinishWizard = () => {
    const cleanName = studentName.trim() || 'NaijaPass Scholar';
    onComplete({
      studentName: cleanName,
      classLevel,
      department,
      targetSubjects,
      academicGoal,
      completedOnboarding: true,
      updatedAtIso: new Date().toISOString(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-wizard-title"
    >
      <div className="liquid-glass-elevated animate-modal-in rounded-3xl max-w-2xl w-full overflow-hidden my-auto">
        {/* Top Header & Dynamic Progress Indicator */}
        <div className="bg-zinc-50 dark:bg-[#121216] border-b border-zinc-200 dark:border-white/10 p-6 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="liquid-pill inline-flex items-center gap-2 px-3 py-1 rounded-full text-emerald-700 dark:text-emerald-400 text-xs font-extrabold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                Welcome Setup Wizard • Step {currentStepNumber} of {totalSteps}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {onOpenLogin && (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-200/80 dark:bg-white/10 hover:bg-emerald-600 dark:hover:bg-emerald-500 border border-zinc-300 dark:border-white/15 hover:border-emerald-600 dark:hover:border-emerald-400 text-zinc-900 dark:text-white hover:text-white dark:hover:text-[#02130C] text-xs font-extrabold transition-all"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Already have an account? Log In</span>
                </button>
              )}

              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="text-xs font-bold text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors"
                >
                  Close ✕
                </button>
              )}
            </div>
          </div>

          <div>
            <h2
              id="onboarding-wizard-title"
              className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white"
            >
              Personalise Your NaijaPass Academic Pathway
            </h2>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Configure your class level, department, target subjects, and
              examination goal for a tailored CBT experience.
            </p>
          </div>

          {/* Dynamic Progress Bar matching visible steps */}
          <div className="grid grid-cols-5 gap-2 pt-1">
            {WIZARD_STEPS.map((stepId, idx) => (
              <div
                key={stepId}
                className={`h-2 rounded-full transition-all ${
                  idx <= safeStepIndex
                    ? 'bg-emerald-600 dark:bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.4)]'
                    : 'bg-zinc-200 dark:bg-white/10'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Wizard Step Body */}
        <div className="p-6 sm:p-8 space-y-6">
          {/* STEP 1: STUDENT NAME */}
          {currentStepId === 'name' && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.15] border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Step {currentStepNumber} of {totalSteps}
                  </span>
                  <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                    What is your name?
                  </h3>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="onboarding-student-name"
                  className="block text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Student Full Name or First Name
                </label>
                <input
                  id="onboarding-student-name"
                  type="text"
                  autoFocus
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && studentName.trim().length > 0) {
                      e.preventDefault();
                      handleGoNext();
                    }
                  }}
                  placeholder="e.g., Chinedu Okafor, Amina Yusuf, Oluwaseun Adeyemi"
                  className="liquid-input w-full px-4 py-3.5 rounded-2xl text-sm sm:text-base font-bold"
                />
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Your name will appear on your personalised dashboard, progress
                  reports, and CBT result summaries.
                </p>
              </div>
            </div>
          )}

          {/* STEP 2: CLASS LEVEL */}
          {currentStepId === 'class' && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.15] border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Step {currentStepNumber} of {totalSteps}
                  </span>
                  <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                    Select Your Class Level (JSS 1 – SS 3)
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {CLASS_LEVEL_METADATA.map((cls) => {
                  const isSelected = classLevel === cls.id;
                  const subjectCount = Object.keys(
                    NAPPS_CURRICULUM_SYLLABUS[cls.id] || {}
                  ).length;

                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => handleSelectClassLevel(cls.id)}
                      className={`p-4 rounded-2xl border-2 text-left transition-all space-y-1.5 ${
                        isSelected
                          ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-500/[0.14] shadow-sm'
                          : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.04] hover:border-zinc-400 dark:hover:border-white/25 hover:bg-zinc-100/70 dark:hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-base font-extrabold text-zinc-950 dark:text-white">
                          {cls.label}
                        </span>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        )}
                      </div>
                      <p className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                        {cls.tier}
                      </p>
                      <span className="inline-block text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400">
                        {subjectCount} Syllabus Subjects
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 3: DEPARTMENT */}
          {currentStepId === 'department' && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.15] border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Step {currentStepNumber} of {totalSteps}
                  </span>
                  <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                    Choose Your Academic Department
                  </h3>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                {DEPARTMENT_OPTIONS.map((dept) => {
                  const isSelected = department === dept.id;
                  return (
                    <button
                      key={dept.id}
                      type="button"
                      onClick={() => handleSelectDepartment(dept.id)}
                      className={`p-4 rounded-2xl border-2 text-left transition-all flex flex-col justify-between space-y-3 ${
                        isSelected
                          ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-500/[0.14] shadow-sm'
                          : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.04] hover:border-zinc-400 dark:hover:border-white/25 hover:bg-zinc-100/70 dark:hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-zinc-950 dark:text-white">
                            {dept.title}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-zinc-200/80 dark:bg-white/10 border border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-200 text-[10px] font-extrabold">
                            {dept.recommendedFor}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          {dept.description}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 pt-1">
                        <span>
                          {isSelected
                            ? 'Selected Department'
                            : 'Select Pathway'}
                        </span>
                        {isSelected && <CheckCircle2 className="w-4 h-4" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: TARGET SUBJECTS */}
          {currentStepId === 'subjects' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.15] border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Step {currentStepNumber} of {totalSteps} • {classLevel} (
                      {department})
                    </span>
                    <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                      Select Your Target Subjects ({targetSubjects.length}{' '}
                      Selected)
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setTargetSubjects(
                      getDefaultSubjectsForDepartment(classLevel, department)
                    )
                  }
                  className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300 hover:underline transition-colors"
                >
                  Reset to Recommended 4
                </button>
              </div>

              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Choose the core subjects you want pinned to your dashboard and
                pre-selected when you open the Practice CBT simulator.
              </p>

              <div className="grid sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                {availableSubjectsForClass.map((sub) => {
                  const isPicked = targetSubjects.includes(sub.name);
                  return (
                    <button
                      key={sub.name}
                      type="button"
                      onClick={() => handleToggleSubject(sub.name)}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all flex items-center justify-between gap-3 ${
                        isPicked
                          ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-500/[0.14]'
                          : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.04] hover:border-zinc-400 dark:hover:border-white/25 hover:bg-zinc-100/70 dark:hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-zinc-200/80 dark:bg-white/10 border border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-200 text-[10px] font-extrabold">
                            {sub.code}
                          </span>
                          <span className="text-xs font-extrabold text-zinc-950 dark:text-white truncate">
                            {sub.name}
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1">
                          {sub.category} • {sub.topicCount} Topics
                        </p>
                      </div>

                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          isPicked
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-zinc-300 dark:text-zinc-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 5: ACADEMIC GOAL */}
          {currentStepId === 'goal' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.15] border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Step {currentStepNumber} of {totalSteps}
                  </span>
                  <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                    What is your primary academic goal?
                  </h3>
                </div>
              </div>

              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {ACADEMIC_GOAL_OPTIONS.map((goal) => {
                  const isSelected = academicGoal === goal.id;
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => setAcademicGoal(goal.id)}
                      className={`w-full p-4 rounded-2xl border-2 text-left transition-all flex items-center justify-between gap-4 ${
                        isSelected
                          ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-500/[0.14]'
                          : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.04] hover:border-zinc-400 dark:hover:border-white/25 hover:bg-zinc-100/70 dark:hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-zinc-950 dark:text-white">
                            {goal.id}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-zinc-200/80 dark:bg-white/10 border border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-200 text-[10px] font-extrabold">
                            {goal.badge}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300">
                          {goal.description}
                        </p>
                      </div>

                      <CheckCircle2
                        className={`w-5 h-5 shrink-0 ${
                          isSelected
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-zinc-300 dark:text-zinc-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Footer Navigation Controls */}
          <div className="pt-4 border-t border-zinc-200 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-3">
              {safeStepIndex > 0 ? (
                <button
                  type="button"
                  onClick={handleGoPrev}
                  className="liquid-btn-ghost inline-flex items-center gap-1.5 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
              ) : (
                <div />
              )}

              {safeStepIndex < totalSteps - 1 ? (
                <button
                  type="button"
                  onClick={handleGoNext}
                  className="liquid-btn-cobalt inline-flex items-center gap-2 px-6 py-3 rounded-xl text-xs sm:text-sm font-extrabold"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishWizard}
                  className="liquid-btn-primary inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-xs sm:text-sm font-extrabold"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Launch My Personalised Dashboard</span>
                </button>
              )}
            </div>

            {onOpenLogin && (
              <div className="pt-3 border-t border-zinc-200 dark:border-white/10 flex items-center justify-center">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-zinc-600 dark:text-zinc-300 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Returning student? Already have an account?{' '}
                    <span className="underline text-emerald-700 dark:text-emerald-400">Log In</span>
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}