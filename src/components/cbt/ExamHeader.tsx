import React, { useEffect, useRef, useState } from 'react';
import { Clock, Send, Layers, Calculator, ChevronLeft } from 'lucide-react';
import { CBTSubjectId, ExamMode } from '../../types';
import { useExamTimer } from '../../hooks/useExamTimer';
import BackButton from '../BackButton';

interface SubjectRangePill {
  subject: CBTSubjectId;
  startIndex: number;
  endIndex: number;
  answeredInSubject: number;
  totalInSubject: number;
}

interface ExamTimerPillProps {
  mode: ExamMode;
  timerInitialSeconds: number;
  practiceInitialElapsedSeconds: number;
  timerResetNonce: number;
  isActive: boolean;
  remainingSecondsRef: React.MutableRefObject<number>;
  elapsedPracticeSecondsRef: React.MutableRefObject<number>;
  onTimeUp: () => void;
  onPersistTick?: () => void;
  compact?: boolean;
}

const ExamTimerPill = React.memo(function ExamTimerPill({
  mode,
  timerInitialSeconds,
  practiceInitialElapsedSeconds,
  timerResetNonce,
  isActive,
  remainingSecondsRef,
  elapsedPracticeSecondsRef,
  onTimeUp,
  onPersistTick,
  compact = false,
}: ExamTimerPillProps) {
  const { remainingSeconds, formattedTime, isLowTime, resetTimer } =
    useExamTimer({
      initialSeconds: timerInitialSeconds,
      isActive: isActive && mode === 'timed_mock',
      onTimeUp,
    });

  const [elapsedPracticeSeconds, setElapsedPracticeSeconds] = useState<number>(
    practiceInitialElapsedSeconds
  );
  const lastPersistTickAtRef = useRef<number>(Date.now());
  const onPersistTickRef = useRef(onPersistTick);

  useEffect(() => {
    onPersistTickRef.current = onPersistTick;
  }, [onPersistTick]);

  // Reset isolated timer cleanly whenever a new paper starts or draft resumes
  useEffect(() => {
    resetTimer(timerInitialSeconds);
    remainingSecondsRef.current = timerInitialSeconds;
    setElapsedPracticeSeconds(practiceInitialElapsedSeconds);
    elapsedPracticeSecondsRef.current = practiceInitialElapsedSeconds;
    lastPersistTickAtRef.current = Date.now();
  }, [
    timerResetNonce,
    timerInitialSeconds,
    practiceInitialElapsedSeconds,
    resetTimer,
    remainingSecondsRef,
    elapsedPracticeSecondsRef,
  ]);

  // Keep parent refs synchronized without causing ExamEngine or QuestionView re-renders
  useEffect(() => {
    remainingSecondsRef.current = remainingSeconds;
    if (isActive && Date.now() - lastPersistTickAtRef.current >= 5000) {
      lastPersistTickAtRef.current = Date.now();
      onPersistTickRef.current?.();
    }
  }, [remainingSeconds, isActive, remainingSecondsRef]);

  useEffect(() => {
    elapsedPracticeSecondsRef.current = elapsedPracticeSeconds;
    if (
      isActive &&
      mode === 'practice' &&
      Date.now() - lastPersistTickAtRef.current >= 5000
    ) {
      lastPersistTickAtRef.current = Date.now();
      onPersistTickRef.current?.();
    }
  }, [elapsedPracticeSeconds, isActive, mode, elapsedPracticeSecondsRef]);

  useEffect(() => {
    if (!isActive || mode !== 'practice') return;
    const interval = window.setInterval(() => {
      setElapsedPracticeSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isActive, mode]);

  const practiceFormattedTime = `${String(
    Math.floor(elapsedPracticeSeconds / 60)
  ).padStart(2, '0')}:${String(elapsedPracticeSeconds % 60).padStart(2, '0')}`;

  const displayLabel =
    mode === 'practice'
      ? compact
        ? practiceFormattedTime
        : `Elapsed ${practiceFormattedTime}`
      : formattedTime;
  const lowTimeAlert = mode === 'timed_mock' && isLowTime;

  return (
    <div
      role="timer"
      aria-live="off"
      className={`${
        compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 sm:px-4 py-2 text-xs sm:text-sm'
      } rounded-xl border font-mono font-extrabold tabular-nums flex items-center gap-1.5 transition-colors whitespace-nowrap ${
        lowTimeAlert
          ? 'bg-red-500/15 dark:bg-red-500/20 text-red-700 dark:text-red-300 border-red-500 shadow-[0_0_20px_rgba(239,68,68,0.35)] animate-pulse'
          : 'liquid-glass-pill text-zinc-950 dark:text-white border-zinc-200/80 dark:border-white/15'
      }`}
    >
      <Clock
        className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0 ${
          lowTimeAlert
            ? 'text-red-600 dark:text-red-400'
            : 'text-emerald-600 dark:text-emerald-400'
        }`}
      />
      <span>{displayLabel}</span>
    </div>
  );
});

interface ExamHeaderProps {
  currentSubject: CBTSubjectId;
  activeSubjectId?: CBTSubjectId;
  subjectRanges: SubjectRangePill[];
  mode: ExamMode;
  isUtmeMock?: boolean;
  timerInitialSeconds: number;
  practiceInitialElapsedSeconds: number;
  timerResetNonce: number;
  timerIsActive: boolean;
  remainingSecondsRef: React.MutableRefObject<number>;
  elapsedPracticeSecondsRef: React.MutableRefObject<number>;
  onTimeUp: () => void;
  onPersistTick?: () => void;
  answeredCount: number;
  currentIndex?: number;
  totalQuestions: number;
  isCalculatorOpen?: boolean;
  onToggleCalculator?: () => void;
  onJumpToSubject: (questionIndex: number) => void;
  onRequestSubmit: () => void;
  onRequestExit?: () => void;
}

const ExamHeader = React.memo(function ExamHeader({
  currentSubject,
  activeSubjectId,
  subjectRanges,
  mode,
  isUtmeMock = false,
  timerInitialSeconds,
  practiceInitialElapsedSeconds,
  timerResetNonce,
  timerIsActive,
  remainingSecondsRef,
  elapsedPracticeSecondsRef,
  onTimeUp,
  onPersistTick,
  answeredCount,
  currentIndex = 0,
  totalQuestions,
  isCalculatorOpen = false,
  onToggleCalculator,
  onJumpToSubject,
  onRequestSubmit,
  onRequestExit,
}: ExamHeaderProps) {
  const progressPct =
    totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  return (
    <header className="sticky top-0 z-30 np-header text-zinc-950 dark:text-white shadow-sm dark:shadow-glass">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 md:py-3 space-y-2">
        {/* Compact Native Mobile Exam Top Bar (< md): Exit, Q X/Y, Live Timer, Calculator */}
        <div className="flex md:hidden items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {onRequestExit && (
              <button
                type="button"
                onClick={onRequestExit}
                aria-label="Exit exam and return to dashboard"
                className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-white/[0.08] border border-zinc-200 dark:border-white/12 text-zinc-800 dark:text-zinc-200 flex items-center justify-center active:scale-95 transition-transform shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-mono font-extrabold tabular-nums whitespace-nowrap">
                  Q {currentIndex + 1}/{totalQuestions}
                </span>
              </div>
              <p className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400 truncate mt-0.5 max-w-[125px]">
                {activeSubjectId || currentSubject}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ExamTimerPill
              mode={mode}
              timerInitialSeconds={timerInitialSeconds}
              practiceInitialElapsedSeconds={practiceInitialElapsedSeconds}
              timerResetNonce={timerResetNonce}
              isActive={timerIsActive}
              remainingSecondsRef={remainingSecondsRef}
              elapsedPracticeSecondsRef={elapsedPracticeSecondsRef}
              onTimeUp={onTimeUp}
              onPersistTick={onPersistTick}
              compact
            />

            {onToggleCalculator && (
              <button
                type="button"
                onClick={onToggleCalculator}
                aria-pressed={isCalculatorOpen}
                aria-label="Toggle CBT Calculator"
                title="Open Scientific CBT Calculator"
                className={`w-9 h-9 rounded-xl border flex items-center justify-center active:scale-95 transition-all shrink-0 ${
                  isCalculatorOpen
                    ? 'liquid-glass-pill liquid-switch-active text-emerald-700 dark:text-emerald-300'
                    : 'bg-zinc-100/80 dark:bg-white/[0.07] text-zinc-900 dark:text-zinc-100 border-zinc-200 dark:border-white/15'
                }`}
              >
                <Calculator className="w-4 h-4 shrink-0" />
              </button>
            )}
          </div>
        </div>

        {/* Desktop Exam Header (>= md) */}
        <div className="hidden md:flex flex-wrap items-center justify-between gap-2.5">
          {/* Top-Left Exit Exam Back Button + Active Subject & Mode Badge */}
          <div className="flex items-center gap-2.5 min-w-0">
            {onRequestExit && (
              <BackButton
                variant="compact"
                label="Exit Exam"
                onClick={onRequestExit}
                ariaLabel="Exit exam and return to dashboard"
              />
            )}
            <div className="flex w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`text-[10px] font-extrabold uppercase tracking-wider ${
                    isUtmeMock
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {isUtmeMock
                    ? 'JAMB UTME 4-Subject Mock (/400)'
                    : mode === 'practice'
                    ? 'Practice Mode'
                    : 'Timed Mock CBT'}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 font-bold tabular-nums">
                  • {answeredCount}/{totalQuestions} Answered ({progressPct}%)
                </span>
              </div>
              <h1 className="text-base font-extrabold text-zinc-950 dark:text-white truncate">
                {currentSubject}
              </h1>
            </div>
          </div>

          {/* Right Controls: Calculator Toggle, Isolated Tabular Timer & Submit Button */}
          <div className="flex items-center gap-2.5 shrink-0">
            {onToggleCalculator && (
              <button
                type="button"
                onClick={onToggleCalculator}
                aria-pressed={isCalculatorOpen}
                aria-label="Toggle CBT Calculator"
                title="Open Scientific CBT Calculator"
                className={`liquid-switch px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 ${
                  isCalculatorOpen
                    ? 'liquid-glass-pill liquid-switch-active text-emerald-700 dark:text-emerald-300'
                    : 'bg-zinc-100/80 dark:bg-white/[0.06] hover:bg-zinc-200 dark:hover:bg-white/[0.12] text-zinc-900 dark:text-zinc-100 border-zinc-200 dark:border-white/15'
                }`}
              >
                <Calculator className="w-4 h-4 shrink-0" />
                <span>Calculator</span>
              </button>
            )}

            <ExamTimerPill
              mode={mode}
              timerInitialSeconds={timerInitialSeconds}
              practiceInitialElapsedSeconds={practiceInitialElapsedSeconds}
              timerResetNonce={timerResetNonce}
              isActive={timerIsActive}
              remainingSecondsRef={remainingSecondsRef}
              elapsedPracticeSecondsRef={elapsedPracticeSecondsRef}
              onTimeUp={onTimeUp}
              onPersistTick={onPersistTick}
            />

            <button
              type="button"
              onClick={onRequestSubmit}
              className="liquid-btn-primary px-5 py-2 rounded-xl text-sm font-extrabold flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit</span>
            </button>
          </div>
        </div>

        {/* Multi-Subject Switcher Strip (JAMB CBT Hall Liquid Glass Tabs) */}
        {subjectRanges.length > 1 && (
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar pt-2 border-t border-zinc-200 dark:border-white/10"
            role="tablist"
            aria-label="Examination subjects"
          >
            {subjectRanges.map((item) => {
              const isCurrent = activeSubjectId
                ? activeSubjectId === item.subject
                : currentSubject.endsWith(item.subject);
              return (
                <button
                  key={item.subject}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  onClick={() => onJumpToSubject(item.startIndex)}
                  className={`liquid-switch px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 flex items-center gap-1.5 border ${
                    isCurrent
                      ? 'liquid-glass-pill liquid-switch-active text-emerald-700 dark:text-emerald-300'
                      : 'bg-white/50 dark:bg-white/[0.05] text-zinc-700 dark:text-zinc-300 border-zinc-200/80 dark:border-white/10 hover:bg-white/80 dark:hover:bg-white/[0.11] hover:text-zinc-950 dark:hover:text-white'
                  }`}
                >
                  <span>{item.subject}</span>
                  <span className="text-[10px] opacity-85 font-mono tabular-nums">
                    ({item.answeredInSubject}/{item.totalInSubject})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </header>
  );
});

export default ExamHeader;