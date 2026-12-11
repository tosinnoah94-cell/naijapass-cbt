import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  XCircle,
  Filter,
  Award,
} from 'lucide-react';
import {
  CBTOptionKey,
  ClassLevelId,
  MistakeBankItem,
  MistakeTopicAggregate,
} from '../types';
import { storageService } from '../services/storageService';

interface MistakeBankPanelProps {
  onOpenInStudyAssistant: (
    classLevel: ClassLevelId,
    subject: string,
    topic: string
  ) => void;
  onMistakeCountChange: () => void;
}

export default function MistakeBankPanel({
  onOpenInStudyAssistant,
  onMistakeCountChange,
}: MistakeBankPanelProps) {
  const [mistakeBank, setMistakeBank] = useState<MistakeBankItem[]>(() =>
    storageService.getMistakeBank()
  );
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [selectedTopic, setSelectedTopic] = useState<string>('ALL');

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

  return (
    <div className="space-y-6">
      {/* 1. Header Banner & Spaced Repetition Rule Explanation */}
      <section className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="space-y-1">
            <span className="text-xs font-extrabold uppercase tracking-wider text-rose-600">
              Spaced-Repetition Mistake Bank
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-brand-navy">
              Clear My Mistakes ({mistakeBank.length} Questions Need Review)
            </h2>
            <p className="text-xs text-slate-500 max-w-2xl">
              Every incorrect or unanswered CBT question is automatically
              captured here. Answer a question correctly{' '}
              <strong>twice in separate review sessions (2/2)</strong> to
              permanently clear it from your Mistake Bank.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!isReviewSessionActive ? (
              <button
                type="button"
                disabled={filteredMistakes.length === 0}
                onClick={() =>
                  handleStartTargetedReview(selectedSubject, selectedTopic)
                }
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-brand-green hover:bg-brand-greenDark disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold shadow-xs transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  Practice{' '}
                  {selectedSubject === 'ALL' && selectedTopic === 'ALL'
                    ? `All Mistakes (${mistakeBank.length})`
                    : `Filtered Mistakes (${filteredMistakes.length})`}
                </span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartNextSpacedSession}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-xs font-extrabold transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Start Review Session #2</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsReviewSessionActive(false)}
                  className="px-4 py-2.5 rounded-xl bg-brand-bg border border-slate-200 text-xs font-extrabold text-brand-navy hover:bg-slate-200/70 transition-colors"
                >
                  Exit Review
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 2. Most Missed Topics Analytics Strip */}
        {mostMissedTopics.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-brand-navy flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-rose-600" />
                <span>Most Missed Topics (Click to Practice Topic)</span>
              </span>
              {(selectedSubject !== 'ALL' || selectedTopic !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubject('ALL');
                    setSelectedTopic('ALL');
                  }}
                  className="text-xs font-extrabold text-brand-green hover:underline"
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
                        ? 'bg-brand-navy text-white border-brand-navy shadow-2xs'
                        : 'bg-rose-50/70 border-rose-200/90 text-brand-navy hover:border-brand-navy'
                    }`}
                  >
                    <span>{item.shortTopic}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                        isSelected
                          ? 'bg-brand-green text-white'
                          : 'bg-rose-600 text-white'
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
          <div className="grid sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
            <div>
              <label
                htmlFor="mistake-subject-filter"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5"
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
                className="w-full px-3.5 py-2.5 rounded-xl bg-brand-bg border border-slate-200 text-xs font-extrabold text-brand-navy"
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
                className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5"
              >
                <Filter className="w-3 h-3 inline mr-1" />
                Filter Mistakes by Topic
              </label>
              <select
                id="mistake-topic-filter"
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-brand-bg border border-slate-200 text-xs font-extrabold text-brand-navy"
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
        <section className="bg-white rounded-3xl border-2 border-brand-green/40 p-10 text-center space-y-4 max-w-2xl mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-brand-green/15 text-brand-green flex items-center justify-center mx-auto">
            <Award className="w-7 h-7" />
          </div>
          <h3 className="text-xl font-extrabold text-brand-navy">
            Your Mistake Bank is 100% Clear!
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            You have zero outstanding mistakes requiring review. Any question
            you miss or leave unanswered in future CBT examinations will
            automatically appear here for spaced-repetition mastery.
          </p>
        </section>
      )}

      {/* 5. ACTIVE SPACED-REPETITION REVIEW SESSION PLAYER */}
      {isReviewSessionActive && sessionQueue.length > 0 && (
        <section className="bg-white rounded-3xl border-2 border-brand-green/40 p-6 space-y-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                Active Spaced-Repetition Review Session
              </span>
              <h3 className="text-lg font-extrabold text-brand-navy">
                Answered {Object.keys(sessionAnswers).length} of{' '}
                {sessionQueue.length} Review Questions
              </h3>
            </div>

            <button
              type="button"
              onClick={handleStartNextSpacedSession}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-green text-white text-xs font-extrabold transition-colors"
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
                  className={`p-5 rounded-2xl border-2 space-y-4 ${
                    attempt?.graduated
                      ? 'bg-brand-green/10 border-brand-green'
                      : attempt?.isCorrect
                      ? 'bg-emerald-50/60 border-brand-green/40'
                      : attempt && !attempt.isCorrect
                      ? 'bg-rose-50/50 border-rose-300'
                      : 'bg-brand-bg/50 border-slate-200/80'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-brand-navy text-white text-[10px] font-extrabold">
                        {item.classLevel} • {item.subject}
                      </span>
                      <span className="text-xs font-extrabold text-brand-navy">
                        Review #{idx + 1} • {item.topic.split(':')[0]}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-extrabold">
                        Missed {item.timesMissed}x
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-brand-navy/10 text-brand-navy text-[11px] font-extrabold">
                        Spaced Streak:{' '}
                        {attempt
                          ? attempt.consecutiveCount
                          : item.consecutiveCorrectReviews}
                        /2
                      </span>
                    </div>
                  </div>

                  <p className="text-sm sm:text-base font-bold text-slate-900">
                    {q.questionText}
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
                              ? 'bg-brand-green/15 border-brand-green text-brand-navy'
                              : showResult && isPicked && !isRight
                              ? 'bg-rose-100 border-rose-400 text-rose-900'
                              : 'bg-white border-slate-200 hover:border-brand-navy'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-extrabold">
                              {key}.
                            </span>
                            <span>{q.options[key]}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {attempt && (
                    <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {attempt.graduated ? (
                          <span className="inline-flex items-center gap-1.5 font-extrabold text-brand-green">
                            <CheckCircle2 className="w-4 h-4" />
                            Review Session #2 Complete (2/2 Correct) — Removed
                            from Mistake Bank!
                          </span>
                        ) : attempt.isCorrect ? (
                          <span className="inline-flex items-center gap-1.5 font-extrabold text-brand-green">
                            <CheckCircle2 className="w-4 h-4" />
                            Review Session #1 Complete (1/2 Correct) — Answer
                            correctly once more in the next review session to
                            clear!
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-extrabold text-rose-600">
                            <XCircle className="w-4 h-4" />
                            Incorrect ({attempt.selected}) • Spaced-repetition
                            counter reset to 0/2.
                          </span>
                        )}
                      </div>
                      <p className="text-slate-700 leading-relaxed">
                        <strong className="text-brand-navy">
                          Explanation:{' '}
                        </strong>
                        {q.explanation}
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
        <section className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="text-base font-extrabold text-brand-navy">
              Outstanding Mistake Bank Queue ({filteredMistakes.length})
            </h3>
            <span className="text-xs font-bold text-slate-500">
              Requires 2 consecutive correct review sessions to clear
            </span>
          </div>

          <div className="space-y-3.5">
            {filteredMistakes.map((item: MistakeBankItem) => (
              <div
                key={item.questionId}
                className="p-5 rounded-2xl bg-brand-bg/50 border border-slate-200/80 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-brand-navy text-white text-[10px] font-extrabold">
                      {item.classLevel} • {item.subject}
                    </span>
                    <span className="text-xs font-extrabold text-brand-navy">
                      {item.topic}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-extrabold">
                      Missed {item.timesMissed}{' '}
                      {item.timesMissed === 1 ? 'Time' : 'Times'}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                        item.consecutiveCorrectReviews === 1
                          ? 'bg-brand-green/15 text-brand-green'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      Review Progress: {item.consecutiveCorrectReviews}/2
                      Correct
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      Last Attempted: {item.lastAttemptedDateLabel}
                    </span>
                  </div>
                </div>

                <p className="text-sm font-bold text-slate-900 leading-relaxed">
                  {item.question.questionText}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70 text-xs">
                  <span className="font-semibold text-slate-600">
                    Status:{' '}
                    <strong className="text-rose-600 capitalize">
                      {item.failureReason === 'unanswered'
                        ? 'Left Unanswered'
                        : `Selected Option ${item.lastSelectedOption}`}
                    </strong>
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenInStudyAssistant(
                          item.classLevel,
                          item.subject,
                          item.topic
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-brand-navy hover:border-brand-navy font-extrabold transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-brand-green" />
                      <span>Explain Topic</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleStartTargetedReview(item.subject, item.topic)
                      }
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-brand-navy hover:bg-brand-green text-white font-extrabold transition-colors"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Review This Topic</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}