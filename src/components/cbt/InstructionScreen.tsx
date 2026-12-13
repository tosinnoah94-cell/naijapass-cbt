import React from 'react';
import { Clock, Keyboard, CheckCircle2, Play } from 'lucide-react';
import { CBTSubjectConfig } from '../../types';
import BackButton from '../BackButton';

interface InstructionScreenProps {
  subjectConfig: CBTSubjectConfig;
  durationMinutes?: number;
  questionCount?: number;
  onBack: () => void;
  onStartExam: () => void;
}

export default function InstructionScreen({
  subjectConfig,
  durationMinutes = 15,
  questionCount,
  onBack,
  onStartExam,
}: InstructionScreenProps) {
  const displayQuestions = questionCount ?? subjectConfig.availableQuestions;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <BackButton
          variant="compact"
          label="Change Configuration"
          onClick={onBack}
        />
        <span className="liquid-pill px-3 py-1.5 rounded-full text-xs font-extrabold text-zinc-700 dark:text-zinc-200">
          Pre-Examination Briefing
        </span>
      </div>

      <div className="liquid-glass-elevated rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="pb-5 border-b border-zinc-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Candidate Instructions
            </span>
            <h1 className="text-2xl font-extrabold text-zinc-950 dark:text-white mt-1">
              {subjectConfig.id} ({subjectConfig.code})
            </h1>
          </div>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold tabular-nums">
            <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Duration: {durationMinutes} Minutes • {displayQuestions} Questions
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-extrabold text-zinc-950 dark:text-white uppercase tracking-wider">
            Examination Rules &amp; Controls
          </h2>
          <ul className="space-y-2.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                The countdown timer starts immediately when you click <strong className="text-zinc-950 dark:text-white">Start Examination</strong> and will automatically submit your answers when time reaches 00:00.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Your selected answers are automatically preserved as you move between questions using <strong className="text-zinc-950 dark:text-white">Previous</strong>, <strong className="text-zinc-950 dark:text-white">Next</strong>, or the <strong className="text-zinc-950 dark:text-white">Question Number Palette</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Use the <strong className="text-zinc-950 dark:text-white">Mark for Review</strong> button to flag any question you wish to revisit before submitting.
              </span>
            </li>
          </ul>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-100 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 space-y-3">
          <h3 className="text-xs font-extrabold text-zinc-900 dark:text-zinc-200 uppercase tracking-wider">
            Question Palette Colour Guide
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-bold">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-emerald-600 dark:bg-emerald-500 inline-block" />
              <span className="text-zinc-700 dark:text-zinc-300">Answered</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-zinc-200 dark:bg-white/10 border border-zinc-300 dark:border-white/25 inline-block" />
              <span className="text-zinc-700 dark:text-zinc-300">Unanswered</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-amber-500 inline-block" />
              <span className="text-zinc-700 dark:text-zinc-300">Marked for Review</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-zinc-900 dark:bg-white ring-2 ring-emerald-500 inline-block" />
              <span className="text-zinc-700 dark:text-zinc-300">Current Question</span>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-100 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-zinc-900 dark:text-zinc-200 uppercase tracking-wider">
            <Keyboard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Supported CBT Keyboard Shortcuts
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-2.5 bg-white dark:bg-[#09090B] rounded-xl border border-zinc-200 dark:border-white/10">
              <kbd className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">A / B / C / D</kbd>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Select Option</p>
            </div>
            <div className="p-2.5 bg-white dark:bg-[#09090B] rounded-xl border border-zinc-200 dark:border-white/10">
              <kbd className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">N</kbd>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Next Question</p>
            </div>
            <div className="p-2.5 bg-white dark:bg-[#09090B] rounded-xl border border-zinc-200 dark:border-white/10">
              <kbd className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">P</kbd>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Previous Question</p>
            </div>
            <div className="p-2.5 bg-white dark:bg-[#09090B] rounded-xl border border-zinc-200 dark:border-white/10">
              <kbd className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">R</kbd>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Mark for Review</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={onBack}
            className="liquid-btn-ghost px-5 py-3 rounded-xl text-xs font-bold"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onStartExam}
            className="liquid-btn-primary inline-flex items-center gap-2 px-8 py-4 rounded-2xl text-sm font-extrabold"
          >
            <Play className="w-4 h-4 fill-current" /> Start Examination Now
          </button>
        </div>
      </div>
    </div>
  );
}