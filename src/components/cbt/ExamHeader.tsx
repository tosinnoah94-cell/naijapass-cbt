import React from 'react';
import { Clock, Send, Layers, Calculator } from 'lucide-react';
import { CBTSubjectId, ExamMode } from '../../types';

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
}: ExamHeaderProps) {
  const progressPct =
    totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  return (
    <header className="sticky top-0 z-30 bg-brand-navy text-white border-b border-white/10 shadow-md">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Active Subject & Mode Badge */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-brand-green/20 border border-brand-green/40 text-brand-green flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-brand-green">
                  {isUtmeMock
                    ? 'JAMB UTME 4-Subject Mock (/400)'
                    : mode === 'practice'
                    ? 'Practice Mode'
                    : 'Timed Mock CBT'}
                </span>
                <span className="text-xs text-slate-300 font-bold hidden sm:inline">
                  • {answeredCount}/{totalQuestions} Answered ({progressPct}%)
                </span>
              </div>
              <h1 className="text-sm sm:text-base font-extrabold truncate">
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
                className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition-colors ${
                  isCalculatorOpen
                    ? 'bg-brand-green text-white border-brand-green shadow-xs'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                }`}
              >
                <Calculator className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Calculator</span>
              </button>
            )}

            <div
              role="timer"
              aria-live="off"
              className={`px-3 sm:px-4 py-2 rounded-xl border font-mono text-xs sm:text-sm font-extrabold tabular-nums flex items-center gap-1.5 transition-colors ${
                isLowTime
                  ? 'bg-rose-600 text-white border-rose-400 animate-pulse'
                  : 'bg-white/10 text-white border-white/15'
              }`}
            >
              <Clock className="w-4 h-4 text-brand-green shrink-0" />
              <span>{formattedTime}</span>
            </div>

            <button
              type="button"
              onClick={onRequestSubmit}
              className="px-3.5 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-brand-green hover:bg-brand-greenDark transition-colors shadow-xs flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit</span>
            </button>
          </div>
        </div>

        {/* Multi-Subject Switcher Strip (JAMB CBT Hall Tabs) */}
        {subjectRanges.length > 1 && (
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar pt-1 border-t border-white/10"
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
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold shrink-0 transition-all flex items-center gap-1.5 ${
                    isCurrent
                      ? 'bg-brand-green text-white shadow-xs'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  <span>{item.subject}</span>
                  <span className="text-[10px] opacity-85 font-mono">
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