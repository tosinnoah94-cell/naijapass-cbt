import React from 'react';
import { Clock, Send, Layers, Calculator } from 'lucide-react';
import { CBTSubjectId, ExamMode } from '../../types';
import BackButton from '../BackButton';

interface SubjectRangePill {
  subject: CBTSubjectId;
  startIndex: number;
  endIndex: number;
  answeredInSubject: number;
  totalInSubject: number;
}

interface ExamHeaderProps {
  currentSubject: CBTSubjectId;
  activeSubjectId?: CBTSubjectId;
  subjectRanges: SubjectRangePill[];
  mode: ExamMode;
  isUtmeMock?: boolean;
  formattedTime: string;
  isLowTime: boolean;
  answeredCount: number;
  totalQuestions: number;
  isCalculatorOpen?: boolean;
  onToggleCalculator?: () => void;
  onJumpToSubject: (questionIndex: number) => void;
  onRequestSubmit: () => void;
  onRequestExit?: () => void;
}

export default function ExamHeader({
  currentSubject,
  activeSubjectId,
  subjectRanges,
  mode,
  isUtmeMock = false,
  formattedTime,
  isLowTime,
  answeredCount,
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
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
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
            <div className="hidden sm:flex w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 items-center justify-center shrink-0">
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
                <span className="text-xs text-zinc-500 dark:text-zinc-400 font-bold tabular-nums hidden sm:inline">
                  • {answeredCount}/{totalQuestions} Answered ({progressPct}%)
                </span>
              </div>
              <h1 className="text-sm sm:text-base font-extrabold text-zinc-950 dark:text-white truncate">
                {currentSubject}
              </h1>
            </div>
          </div>

          {/* Right Controls: Calculator Toggle, Tabular Timer & Submit Button */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {onToggleCalculator && (
              <button
                type="button"
                onClick={onToggleCalculator}
                aria-pressed={isCalculatorOpen}
                aria-label="Toggle CBT Calculator"
                title="Open Scientific CBT Calculator"
                className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition-all ${
                  isCalculatorOpen
                    ? 'bg-emerald-50 dark:bg-emerald-500/[0.14] text-emerald-700 dark:text-emerald-300 border-emerald-600 dark:border-emerald-500 shadow-emerald-glow'
                    : 'bg-zinc-100 dark:bg-white/[0.06] hover:bg-zinc-200 dark:hover:bg-white/[0.12] text-zinc-900 dark:text-zinc-100 border-zinc-200 dark:border-white/15'
                }`}
              >
                <Calculator className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Calculator</span>
              </button>
            )}

            <div
              role="timer"
              aria-live="off"
              className={`px-3 sm:px-4 py-2 rounded-xl border font-mono text-xs sm:text-sm font-extrabold tabular-nums flex items-center gap-1.5 transition-all ${
                isLowTime
                  ? 'bg-red-500/15 dark:bg-red-500/20 text-red-700 dark:text-red-300 border-red-500 shadow-[0_0_20px_rgba(239,68,68,0.35)] animate-pulse'
                  : 'bg-zinc-100 dark:bg-[#121216] text-zinc-950 dark:text-white border-zinc-200 dark:border-white/15'
              }`}
            >
              <Clock
                className={`w-4 h-4 shrink-0 ${
                  isLowTime
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
              <span>{formattedTime}</span>
            </div>

            <button
              type="button"
              onClick={onRequestSubmit}
              className="liquid-btn-primary px-3.5 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit</span>
            </button>
          </div>
        </div>

        {/* Multi-Subject Switcher Strip (JAMB CBT Hall Tabs) */}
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
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition-all flex items-center gap-1.5 border ${
                    isCurrent
                      ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] border-emerald-500 shadow-emerald-glow'
                      : 'bg-zinc-100 dark:bg-white/[0.05] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-white/10 hover:bg-zinc-200 dark:hover:bg-white/[0.11] hover:text-zinc-950 dark:hover:text-white'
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
}