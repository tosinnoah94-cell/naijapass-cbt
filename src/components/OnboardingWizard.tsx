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
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-wizard-title"
    >
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full overflow-hidden my-auto">
        {/* Top Navy Header & Dynamic Progress Indicator */}
        <div className="bg-brand-navy text-white p-6 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-brand-green text-xs font-extrabold">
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-brand-green text-white text-xs font-extrabold transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Already have an account? Log In</span>
                </button>
              )}

              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="text-xs font-bold text-slate-300 hover:text-white"
                >
                  Close ✕
                </button>
              )}
            </div>
          </div>

          <div>
            <h2
              id="onboarding-wizard-title"
              className="text-xl sm:text-2xl font-extrabold tracking-tight"
            >
              Personalise Your NaijaPass Academic Pathway
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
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
                  idx <= safeStepIndex ? 'bg-brand-green' : 'bg-white/15'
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
                <div className="w-11 h-11 rounded-2xl bg-brand-green/15 text-brand-green flex items-center justify-center">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                    Step {currentStepNumber} of {totalSteps}
                  </span>
                  <h3 className="text-lg font-extrabold text-brand-navy">
                    What is your name?
                  </h3>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="onboarding-student-name"
                  className="block text-xs font-extrabold uppercase tracking-wider text-slate-500"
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
                  className="w-full px-4 py-3.5 rounded-2xl bg-brand-bg border-2 border-slate-200 focus:border-brand-green focus:bg-white text-sm sm:text-base font-bold text-brand-navy"
                />
                <p className="text-xs text-slate-500">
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
                <div className="w-11 h-11 rounded-2xl bg-brand-green/15 text-brand-green flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                    Step {currentStepNumber} of {totalSteps}
                  </span>
                  <h3 className="text-lg font-extrabold text-brand-navy">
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
                          ? 'border-brand-green bg-brand-green/10 text-brand-navy shadow-2xs'
                          : 'border-slate-200 bg-brand-bg/40 hover:border-brand-navy/40'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-base font-extrabold text-brand-navy">
                          {cls.label}
                        </span>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-brand-green" />
                        )}
                      </div>
                      <p className="text-[11px] font-bold text-slate-500">
                        {cls.tier}
                      </p>
                      <span className="inline-block text-[10px] font-extrabold text-brand-green">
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
                <div className="w-11 h-11 rounded-2xl bg-brand-green/15 text-brand-green flex items-center justify-center">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                    Step {currentStepNumber} of {totalSteps}
                  </span>
                  <h3 className="text-lg font-extrabold text-brand-navy">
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
                          ? 'border-brand-green bg-brand-green/10 text-brand-navy shadow-2xs'
                          : 'border-slate-200 bg-brand-bg/40 hover:border-brand-navy/40'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-brand-navy">
                            {dept.title}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-brand-navy text-white text-[10px] font-extrabold">
                            {dept.recommendedFor}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {dept.description}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-extrabold text-brand-green pt-1">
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
                  <div className="w-11 h-11 rounded-2xl bg-brand-green/15 text-brand-green flex items-center justify-center">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                      Step {currentStepNumber} of {totalSteps} • {classLevel} (
                      {department})
                    </span>
                    <h3 className="text-lg font-extrabold text-brand-navy">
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
                  className="text-xs font-extrabold text-brand-green hover:underline"
                >
                  Reset to Recommended 4
                </button>
              </div>

              <p className="text-xs text-slate-500">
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
                          ? 'border-brand-green bg-brand-green/10 text-brand-navy'
                          : 'border-slate-200/80 bg-brand-bg/30 hover:border-brand-navy/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-brand-navy text-white text-[10px] font-extrabold">
                            {sub.code}
                          </span>
                          <span className="text-xs font-extrabold text-brand-navy truncate">
                            {sub.name}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-1">
                          {sub.category} • {sub.topicCount} Topics
                        </p>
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
          )}

          {/* STEP 5: ACADEMIC GOAL */}
          {currentStepId === 'goal' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-brand-green/15 text-brand-green flex items-center justify-center">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                    Step {currentStepNumber} of {totalSteps}
                  </span>
                  <h3 className="text-lg font-extrabold text-brand-navy">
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
                          ? 'border-brand-green bg-brand-green/10 text-brand-navy'
                          : 'border-slate-200/80 bg-brand-bg/40 hover:border-brand-navy/40'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-brand-navy">
                            {goal.id}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-brand-navy/10 text-brand-navy text-[10px] font-extrabold">
                            {goal.badge}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {goal.description}
                        </p>
                      </div>

                      <CheckCircle2
                        className={`w-5 h-5 shrink-0 ${
                          isSelected ? 'text-brand-green' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Footer Navigation Controls */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-3">
              {safeStepIndex > 0 ? (
                <button
                  type="button"
                  onClick={handleGoPrev}
                  className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-brand-bg hover:bg-slate-200/70 text-brand-navy text-xs sm:text-sm font-extrabold transition-colors"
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
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-navy hover:bg-brand-green text-white text-xs sm:text-sm font-extrabold transition-colors shadow-xs"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishWizard}
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-xs sm:text-sm font-extrabold transition-colors shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Launch My Personalised Dashboard</span>
                </button>
              )}
            </div>

            {onOpenLogin && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-center">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-brand-navy hover:text-brand-green transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>
                    Returning student? Already have an account?{' '}
                    <span className="underline">Log In</span>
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