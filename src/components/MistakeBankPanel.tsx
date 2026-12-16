import React, { useState, useMemo, useEffect } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  XCircle,
  Filter,
  Award,
  Lock,
} from 'lucide-react';
import {
  CBTOptionKey,
  MistakeBankItem,
  MistakeTopicAggregate,
  StudyAssistantContext,
} from '../types';
import {
  explainQuestionWithGeminiTeacher,
  type GeminiQuestionExplanation,
} from '../services/cbtGeminiClient';
import { storageService } from '../services/storageService';
import MathText from './MathText';
import RichExplanationRenderer from './RichExplanationRenderer';
import BackButton from './BackButton';
import { formatFriendlyAiError } from '../utils/aiErrorFormatting';

interface MistakeBankPanelProps {
  onOpenInStudyAssistant: (context: StudyAssistantContext) => void;
  onMistakeCountChange: () => void;
  hasProAccess?: boolean;
  onTriggerUpgrade?: (title: string, description: string) => void;
}

export default function MistakeBankPanel({
  onOpenInStudyAssistant,
  onMistakeCountChange,
  hasProAccess = true,
  onTriggerUpgrade,
}: MistakeBankPanelProps) {
  const [mistakeBank, setMistakeBank] = useState<MistakeBankItem[]>(() =>
    storageService.getMistakeBank()
  );
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [selectedTopic, setSelectedTopic] = useState<string>('ALL');
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);

  // Per-card inline Gemini Teacher Breakdown state
  const [aiExplanations, setAiExplanations] = useState<
    Record<string, GeminiQuestionExplanation>
  >({});
  const [loadingExplainIds, setLoadingExplainIds] = useState<
    Record<string, boolean>
  >({});
  const [explainErrors, setExplainErrors] = useState<Record<string, string>>(
    {}
  );
  const [expandedExplainIds, setExpandedExplainIds] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    return storageService.subscribeMistakeBank((items) => {
      setMistakeBank(items);
    });
  }, []);

  const handleExplainMistakeItem = async (
    item: MistakeBankItem,
    forceRefresh = false
  ) => {
    const id = item.questionId;
    if (loadingExplainIds[id]) return;

    // If already fetched and not forcing refresh, toggle expand/collapse
    if (aiExplanations[id] && !forceRefresh) {
      setExpandedExplainIds((prev) => ({ ...prev, [id]: !prev[id] }));
      return;
    }

    setLoadingExplainIds((prev) => ({ ...prev, [id]: true }));
    setExpandedExplainIds((prev) => ({ ...prev, [id]: true }));
    setExplainErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });

    try {
      const q = item.question;
      const correctOpt = q.correctOption;
      const correctAnsLabel = q.options?.[correctOpt]
        ? `${correctOpt}: ${q.options[correctOpt]}`
        : correctOpt;

      const result = await explainQuestionWithGeminiTeacher({
        subject: item.subject,
        topic: item.topic,
        question: q.questionText,
        options: q.options,
        correctOption: correctOpt,
        correctAnswer: correctAnsLabel,
        studentSelectedOption: item.lastSelectedOption,
        sourceBadge: q.sourceBadge || 'Mistake Bank Review',
      });

      setAiExplanations((prev) => ({ ...prev, [id]: result }));
      setExpandedExplainIds((prev) => ({ ...prev, [id]: true }));
    } catch (err: unknown) {
      const msg = formatFriendlyAiError(err, {
        fallbackMessage:
          'AI Teacher is busy right now — tap Retry in a few seconds.',
      });
      setExplainErrors((prev) => ({ ...prev, [id]: msg }));
    } finally {
      setLoadingExplainIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleReviewTopicInStudyAssistant = (item: MistakeBankItem) => {
    const q = item.question;
    const correctOpt = q.correctOption;
    const correctText = q.options?.[correctOpt]
      ? `${correctOpt}. ${q.options[correctOpt]}`
      : correctOpt;

    onOpenInStudyAssistant({
      classLevel: item.classLevel,
      subject: item.subject,
      topic: item.topic,
      questionText: q.questionText,
      correctAnswer: correctText,
      source: 'mistake_bank',
    });
  };

  // Spaced-Repetition Active Review Session State
  const [isReviewSessionActive, setIsReviewSessionActive] =
    useState<boolean>(false);
  const [reviewSessionId, setReviewSessionId] = useState<string>(() =>
    `rev-session-${Date.now()}`
  );
  const [sessionQueue, setSessionQueue] = useState<MistakeBankItem[]>([]);
  const [sessionAnswers, setSessionAnswers] = useState<
    Record<
      string,
      {
        selected: CBTOptionKey;
        isCorrect: boolean;
        graduated: boolean;
        consecutiveCount: number;
      }
    >
  >({});

  // Most Missed Topics Analytics
  const mostMissedTopics = useMemo<MistakeTopicAggregate[]>(() => {
    const map = new Map<string, MistakeTopicAggregate>();
    mistakeBank.forEach((item: MistakeBankItem) => {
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
  }, [mistakeBank]);

  const availableSubjects = useMemo<string[]>(() => {
    return Array.from(
      new Set(mistakeBank.map((item: MistakeBankItem) => item.subject))
    );
  }, [mistakeBank]);

  const availableTopics = useMemo<string[]>(() => {
    const base =
      selectedSubject === 'ALL'
        ? mistakeBank
        : mistakeBank.filter(
            (item: MistakeBankItem) => item.subject === selectedSubject
          );
    return Array.from(
      new Set(base.map((item: MistakeBankItem) => item.topic))
    );
  }, [mistakeBank, selectedSubject]);

  const filteredMistakes = useMemo<MistakeBankItem[]>(() => {
    return mistakeBank.filter((item: MistakeBankItem) => {
      if (selectedSubject !== 'ALL' && item.subject !== selectedSubject) {
        return false;
      }
      if (selectedTopic !== 'ALL' && item.topic !== selectedTopic) {
        return false;
      }
      return true;
    });
  }, [mistakeBank, selectedSubject, selectedTopic]);

  const handleStartTargetedReview = (
    customSubject: string = selectedSubject,
    customTopic: string = selectedTopic
  ) => {
    const queue = mistakeBank.filter((item: MistakeBankItem) => {
      if (customSubject !== 'ALL' && item.subject !== customSubject) {
        return false;
      }
      if (customTopic !== 'ALL' && item.topic !== customTopic) {
        return false;
      }
      return true;
    });

    if (queue.length === 0) return;

    setSelectedSubject(customSubject);
    setSelectedTopic(customTopic);
    setSessionQueue(queue);
    setSessionAnswers({});
    setReviewSessionId(`rev-session-${Date.now()}`);
    setIsReviewSessionActive(true);
  };

  const handleSelectReviewOption = (
    questionId: string,
    option: CBTOptionKey
  ) => {
    // Lock answer once submitted within the current review session
    if (sessionAnswers[questionId]) return;

    const outcome = storageService.recordMistakeReviewAttempt({
      questionId,
      selectedOption: option,
      reviewSessionId,
    });

    setMistakeBank(outcome.updatedBank);
    onMistakeCountChange();

    setSessionAnswers((prev) => ({
      ...prev,
      [questionId]: {
        selected: option,
        isCorrect: outcome.isCorrect,
        graduated: outcome.graduatedFromBank,
        consecutiveCount: outcome.newConsecutiveCount,
      },
    }));
  };

  const handleStartNextSpacedSession = () => {
    const updatedBank = storageService.getMistakeBank();
    setMistakeBank(updatedBank);

    const nextQueue = updatedBank.filter((item: MistakeBankItem) => {
      if (selectedSubject !== 'ALL' && item.subject !== selectedSubject) {
        return false;
      }
      if (selectedTopic !== 'ALL' && item.topic !== selectedTopic) {
        return false;
      }
      return true;
    });

    if (nextQueue.length === 0) {
      setIsReviewSessionActive(false);
      return;
    }

    setSessionQueue(nextQueue);
    setSessionAnswers({});
    setReviewSessionId(`rev-session-${Date.now()}`);
  };

  const hasActiveFilter =
    selectedSubject !== 'ALL' || selectedTopic !== 'ALL';

  const handleClearAllMistakes = () => {
    const updated = storageService.clearAllMistakes();
    setMistakeBank(updated);
    setSelectedSubject('ALL');
    setSelectedTopic('ALL');
    setIsReviewSessionActive(false);
    setSessionQueue([]);
    setSessionAnswers({});
    setShowClearConfirm(false);
    onMistakeCountChange();
  };

  const handleClearFilteredMistakes = () => {
    const idsToRemove = filteredMistakes.map((item) => item.questionId);
    const updated = storageService.clearMistakesByIds(idsToRemove);
    setMistakeBank(updated);
    setSelectedTopic('ALL');
    if (
      selectedSubject !== 'ALL' &&
      !updated.some((item) => item.subject === selectedSubject)
    ) {
      setSelectedSubject('ALL');
    }
    setIsReviewSessionActive(false);
    setSessionQueue([]);
    setSessionAnswers({});
    setShowClearConfirm(false);
    onMistakeCountChange();
  };

  const handleRemoveSingleMistake = (questionId: string) => {
    const updated = storageService.removeMistake(questionId);
    setMistakeBank(updated);
    if (
      selectedTopic !== 'ALL' &&
      !updated.some(
        (item) =>
          (selectedSubject === 'ALL' || item.subject === selectedSubject) &&
          item.topic === selectedTopic
      )
    ) {
      setSelectedTopic('ALL');
    }
    if (
      selectedSubject !== 'ALL' &&
      !updated.some((item) => item.subject === selectedSubject)
    ) {
      setSelectedSubject('ALL');
    }
    if (updated.length === 0) {
      setShowClearConfirm(false);
    }
    onMistakeCountChange();
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Banner & Spaced Repetition Rule Explanation */}
      <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-white/10">
          <div className="space-y-1">
            <span className="text-xs font-extrabold uppercase tracking-wider text-red-700 dark:text-red-400">
              Spaced-Repetition Mistake Bank
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white">
              Clear My Mistakes ({mistakeBank.length} Questions Need Review)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-2xl">
              Every incorrect or unanswered CBT question is automatically
              captured here. Answer a question correctly{' '}
              <strong className="text-zinc-800 dark:text-zinc-200">
                twice in separate review sessions (2/2)
              </strong>{' '}
              to permanently clear it from your Mistake Bank.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!isReviewSessionActive ? (
              <>
                <button
                  type="button"
                  disabled={filteredMistakes.length === 0}
                  onClick={() =>
                    handleStartTargetedReview(selectedSubject, selectedTopic)
                  }
                  className="liquid-btn-primary inline-flex items-center gap-2 px-5 py-3 rounded-2xl disabled:opacity-50 text-xs sm:text-sm font-extrabold"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    Practice{' '}
                    {selectedSubject === 'ALL' && selectedTopic === 'ALL'
                      ? `All Mistakes (${mistakeBank.length})`
                      : `Filtered Mistakes (${filteredMistakes.length})`}
                  </span>
                </button>
                {mistakeBank.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowClearConfirm((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 text-xs sm:text-sm font-extrabold transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Clear All Mistakes</span>
                  </button>
                )}
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartNextSpacedSession}
                  className="liquid-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Start Review Session #2</span>
                </button>
                <BackButton
                  variant="compact"
                  label="Back to Mistakes"
                  onClick={() => setIsReviewSessionActive(false)}
                />
                {mistakeBank.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowClearConfirm((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 text-xs font-extrabold transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear All Mistakes</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Inline Confirmation Bar for Clearing Mistakes */}
        {showClearConfirm && mistakeBank.length > 0 && (
          <div
            role="alertdialog"
            aria-label="Confirm clearing mistakes"
            className="p-4 rounded-2xl bg-red-50 dark:bg-red-500/12 border border-red-300 dark:border-red-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="text-xs text-red-700 dark:text-red-400 space-y-0.5">
                <p className="font-extrabold">
                  Clear all {mistakeBank.length}{' '}
                  {mistakeBank.length === 1 ? 'mistake' : 'mistakes'}? This
                  cannot be undone.
                </p>
                {hasActiveFilter &&
                  filteredMistakes.length > 0 &&
                  filteredMistakes.length < mistakeBank.length && (
                    <p className="text-red-700 dark:text-red-300">
                      You can clear just the {filteredMistakes.length} filtered{' '}
                      {filteredMistakes.length === 1 ? 'question' : 'questions'}{' '}
                      or wipe your entire Mistake Bank ({mistakeBank.length}{' '}
                      total).
                    </p>
                  )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="liquid-btn-ghost px-3.5 py-2 rounded-xl text-xs font-extrabold"
              >
                Cancel
              </button>
              {hasActiveFilter &&
                filteredMistakes.length > 0 &&
                filteredMistakes.length < mistakeBank.length && (
                  <button
                    type="button"
                    onClick={handleClearFilteredMistakes}
                    className="px-3.5 py-2 rounded-xl bg-red-50 dark:bg-red-500/20 hover:bg-red-100 dark:hover:bg-red-500/30 border border-red-300 dark:border-red-500/40 text-xs font-extrabold text-red-700 dark:text-red-400 transition-colors"
                  >
                    Clear Filtered ({filteredMistakes.length})
                  </button>
                )}
              <button
                type="button"
                onClick={handleClearAllMistakes}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 dark:bg-red-500 hover:bg-red-700 dark:hover:bg-red-400 text-white text-xs font-extrabold transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Yes, Clear All</span>
              </button>
            </div>
          </div>
        )}

        {/* 2. Most Missed Topics Analytics Strip */}
        {mostMissedTopics.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                <span>Most Missed Topics (Click to Practice Topic)</span>
              </span>
              {(selectedSubject !== 'ALL' || selectedTopic !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubject('ALL');
                    setSelectedTopic('ALL');
                  }}
                  className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 hover:underline"
                >
                  Reset Filters (Show All {mistakeBank.length})
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {mostMissedTopics.slice(0, 8).map((item: MistakeTopicAggregate) => {
                const isSelected =
                  selectedSubject === item.subject &&
                  selectedTopic === item.topic;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setSelectedSubject(item.subject);
                      setSelectedTopic(item.topic);
                    }}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold transition-all flex items-center gap-2 ${
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-500/20 text-zinc-950 dark:text-white border-emerald-300 dark:border-emerald-500/60 shadow-sm shadow-emerald-500/15'
                        : 'bg-red-50 dark:bg-red-500/10 border-red-300 dark:border-red-500/25 text-zinc-800 dark:text-zinc-200 hover:border-red-400 dark:hover:border-red-500/50 hover:bg-red-100 dark:hover:bg-red-500/15'
                    }`}
                  >
                    <span>{item.shortTopic}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                        isSelected
                          ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C]'
                          : 'bg-red-100 dark:bg-red-500/80 text-red-700 dark:text-white'
                      }`}
                    >
                      {item.totalMissOccurrences}{' '}
                      {item.totalMissOccurrences === 1 ? 'mistake' : 'mistakes'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Targeted Practice Filters (By Subject & By Topic) */}
        {mistakeBank.length > 0 && (
          <div className="grid sm:grid-cols-2 gap-3.5 pt-3 border-t border-zinc-200 dark:border-white/10">
            <div>
              <label
                htmlFor="mistake-subject-filter"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
              >
                <Filter className="w-3 h-3 inline mr-1" />
                Filter Mistakes by Subject
              </label>
              <select
                id="mistake-subject-filter"
                value={selectedSubject}
                onChange={(e) => {
                  setSelectedSubject(e.target.value);
                  setSelectedTopic('ALL');
                }}
                className="liquid-input w-full px-3.5 py-2.5 rounded-xl text-xs font-extrabold"
              >
                <option value="ALL">
                  All Subjects ({mistakeBank.length} Questions)
                </option>
                {availableSubjects.map((subj: string) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="mistake-topic-filter"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
              >
                <Filter className="w-3 h-3 inline mr-1" />
                Filter Mistakes by Topic
              </label>
              <select
                id="mistake-topic-filter"
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                className="liquid-input w-full px-3.5 py-2.5 rounded-xl text-xs font-extrabold"
              >
                <option value="ALL">
                  All Topics ({availableTopics.length} Topics)
                </option>
                {availableTopics.map((top: string) => (
                  <option key={top} value={top}>
                    {top}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </section>

      {/* 4. Empty / Zero-Mistakes Celebration State */}
      {mistakeBank.length === 0 && (
        <section className="liquid-glass-elevated border-emerald-300 dark:border-emerald-500/30 rounded-3xl p-10 text-center space-y-4 max-w-2xl mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/15">
            <Award className="w-7 h-7" />
          </div>
          <h3 className="text-xl font-extrabold text-zinc-950 dark:text-white">
            All caught up! No mistakes to review.
          </h3>
          <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
            Your Mistake Bank is 100% clear. Any question you miss or leave
            unanswered in future CBT examinations will automatically appear here
            for spaced-repetition mastery.
          </p>
        </section>
      )}

      {/* 5. ACTIVE SPACED-REPETITION REVIEW SESSION PLAYER */}
      {isReviewSessionActive && sessionQueue.length > 0 && (
        <section className="liquid-glass-matte border-emerald-300 dark:border-emerald-500/30 rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Active Spaced-Repetition Review Session
              </span>
              <h3 className="text-lg font-extrabold text-zinc-950 dark:text-white tabular-nums">
                Answered {Object.keys(sessionAnswers).length} of{' '}
                {sessionQueue.length} Review Questions
              </h3>
            </div>

            <button
              type="button"
              onClick={handleStartNextSpacedSession}
              className="liquid-btn-cobalt inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Launch Next Separate Review Session →</span>
            </button>
          </div>

          <div className="space-y-4">
            {sessionQueue.map((item: MistakeBankItem, idx: number) => {
              const q = item.question;
              const attempt = sessionAnswers[item.questionId];

              return (
                <div
                  key={item.questionId}
                  className={`p-5 rounded-2xl border space-y-4 ${
                    attempt?.graduated
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/60'
                      : attempt?.isCorrect
                      ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/35'
                      : attempt && !attempt.isCorrect
                      ? 'bg-red-50 dark:bg-red-500/10 border-red-300 dark:border-red-500/45'
                      : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-extrabold">
                        {item.classLevel} • {item.subject}
                      </span>
                      <span className="text-xs font-extrabold text-zinc-800 dark:text-zinc-200">
                        Review #{idx + 1} • {item.topic.split(':')[0]}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="px-2.5 py-0.5 rounded-full bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 text-[11px] font-extrabold">
                        Missed {item.timesMissed}x
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-zinc-50 dark:bg-white/[0.07] border border-zinc-200 dark:border-white/15 text-zinc-800 dark:text-zinc-200 text-[11px] font-extrabold">
                        Spaced Streak:{' '}
                        {attempt
                          ? attempt.consecutiveCount
                          : item.consecutiveCorrectReviews}
                        /2
                      </span>
                    </div>
                  </div>

                  <p className="text-sm sm:text-base font-bold text-zinc-950 dark:text-white whitespace-pre-line">
                    <MathText text={q.questionText} />
                  </p>

                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {(['A', 'B', 'C', 'D'] as CBTOptionKey[]).map((key) => {
                      const isPicked = attempt?.selected === key;
                      const isRight = key === q.correctOption;
                      const showResult = Boolean(attempt);

                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={showResult}
                          onClick={() =>
                            handleSelectReviewOption(item.questionId, key)
                          }
                          className={`p-3.5 rounded-xl border text-left text-xs font-bold transition-all flex items-center justify-between gap-2.5 ${
                            showResult && isRight
                              ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/70 text-emerald-700 dark:text-emerald-300'
                              : showResult && isPicked && !isRight
                              ? 'bg-red-50 dark:bg-red-500/20 border-red-300 dark:border-red-500/70 text-red-700 dark:text-red-400'
                              : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] hover:border-emerald-400 dark:hover:border-emerald-500/40'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-extrabold">
                              {key}.
                            </span>
                            <span>
                              <MathText text={q.options[key]} />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {attempt && (
                    <div className="p-4 rounded-2xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {attempt.graduated ? (
                          <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="w-4 h-4" />
                            Review Session #2 Complete (2/2 Correct) — Removed
                            from Mistake Bank!
                          </span>
                        ) : attempt.isCorrect ? (
                          <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="w-4 h-4" />
                            Review Session #1 Complete (1/2 Correct) — Answer
                            correctly once more in the next review session to
                            clear!
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-extrabold text-red-700 dark:text-red-400">
                            <XCircle className="w-4 h-4" />
                            Incorrect ({attempt.selected}) • Spaced-repetition
                            counter reset to 0/2.
                          </span>
                        )}
                      </div>
                      <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                        <strong className="text-emerald-700 dark:text-emerald-300">
                          Explanation:{' '}
                        </strong>
                        <MathText text={q.explanation} />
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. MISTAKE BANK LIST (Subject, Topic, Question, Times Missed, Last Attempted Date) */}
      {!isReviewSessionActive && filteredMistakes.length > 0 && (
        <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-white/10">
            <h3 className="text-base font-extrabold text-zinc-950 dark:text-white">
              Outstanding Mistake Bank Queue ({filteredMistakes.length})
            </h3>
            <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
              Requires 2 consecutive correct review sessions to clear
            </span>
          </div>

          <div className="space-y-3.5">
            {filteredMistakes.map((item: MistakeBankItem) => {
              const id = item.questionId;
              const isExplaining = Boolean(loadingExplainIds[id]);
              const aiBreakdown = aiExplanations[id];
              const explainError = explainErrors[id];
              const isExpanded = Boolean(expandedExplainIds[id]);

              return (
                <div
                  key={id}
                  className="p-5 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 hover:border-zinc-300 dark:hover:border-white/20 transition-colors space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-extrabold">
                        {item.classLevel} • {item.subject}
                      </span>
                      <span className="text-xs font-extrabold text-zinc-800 dark:text-zinc-200">
                        {item.topic}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 tabular-nums">
                      <span className="px-2.5 py-0.5 rounded-full bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 text-[11px] font-extrabold">
                        Missed {item.timesMissed}{' '}
                        {item.timesMissed === 1 ? 'Time' : 'Times'}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                          item.consecutiveCorrectReviews === 1
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                            : 'bg-zinc-50 dark:bg-white/[0.06] border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        Review Progress: {item.consecutiveCorrectReviews}/2
                        Correct
                      </span>
                      <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                        Last Attempted: {item.lastAttemptedDateLabel}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm font-bold text-zinc-950 dark:text-white leading-relaxed whitespace-pre-line">
                    <MathText text={item.question.questionText} />
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-zinc-200 dark:border-white/10 text-xs">
                    <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                      Status:{' '}
                      <strong className="text-red-700 dark:text-red-400 capitalize">
                        {item.failureReason === 'unanswered'
                          ? 'Left Unanswered'
                          : `Selected Option ${item.lastSelectedOption}`}
                      </strong>
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRemoveSingleMistake(id)}
                        title="Mark this question mastered and remove it from your Mistake Bank"
                        className="liquid-btn-ghost inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold hover:border-emerald-400 dark:hover:border-emerald-500/40 hover:text-emerald-700 dark:hover:text-emerald-300"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Mastered</span>
                      </button>

                      <button
                        type="button"
                        disabled={hasProAccess && isExplaining}
                        onClick={() => {
                          if (!hasProAccess) {
                            onTriggerUpgrade?.(
                              'Gemini AI Teacher Explanations',
                              'Get step-by-step AI Teacher breakdowns, Common Exam Traps, and Key Exam Rules for every question in your Mistake Bank. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
                            );
                            return;
                          }
                          handleExplainMistakeItem(item);
                        }}
                        className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold disabled:opacity-60 hover:border-emerald-400 dark:hover:border-emerald-500/45"
                      >
                        {!hasProAccess ? (
                          <>
                            <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Explain Topic</span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase">
                              PRO
                            </span>
                          </>
                        ) : isExplaining ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600 dark:text-emerald-400" />
                            <span>Generating Gemini Teacher Breakdown...</span>
                          </>
                        ) : aiBreakdown ? (
                          <>
                            <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>
                              {isExpanded
                                ? 'Hide Breakdown'
                                : 'Show Breakdown'}
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Explain Topic</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!hasProAccess) {
                            onTriggerUpgrade?.(
                              'NaijaPass Study Assistant',
                              'Turn missed questions into structured topic lectures, flashcards, and mastery quizzes inside Study Assistant. Unlock with Weekly Pro (₦1,000) or invite a friend for +1 Hour Free Pro.'
                            );
                            return;
                          }
                          handleReviewTopicInStudyAssistant(item);
                        }}
                        className="liquid-btn-cobalt inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold"
                      >
                        {!hasProAccess ? (
                          <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        ) : (
                          <BookOpen className="w-3.5 h-3.5" />
                        )}
                        <span>Review This Topic</span>
                        {!hasProAccess && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase">
                            PRO
                          </span>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Inline Loading Banner */}
                  {isExplaining && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/30 flex items-center gap-2.5 text-xs font-bold text-emerald-950 dark:text-zinc-100">
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        Generating Gemini Teacher Breakdown for {item.subject} —{' '}
                        {item.topic}...
                      </span>
                    </div>
                  )}

                  {/* Inline Error Banner + Retry Button */}
                  {!isExplaining && explainError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-300 dark:border-red-500/30 flex flex-wrap items-center justify-between gap-2.5 text-xs text-red-900 dark:text-red-300"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                        <span className="font-semibold leading-relaxed">
                          {explainError}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleExplainMistakeItem(item, true)}
                        className="px-3 py-1.5 rounded-lg bg-red-600 dark:bg-red-500 hover:bg-red-700 dark:hover:bg-red-400 text-white font-extrabold text-[11px] shrink-0 transition-colors"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {/* Expandable Inline Gemini Teacher Deep Breakdown */}
                  {!isExplaining && aiBreakdown && isExpanded && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#121216] border border-emerald-300 dark:border-emerald-500/35 space-y-4 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-zinc-200 dark:border-white/10">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Gemini Teacher Deep Breakdown</span>
                        </span>
                        <span className="text-[10px] font-extrabold text-zinc-500 dark:text-zinc-400">
                          Correct Answer: Option {item.question.correctOption}
                        </span>
                      </div>

                      <div className="max-h-[68vh] overflow-y-auto pr-1">
                        <RichExplanationRenderer
                          content={aiBreakdown.explanation}
                        />
                      </div>

                      {aiBreakdown.commonTrap && (
                        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 text-xs sm:text-sm text-amber-950 dark:text-zinc-100 leading-relaxed">
                          <strong className="font-extrabold text-amber-800 dark:text-amber-400">
                            Common Exam Trap:{' '}
                          </strong>
                          <MathText text={aiBreakdown.commonTrap} />
                        </div>
                      )}

                      {aiBreakdown.keyTakeaway && (
                        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/30 text-xs sm:text-sm text-emerald-950 dark:text-zinc-100 leading-relaxed">
                          <strong className="font-extrabold text-emerald-800 dark:text-emerald-400">
                            Key Exam Rule:{' '}
                          </strong>
                          <MathText text={aiBreakdown.keyTakeaway} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}