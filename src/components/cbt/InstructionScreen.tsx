import React from 'react';
import { Clock, Keyboard, CheckCircle2, ArrowLeft, Play } from 'lucide-react';
import { CBTSubjectConfig } from '../../types';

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
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-bold text-brand-navy hover:text-brand-green"
        >
          <ArrowLeft className="w-4 h-4" /> Change Configuration
        </button>
        <span className="px-3 py-1 rounded-full bg-brand-navy/10 text-brand-navy text-xs font-extrabold">
          Pre-Examination Briefing
        </span>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6">
        <div className="pb-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
              Candidate Instructions
            </span>
            <h1 className="text-2xl font-extrabold text-brand-navy mt-1">
              {subjectConfig.id} ({subjectConfig.code})
            </h1>
          </div>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-brand-navy text-white text-xs font-extrabold">
            <Clock className="w-4 h-4 text-brand-green" />
            Duration: {durationMinutes} Minutes • {displayQuestions} Questions
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-extrabold text-brand-navy uppercase tracking-wider">
            Examination Rules & Controls
          </h2>
          <ul className="space-y-2.5 text-xs sm:text-sm text-slate-600">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0 mt-0.5" />
              <span>
                The countdown timer starts immediately when you click <strong>Start Examination</strong> and will automatically submit your answers when time reaches 00:00.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0 mt-0.5" />
              <span>
                Your selected answers are automatically preserved as you move between questions using <strong>Previous</strong>, <strong>Next</strong>, or the <strong>Question Number Palette</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0 mt-0.5" />
              <span>
                Use the <strong>Mark for Review</strong> button to flag any question you wish to revisit before submitting.
              </span>
            </li>
          </ul>
        </div>

        <div className="p-4 rounded-2xl bg-brand-bg border border-slate-200/70 space-y-3">
          <h3 className="text-xs font-extrabold text-brand-navy uppercase tracking-wider">
            Question Palette Colour Guide
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-bold">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-brand-green inline-block" />
              <span className="text-slate-700">Answered</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-white border border-slate-300 inline-block" />
              <span className="text-slate-700">Unanswered</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-amber-500 inline-block" />
              <span className="text-slate-700">Marked for Review</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-brand-navy inline-block" />
              <span className="text-slate-700">Current Question</span>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-brand-navy uppercase tracking-wider">
            <Keyboard className="w-4 h-4 text-brand-green" />
            Supported CBT Keyboard Shortcuts
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-2.5 bg-white rounded-xl border border-slate-200">
              <kbd className="font-mono font-extrabold text-brand-navy">A / B / C / D</kbd>
              <p className="text-[11px] text-slate-500 mt-0.5">Select Option</p>
            </div>
            <div className="p-2.5 bg-white rounded-xl border border-slate-200">
              <kbd className="font-mono font-extrabold text-brand-navy">N</kbd>
              <p className="text-[11px] text-slate-500 mt-0.5">Next Question</p>
            </div>
            <div className="p-2.5 bg-white rounded-xl border border-slate-200">
              <kbd className="font-mono font-extrabold text-brand-navy">P</kbd>
              <p className="text-[11px] text-slate-500 mt-0.5">Previous Question</p>
            </div>
            <div className="p-2.5 bg-white rounded-xl border border-slate-200">
              <kbd className="font-mono font-extrabold text-brand-navy">R</kbd>
              <p className="text-[11px] text-slate-500 mt-0.5">Mark for Review</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-3 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onStartExam}
            className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl text-sm font-extrabold text-white bg-brand-green hover:bg-brand-greenDark shadow-md transition-all"
          >
            <Play className="w-4 h-4 fill-current" /> Start Examination Now
          </button>
        </div>
      </div>
    </div>
  );
}