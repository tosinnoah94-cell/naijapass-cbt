import React, { useState, useMemo } from 'react';
import {
  FileUp,
  FileText,
  CheckCircle2,
  Trash2,
  AlertCircle,
  ShieldCheck,
  ShieldAlert,
  BookOpen,
  HelpCircle,
  AlertTriangle,
  Zap,
  Lightbulb,
  KeyRound,
  GraduationCap,
  GitCompare,
  Compass,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Calculator,
  FileCheck,
  Sparkles,
  Library,
} from 'lucide-react';
import {
  CBTQuestion,
  CBTOptionKey,
  ClassLevelId,
  DetectedDocumentTopic,
  DocumentExtractionDiagnostics,
  StudyAssistantContext,
  StudyFlashcard,
  StudySummaryRecord,
  SubjectLearningHierarchy,
  UploadedStudyFile,
} from '../types';
import { aiService } from '../services/AIService';
import {
  documentKnowledgeService,
  buildSubjectLearningHierarchy,
  TOPIC_CONFIDENCE_THRESHOLD,
} from '../services/documentKnowledgeService';
import { storageService } from '../services/storageService';

interface StudyAssistantPanelProps {
  initialContext?: StudyAssistantContext | null;
  onLaunchFullTopicCBT: (
    classLevel: ClassLevelId,
    subject: string,
    topic: string
  ) => void;
  onMasteryUpdated?: () => void;
}

type ActiveTabId =
  | 'hierarchy'
  | 'gemini-lecture'
  | 'flashcards'
  | 'cbt-quiz'
  | 'study-library';

type SelectionScopeType =
  | 'entire-document'
  | 'specific-topic'
  | 'specific-subtopic';

export default function StudyAssistantPanel(
  props: StudyAssistantPanelProps
) {
  const [geminiApiKey, setGeminiApiKey] = useState<string>(() =>
    aiService.getProviderApiKey('gemini')
  );
  const [showApiKeyConfig, setShowApiKeyConfig] = useState<boolean>(
    () => !aiService.hasConfiguredApiKey()
  );

  const [uploadedFiles, setUploadedFiles] = useState<UploadedStudyFile[]>(() =>
    storageService.getUploadedStudyFiles()
  );
  const [savedSummaries, setSavedSummaries] = useState<StudySummaryRecord[]>(
    () => aiService.getSavedStudyLibrary()
  );

  const [activeFile, setActiveFile] = useState<UploadedStudyFile | null>(null);
  const [diagnostics, setDiagnostics] =
    useState<DocumentExtractionDiagnostics | null>(null);
  const [rawTextInput, setRawTextInput] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectionScope, setSelectionScope] =
    useState<SelectionScopeType>('entire-document');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [selectedTopicTitle, setSelectedTopicTitle] = useState<string>('');
  const [selectedSubtopicTitle, setSelectedSubtopicTitle] =
    useState<string>('');

  const [completedTopicIds, setCompletedTopicIds] = useState<string[]>([]);
  const [currentNavigatorIndex, setCurrentNavigatorIndex] = useState<number>(0);
  const [viewAllStacked, setViewAllStacked] = useState<boolean>(true);
  const [expandedHierarchyTopicId, setExpandedHierarchyTopicId] =
    useState<string>('');

  const [activeTab, setActiveTab] = useState<ActiveTabId>('hierarchy');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [summaryRecord, setSummaryRecord] = useState<StudySummaryRecord | null>(
    null
  );
  const [flashcards, setFlashcards] = useState<StudyFlashcard[]>([]);
  const [flippedCardIds, setFlippedCardIds] = useState<string[]>([]);
  const [practiceQuestions, setPracticeQuestions] = useState<CBTQuestion[]>([]);
  const [practiceAnswers, setPracticeAnswers] = useState<
    Record<string, CBTOptionKey>
  >({});

  const clearGeneratedArtifacts = () => {
    setSummaryRecord(null);
    setFlashcards([]);
    setFlippedCardIds([]);
    setPracticeQuestions([]);
    setPracticeAnswers({});
    setCurrentNavigatorIndex(0);
    setErrorMessage(null);
  };

  const detectedTopicsList = useMemo<DetectedDocumentTopic[]>(() => {
    if (!activeFile) return [];
    return documentKnowledgeService
      .detectAllMajorTopicsInDocument(
        activeFile.content,
        activeFile.title,
        diagnostics?.pageCount || 1
      )
      .filter(
        (t) =>
          t.semanticValidationPassed !== false &&
          t.confidenceScore >= TOPIC_CONFIDENCE_THRESHOLD
      );
  }, [activeFile, diagnostics?.pageCount]);

  const learningHierarchy = useMemo<SubjectLearningHierarchy | null>(() => {
    if (!activeFile) return null;
    return buildSubjectLearningHierarchy(
      activeFile.content,
      activeFile.title,
      activeFile.detectedSubject || 'Academic Study',
      diagnostics?.pageCount || 1
    );
  }, [activeFile, diagnostics?.pageCount]);

  const progressPercentage = useMemo(() => {
    if (detectedTopicsList.length === 0) return 0;
    return Math.round(
      (completedTopicIds.length / detectedTopicsList.length) * 100
    );
  }, [completedTopicIds.length, detectedTopicsList.length]);

  const activeScopeLabel = useMemo(() => {
    if (!activeFile) return 'No document selected';
    if (selectionScope === 'entire-document') {
      return `Entire Document: ${activeFile.title}`;
    }
    if (selectionScope === 'specific-subtopic' && selectedSubtopicTitle) {
      return `Topic: ${selectedTopicTitle} → Subtopic: ${selectedSubtopicTitle}`;
    }
    return `Topic: ${selectedTopicTitle || activeFile.title}`;
  }, [
    activeFile,
    selectionScope,
    selectedTopicTitle,
    selectedSubtopicTitle,
  ]);

  const handleSaveApiKey = (val: string) => {
    setGeminiApiKey(val);
    aiService.setProviderApiKey('gemini', val);
    if (val.trim().length >= 10) {
      setErrorMessage(null);
    }
  };

  const handleToggleTopicCompleted = (topicId: string) => {
    setCompletedTopicIds((prev) => {
      const next = prev.includes(topicId)
        ? prev.filter((id) => id !== topicId)
        : [...prev, topicId];
      if (activeFile) {
        const updatedFile: UploadedStudyFile = {
          ...activeFile,
          completedTopicIds: next,
          content: activeFile.content.slice(0, 40000),
        };
        setUploadedFiles(storageService.saveUploadedStudyFile(updatedFile));
      }
      return next;
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    clearGeneratedArtifacts();

    const { fileRecord, diagnostics: diag } =
      await documentKnowledgeService.extractDocumentContent(file);

    setActiveFile(fileRecord);
    setDiagnostics(diag);
    setCompletedTopicIds(fileRecord.completedTopicIds || []);
    const firstTopic = fileRecord.allDetectedTopics?.[0];
    setExpandedHierarchyTopicId(firstTopic?.id || '');
    setSelectionScope('entire-document');
    setSelectedTopicId(firstTopic?.id || '');
    setSelectedTopicTitle(firstTopic?.title || '');
    setSelectedSubtopicTitle('');
    setActiveTab('hierarchy');

    if (!diag.passed) {
      setErrorMessage(diag.failureReason || 'Document extraction failed.');
      setIsProcessing(false);
      return;
    }

    const storageCopy: UploadedStudyFile = {
      ...fileRecord,
      content: fileRecord.content.slice(0, 40000),
    };
    const savedList = storageService.saveUploadedStudyFile(storageCopy);
    setUploadedFiles(savedList);
    setIsProcessing(false);
  };

  const handleVerifyPastedText = () => {
    clearGeneratedArtifacts();

    const { fileRecord, diagnostics: diag } =
      documentKnowledgeService.createVerifiedTextDocument(
        rawTextInput,
        'Study Notes'
      );

    setActiveFile(fileRecord);
    setDiagnostics(diag);
    setCompletedTopicIds([]);
    const firstTopic = fileRecord.allDetectedTopics?.[0];
    setExpandedHierarchyTopicId(firstTopic?.id || '');
    setSelectionScope('entire-document');
    setSelectedTopicId(firstTopic?.id || '');
    setSelectedTopicTitle(firstTopic?.title || '');
    setSelectedSubtopicTitle('');
    setActiveTab('hierarchy');

    if (!diag.passed) {
      setErrorMessage(diag.failureReason || 'Document extraction failed.');
      return;
    }

    const savedList = storageService.saveUploadedStudyFile(fileRecord);
    setUploadedFiles(savedList);
  };

  const handleSendToGeminiTeacher = async (overrideScope?: {
    scope: SelectionScopeType;
    topicId?: string;
    topicTitle?: string;
    subtopicTitle?: string;
  }) => {
    if (!activeFile || !diagnostics?.passed) {
      setErrorMessage('Please upload a readable document first.');
      return;
    }

    if (!aiService.hasConfiguredApiKey()) {
      setShowApiKeyConfig(true);
      setErrorMessage(
        'Please enter your Google Gemini API key above so Gemini can teach your selected content.'
      );
      return;
    }

    const effectiveScope = overrideScope?.scope || selectionScope;
    const effectiveTopicId = overrideScope?.topicId ?? selectedTopicId;
    const effectiveTopicTitle = overrideScope?.topicTitle ?? selectedTopicTitle;
    const effectiveSubtopicTitle =
      overrideScope?.subtopicTitle ?? selectedSubtopicTitle;

    if (overrideScope) {
      setSelectionScope(effectiveScope);
      setSelectedTopicId(effectiveTopicId);
      setSelectedTopicTitle(effectiveTopicTitle);
      setSelectedSubtopicTitle(effectiveSubtopicTitle);
    }

    try {
      setIsProcessing(true);
      setErrorMessage(null);

      const fileWithFreshTopics: UploadedStudyFile = {
        ...activeFile,
        allDetectedTopics: detectedTopicsList,
        learningHierarchy: learningHierarchy || undefined,
      };

      const summary = await aiService.summariseNotes({
        rawNotesText: fileWithFreshTopics.content,
        uploadedFile: fileWithFreshTopics,
        scope: effectiveScope,
        targetTopicId: effectiveTopicId,
        targetTopicTitle: effectiveTopicTitle,
        targetSubtopicTitle: effectiveSubtopicTitle,
      });

      setSummaryRecord(summary);
      setSavedSummaries(aiService.saveToStudyLibrary(summary));
      setCurrentNavigatorIndex(0);
      setViewAllStacked(true);
      setActiveTab('gemini-lecture');

      if (effectiveTopicId && !completedTopicIds.includes(effectiveTopicId)) {
        handleToggleTopicCompleted(effectiveTopicId);
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to reach Gemini API. Check your API key and connection.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleGenerateGeminiFlashcards = async () => {
    if (!activeFile || !diagnostics?.passed) return;
    if (!aiService.hasConfiguredApiKey()) {
      setShowApiKeyConfig(true);
      setErrorMessage(
        'Please enter your Google Gemini API key above to generate flashcards with Gemini.'
      );
      return;
    }

    try {
      setIsProcessing(true);
      setErrorMessage(null);
      const cards = await aiService.generateFlashcards(
        {
          classLevel: 'SS3',
          subject: activeFile.detectedSubject || activeFile.title,
          topic:
            selectedSubtopicTitle || selectedTopicTitle || activeFile.title,
        },
        {
          sourceFile: activeFile,
          count: 8,
          scope: selectionScope,
          targetTopicId: selectedTopicId,
          targetTopicTitle: selectedTopicTitle,
          targetSubtopicTitle: selectedSubtopicTitle,
        }
      );
      setFlashcards(cards);
      setFlippedCardIds([]);
      setActiveTab('flashcards');
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gemini Flashcard generation error.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleGenerateGeminiCBTQuestions = async () => {
    if (!activeFile || !diagnostics?.passed) return;
    if (!aiService.hasConfiguredApiKey()) {
      setShowApiKeyConfig(true);
      setErrorMessage(
        'Please enter your Google Gemini API key above to generate CBT questions with Gemini.'
      );
      return;
    }

    try {
      setIsProcessing(true);
      setErrorMessage(null);
      const questions = await aiService.generatePracticeQuestions(
        {
          classLevel: 'SS3',
          subject: activeFile.detectedSubject || activeFile.title,
          topic:
            selectedSubtopicTitle || selectedTopicTitle || activeFile.title,
        },
        {
          sourceFile: activeFile,
          count: 6,
          scope: selectionScope,
          targetTopicId: selectedTopicId,
          targetTopicTitle: selectedTopicTitle,
          targetSubtopicTitle: selectedSubtopicTitle,
        }
      );
      setPracticeQuestions(questions);
      setPracticeAnswers({});
      setActiveTab('cbt-quiz');
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gemini CBT generation error.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSelectCBTOption = (q: CBTQuestion, pickedKey: CBTOptionKey) => {
    setPracticeAnswers((prev) => ({
      ...prev,
      [q.id]: pickedKey,
    }));

    if (pickedKey !== q.correctOption) {
      aiService.recordMistakeQuestion(q, pickedKey);
      props.onMasteryUpdated?.();
    }
  };

  const lecturerGuide = summaryRecord?.lecturerGuide;
  const lessons = lecturerGuide?.topicLessons || [];
  const activeLesson =
    lessons[Math.min(currentNavigatorIndex, Math.max(0, lessons.length - 1))];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* 1. PLATFORM ARCHITECTURE HEADER & GEMINI API CONNECTION */}
      <section className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-brand-navy text-white flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-brand-green" />
            </div>
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand-green">
                NaijaPass Learning Platform • Powered by Google Gemini API
              </span>
              <h1 className="text-lg font-extrabold text-brand-navy">
                Hierarchical Document Navigation & Live Gemini Teacher
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('study-library')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
                activeTab === 'study-library'
                  ? 'bg-brand-navy text-white border-brand-navy'
                  : 'bg-brand-bg border-slate-200 text-brand-navy hover:border-brand-navy'
              }`}
            >
              <Library className="w-3.5 h-3.5 text-brand-green" />
              <span>Study Library ({savedSummaries.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setShowApiKeyConfig((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
                geminiApiKey.trim().length >= 10
                  ? 'bg-emerald-50 border-brand-green/40 text-brand-green'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>
                {geminiApiKey.trim().length >= 10
                  ? 'Gemini API Key Connected ✓'
                  : 'Connect Gemini API Key'}
              </span>
            </button>
          </div>
        </div>

        {showApiKeyConfig && (
          <div className="p-4 rounded-2xl bg-brand-bg/70 border border-slate-200 space-y-2">
            <label className="block text-xs font-extrabold text-brand-navy">
              Google Gemini API Key (Used directly for all teaching, flashcards
              & CBT generation via <code>gemini-2.5-flash</code>):
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="password"
                value={geminiApiKey}
                onChange={(e) => handleSaveApiKey(e.target.value)}
                placeholder="Paste your Google Gemini API key (AIzaSy...) or set VITE_GEMINI_API_KEY in .env"
                className="flex-1 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => setShowApiKeyConfig(false)}
                className="px-4 py-2 rounded-xl bg-brand-navy text-white text-xs font-extrabold"
              >
                Save Key
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 2. STEP 1: UPLOAD DOCUMENT & EXTRACT TEXT */}
      <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
        <div className="space-y-1">
          <h2 className="text-base font-extrabold text-brand-navy">
            Step 1: Upload Study Document (PDF, TXT, or Markdown)
          </h2>
          <p className="text-xs text-slate-500">
            NaijaPass extracts the text page-by-page using{' '}
            <code>pdfjs-dist</code> and organizes it into a navigable{' '}
            <strong>Subject → Topic → Subtopic</strong> hierarchy so you can
            send any section directly to <strong>Gemini</strong>.
          </p>
        </div>

        <label className="block border-2 border-dashed border-brand-green/50 hover:border-brand-green rounded-3xl p-6 text-center cursor-pointer bg-brand-green/5 transition-colors space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-brand-green text-white flex items-center justify-center mx-auto">
            <FileUp className="w-5 h-5" />
          </div>
          <p className="text-sm font-extrabold text-brand-navy">
            {isProcessing
              ? 'Processing with Gemini / pdfjs-dist...'
              : 'Click to upload a PDF, TXT, or Markdown file'}
          </p>
          <input
            type="file"
            accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
            onChange={handleFileUpload}
            className="hidden"
          />
        </label>

        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <label
            htmlFor="direct-text-verification-input"
            className="block text-xs font-extrabold text-brand-navy"
          >
            Or paste study notes directly:
          </label>
          <textarea
            id="direct-text-verification-input"
            rows={3}
            value={rawTextInput}
            onChange={(e) => setRawTextInput(e.target.value)}
            placeholder="Paste your notes here..."
            className="w-full p-3.5 rounded-2xl bg-brand-bg/60 border border-slate-200 text-xs sm:text-sm text-slate-800 focus:bg-white"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleVerifyPastedText}
              disabled={rawTextInput.trim().length === 0}
              className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-green disabled:opacity-50 text-white text-xs font-extrabold transition-colors"
            >
              Extract & Build Hierarchy
            </button>
          </div>
        </div>
      </section>

      {/* ERROR / API KEY ALERT */}
      {errorMessage && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-100 border border-rose-300 text-rose-900 flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <span className="font-extrabold block text-sm">
              Action Required
            </span>
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* 3. STEP 2 & 3: HIERARCHICAL NAVIGATION & SCOPE SELECTION */}
      {diagnostics && activeFile && (
        <section
          className={`rounded-3xl border-2 p-6 shadow-2xs space-y-6 ${
            diagnostics.passed
              ? 'bg-white border-brand-green/50'
              : 'bg-rose-50/70 border-rose-300'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
            <div className="flex items-center gap-2.5">
              {diagnostics.passed ? (
                <ShieldCheck className="w-6 h-6 text-brand-green shrink-0" />
              ) : (
                <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0" />
              )}
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  {activeFile.fileName} • {diagnostics.pageCount} Page(s) •{' '}
                  {diagnostics.wordCount.toLocaleString()} Words Extracted
                </span>
                <h2 className="text-lg font-extrabold text-brand-navy">
                  Subject:{' '}
                  {learningHierarchy?.subject || activeFile.detectedSubject} (
                  {detectedTopicsList.length} Topics Indexed)
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-brand-green">
                Progress: {completedTopicIds.length}/{detectedTopicsList.length}{' '}
                ({progressPercentage}%)
              </span>
            </div>
          </div>

          {diagnostics.passed && learningHierarchy && (
            <>
              {/* STEP 2: CHOOSE SCOPE TO SEND TO GEMINI */}
              <div className="p-5 rounded-2xl bg-brand-navy text-white space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand-green">
                      Step 2: Select Learning Scope to Send to Gemini
                    </span>
                    <h3 className="text-base font-extrabold mt-0.5">
                      Active Scope: {activeScopeLabel}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 bg-white/10 p-1.5 rounded-xl border border-white/15">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectionScope('entire-document');
                        setSelectedSubtopicTitle('');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                        selectionScope === 'entire-document'
                          ? 'bg-brand-green text-white'
                          : 'text-slate-200 hover:text-white'
                      }`}
                    >
                      1. Entire Document
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectionScope('specific-topic');
                        if (!selectedTopicTitle && detectedTopicsList[0]) {
                          setSelectedTopicId(detectedTopicsList[0].id);
                          setSelectedTopicTitle(detectedTopicsList[0].title);
                        }
                        setSelectedSubtopicTitle('');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                        selectionScope === 'specific-topic'
                          ? 'bg-brand-green text-white'
                          : 'text-slate-200 hover:text-white'
                      }`}
                    >
                      2. Specific Topic
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectionScope('specific-subtopic');
                        const firstT = learningHierarchy.topics[0];
                        if (!selectedTopicTitle && firstT) {
                          setSelectedTopicId(firstT.id);
                          setSelectedTopicTitle(firstT.title);
                        }
                        if (!selectedSubtopicTitle && firstT?.subtopics[0]) {
                          setSelectedSubtopicTitle(firstT.subtopics[0].title);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                        selectionScope === 'specific-subtopic'
                          ? 'bg-brand-green text-white'
                          : 'text-slate-200 hover:text-white'
                      }`}
                    >
                      3. Specific Subtopic
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/15">
                  <p className="text-xs text-slate-300">
                    Sends the selected content slice directly to{' '}
                    <code>gemini-2.5-flash</code> for live reasoning:
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSendToGeminiTeacher()}
                      disabled={isProcessing}
                      className="px-5 py-2.5 rounded-xl bg-brand-green hover:bg-brand-greenDark disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold transition-all flex items-center gap-2 shadow-sm"
                    >
                      <GraduationCap className="w-4 h-4" />
                      <span>
                        {isProcessing
                          ? 'Gemini is Teaching...'
                          : '🎓 Teach Selected Scope with Gemini'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerateGeminiFlashcards}
                      disabled={isProcessing}
                      className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white border border-white/15 text-xs font-extrabold transition-all"
                    >
                      🎴 Gemini Flashcards
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerateGeminiCBTQuestions}
                      disabled={isProcessing}
                      className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white border border-white/15 text-xs font-extrabold transition-all"
                    >
                      📝 Gemini CBT Quiz
                    </button>
                  </div>
                </div>
              </div>

              {/* HIERARCHICAL NAVIGATION TREE */}
              <div className="p-5 rounded-3xl bg-brand-bg/60 border border-slate-200/90 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green flex items-center gap-1.5">
                      <GitBranch className="w-4 h-4" />
                      <span>
                        Hierarchical Document Navigation (Click Any Topic or
                        Subtopic to Teach with Gemini)
                      </span>
                    </span>
                    <p className="text-xs text-slate-600 mt-0.5">
                      <strong>Subject:</strong> {learningHierarchy.subject} ➔{' '}
                      <strong>Topic</strong> ➔ <strong>Subtopic</strong> ➔{' '}
                      <strong>Concept</strong> ➔ <strong>Formula</strong> ➔{' '}
                      <strong>Worked Example</strong>
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {learningHierarchy.topics.map((topicNode, tIdx) => {
                    const isExpanded =
                      expandedHierarchyTopicId === topicNode.id ||
                      (!expandedHierarchyTopicId && tIdx === 0);
                    const isTopicSelected =
                      selectionScope !== 'entire-document' &&
                      selectedTopicId === topicNode.id;

                    return (
                      <div
                        key={topicNode.id}
                        className={`rounded-2xl bg-white border-2 overflow-hidden shadow-2xs transition-all ${
                          isTopicSelected
                            ? 'border-brand-green'
                            : 'border-slate-200/90'
                        }`}
                      >
                        <div className="p-4 bg-brand-navy text-white flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedHierarchyTopicId(
                                isExpanded ? '' : topicNode.id
                              );
                              setSelectionScope('specific-topic');
                              setSelectedTopicId(topicNode.id);
                              setSelectedTopicTitle(topicNode.title);
                              setSelectedSubtopicTitle('');
                            }}
                            className="text-left flex items-center gap-2.5"
                          >
                            <span className="px-2 py-0.5 rounded bg-brand-green text-white text-[10px] font-extrabold uppercase">
                              Topic {tIdx + 1} • {topicNode.academicCategory}
                            </span>
                            <span className="text-sm font-extrabold">
                              {topicNode.title}
                            </span>
                          </button>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isProcessing}
                              onClick={() =>
                                handleSendToGeminiTeacher({
                                  scope: 'specific-topic',
                                  topicId: topicNode.id,
                                  topicTitle: topicNode.title,
                                  subtopicTitle: '',
                                })
                              }
                              className="px-3 py-1.5 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-xs font-extrabold transition-colors"
                            >
                              🎓 Teach Topic with Gemini
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedHierarchyTopicId(
                                  isExpanded ? '' : topicNode.id
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-bold text-slate-200"
                            >
                              {isExpanded ? 'Hide ▲' : 'Subtopics ▼'}
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="p-4 sm:p-5 space-y-4 bg-white text-xs">
                            <div className="pl-3 border-l-2 border-brand-navy space-y-2">
                              <span className="font-extrabold uppercase tracking-wider text-brand-navy block">
                                ├─ Subtopics (Click any Subtopic to send directly
                                to Gemini):
                              </span>
                              <div className="grid sm:grid-cols-2 gap-2">
                                {topicNode.subtopics.map((sub) => {
                                  const isSubSelected =
                                    selectionScope === 'specific-subtopic' &&
                                    selectedSubtopicTitle === sub.title;
                                  return (
                                    <div
                                      key={sub.id}
                                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                                        isSubSelected
                                          ? 'bg-brand-green/10 border-brand-green'
                                          : 'bg-brand-bg/60 border-slate-200'
                                      }`}
                                    >
                                      <span className="font-bold text-brand-navy">
                                        {sub.title}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={isProcessing}
                                        onClick={() =>
                                          handleSendToGeminiTeacher({
                                            scope: 'specific-subtopic',
                                            topicId: topicNode.id,
                                            topicTitle: topicNode.title,
                                            subtopicTitle: sub.title,
                                          })
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-brand-navy hover:bg-brand-green text-white text-[11px] font-extrabold shrink-0 transition-colors"
                                      >
                                        Teach Subtopic
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {topicNode.formulas.length > 0 && (
                              <div className="pl-6 border-l-2 border-purple-500 space-y-2">
                                <span className="font-extrabold uppercase tracking-wider text-purple-900 flex items-center gap-1.5">
                                  <Calculator className="w-3.5 h-3.5 text-purple-700" />
                                  <span>
                                    ├─ Indexed Formulae & Variables (
                                    {topicNode.formulas.length})
                                  </span>
                                </span>
                                <div className="flex flex-wrap gap-2">
                                  {topicNode.formulas.map((fm) => (
                                    <code
                                      key={fm.id}
                                      className="px-3 py-1 rounded-lg bg-purple-50 border border-purple-200 text-brand-navy font-mono font-extrabold"
                                    >
                                      {fm.expression}
                                    </code>
                                  ))}
                                </div>
                              </div>
                            )}

                            {topicNode.workedExamples.length > 0 && (
                              <div className="pl-9 border-l-2 border-amber-500 space-y-1.5">
                                <span className="font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                                  <FileCheck className="w-3.5 h-3.5 text-amber-700" />
                                  <span>
                                    └─ Indexed Worked Examples (
                                    {topicNode.workedExamples.length})
                                  </span>
                                </span>
                                {topicNode.workedExamples.map((we) => (
                                  <p
                                    key={we.id}
                                    className="text-slate-700 bg-amber-50/60 p-2.5 rounded-xl border border-amber-200"
                                  >
                                    {we.problemStatement}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* 4. LIVE GEMINI TEACHER OUTPUT */}
      {activeTab === 'gemini-lecture' && summaryRecord && lecturerGuide && (
        <div className="space-y-6">
          <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-brand-green">
                  {summaryRecord.overview}
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-brand-navy mt-0.5">
                  {summaryRecord.title}
                </h2>
              </div>

              {lessons.length > 1 && (
                <button
                  type="button"
                  onClick={() => setViewAllStacked((prev) => !prev)}
                  className="px-3.5 py-2 rounded-xl bg-brand-bg border border-slate-200 text-brand-navy text-xs font-extrabold"
                >
                  {viewAllStacked
                    ? 'Step-by-Step Navigator'
                    : `Show All ${lessons.length} Topics Stacked`}
                </button>
              )}
            </div>

            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium bg-brand-bg/70 p-4 rounded-2xl border border-slate-200/80">
              {lecturerGuide.lecturerIntro}
            </p>

            {lessons.length > 1 && (
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {lessons.map((l, idx) => (
                    <button
                      key={l.topicId || idx}
                      type="button"
                      onClick={() => {
                        setViewAllStacked(false);
                        setCurrentNavigatorIndex(idx);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold ${
                        !viewAllStacked && idx === currentNavigatorIndex
                          ? 'bg-brand-navy text-white'
                          : 'bg-brand-bg text-slate-700 border border-slate-200'
                      }`}
                    >
                      {idx + 1}. {l.topicTitle}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentNavigatorIndex === 0}
                    onClick={() => {
                      setViewAllStacked(false);
                      setCurrentNavigatorIndex((i) => Math.max(0, i - 1));
                    }}
                    className="p-2 rounded-xl bg-brand-bg border border-slate-200 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={currentNavigatorIndex >= lessons.length - 1}
                    onClick={() => {
                      setViewAllStacked(false);
                      setCurrentNavigatorIndex((i) =>
                        Math.min(lessons.length - 1, i + 1)
                      );
                    }}
                    className="p-2 rounded-xl bg-brand-navy text-white disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </section>

          {lecturerGuide.teacherInsights.length > 0 && (
            <section className="bg-brand-navy text-white rounded-3xl p-6 sm:p-7 shadow-md space-y-5">
              <div className="flex items-center gap-2.5 pb-3 border-b border-white/15">
                <div className="w-9 h-9 rounded-xl bg-brand-green text-white flex items-center justify-center shrink-0">
                  <Lightbulb className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand-green">
                    Live Gemini Reasoning Beyond the Notes
                  </span>
                  <h3 className="text-lg font-extrabold text-white">
                    Gemini Teacher Insights
                  </h3>
                </div>
              </div>

              <div className="space-y-4">
                {lecturerGuide.teacherInsights.map((insightCard, idx) => (
                  <div
                    key={idx}
                    className="p-5 rounded-2xl bg-white/10 border border-white/15 space-y-3"
                  >
                    <h4 className="text-sm font-extrabold text-brand-green uppercase tracking-wide">
                      {insightCard.topic}
                    </h4>
                    <ul className="space-y-2.5 text-xs sm:text-sm text-slate-100 leading-relaxed">
                      {insightCard.beyondTheNotesInsights.map((point, pIdx) => (
                        <li key={pIdx} className="flex items-start gap-2.5">
                          <Zap className="w-4 h-4 text-brand-green shrink-0 mt-0.5" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="space-y-6">
            {(viewAllStacked
              ? lessons
              : activeLesson
              ? [activeLesson]
              : []
            ).map((lesson, renderIdx) => (
              <section
                key={lesson.topicId || renderIdx}
                className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-2xs space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <h3 className="text-lg sm:text-xl font-extrabold text-brand-navy">
                    {lesson.topicTitle}
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleToggleTopicCompleted(lesson.topicId)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold ${
                      completedTopicIds.includes(lesson.topicId)
                        ? 'bg-brand-green text-white'
                        : 'bg-brand-bg border border-slate-200 text-brand-navy'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {completedTopicIds.includes(lesson.topicId)
                        ? 'Completed ✓'
                        : 'Mark Completed'}
                    </span>
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-brand-bg/60 border border-slate-200/80 space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-brand-navy flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-brand-green" />
                    <span>1. Concept Explanation</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                    {lesson.conceptExplanation}
                  </p>
                  {lesson.keyFormulasAndDerivations &&
                    lesson.keyFormulasAndDerivations.length > 0 && (
                      <div className="pt-2 flex flex-wrap gap-2">
                        {lesson.keyFormulasAndDerivations.map((f, fIdx) => (
                          <code
                            key={fIdx}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-mono font-bold text-brand-navy"
                          >
                            {f}
                          </code>
                        ))}
                      </div>
                    )}
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5 text-amber-600" />
                      <span>2. Why Students Get Confused</span>
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                      {lesson.whyStudentsGetConfused}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-1.5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                      <span>3. Common Misconceptions</span>
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                      {lesson.commonMisconceptions}
                    </p>
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200 space-y-1.5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-purple-950">
                      🎯 4. Examiner Tricks
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                      {lesson.examinerTricks}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-1.5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                      📝 6. What Can Appear in Exams
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                      {lesson.whatCanAppearInExams}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-1.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-brand-green flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5" />
                    <span>5. Real-Life Applications</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                    {lesson.realLifeApplications}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-brand-bg/80 border border-slate-200 space-y-1.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-brand-navy flex items-center gap-1.5">
                    <GitCompare className="w-3.5 h-3.5 text-brand-green" />
                    <span>7. Compare Similar Concepts</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-800 leading-relaxed font-medium">
                    {lesson.compareSimilarConcepts}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-brand-navy text-white flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm leading-relaxed">
                    <strong className="text-brand-green">
                      8. Gemini Study Tip:{' '}
                    </strong>
                    <span>{lesson.studyTips}</span>
                  </div>
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {/* 5. GEMINI FLASHCARDS TAB */}
      {activeTab === 'flashcards' && flashcards.length > 0 && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-lg font-extrabold text-brand-navy">
              Gemini Active-Recall Flashcards ({flashcards.length})
            </h3>
            <span className="text-xs font-bold text-brand-green">
              Generated live by Gemini ✓
            </span>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {flashcards.map((card, idx) => {
              const isFlipped = flippedCardIds.includes(card.id);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() =>
                    setFlippedCardIds((prev) =>
                      prev.includes(card.id)
                        ? prev.filter((id) => id !== card.id)
                        : [...prev, card.id]
                    )
                  }
                  className="p-5 rounded-2xl border-2 border-slate-200/90 bg-brand-bg/40 hover:border-brand-navy text-left space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded bg-brand-navy text-white text-[10px] font-extrabold">
                      Card {idx + 1}
                    </span>
                    <span className="text-[10px] font-extrabold text-brand-green">
                      {isFlipped ? 'Gemini Answer' : 'Tap to flip'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-brand-navy leading-relaxed whitespace-pre-line">
                    {isFlipped ? card.backAnswer : card.frontPrompt}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. GEMINI CBT PRACTICE QUIZ TAB */}
      {activeTab === 'cbt-quiz' && practiceQuestions.length > 0 && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="text-lg font-extrabold text-brand-navy">
              Gemini CBT Practice Questions ({practiceQuestions.length})
            </h3>
            <span className="text-xs font-bold text-brand-green">
              Missed questions automatically sync to your Mistake Bank ✓
            </span>
          </div>
          <div className="space-y-4">
            {practiceQuestions.map((q, idx) => {
              const picked = practiceAnswers[q.id];
              return (
                <div
                  key={q.id}
                  className="p-5 rounded-2xl bg-brand-bg/50 border border-slate-200/80 space-y-3"
                >
                  <p className="text-sm font-extrabold text-brand-navy">
                    {idx + 1}. {q.questionText}
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {(['A', 'B', 'C', 'D'] as CBTOptionKey[]).map((key) => {
                      const isPicked = picked === key;
                      const isCorrect = key === q.correctOption;
                      const showResult = Boolean(picked);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleSelectCBTOption(q, key)}
                          className={`p-3 rounded-xl border text-left text-xs font-bold transition-all flex items-center gap-2 ${
                            showResult && isCorrect
                              ? 'bg-brand-green/15 border-brand-green text-brand-navy'
                              : showResult && isPicked && !isCorrect
                              ? 'bg-rose-50 border-rose-300 text-rose-800'
                              : 'bg-white border-slate-200 hover:border-brand-navy'
                          }`}
                        >
                          <span className="font-mono font-extrabold">
                            {key}.
                          </span>
                          <span>{q.options[key]}</span>
                        </button>
                      );
                    })}
                  </div>
                  {picked && (
                    <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700">
                      <strong>Gemini Explanation: </strong>
                      {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 7. STUDY LIBRARY TAB */}
      {activeTab === 'study-library' && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
          <h3 className="text-base font-extrabold text-brand-navy">
            Saved Gemini Lectures in Study Library ({savedSummaries.length})
          </h3>
          {savedSummaries.length === 0 ? (
            <p className="text-xs text-slate-500">
              No saved Gemini lectures yet. Select a document, topic, or
              subtopic above and click "Teach Selected Scope with Gemini".
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {savedSummaries.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl bg-brand-bg/50 border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-brand-navy truncate">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {item.overview}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSummaryRecord(item);
                      setActiveTab('gemini-lecture');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-brand-navy text-white text-xs font-extrabold shrink-0"
                  >
                    Open Lecture
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Recent Uploaded Documents */}
      {uploadedFiles.length > 0 && (
        <section className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Recent Documents in Platform Storage ({uploadedFiles.length})
          </h3>
          <div className="grid sm:grid-cols-2 gap-3">
            {uploadedFiles.map((file) => (
              <div
                key={file.id}
                className="p-3.5 rounded-2xl bg-brand-bg/50 border border-slate-200 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-brand-navy shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-brand-navy truncate">
                      {file.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {file.fileSizeLabel}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const diag =
                        documentKnowledgeService.evaluateExtractionDiagnostics(
                          file.content,
                          file.extractionDiagnostics?.pageCount || 1,
                          file.extractionDiagnostics?.pagesWithTextCount || 1,
                          file.extractedTextPreview,
                          file.extractionDiagnostics?.extractionEngine ||
                            'pdfjs-dist',
                          file.title
                        );
                      const freshTopics =
                        documentKnowledgeService.detectAllMajorTopicsInDocument(
                          file.content,
                          file.title,
                          diag.pageCount
                        );
                      setActiveFile({
                        ...file,
                        allDetectedTopics: freshTopics,
                        extractionDiagnostics: diag,
                      });
                      setDiagnostics(diag);
                      setCompletedTopicIds(file.completedTopicIds || []);
                      setExpandedHierarchyTopicId(freshTopics[0]?.id || '');
                      setSelectedTopicId(freshTopics[0]?.id || '');
                      setSelectedTopicTitle(freshTopics[0]?.title || '');
                      clearGeneratedArtifacts();
                      setActiveTab('hierarchy');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-brand-navy text-white text-[11px] font-extrabold"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeFile?.id === file.id) {
                        setActiveFile(null);
                        setDiagnostics(null);
                      }
                      setUploadedFiles(
                        storageService.deleteUploadedStudyFile(file.id)
                      );
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600"
                    aria-label="Delete document"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}