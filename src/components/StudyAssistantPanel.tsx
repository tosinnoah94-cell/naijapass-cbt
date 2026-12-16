import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  FileUp,
  FileText,
  CheckCircle2,
  Circle,
  Trash2,
  AlertCircle,
  ShieldCheck,
  ShieldAlert,
  BookOpen,
  HelpCircle,
  AlertTriangle,
  Zap,
  Lightbulb,
  GraduationCap,
  Compass,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  GitBranch,
  Calculator,
  FileCheck,
  Sparkles,
  Library,
  Loader2,
  RotateCcw,
  RefreshCw,
  Layers,
  Check,
  XCircle,
  Eye,
  EyeOff,
  Brain,
  MessageSquare,
  PlusCircle,
  Award,
  ArrowRight,
  Trophy,
  Lock,
  Crown,
  Gift,
  Camera,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import {
  CBTQuestion,
  CBTOptionKey,
  ClassLevelId,
  DocumentExtractionDiagnostics,
  HierarchyTopicNode,
  OriginalWorkedExample,
  StudyAssistantContext,
  StudyFlashcard,
  StudyScopeType,
  StudySummaryRecord,
  SubjectLearningHierarchy,
  UploadedStudyFile,
} from '../types';
import { documentKnowledgeService } from '../services/documentKnowledgeService';
import { storageService } from '../services/storageService';
import { studyGeminiClient } from '../services/studyGeminiClient';
import {
  recordTopicMasteryCheckSession,
  type TopicMasteryCheckResult,
} from '../services/progressStorage';
import MathText from './MathText';
import BackButton from './BackButton';
import {
  compressStudyImageFile,
  formatImageSize,
  isSupportedDocumentFile,
  isSupportedImageFile,
  MAX_STUDY_IMAGES,
  type CompressedStudyImage,
} from '../utils/imageCompression';
import { formatFriendlyAiError } from '../utils/aiErrorFormatting';

interface StudyAssistantPanelProps {
  initialContext?: StudyAssistantContext | null;
  onLaunchFullTopicCBT: (
    classLevel: ClassLevelId,
    subject: string,
    topic: string
  ) => void;
  onMasteryUpdated?: () => void;
  hasProAccess?: boolean;
  onNavigateSubscription?: () => void;
  onNavigateInvite?: () => void;
}

type ActiveTabId =
  | 'hierarchy'
  | 'lecture'
  | 'flashcards'
  | 'quiz'
  | 'study-library';

export default function StudyAssistantPanel({
  initialContext,
  onLaunchFullTopicCBT,
  onMasteryUpdated,
  hasProAccess = true,
  onNavigateSubscription,
  onNavigateInvite,
}: StudyAssistantPanelProps) {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedStudyFile[]>(() =>
    storageService.getUploadedStudyFiles()
  );
  const [savedSummaries, setSavedSummaries] = useState<StudySummaryRecord[]>(
    () => storageService.getStudySummaries()
  );

  useEffect(() => {
    return storageService.subscribeStorageSync(() => {
      setSavedSummaries(storageService.getStudySummaries());
      setUploadedFiles(storageService.getUploadedStudyFiles());
    });
  }, []);

  // Active uploaded document state
  const [activeFile, setActiveFile] = useState<UploadedStudyFile | null>(null);
  const [diagnostics, setDiagnostics] =
    useState<DocumentExtractionDiagnostics | null>(null);
  const [showRawPreview, setShowRawPreview] = useState<boolean>(false);
  const [rawTextInput, setRawTextInput] = useState<string>('');

  // Scope selection state
  const [selectionScope, setSelectionScope] =
    useState<StudyScopeType>('entire-document');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [selectedTopicTitle, setSelectedTopicTitle] = useState<string>('');
  const [selectedSubtopicTitle, setSelectedSubtopicTitle] =
    useState<string>('');

  // Hierarchy & completion tracking
  const [expandedTopicId, setExpandedTopicId] = useState<string>('');
  const [completedTopicIds, setCompletedTopicIds] = useState<string[]>([]);

  // Active workspace tab & loading/error feedback
  const [activeTab, setActiveTabState] = useState<ActiveTabId>('hierarchy');
  const [previousTab, setPreviousTab] = useState<ActiveTabId>('hierarchy');

  const setActiveTab = (nextTab: ActiveTabId) => {
    setActiveTabState((current) => {
      if (current !== nextTab) {
        setPreviousTab(current);
      }
      return nextTab;
    });
  };

  const handleStepBack = () => {
    if (activeTab === 'lecture' && previousTab === 'study-library') {
      setActiveTabState('study-library');
      return;
    }
    if (activeFile && diagnostics?.passed) {
      setActiveTabState('hierarchy');
      return;
    }
    if (previousTab && previousTab !== activeTab) {
      setActiveTabState(previousTab);
      return;
    }
    setActiveTabState('hierarchy');
  };

  const getStepBackLabel = (): string => {
    if (activeTab === 'lecture' && previousTab === 'study-library') {
      return 'Back to Study Library';
    }
    if (activeFile && diagnostics?.passed) {
      return 'Back to Topics';
    }
    return 'Back';
  };
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState<string>('');
  const [activeActionKey, setActiveActionKey] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Generated Gemini study artifacts
  const [activeSummary, setActiveSummary] = useState<StudySummaryRecord | null>(
    null
  );
  const [lessonIndex, setLessonIndex] = useState<number>(0);
  const [viewAllLessons, setViewAllLessons] = useState<boolean>(true);
  const [lessonQuestionInputs, setLessonQuestionInputs] = useState<
    Record<number, string>
  >({});
  const [deepDiveLoadingIndex, setDeepDiveLoadingIndex] = useState<
    number | null
  >(null);
  const [flashcards, setFlashcards] = useState<StudyFlashcard[]>([]);
  const [flippedCardIds, setFlippedCardIds] = useState<string[]>([]);
  const [quizQuestions, setQuizQuestions] = useState<CBTQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, CBTOptionKey>>(
    {}
  );
  const [mistakeSyncedIds, setMistakeSyncedIds] = useState<string[]>([]);
  const [masteryCheckResult, setMasteryCheckResult] =
    useState<TopicMasteryCheckResult | null>(null);
  const [showUploaderOverride, setShowUploaderOverride] =
    useState<boolean>(false);

  // Multimodal photo / screenshot upload state (kept in memory only, never persisted to localStorage)
  const [attachedImages, setAttachedImages] = useState<CompressedStudyImage[]>(
    []
  );
  const [isCompressingImages, setIsCompressingImages] =
    useState<boolean>(false);
  const [imageSubjectHint, setImageSubjectHint] = useState<string>('');
  const [imageTopicHint, setImageTopicHint] = useState<string>('');

  const unifiedUploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const errorAlertRef = useRef<HTMLDivElement | null>(null);
  const loadingBannerRef = useRef<HTMLDivElement | null>(null);
  const outputSectionRef = useRef<HTMLDivElement | null>(null);
  const quizQuestionsListRef = useRef<HTMLDivElement | null>(null);
  const hierarchyRequestSeqRef = useRef<number>(0);
  const autoTriggeredContextKeyRef = useRef<string>('');
  const masteryRecordedRef = useRef<boolean>(false);

  useEffect(() => {
    if (errorMessage) {
      errorAlertRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [errorMessage]);

  useEffect(() => {
    if (isLoading && loadingMessage) {
      loadingBannerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [isLoading, loadingMessage]);

  const studentClassLevel: ClassLevelId = useMemo(() => {
    if (initialContext?.classLevel) return initialContext.classLevel;
    return storageService.getStudentProfile().classLevel || 'SS3';
  }, [initialContext?.classLevel]);

  const hierarchy: SubjectLearningHierarchy | null = useMemo(() => {
    if (!activeFile?.learningHierarchy) return null;
    if (activeFile.learningHierarchy.topics.length === 0) return null;
    return activeFile.learningHierarchy;
  }, [activeFile]);

  const hierarchyTopics: HierarchyTopicNode[] = hierarchy?.topics || [];

  const selectedTopicNode = useMemo(() => {
    if (!selectedTopicId) return hierarchyTopics[0] || null;
    return (
      hierarchyTopics.find((t) => t.id === selectedTopicId) ||
      hierarchyTopics[0] ||
      null
    );
  }, [hierarchyTopics, selectedTopicId]);

  const availableSubtopics = selectedTopicNode?.subtopics || [];

  const completionPercent = useMemo(() => {
    if (hierarchyTopics.length === 0) return 0;
    const validCompleted = completedTopicIds.filter((id) =>
      hierarchyTopics.some((t) => t.id === id)
    );
    return Math.round((validCompleted.length / hierarchyTopics.length) * 100);
  }, [completedTopicIds, hierarchyTopics]);

  const completedTopicCount = useMemo(() => {
    return completedTopicIds.filter((id) =>
      hierarchyTopics.some((t) => t.id === id)
    ).length;
  }, [completedTopicIds, hierarchyTopics]);

  const activeScopeLabel = useMemo(() => {
    if (!activeFile) {
      if (initialContext) {
        return `${initialContext.classLevel} • ${initialContext.subject} → ${initialContext.topic}`;
      }
      return 'No document selected';
    }
    if (selectionScope === 'entire-document') {
      return `Entire Document: ${activeFile.title}`;
    }
    if (selectionScope === 'specific-subtopic' && selectedSubtopicTitle) {
      return `${selectedTopicTitle} → ${selectedSubtopicTitle}`;
    }
    return `Topic: ${selectedTopicTitle || activeFile.title}`;
  }, [
    activeFile,
    initialContext,
    selectionScope,
    selectedTopicTitle,
    selectedSubtopicTitle,
  ]);

  const clearArtifacts = () => {
    setActiveSummary(null);
    setFlashcards([]);
    setFlippedCardIds([]);
    setQuizQuestions([]);
    setQuizAnswers({});
    setMistakeSyncedIds([]);
    setMasteryCheckResult(null);
    masteryRecordedRef.current = false;
    setLessonIndex(0);
    setErrorMessage(null);
  };

  const persistFileState = (fileToSave: UploadedStudyFile) => {
    const storageCopy: UploadedStudyFile = {
      ...fileToSave,
      content: fileToSave.content.slice(0, 40000),
    };
    const updated = storageService.saveUploadedStudyFile(storageCopy);
    setUploadedFiles(updated);
  };

  const applyHierarchyToFile = (
    baseFile: UploadedStudyFile,
    aiHierarchy: SubjectLearningHierarchy
  ) => {
    const firstTopic = aiHierarchy.topics[0];
    const enrichedFile: UploadedStudyFile = {
      ...baseFile,
      detectedSubject: aiHierarchy.subject,
      detectedTopics: aiHierarchy.topics.map((t) => t.title),
      learningHierarchy: aiHierarchy,
    };

    setActiveFile(enrichedFile);
    setExpandedTopicId(firstTopic?.id || '');
    setSelectionScope('entire-document');
    setSelectedTopicId(firstTopic?.id || '');
    setSelectedTopicTitle(firstTopic?.title || '');
    setSelectedSubtopicTitle(firstTopic?.subtopics?.[0]?.title || '');
    persistFileState(enrichedFile);
  };

  const runHierarchyExtraction = async (
    fileRecord: UploadedStudyFile,
    pageCount?: number
  ) => {
    const seq = ++hierarchyRequestSeqRef.current;
    setIsLoading(true);
    setActiveActionKey('hierarchy');
    setLoadingMessage(
      `Gemini is organizing "${fileRecord.title}" into Subject → Topics → Subtopics...`
    );
    setErrorMessage(null);

    try {
      const aiHierarchy = await studyGeminiClient.extractLearningHierarchy({
        fullText: fileRecord.content,
        documentTitle: fileRecord.title,
        pageCount,
      });

      if (hierarchyRequestSeqRef.current !== seq) return;
      applyHierarchyToFile(fileRecord, aiHierarchy);
    } catch (err: unknown) {
      if (hierarchyRequestSeqRef.current !== seq) return;
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not organize document hierarchy with Gemini. Please try again.'
      );
    } finally {
      if (hierarchyRequestSeqRef.current === seq) {
        setIsLoading(false);
        setActiveActionKey('');
        setLoadingMessage('');
      }
    }
  };

  const processDocumentFile = async (file: File) => {
    clearArtifacts();
    setAttachedImages([]);
    setIsLoading(true);
    setActiveActionKey('upload');
    setLoadingMessage(`Extracting text from "${file.name}" with pdfjs-dist...`);
    setActiveTab('hierarchy');

    try {
      const { fileRecord, diagnostics: diag } =
        await documentKnowledgeService.extractDocumentContent(file);

      // Clear local heuristic hierarchy so Gemini builds a clean academic hierarchy
      const cleanRecord: UploadedStudyFile = {
        ...fileRecord,
        learningHierarchy: undefined,
      };

      setActiveFile(cleanRecord);
      setDiagnostics(diag);
      setCompletedTopicIds(cleanRecord.completedTopicIds || []);
      setShowRawPreview(false);

      if (!diag.passed) {
        setErrorMessage(diag.failureReason || 'Document extraction failed.');
        setIsLoading(false);
        setActiveActionKey('');
        setLoadingMessage('');
        return;
      }

      persistFileState(cleanRecord);
      await runHierarchyExtraction(cleanRecord, diag.pageCount);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to extract document text. Please try another file.'
      );
      setIsLoading(false);
      setActiveActionKey('');
      setLoadingMessage('');
    }
  };

  const appendCompressedImages = async (files: File[]) => {
    if (files.length === 0) return;

    const remainingSlots = MAX_STUDY_IMAGES - attachedImages.length;
    if (remainingSlots <= 0) {
      setErrorMessage(
        `You can attach up to ${MAX_STUDY_IMAGES} photos at once. Remove one to add another.`
      );
      return;
    }

    const filesToProcess = files.slice(0, remainingSlots);
    const skippedCount = files.length - filesToProcess.length;

    setIsCompressingImages(true);
    setErrorMessage(null);

    try {
      const compressed: CompressedStudyImage[] = [];
      for (const file of filesToProcess) {
        const item = await compressStudyImageFile(file, {
          maxDimension: 1024,
          quality: 0.78,
        });
        compressed.push(item);
      }

      setAttachedImages((prev) =>
        [...prev, ...compressed].slice(0, MAX_STUDY_IMAGES)
      );

      if (skippedCount > 0) {
        setErrorMessage(
          `Attached the first ${filesToProcess.length} photo(s). Maximum is ${MAX_STUDY_IMAGES} images per lesson.`
        );
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not prepare your image. Please try another JPG, PNG, or WEBP photo.'
      );
    } finally {
      setIsCompressingImages(false);
    }
  };

  const handleUnifiedFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (fileList.length === 0) return;

    const imageFiles = fileList.filter((f) => isSupportedImageFile(f));
    const docFiles = fileList.filter((f) => isSupportedDocumentFile(f));

    if (imageFiles.length > 0) {
      await appendCompressedImages(imageFiles);
      return;
    }

    if (docFiles.length > 0) {
      await processDocumentFile(docFiles[0]);
      return;
    }

    setErrorMessage(
      'Unsupported file type. Upload a PDF, TXT, MD document or JPG, PNG, WEBP image.'
    );
  };

  const handleCameraCapture = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (fileList.length === 0) return;
    await appendCompressedImages(fileList);
  };

  const handleRemoveAttachedImage = (imageId: string) => {
    setAttachedImages((prev) => prev.filter((img) => img.id !== imageId));
    setErrorMessage(null);
  };

  const handleGenerateLessonFromImages = async () => {
    if (attachedImages.length === 0 || isLoading || isCompressingImages) return;

    const count = attachedImages.length;
    const sourceLabel =
      count === 1
        ? attachedImages[0].fileName.replace(/\.[^.]+$/, '') ||
          'Notebook Photo'
        : `Photo Notes (${count} pages)`;

    try {
      setIsLoading(true);
      setActiveActionKey('analyze-images');
      setLoadingMessage(
        count === 1
          ? 'Reading your image & generating lesson...'
          : `Reading your ${count} images & generating lesson...`
      );
      setErrorMessage(null);

      const {
        summaryRecord,
        savedLibrary,
        quickFlashcards,
        masteryQuiz,
      } = await studyGeminiClient.analyzeStudyImages({
        images: attachedImages.map((img) => ({
          mimeType: img.mimeType,
          data: img.base64Data,
        })),
        subject: imageSubjectHint.trim() || undefined,
        classLevel: studentClassLevel,
        topic: imageTopicHint.trim() || undefined,
        sourceLabel,
      });

      setActiveFile(null);
      setDiagnostics(null);
      setActiveSummary(summaryRecord);
      setSavedSummaries(savedLibrary);
      setLessonIndex(0);
      setViewAllLessons(true);
      setActiveTab('lecture');
      setFlashcards(quickFlashcards);
      setFlippedCardIds([]);
      setQuizQuestions(masteryQuiz);
      setQuizAnswers({});
      setMistakeSyncedIds([]);
      setMasteryCheckResult(null);
      masteryRecordedRef.current = false;
      setShowUploaderOverride(false);
      setAttachedImages([]);
      setImageSubjectHint('');
      setImageTopicHint('');

      setTimeout(() => {
        outputSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 60);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not read your image. Please retake a clearer, well-lit photo and try again.'
      );
    } finally {
      setIsLoading(false);
      setActiveActionKey('');
      setLoadingMessage('');
    }
  };

  const handleVerifyPastedText = async () => {
    if (!rawTextInput.trim()) return;
    clearArtifacts();
    setActiveTab('hierarchy');

    const { fileRecord, diagnostics: diag } =
      documentKnowledgeService.createVerifiedTextDocument(
        rawTextInput,
        'Study Notes'
      );

    const cleanRecord: UploadedStudyFile = {
      ...fileRecord,
      learningHierarchy: undefined,
    };

    setActiveFile(cleanRecord);
    setDiagnostics(diag);
    setCompletedTopicIds([]);
    setShowRawPreview(false);

    if (!diag.passed) {
      setErrorMessage(diag.failureReason || 'Document extraction failed.');
      return;
    }

    persistFileState(cleanRecord);
    await runHierarchyExtraction(cleanRecord, diag.pageCount);
  };

  const handleOpenStoredFile = (file: UploadedStudyFile) => {
    hierarchyRequestSeqRef.current += 1;
    clearArtifacts();

    const diag = documentKnowledgeService.evaluateExtractionDiagnostics(
      file.content,
      file.extractionDiagnostics?.pageCount || 1,
      file.extractionDiagnostics?.pagesWithTextCount || 1,
      file.extractedTextPreview,
      file.extractionDiagnostics?.extractionEngine || 'pdfjs-dist',
      file.title
    );

    const storedTopics = file.learningHierarchy?.topics || [];
    const firstTopic = storedTopics[0];

    setActiveFile({
      ...file,
      extractionDiagnostics: diag,
    });
    setDiagnostics(diag);
    setCompletedTopicIds(file.completedTopicIds || []);
    setExpandedTopicId(firstTopic?.id || '');
    setSelectionScope('entire-document');
    setSelectedTopicId(firstTopic?.id || '');
    setSelectedTopicTitle(firstTopic?.title || '');
    setSelectedSubtopicTitle(firstTopic?.subtopics?.[0]?.title || '');
    setActiveTab('hierarchy');

    if (storedTopics.length === 0 && diag.passed) {
      void runHierarchyExtraction(file, diag.pageCount);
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
        };
        setActiveFile(updatedFile);
        persistFileState(updatedFile);
      }
      return next;
    });
  };

  const markTopicCompleted = (topicId: string) => {
    if (!topicId) return;
    setCompletedTopicIds((prev) => {
      if (prev.includes(topicId)) return prev;
      const next = [...prev, topicId];
      if (activeFile) {
        const updatedFile: UploadedStudyFile = {
          ...activeFile,
          completedTopicIds: next,
        };
        setActiveFile(updatedFile);
        persistFileState(updatedFile);
      }
      return next;
    });
  };

  const buildRequestParams = (override?: {
    scope?: StudyScopeType;
    topicId?: string;
    topicTitle?: string;
    subtopicTitle?: string;
    useCurriculumContext?: boolean;
    includePracticePack?: boolean;
  }) => {
    if (override?.useCurriculumContext && initialContext) {
      return {
        sourceFile: null,
        subject: initialContext.subject,
        classLevel: initialContext.classLevel,
        scope: 'specific-topic' as StudyScopeType,
        topicTitle: initialContext.topic,
        subtopicTitle: undefined,
        focusQuestionText: initialContext.questionText,
        focusCorrectAnswer: initialContext.correctAnswer,
        includePracticePack: Boolean(override.includePracticePack),
      };
    }

    if (activeFile && diagnostics?.passed) {
      const effScope = override?.scope || selectionScope;
      const effTopicTitle = override?.topicTitle ?? selectedTopicTitle;
      const effSubtopicTitle = override?.subtopicTitle ?? selectedSubtopicTitle;

      return {
        sourceFile: activeFile,
        subject:
          hierarchy?.subject ||
          activeFile.detectedSubject ||
          activeFile.title,
        classLevel: studentClassLevel,
        scope: effScope,
        topicTitle: effScope === 'entire-document' ? undefined : effTopicTitle,
        subtopicTitle:
          effScope === 'specific-subtopic' ? effSubtopicTitle : undefined,
      };
    }

    if (initialContext) {
      return {
        sourceFile: null,
        subject: initialContext.subject,
        classLevel: initialContext.classLevel,
        scope: 'specific-topic' as StudyScopeType,
        topicTitle: initialContext.topic,
        subtopicTitle: undefined,
        focusQuestionText: initialContext.questionText,
        focusCorrectAnswer: initialContext.correctAnswer,
        includePracticePack: Boolean(override?.includePracticePack),
      };
    }

    if (activeSummary) {
      return {
        sourceFile: null,
        subject:
          activeSummary.subject ||
          activeSummary.detectedSubject ||
          'General Studies',
        classLevel: activeSummary.classLevel || studentClassLevel,
        scope: 'specific-topic' as StudyScopeType,
        topicTitle: activeSummary.topic || activeSummary.title,
        subtopicTitle: undefined,
        includePracticePack: Boolean(override?.includePracticePack),
      };
    }

    return null;
  };

  const handleGenerateLecture = async (override?: {
    scope?: StudyScopeType;
    topicId?: string;
    topicTitle?: string;
    subtopicTitle?: string;
    useCurriculumContext?: boolean;
    includePracticePack?: boolean;
  }) => {
    const reqParams = buildRequestParams(override);
    if (!reqParams) {
      setErrorMessage('Please upload a study document or paste notes first.');
      return;
    }

    if (override?.scope && !override.useCurriculumContext) {
      setSelectionScope(override.scope);
      if (override.topicId !== undefined) setSelectedTopicId(override.topicId);
      if (override.topicTitle !== undefined)
        setSelectedTopicTitle(override.topicTitle);
      if (override.subtopicTitle !== undefined)
        setSelectedSubtopicTitle(override.subtopicTitle);
    }

    const targetLabel =
      reqParams.scope === 'specific-subtopic' && reqParams.subtopicTitle
        ? reqParams.subtopicTitle
        : reqParams.scope === 'specific-topic' && reqParams.topicTitle
        ? reqParams.topicTitle
        : reqParams.sourceFile?.title || reqParams.subject;

    const actionKey =
      override?.scope === 'specific-subtopic'
        ? `sub:${override.topicId}:${override.subtopicTitle}`
        : override?.scope === 'specific-topic'
        ? `topic:${override.topicId}`
        : override?.useCurriculumContext
        ? 'context-lecture'
        : 'lecture';

    try {
      setIsLoading(true);
      setActiveActionKey(actionKey);
      setLoadingMessage(
        override?.includePracticePack
          ? `Gemini Teacher is building your focused topic breakdown, worked examples, flashcards & 5-question mastery check for "${targetLabel}"...`
          : `Gemini Teacher is preparing your lecture on "${targetLabel}"...`
      );
      setErrorMessage(null);

      const { summaryRecord, savedLibrary, quickFlashcards, masteryQuiz } =
        await studyGeminiClient.generateLecture(reqParams);

      setActiveSummary(summaryRecord);
      setSavedSummaries(savedLibrary);
      setLessonIndex(0);
      setViewAllLessons(true);
      setActiveTab('lecture');

      if (quickFlashcards.length > 0) {
        setFlashcards(quickFlashcards);
        setFlippedCardIds([]);
      }
      if (masteryQuiz.length > 0) {
        setQuizQuestions(masteryQuiz);
        setQuizAnswers({});
        setMistakeSyncedIds([]);
      }

      const completedId = override?.topicId || (reqParams.scope !== 'entire-document' ? selectedTopicId : '');
      if (completedId) {
        markTopicCompleted(completedId);
      }

      setTimeout(() => {
        outputSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 60);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to generate lecture with Gemini.'
      );
    } finally {
      setIsLoading(false);
      setActiveActionKey('');
      setLoadingMessage('');
    }
  };

  // Auto-launch focused Gemini Teacher breakdown + flashcards + 5-question mastery check
  // whenever the student arrives from Mistake Bank ("Review This Topic") or a topic handoff
  useEffect(() => {
    if (!initialContext) {
      autoTriggeredContextKeyRef.current = '';
      setShowUploaderOverride(false);
      return;
    }

    const contextKey = `${initialContext.source || 'topic'}::${initialContext.classLevel}::${initialContext.subject}::${initialContext.topic}::${initialContext.questionText || ''}`;
    if (autoTriggeredContextKeyRef.current === contextKey) {
      return;
    }

    autoTriggeredContextKeyRef.current = contextKey;
    setShowUploaderOverride(false);
    void handleGenerateLecture({
      useCurriculumContext: true,
      includePracticePack: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    initialContext?.source,
    initialContext?.classLevel,
    initialContext?.subject,
    initialContext?.topic,
    initialContext?.questionText,
  ]);

  const handleGenerateFlashcards = async (useCurriculumContext = false) => {
    const reqParams = buildRequestParams({ useCurriculumContext });
    if (!reqParams) {
      setErrorMessage('Please upload a study document or paste notes first.');
      return;
    }

    try {
      setIsLoading(true);
      setActiveActionKey(
        useCurriculumContext ? 'context-flashcards' : 'flashcards'
      );
      setLoadingMessage('Gemini is creating active-recall flashcards...');
      setErrorMessage(null);

      const cards = await studyGeminiClient.generateFlashcards({
        ...reqParams,
        count: 8,
      });

      setFlashcards(cards);
      setFlippedCardIds([]);
      setActiveTab('flashcards');

      setTimeout(() => {
        outputSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 60);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to generate flashcards with Gemini.'
      );
    } finally {
      setIsLoading(false);
      setActiveActionKey('');
      setLoadingMessage('');
    }
  };

  const handleGenerateQuiz = async (useCurriculumContext = false) => {
    const reqParams = buildRequestParams({ useCurriculumContext });
    if (!reqParams) {
      setErrorMessage('Please upload a study document or paste notes first.');
      return;
    }

    try {
      setIsLoading(true);
      setActiveActionKey(useCurriculumContext ? 'context-quiz' : 'quiz');
      setLoadingMessage(
        'Gemini is generating your 5-Question Mastery Check...'
      );
      setErrorMessage(null);

      const questions = await studyGeminiClient.generatePracticeQuiz({
        ...reqParams,
        count: 5,
      });

      setQuizQuestions(questions);
      setQuizAnswers({});
      setMistakeSyncedIds([]);
      setMasteryCheckResult(null);
      masteryRecordedRef.current = false;
      setActiveTab('quiz');

      setTimeout(() => {
        outputSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 60);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to generate CBT quiz with Gemini.'
      );
    } finally {
      setIsLoading(false);
      setActiveActionKey('');
      setLoadingMessage('');
    }
  };

  const handleSelectQuizOption = (q: CBTQuestion, pickedKey: CBTOptionKey) => {
    // Lock option once answered in this attempt to avoid accidental duplicate misses
    if (quizAnswers[q.id]) return;

    setQuizAnswers((prev) => ({
      ...prev,
      [q.id]: pickedKey,
    }));

    if (pickedKey !== q.correctOption) {
      studyGeminiClient.recordQuizMistake(q, pickedKey);
      setMistakeSyncedIds((prev) =>
        prev.includes(q.id) ? prev : [...prev, q.id]
      );
      onMasteryUpdated?.();
    }
  };

  const handleRetakeQuiz = () => {
    setQuizAnswers({});
    setMistakeSyncedIds([]);
    setMasteryCheckResult(null);
    masteryRecordedRef.current = false;
  };

  const handleToggleCardFlip = (cardId: string) => {
    setFlippedCardIds((prev) =>
      prev.includes(cardId)
        ? prev.filter((id) => id !== cardId)
        : [...prev, cardId]
    );
  };

  const handleRateFlashcard = (
    cardId: string,
    confidenceLevel: StudyFlashcard['confidenceLevel']
  ) => {
    setFlashcards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, confidenceLevel } : c))
    );
  };

  const quizStats = useMemo(() => {
    const total = quizQuestions.length;
    const answered = Object.keys(quizAnswers).length;
    let correct = 0;
    quizQuestions.forEach((q) => {
      if (quizAnswers[q.id] === q.correctOption) correct += 1;
    });
    const missed = answered - correct;
    return { total, answered, correct, missed };
  }, [quizQuestions, quizAnswers]);

  // Real-time closed-loop mastery promotion once all questions in the Mastery Check are answered
  useEffect(() => {
    if (
      quizQuestions.length === 0 ||
      quizStats.answered < quizQuestions.length ||
      masteryRecordedRef.current
    ) {
      return;
    }

    masteryRecordedRef.current = true;
    const resolvedSubject =
      initialContext?.subject ||
      quizQuestions[0]?.subject ||
      activeSummary?.subject ||
      hierarchy?.subject ||
      'General Studies';
    const resolvedTopic =
      initialContext?.topic ||
      selectedTopicTitle ||
      quizQuestions[0]?.topic ||
      activeSummary?.title ||
      'Core Syllabus Topic';

    const result = recordTopicMasteryCheckSession({
      classLevel: studentClassLevel,
      subject: resolvedSubject,
      topic: resolvedTopic,
      questions: quizQuestions,
      answers: quizAnswers,
      initialWeakAccuracy: initialContext?.performanceData?.accuracyPercentage,
      skipMistakeCapture: true,
    });

    setMasteryCheckResult(result);
    onMasteryUpdated?.();
  }, [
    quizQuestions,
    quizAnswers,
    quizStats.answered,
    initialContext,
    activeSummary,
    hierarchy,
    selectedTopicTitle,
    studentClassLevel,
    onMasteryUpdated,
  ]);

  const handleExplainLessonDeeper = async (targetLessonIdx: number) => {
    if (!activeSummary?.teacherLecture) return;
    const targetLesson = activeSummary.teacherLecture.lessons[targetLessonIdx];
    if (!targetLesson) return;

    const studentQuestion = (lessonQuestionInputs[targetLessonIdx] || '').trim();
    const existingExampleTitles: string[] = [
      ...(targetLesson.originalWorkedExamples || []).map((ex) => ex.title),
      ...(targetLesson.deepDiveFollowUps || []).map(
        (d) => d.newWorkedExample.title
      ),
    ].filter(Boolean);

    try {
      setDeepDiveLoadingIndex(targetLessonIdx);
      setErrorMessage(null);

      const matchedFile =
        activeFile && activeSummary.sourceFileId === activeFile.id
          ? activeFile
          : uploadedFiles.find((f) => f.id === activeSummary.sourceFileId) ||
            activeFile;

      const deepDive = await studyGeminiClient.explainLessonDeeper({
        subject:
          activeSummary.teacherLecture.subject ||
          activeSummary.subject ||
          hierarchy?.subject ||
          'General Studies',
        topicTitle: targetLesson.topicTitle,
        subtopicTitle:
          activeSummary.teacherLecture.scope === 'specific-subtopic'
            ? selectedSubtopicTitle || undefined
            : undefined,
        classLevel: activeSummary.classLevel || studentClassLevel,
        sourceFile: matchedFile,
        studentQuestion: studentQuestion || undefined,
        existingExampleTitles,
      });

      const updatedLessons = activeSummary.teacherLecture.lessons.map(
        (lessonItem, i) =>
          i === targetLessonIdx
            ? {
                ...lessonItem,
                deepDiveFollowUps: [
                  ...(lessonItem.deepDiveFollowUps || []),
                  deepDive,
                ],
              }
            : lessonItem
      );

      const updatedSummary: StudySummaryRecord = {
        ...activeSummary,
        teacherLecture: {
          ...activeSummary.teacherLecture,
          lessons: updatedLessons,
        },
      };

      setActiveSummary(updatedSummary);
      setSavedSummaries(studyGeminiClient.saveUpdatedLecture(updatedSummary));
      setLessonQuestionInputs((prev) => ({
        ...prev,
        [targetLessonIdx]: '',
      }));
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not generate a deeper explanation right now. Please try again.'
      );
    } finally {
      setDeepDiveLoadingIndex(null);
    }
  };

  const renderWorkedExampleCard = (
    example: OriginalWorkedExample,
    badgeLabel: string,
    keyValue: string
  ) => (
    <div
      key={keyValue}
      className="rounded-2xl bg-black/70 border border-emerald-300 dark:border-emerald-500/25 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold uppercase tracking-wider">
          {badgeLabel}
        </span>
        <h5 className="text-xs sm:text-sm font-extrabold text-zinc-950 dark:text-white flex-1">
          <MathText text={example.title} />
        </h5>
      </div>

      {/* Problem */}
      <div className="rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 p-3 space-y-1">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Problem
        </p>
        <p className="text-xs sm:text-sm font-bold text-zinc-950 dark:text-white leading-relaxed whitespace-pre-line">
          <MathText text={example.problem} />
        </p>
      </div>

      {/* What to Notice First */}
      {example.teacherThinking && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/25 p-3 space-y-1">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
            <Brain className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>What to Notice First (Teacher's Thought Process)</span>
          </p>
          <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
            <MathText text={example.teacherThinking} />
          </p>
        </div>
      )}

      {/* Step-by-step reasoning */}
      {Array.isArray(example.solutionSteps) && example.solutionSteps.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Step-by-Step Reasoning & Math
          </p>
          <ol className="space-y-2">
            {example.solutionSteps.map((step, sIdx) => (
              <li
                key={sIdx}
                className="flex items-start gap-2.5 text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed bg-zinc-50 dark:bg-white/[0.04] rounded-xl px-3 py-2 border border-zinc-200 dark:border-white/10"
              >
                <span className="w-5 h-5 rounded-full bg-emerald-50 dark:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400 text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  {sIdx + 1}
                </span>
                <span className="flex-1 whitespace-pre-line">
                  <MathText text={step} />
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Final Answer + Sanity Check */}
      <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/35 p-3 space-y-1">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Final Answer
          </p>
          <p className="text-xs sm:text-sm font-extrabold text-zinc-950 dark:text-white">
            <MathText text={example.finalAnswer} />
          </p>
        </div>

        {example.sanityCheck && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-500/12 border border-amber-300 dark:border-amber-500/30 p-3 space-y-1">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Teacher's Sanity Check
            </p>
            <p className="text-xs text-amber-100/90 leading-relaxed">
              <MathText text={example.sanityCheck} />
            </p>
          </div>
        )}
      </div>
    </div>
  );

  const lessons = activeSummary?.teacherLecture?.lessons || [];
  const activeLesson =
    lessons[Math.min(lessonIndex, Math.max(0, lessons.length - 1))];

  const extractedPreviewText = activeFile
    ? activeFile.extractedTextPreview ||
      diagnostics?.firstPagePreview ||
      activeFile.content.slice(0, 2000)
    : '';

  if (!hasProAccess) {
    return (
      <div className="max-w-3xl mx-auto">
        <section className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#121216] border border-emerald-500/45 dark:border-emerald-500/40 p-6 sm:p-9 space-y-6 shadow-sm">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-emerald-500/10 dark:bg-emerald-500/15 blur-3xl"
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-400/60 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Lock className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-400/60 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-[11px] font-extrabold uppercase tracking-wider">
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>NaijaPass Pro Feature</span>
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
                Unlock the AI Study Assistant
              </h1>
              <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                Upload PDFs, class notes, or syllabus topics to generate
                interactive AI teacher lectures, active-recall flashcards,
                worked examples, and real-time Topic Mastery quizzes.
              </p>
            </div>
          </div>

          <div className="relative z-10 grid sm:grid-cols-2 gap-3">
            {[
              'Upload PDFs, DOCX, or paste class notes',
              'Structured Gemini AI teacher lectures & worked examples',
              'Auto-generated active-recall Flashcards & Study Library',
              'Mastery Checks that promote weak topics in real time',
            ].map((benefit) => (
              <div
                key={benefit}
                className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#09090B]/85 border border-zinc-200 dark:border-white/10 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
              >
                <span className="w-5 h-5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-400/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
                <span>{benefit}</span>
              </div>
            ))}
          </div>

          <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
            {onNavigateSubscription && (
              <button
                type="button"
                onClick={onNavigateSubscription}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-[#02130C] text-xs sm:text-sm font-extrabold shadow-emerald-glow transition-all"
              >
                <Crown className="w-4 h-4 shrink-0" />
                <span>Unlock Weekly Pro (₦1,000) · View Pro Plans</span>
              </button>
            )}
            {onNavigateInvite && (
              <button
                type="button"
                onClick={onNavigateInvite}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/12 dark:hover:bg-amber-500/20 border border-amber-400/60 dark:border-amber-500/40 text-amber-900 dark:text-amber-300 text-xs sm:text-sm font-extrabold transition-colors"
              >
                <Gift className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Or Invite a Friend for +1 Hour Free Pro</span>
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* 1. HEADER */}
      <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shadow-sm shadow-emerald-500/15">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                NaijaPass AI Study Assistant • Gemini 3.5 Flash Lite
              </span>
              <h1 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                Document Hierarchy & Live Gemini Teacher
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('study-library')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
                activeTab === 'study-library'
                  ? 'bg-emerald-50 dark:bg-emerald-500/20 text-zinc-950 dark:text-white border-emerald-300 dark:border-emerald-500/50'
                  : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] hover:border-zinc-300 dark:hover:border-white/20'
              }`}
            >
              <Library className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Study Library ({savedSummaries.length})</span>
            </button>
          </div>
        </div>

        {/* Focused Missed Topic / Dashboard Handoff Banner */}
        {initialContext && (
          <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/30 p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {initialContext.source === 'mistake_bank'
                      ? 'Reviewing Missed Topic'
                      : 'Focused Topic Review'}
                  </span>
                </span>
                <p className="text-sm sm:text-base font-extrabold text-zinc-950 dark:text-white">
                  {initialContext.source === 'mistake_bank'
                    ? `Reviewing Missed Topic: ${initialContext.subject} — ${initialContext.topic}`
                    : `${initialContext.classLevel} • ${initialContext.subject} — ${initialContext.topic}`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowUploaderOverride((v) => !v)}
                className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0"
              >
                <FileUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {showUploaderOverride
                    ? 'Hide Document Uploader'
                    : 'Upload a Different Document'}
                </span>
              </button>
            </div>

            {initialContext.questionText && (
              <div className="p-3.5 rounded-xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 text-xs text-zinc-800 dark:text-zinc-200 space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Missed Question Anchor
                </p>
                <p className="font-semibold text-zinc-950 dark:text-white leading-relaxed whitespace-pre-line">
                  <MathText text={initialContext.questionText} />
                </p>
                {initialContext.correctAnswer && (
                  <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    Official Answer:{' '}
                    <MathText text={initialContext.correctAnswer} />
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => {
                  if (activeSummary && activeTab !== 'lecture') {
                    setActiveTab('lecture');
                    return;
                  }
                  void handleGenerateLecture({
                    useCurriculumContext: true,
                    includePracticePack: true,
                  });
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold disabled:opacity-50 transition-all ${
                  activeTab === 'lecture' && activeSummary
                    ? 'liquid-btn-primary'
                    : 'liquid-btn-cobalt'
                }`}
              >
                {activeActionKey === 'context-lecture' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <GraduationCap className="w-3.5 h-3.5" />
                )}
                <span>
                  {activeSummary
                    ? 'Topic Breakdown & Examples'
                    : 'Generate Topic Lesson'}
                </span>
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => {
                  if (flashcards.length > 0 && activeTab !== 'flashcards') {
                    setActiveTab('flashcards');
                    return;
                  }
                  void handleGenerateFlashcards(true);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold disabled:opacity-50 transition-all ${
                  activeTab === 'flashcards'
                    ? 'liquid-btn-primary'
                    : 'liquid-btn-ghost'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>
                  Flashcards
                  {flashcards.length > 0 ? ` (${flashcards.length})` : ''}
                </span>
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => {
                  if (quizQuestions.length > 0 && activeTab !== 'quiz') {
                    setActiveTab('quiz');
                    return;
                  }
                  void handleGenerateQuiz(true);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold disabled:opacity-50 transition-all ${
                  activeTab === 'quiz'
                    ? 'liquid-btn-primary'
                    : 'liquid-btn-ghost'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>
                  5-Question Mastery Check
                  {quizQuestions.length > 0 ? ` (${quizQuestions.length})` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onLaunchFullTopicCBT(
                    initialContext.classLevel,
                    initialContext.subject,
                    initialContext.topic
                  )
                }
                className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold"
              >
                <span>Full CBT →</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 2. STEP 1: UPLOAD DOCUMENT OR SNAP PHOTOS (Hidden while reviewing a focused missed topic unless toggled) */}
      {(!initialContext || showUploaderOverride) && (
      <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-extrabold text-zinc-950 dark:text-white">
              Step 1: Upload Study Notes, PDF, or Photos
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              <Camera className="w-3 h-3" />
              <span>Vision Ready</span>
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Upload a <strong className="text-zinc-800 dark:text-zinc-200">PDF, TXT, or Markdown</strong> document OR snap/upload up to{' '}
            <strong className="text-zinc-800 dark:text-zinc-200">{MAX_STUDY_IMAGES} photos & screenshots</strong> (JPG, PNG, WEBP) of your notebook, textbook, or whiteboard.
          </p>
        </div>

        {/* Hidden File Inputs */}
        <input
          ref={unifiedUploadInputRef}
          type="file"
          accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown,image/png,image/jpeg,image/webp"
          multiple
          onChange={handleUnifiedFileSelect}
          disabled={isLoading || isCompressingImages}
          className="hidden"
        />
        <input
          ref={cameraCaptureInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleCameraCapture}
          disabled={isLoading || isCompressingImages}
          className="hidden"
        />

        {/* Dual Action Upload Zone */}
        <div className="border-2 border-dashed border-emerald-300 dark:border-emerald-500/40 rounded-3xl p-5 sm:p-6 bg-emerald-50/70 dark:bg-emerald-500/[0.06] space-y-4">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-emerald-600 dark:bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25">
              {(isLoading &&
                (activeActionKey === 'upload' ||
                  activeActionKey === 'hierarchy' ||
                  activeActionKey === 'analyze-images')) ||
              isCompressingImages ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <FileUp className="w-5 h-5" />
              )}
            </div>
            <p className="text-sm font-extrabold text-zinc-950 dark:text-white">
              {isCompressingImages
                ? 'Optimizing photo quality for fast upload...'
                : isLoading && activeActionKey === 'analyze-images'
                ? loadingMessage || 'Reading your image & generating lesson...'
                : isLoading &&
                  (activeActionKey === 'upload' ||
                    activeActionKey === 'hierarchy')
                ? loadingMessage || 'Extracting & structuring document...'
                : 'Upload Study Documents or Snap Your Notebook'}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xl">
              Supports printed notes, handwritten pages, past-question screenshots, diagrams, math equations, and chemical formulas.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 max-w-xl mx-auto">
            <button
              type="button"
              disabled={isLoading || isCompressingImages}
              onClick={() => unifiedUploadInputRef.current?.click()}
              className="liquid-btn-primary inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-xs sm:text-sm font-extrabold disabled:opacity-50"
            >
              <FileUp className="w-4 h-4 shrink-0" />
              <span>Upload PDF / Screenshot / Image</span>
            </button>

            <button
              type="button"
              disabled={
                isLoading ||
                isCompressingImages ||
                attachedImages.length >= MAX_STUDY_IMAGES
              }
              onClick={() => cameraCaptureInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border border-amber-400/60 dark:border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-xs sm:text-sm font-extrabold transition-colors disabled:opacity-50"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>Snap Notebook / Textbook</span>
            </button>
          </div>

          <p className="text-[11px] text-center text-zinc-500 dark:text-zinc-400">
            Select up to <strong className="text-zinc-800 dark:text-zinc-200">{MAX_STUDY_IMAGES} photos</strong> at once • Auto-compressed in your browser for low-data Nigerian networks
          </p>
        </div>

        {/* Attached Photo / Screenshot Preview Strip */}
        {attachedImages.length > 0 && (
          <div className="rounded-2xl border border-emerald-300/80 dark:border-emerald-500/35 bg-white dark:bg-[#121216] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <p className="text-xs sm:text-sm font-extrabold text-zinc-950 dark:text-white">
                  Attached Study {attachedImages.length === 1 ? 'Photo' : 'Photos'} ({attachedImages.length}/{MAX_STUDY_IMAGES})
                </p>
              </div>
              <div className="flex items-center gap-2">
                {attachedImages.length < MAX_STUDY_IMAGES && (
                  <button
                    type="button"
                    disabled={isLoading || isCompressingImages}
                    onClick={() => unifiedUploadInputRef.current?.click()}
                    className="liquid-btn-ghost inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold disabled:opacity-50"
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Add Photo</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => setAttachedImages([])}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-white/10 text-[11px] font-bold text-zinc-600 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {attachedImages.map((img, idx) => (
                <div
                  key={img.id}
                  className="group relative rounded-2xl overflow-hidden border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#09090B]"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-100 dark:bg-black/60">
                    <img
                      src={img.previewDataUrl}
                      alt={`Attached study page ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleRemoveAttachedImage(img.id)}
                    aria-label={`Remove ${img.fileName}`}
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-zinc-950/80 hover:bg-red-600 text-white flex items-center justify-center border border-white/15 shadow-md transition-colors disabled:opacity-50"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <div className="px-3 py-2 flex items-center justify-between gap-2 border-t border-zinc-200 dark:border-white/10">
                    <span className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300 truncate">
                      Page {idx + 1}: {img.fileName}
                    </span>
                    <span className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400 shrink-0 tabular-nums">
                      {formatImageSize(img.sizeBytes)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Optional Subject / Topic Hints */}
            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <label
                  htmlFor="study-img-subject-hint"
                  className="block text-[11px] font-extrabold text-zinc-700 dark:text-zinc-300"
                >
                  Subject (Optional — auto-detected if blank)
                </label>
                <input
                  id="study-img-subject-hint"
                  type="text"
                  value={imageSubjectHint}
                  onChange={(e) => setImageSubjectHint(e.target.value)}
                  disabled={isLoading}
                  placeholder="e.g. Physics, Chemistry, Mathematics..."
                  className="liquid-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="study-img-topic-hint"
                  className="block text-[11px] font-extrabold text-zinc-700 dark:text-zinc-300"
                >
                  Topic Focus (Optional)
                </label>
                <input
                  id="study-img-topic-hint"
                  type="text"
                  value={imageTopicHint}
                  onChange={(e) => setImageTopicHint(e.target.value)}
                  disabled={isLoading}
                  placeholder="e.g. Electrolysis, Quadratic Equations..."
                  className="liquid-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Generates full Teacher Lecture, worked examples, Flashcards & 5-Question Mastery Check.
              </p>
              <button
                type="button"
                disabled={isLoading || isCompressingImages}
                onClick={() => void handleGenerateLessonFromImages()}
                className="liquid-btn-primary inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold disabled:opacity-50 w-full sm:w-auto"
              >
                {isLoading && activeActionKey === 'analyze-images' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {attachedImages.length === 1
                        ? 'Reading your image & generating lesson...'
                        : `Reading your ${attachedImages.length} images & generating lesson...`}
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>
                      Generate Lesson from{' '}
                      {attachedImages.length === 1
                        ? 'Image'
                        : `${attachedImages.length} Images`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <label
            htmlFor="study-notes-paste"
            className="block text-xs font-extrabold text-zinc-800 dark:text-zinc-200"
          >
            Or paste study notes directly
          </label>
          <textarea
            id="study-notes-paste"
            value={rawTextInput}
            onChange={(e) => setRawTextInput(e.target.value)}
            rows={3}
            placeholder="Paste lecture notes, textbook chapters, or revision summaries here..."
            className="liquid-input w-full rounded-2xl p-3.5 text-xs"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleVerifyPastedText}
              disabled={!rawTextInput.trim() || isLoading}
              className="liquid-btn-cobalt inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold disabled:opacity-50"
            >
              <FileCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
              <span>Extract & Build AI Hierarchy</span>
            </button>
          </div>
        </div>

        {/* Active File Diagnostics Strip */}
        {activeFile && diagnostics && (
          <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.04] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    diagnostics.passed
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-red-50 dark:bg-red-500/15 border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400'
                  }`}
                >
                  {diagnostics.passed ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <ShieldAlert className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-zinc-950 dark:text-white truncate">
                    {activeFile.fileName}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {diagnostics.pageCount}{' '}
                    {diagnostics.pageCount === 1 ? 'page' : 'pages'} •{' '}
                    {diagnostics.wordCount.toLocaleString()} words •{' '}
                    {activeFile.fileSizeLabel}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRawPreview((v) => !v)}
                  className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold"
                >
                  {showRawPreview ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {showRawPreview ? 'Hide Text Preview' : 'Text Preview'}
                  </span>
                </button>
                {diagnostics.passed && (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() =>
                      runHierarchyExtraction(activeFile, diagnostics.pageCount)
                    }
                    className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 ${
                        activeActionKey === 'hierarchy' ? 'animate-spin' : ''
                      }`}
                    />
                    <span>Refresh AI Topics</span>
                  </button>
                )}
              </div>
            </div>

            {showRawPreview && (
              <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#09090B] p-3.5 max-h-56 overflow-y-auto">
                <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {extractedPreviewText || 'No readable text extracted.'}
                </pre>
              </div>
            )}
          </div>
        )}
      </section>
      )}

      {/* LOADING & ERROR BANNERS */}
      {isLoading && loadingMessage && (
        <div
          ref={loadingBannerRef}
          className="liquid-glass rounded-2xl border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/12 p-4 flex items-center gap-3 text-emerald-700 dark:text-emerald-300"
        >
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600 dark:text-emerald-400 shrink-0" />
          <p className="text-xs sm:text-sm font-extrabold">{loadingMessage}</p>
        </div>
      )}

      {errorMessage && (
        <div
          ref={errorAlertRef}
          role="alert"
          className="rounded-2xl border border-red-300 dark:border-red-500/35 bg-red-50 dark:bg-red-500/12 p-4 flex flex-wrap items-start justify-between gap-3 text-red-700 dark:text-red-400"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-700 dark:text-red-400" />
            <div className="space-y-1 text-xs">
              <p className="font-extrabold text-red-700 dark:text-red-400">Action Required</p>
              <p className="leading-relaxed text-red-700 dark:text-red-300">
                {formatFriendlyAiError(errorMessage)}
              </p>
            </div>
          </div>
          {activeFile && diagnostics?.passed && !hierarchy && (
            <button
              type="button"
              onClick={() =>
                runHierarchyExtraction(activeFile, diagnostics.pageCount)
              }
              className="px-3.5 py-2 rounded-xl bg-red-600 dark:bg-red-500 hover:bg-red-700 dark:hover:bg-red-400 text-white text-xs font-extrabold shrink-0 transition-colors"
            >
              Retry AI Structure
            </button>
          )}
          {!activeFile && initialContext && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() =>
                void handleGenerateLecture({
                  useCurriculumContext: true,
                  includePracticePack: true,
                })
              }
              className="px-3.5 py-2 rounded-xl bg-red-600 dark:bg-red-500 hover:bg-red-700 dark:hover:bg-red-400 text-white text-xs font-extrabold shrink-0 transition-colors disabled:opacity-50"
            >
              Retry Topic Lesson
            </button>
          )}
        </div>
      )}

      {/* 3. STEP 2: SCOPE SELECTOR & GEMINI TEACHER LAUNCHPAD */}
      {activeFile && diagnostics?.passed && (
        <section className="liquid-glass rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Step 2: Choose Scope & Launch Gemini Teacher
              </span>
              <h2 className="text-base font-extrabold text-zinc-950 dark:text-white">
                Active Scope: {activeScopeLabel}
              </h2>
            </div>

            {hierarchyTopics.length > 0 && (
              <div className="flex items-center gap-2.5 tabular-nums">
                <span className="text-xs font-extrabold text-zinc-800 dark:text-zinc-200">
                  Progress: {completedTopicCount}/{hierarchyTopics.length} Topics
                  ({completionPercent}%)
                </span>
                <div className="w-24 h-2 rounded-full bg-black/70 border border-zinc-200 dark:border-white/10 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                    style={{ width: `${completionPercent}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Scope Radio Buttons */}
          <div className="grid sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setSelectionScope('entire-document')}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                selectionScope === 'entire-document'
                  ? 'bg-emerald-50 dark:bg-emerald-500/20 text-zinc-950 dark:text-white border-emerald-300 dark:border-emerald-500/60 shadow-sm shadow-emerald-500/15'
                  : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] hover:border-zinc-300 dark:hover:border-white/25'
              }`}
            >
              <p className="text-xs font-extrabold">1. Entire Document</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  selectionScope === 'entire-document'
                    ? 'text-emerald-100/90'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                Overview & major lessons across all topics
              </p>
            </button>

            <button
              type="button"
              disabled={hierarchyTopics.length === 0}
              onClick={() => {
                setSelectionScope('specific-topic');
                if (!selectedTopicId && hierarchyTopics[0]) {
                  setSelectedTopicId(hierarchyTopics[0].id);
                  setSelectedTopicTitle(hierarchyTopics[0].title);
                }
              }}
              className={`p-3.5 rounded-2xl border text-left transition-all disabled:opacity-45 ${
                selectionScope === 'specific-topic'
                  ? 'bg-emerald-50 dark:bg-emerald-500/20 text-zinc-950 dark:text-white border-emerald-300 dark:border-emerald-500/60 shadow-sm shadow-emerald-500/15'
                  : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] hover:border-zinc-300 dark:hover:border-white/25'
              }`}
            >
              <p className="text-xs font-extrabold">2. Specific Topic</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  selectionScope === 'specific-topic'
                    ? 'text-emerald-100/90'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                Deep dive into one topic from the document
              </p>
            </button>

            <button
              type="button"
              disabled={
                hierarchyTopics.length === 0 ||
                !hierarchyTopics.some((t) => t.subtopics.length > 0)
              }
              onClick={() => {
                const topicWithSub =
                  selectedTopicNode && selectedTopicNode.subtopics.length > 0
                    ? selectedTopicNode
                    : hierarchyTopics.find((t) => t.subtopics.length > 0);
                if (topicWithSub) {
                  setSelectedTopicId(topicWithSub.id);
                  setSelectedTopicTitle(topicWithSub.title);
                  setSelectedSubtopicTitle(
                    selectedSubtopicTitle &&
                      topicWithSub.subtopics.some(
                        (s) => s.title === selectedSubtopicTitle
                      )
                      ? selectedSubtopicTitle
                      : topicWithSub.subtopics[0].title
                  );
                  setSelectionScope('specific-subtopic');
                }
              }}
              className={`p-3.5 rounded-2xl border text-left transition-all disabled:opacity-45 ${
                selectionScope === 'specific-subtopic'
                  ? 'bg-emerald-50 dark:bg-emerald-500/20 text-zinc-950 dark:text-white border-emerald-300 dark:border-emerald-500/60 shadow-sm shadow-emerald-500/15'
                  : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] hover:border-zinc-300 dark:hover:border-white/25'
              }`}
            >
              <p className="text-xs font-extrabold">3. Specific Subtopic</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  selectionScope === 'specific-subtopic'
                    ? 'text-emerald-100/90'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                Laser-focused mastery on one subtopic
              </p>
            </button>
          </div>

          {/* Topic & Subtopic Dropdown Selectors */}
          {selectionScope !== 'entire-document' && hierarchyTopics.length > 0 && (
            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="scope-topic-select"
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                >
                  Select Topic
                </label>
                <select
                  id="scope-topic-select"
                  value={selectedTopicId}
                  onChange={(e) => {
                    const nextTopic = hierarchyTopics.find(
                      (t) => t.id === e.target.value
                    );
                    setSelectedTopicId(e.target.value);
                    setSelectedTopicTitle(nextTopic?.title || '');
                    setSelectedSubtopicTitle(
                      nextTopic?.subtopics?.[0]?.title || ''
                    );
                  }}
                  className="liquid-input w-full px-3.5 py-2.5 rounded-xl text-xs font-extrabold"
                >
                  {hierarchyTopics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.title}
                    </option>
                  ))}
                </select>
              </div>

              {selectionScope === 'specific-subtopic' && (
                <div>
                  <label
                    htmlFor="scope-subtopic-select"
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                  >
                    Select Subtopic
                  </label>
                  <select
                    id="scope-subtopic-select"
                    value={selectedSubtopicTitle}
                    onChange={(e) => setSelectedSubtopicTitle(e.target.value)}
                    disabled={availableSubtopics.length === 0}
                    className="liquid-input w-full px-3.5 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-50"
                  >
                    {availableSubtopics.length === 0 ? (
                      <option value="">No subtopics under this topic</option>
                    ) : (
                      availableSubtopics.map((sub) => (
                        <option key={sub.id} value={sub.title}>
                          {sub.title}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => handleGenerateLecture()}
              className="liquid-btn-primary inline-flex items-center gap-2 px-5 py-3 rounded-2xl disabled:opacity-50 text-xs sm:text-sm font-extrabold"
            >
              {activeActionKey === 'lecture' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <GraduationCap className="w-4 h-4" />
              )}
              <span>Teach Selected Scope with Gemini</span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => handleGenerateFlashcards(false)}
              className="liquid-btn-cobalt inline-flex items-center gap-2 px-4 py-3 rounded-2xl disabled:opacity-50 text-xs font-extrabold"
            >
              {activeActionKey === 'flashcards' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Layers className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
              )}
              <span>Active-Recall Flashcards</span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => handleGenerateQuiz(false)}
              className="liquid-btn-ghost inline-flex items-center gap-2 px-4 py-3 rounded-2xl disabled:opacity-50 text-xs font-extrabold"
            >
              {activeActionKey === 'quiz' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Zap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>CBT Practice Quiz</span>
            </button>
          </div>
        </section>
      )}

      {/* 4. WORKSPACE NAVIGATION TABS */}
      {(activeFile ||
        activeSummary ||
        flashcards.length > 0 ||
        quizQuestions.length > 0 ||
        activeTab === 'study-library') && (
        <div
          ref={outputSectionRef}
          className="flex flex-wrap items-center gap-2 border-b border-zinc-200 dark:border-white/10 pb-3"
        >
          {activeFile && (
            <button
              type="button"
              onClick={() => setActiveTab('hierarchy')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
                activeTab === 'hierarchy'
                  ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/50 text-zinc-950 dark:text-white'
                  : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>AI Hierarchy ({hierarchyTopics.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('lecture')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
              activeTab === 'lecture'
                ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/50 text-zinc-950 dark:text-white'
                : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Teacher Lecture</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('flashcards')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
              activeTab === 'flashcards'
                ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/50 text-zinc-950 dark:text-white'
                : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Flashcards ({flashcards.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('quiz')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
              activeTab === 'quiz'
                ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/50 text-zinc-950 dark:text-white'
                : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>CBT Quiz ({quizQuestions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('study-library')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
              activeTab === 'study-library'
                ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/50 text-zinc-950 dark:text-white'
                : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
            }`}
          >
            <Library className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Study Library ({savedSummaries.length})</span>
          </button>
        </div>
      )}

      {/* TAB 1: AI LEARNING HIERARCHY TREE */}
      {activeTab === 'hierarchy' && activeFile && diagnostics?.passed && (
        <section className="liquid-glass rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-white/10">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                AI Learning Hierarchy • {hierarchy?.subject || 'Analyzing...'}
              </span>
              <h3 className="text-base font-extrabold text-zinc-950 dark:text-white">
                {activeFile.title}
              </h3>
            </div>
            {hierarchy && (
              <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 tabular-nums">
                {hierarchy.topics.length} Topics •{' '}
                {hierarchy.topics.reduce(
                  (sum, t) => sum + t.subtopics.length,
                  0
                )}{' '}
                Subtopics
              </span>
            )}
          </div>

          {!hierarchy && !isLoading && (
            <div className="rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 p-6 text-center space-y-3">
              <p className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                No AI topic hierarchy built for this document yet.
              </p>
              <button
                type="button"
                onClick={() =>
                  runHierarchyExtraction(activeFile, diagnostics.pageCount)
                }
                className="liquid-btn-cobalt inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                <span>Build Hierarchy with Gemini</span>
              </button>
            </div>
          )}

          {hierarchy && hierarchy.topics.length > 0 && (
            <div className="space-y-3">
              {hierarchy.topics.map((topic, idx) => {
                const isExpanded = expandedTopicId === topic.id;
                const isCompleted = completedTopicIds.includes(topic.id);
                const isSelected =
                  selectionScope !== 'entire-document' &&
                  selectedTopicId === topic.id;
                const topicActionKey = `topic:${topic.id}`;

                return (
                  <div
                    key={topic.id}
                    className={`rounded-2xl border transition-all ${
                      isSelected
                        ? 'border-emerald-300 dark:border-emerald-500/50 bg-emerald-50 dark:bg-emerald-500/[0.08]'
                        : 'border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03]'
                    }`}
                  >
                    <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleToggleTopicCompleted(topic.id)}
                          aria-label={
                            isCompleted
                              ? `Mark ${topic.title} incomplete`
                              : `Mark ${topic.title} completed`
                          }
                          className="shrink-0 text-emerald-600 dark:text-emerald-400 hover:scale-105 transition-transform"
                        >
                          {isCompleted ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Circle className="w-5 h-5 text-zinc-500 dark:text-zinc-500 hover:text-emerald-700 dark:hover:text-emerald-300" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTopicId(isExpanded ? '' : topic.id)
                          }
                          className="flex items-center gap-2 text-left min-w-0 flex-1"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-extrabold truncate ${
                                isCompleted
                                  ? 'text-zinc-500 dark:text-zinc-500 line-through'
                                  : 'text-zinc-950 dark:text-white'
                              }`}
                            >
                              {idx + 1}. {topic.title}
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {topic.academicCategory} •{' '}
                              {topic.estimatedLocationLabel} •{' '}
                              {topic.subtopics.length} subtopics •{' '}
                              {topic.formulas.length} formulas
                            </p>
                          </div>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() =>
                            handleGenerateLecture({
                              scope: 'specific-topic',
                              topicId: topic.id,
                              topicTitle: topic.title,
                              subtopicTitle: '',
                            })
                          }
                          className="liquid-btn-cobalt inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold disabled:opacity-50"
                        >
                          {activeActionKey === topicActionKey ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <GraduationCap className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                          )}
                          <span>Teach Topic</span>
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-4 pb-4 pt-3 border-t border-zinc-200 dark:border-white/10 space-y-4 bg-black/70 rounded-b-2xl">
                        {/* Subtopics */}
                        {topic.subtopics.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                              Subtopics ({topic.subtopics.length})
                            </p>
                            <div className="grid sm:grid-cols-2 gap-2.5">
                              {topic.subtopics.map((sub) => {
                                const subKey = `sub:${topic.id}:${sub.title}`;
                                return (
                                  <div
                                    key={sub.id}
                                    className="p-3 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-xs font-extrabold text-zinc-950 dark:text-white truncate">
                                        {sub.title}
                                      </p>
                                      {sub.concepts[0]?.explanation && (
                                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                                          {sub.concepts[0].explanation}
                                        </p>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      disabled={isLoading}
                                      onClick={() =>
                                        handleGenerateLecture({
                                          scope: 'specific-subtopic',
                                          topicId: topic.id,
                                          topicTitle: topic.title,
                                          subtopicTitle: sub.title,
                                        })
                                      }
                                      className="liquid-btn-ghost px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold shrink-0 disabled:opacity-50"
                                    >
                                      {activeActionKey === subKey
                                        ? 'Loading...'
                                        : 'Teach Subtopic'}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Concepts */}
                        {topic.concepts.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                              Core Concepts
                            </p>
                            <div className="space-y-2">
                              {topic.concepts.map((concept) => (
                                <div
                                  key={concept.id}
                                  className="p-3 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-xs"
                                >
                                  <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
                                    <MathText text={concept.title} />:{' '}
                                  </span>
                                  <MathText
                                    text={concept.explanation}
                                    className="text-zinc-800 dark:text-zinc-200"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Formulas */}
                        {topic.formulas.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                              <Calculator className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Key Formulas</span>
                            </p>
                            <div className="grid sm:grid-cols-2 gap-2.5">
                              {topic.formulas.map((formula) => (
                                <div
                                  key={formula.id}
                                  className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.08] border border-emerald-300 dark:border-emerald-500/25 space-y-1.5"
                                >
                                  <p className="text-sm font-semibold text-zinc-950 dark:text-white overflow-x-auto">
                                    <MathText
                                      text={formula.expression}
                                      asFormula
                                    />
                                  </p>
                                  <p className="text-[11px] text-zinc-700 dark:text-zinc-300">
                                    <MathText text={formula.description} />
                                  </p>
                                  {formula.variables.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                      {formula.variables.map((v, vIdx) => (
                                        <span
                                          key={vIdx}
                                          className="px-2 py-0.5 rounded-md bg-black/70 border border-zinc-200 dark:border-white/10 text-[10px] font-bold text-zinc-800 dark:text-zinc-200"
                                        >
                                          <strong className="text-emerald-700 dark:text-emerald-300">
                                            <MathText
                                              text={v.symbol}
                                              asFormula
                                            />
                                          </strong>
                                          :{' '}
                                          <MathText text={v.meaning} />
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Worked Examples */}
                        {topic.workedExamples.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                              Worked Examples from Document
                            </p>
                            <div className="space-y-2">
                              {topic.workedExamples.map((ex) => (
                                <div
                                  key={ex.id}
                                  className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.08] border border-emerald-300 dark:border-emerald-500/25 space-y-1.5 text-xs"
                                >
                                  <p className="font-extrabold text-zinc-950 dark:text-white">
                                    <MathText text={ex.problemStatement} />
                                  </p>
                                  <ol className="list-decimal list-inside space-y-1 text-zinc-800 dark:text-zinc-200">
                                    {ex.solutionSteps.map((step, sIdx) => (
                                      <li key={sIdx}>
                                        <MathText text={step} />
                                      </li>
                                    ))}
                                  </ol>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: LIVE GEMINI TEACHER LECTURE */}
      {activeTab === 'lecture' && (
        <section className="liquid-glass rounded-3xl p-6 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <BackButton
              variant="compact"
              label={getStepBackLabel()}
              onClick={handleStepBack}
            />
          </div>
          {!activeSummary ? (
            <div className="text-center py-8 space-y-2">
              <GraduationCap className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <p className="text-sm font-extrabold text-zinc-950 dark:text-white">
                No Gemini Lecture Open Yet
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Select a document, topic, or subtopic above and click "Teach
                Selected Scope with Gemini".
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-white/10">
                <div className="space-y-1">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    {activeSummary.teacherLecture?.scopeLabel ||
                      activeSummary.subject ||
                      'Gemini Teacher Lecture'}
                  </span>
                  <h2 className="text-xl font-extrabold text-zinc-950 dark:text-white">
                    {activeSummary.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    <MathText
                      text={
                        activeSummary.teacherLecture?.lecturerIntro ||
                        activeSummary.overview
                      }
                    />
                  </p>
                </div>

                {lessons.length > 1 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewAllLessons((v) => !v)}
                      className="liquid-btn-ghost px-3 py-1.5 rounded-xl text-xs font-extrabold"
                    >
                      {viewAllLessons ? 'Single Lesson View' : 'View All Lessons'}
                    </button>
                  </div>
                )}
              </div>

              {/* Lesson Navigator if Single View */}
              {lessons.length > 1 && !viewAllLessons && (
                <div className="flex items-center justify-between gap-3 bg-zinc-50 dark:bg-white/[0.04] rounded-2xl p-3 border border-zinc-200 dark:border-white/10">
                  <button
                    type="button"
                    disabled={lessonIndex === 0}
                    onClick={() => setLessonIndex((i) => Math.max(0, i - 1))}
                    className="liquid-btn-ghost inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Previous</span>
                  </button>
                  <span className="text-xs font-extrabold text-zinc-950 dark:text-white tabular-nums">
                    Lesson {lessonIndex + 1} of {lessons.length}
                  </span>
                  <button
                    type="button"
                    disabled={lessonIndex >= lessons.length - 1}
                    onClick={() =>
                      setLessonIndex((i) => Math.min(lessons.length - 1, i + 1))
                    }
                    className="liquid-btn-ghost inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold disabled:opacity-40"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Rich Teacher Lesson Cards */}
              {lessons.length > 0 ? (
                <div className="space-y-6">
                  {(viewAllLessons
                    ? lessons.map((item, i) => ({ item, actualIdx: i }))
                    : activeLesson
                    ? [
                        {
                          item: activeLesson,
                          actualIdx: Math.min(
                            lessonIndex,
                            Math.max(0, lessons.length - 1)
                          ),
                        },
                      ]
                    : []
                  ).map(({ item: lesson, actualIdx }) => {
                    const isDeepDiving = deepDiveLoadingIndex === actualIdx;
                    const originalExamples = lesson.originalWorkedExamples || [];
                    const followUps = lesson.deepDiveFollowUps || [];

                    return (
                      <article
                        key={`${lesson.topicTitle}-${actualIdx}`}
                        className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] p-5 space-y-4"
                      >
                        <h3 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
                          {lesson.topicTitle}
                        </h3>

                        {/* 1. Everyday Analogy & Mental Model (Before Formal Theory) */}
                        {lesson.humanAnalogyAndIntuition && (
                          <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/25 p-4 space-y-1.5">
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                              <Brain className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                              <span>
                                Everyday Analogy & Mental Model (Start Here)
                              </span>
                            </h4>
                            <p className="text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                              <MathText text={lesson.humanAnalogyAndIntuition} />
                            </p>
                          </div>
                        )}

                        {/* 2. Deep First-Principles Reasoning Walkthrough */}
                        {lesson.deepReasoningWalkthrough && (
                          <div className="rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 p-4 space-y-1.5">
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-950 dark:text-white flex items-center gap-1.5">
                              <GraduationCap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                              <span>
                                Why It Works — First-Principles Teacher
                                Walkthrough
                              </span>
                            </h4>
                            <p className="text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                              <MathText text={lesson.deepReasoningWalkthrough} />
                            </p>
                          </div>
                        )}

                        {/* 3. Formal Concept Explanation */}
                        <div className="rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 p-4 space-y-1.5">
                          <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4" />
                            <span>Clear Concept Explanation</span>
                          </h4>
                          <p className="text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                            <MathText text={lesson.conceptExplanation} />
                          </p>
                        </div>

                        {/* 4. Key Formulas & Rules */}
                        {lesson.keyFormulas && lesson.keyFormulas.length > 0 && (
                          <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.08] border border-emerald-300 dark:border-emerald-500/25 p-4 space-y-2">
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                              <Calculator className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                              <span>Key Formulas & Rules</span>
                            </h4>
                            <ul className="space-y-1.5">
                              {lesson.keyFormulas.map((formula, fIdx) => (
                                <li
                                  key={fIdx}
                                  className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-white bg-black/70 px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-white/10 overflow-x-auto"
                                >
                                  <MathText text={formula} asFormula />
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* 5. Brand-New Original Worked Examples */}
                        {originalExamples.length > 0 && (
                          <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.07] border border-emerald-300 dark:border-emerald-500/25 p-4 space-y-3">
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                              <span>
                                Original Worked Examples Created by Your Teacher
                                ({originalExamples.length})
                              </span>
                            </h4>
                            <div className="space-y-3">
                              {originalExamples.map((ex, exIdx) =>
                                renderWorkedExampleCard(
                                  ex,
                                  `Original Example ${exIdx + 1}`,
                                  `${actualIdx}-orig-${exIdx}`
                                )
                              )}
                            </div>
                          </div>
                        )}

                        {/* 6. Confusion, Misconceptions, Examiner Tricks, Real-Life, Study Tips */}
                        <div className="grid md:grid-cols-2 gap-3.5">
                          <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/25 p-4 space-y-1.5">
                            <h4 className="text-xs font-extrabold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                              <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                              <span>Why Students Get Confused</span>
                            </h4>
                            <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                              <MathText text={lesson.whyStudentsGetConfused} />
                            </p>
                          </div>

                          <div className="rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-300 dark:border-red-500/25 p-4 space-y-1.5">
                            <h4 className="text-xs font-extrabold text-red-700 dark:text-red-400 flex items-center gap-1.5">
                              <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400" />
                              <span>Common Misconceptions</span>
                            </h4>
                            <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                              <MathText text={lesson.commonMisconceptions} />
                            </p>
                          </div>

                          <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/25 p-4 space-y-1.5">
                            <h4 className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                              <Zap className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                              <span>WAEC / JAMB Examiner Tricks</span>
                            </h4>
                            <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                              <MathText text={lesson.examinerTricks} />
                            </p>
                          </div>

                          <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/25 p-4 space-y-1.5">
                            <h4 className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                              <Compass className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                              <span>Real-Life Applications</span>
                            </h4>
                            <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                              <MathText text={lesson.realLifeApplications} />
                            </p>
                          </div>
                        </div>

                        <div className="rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-emerald-300 dark:border-emerald-500/30 p-4 space-y-1.5">
                          <h4 className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                            <Lightbulb className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            <span>Teacher's Study Tips</span>
                          </h4>
                          <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                            <MathText text={lesson.studyTips} />
                          </p>
                        </div>

                        {/* 7. Appended Deeper Explanations & Brand-New Examples */}
                        {followUps.length > 0 && (
                          <div className="space-y-3 pt-1">
                            {followUps.map((deepNote, dIdx) => (
                              <div
                                key={deepNote.id}
                                className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.07] border border-emerald-300 dark:border-emerald-500/40 p-4 space-y-3"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    <span>
                                      Teacher's Deep Dive #{dIdx + 1}
                                    </span>
                                  </span>
                                  {deepNote.studentQuestion && (
                                    <span className="px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-white/10 border border-zinc-200 dark:border-white/15 text-[11px] font-bold text-zinc-950 dark:text-white">
                                      Your Question: "{deepNote.studentQuestion}"
                                    </span>
                                  )}
                                </div>

                                <div className="rounded-xl bg-black/70 border border-zinc-200 dark:border-white/10 p-3.5">
                                  <p className="text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                                    <MathText
                                      text={deepNote.deeperExplanation}
                                    />
                                  </p>
                                </div>

                                {deepNote.newWorkedExample &&
                                  renderWorkedExampleCard(
                                    deepNote.newWorkedExample,
                                    `Bonus Original Example #${dIdx + 1}`,
                                    `${deepNote.id}-ex`
                                  )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* 8. On-Demand "Ask Teacher to Explain Deeper + Create Another Example" */}
                        <div className="rounded-2xl bg-zinc-50 dark:bg-white/[0.03] border border-dashed border-zinc-200 dark:border-white/20 p-4 space-y-3">
                          <div className="space-y-0.5">
                            <p className="text-xs font-extrabold text-zinc-950 dark:text-white flex items-center gap-1.5">
                              <PlusCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                              <span>
                                Still want more clarity on "{lesson.topicTitle}"?
                              </span>
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              Ask a specific follow-up question below (optional)
                              or leave blank for a deeper first-principles
                              breakdown and a brand-new worked example.
                            </p>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <input
                              type="text"
                              value={lessonQuestionInputs[actualIdx] || ''}
                              onChange={(e) =>
                                setLessonQuestionInputs((prev) => ({
                                  ...prev,
                                  [actualIdx]: e.target.value,
                                }))
                              }
                              disabled={isDeepDiving || isLoading}
                              placeholder="Optional: Ask your teacher a question about this lesson..."
                              className="liquid-input flex-1 rounded-xl px-3.5 py-2.5 text-xs"
                            />
                            <button
                              type="button"
                              disabled={isDeepDiving || isLoading}
                              onClick={() =>
                                handleExplainLessonDeeper(actualIdx)
                              }
                              className="liquid-btn-cobalt inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl disabled:opacity-50 text-xs font-extrabold shrink-0"
                            >
                              {isDeepDiving ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700 dark:text-emerald-300" />
                                  <span>Teacher is writing...</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                                  <span>
                                    Ask Teacher to Explain Deeper + Create
                                    Another Example
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                /* Fallback for legacy Study Library summaries */
                <div className="space-y-3">
                  {activeSummary.detailedSections.map((sec, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.04] p-4 space-y-1.5"
                    >
                      <h4 className="text-sm font-extrabold text-zinc-950 dark:text-white">
                        <MathText text={sec.heading} />
                      </h4>
                      <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                        <MathText text={sec.body} />
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Key Takeaways & Revision Checklist */}
              {(activeSummary.keyTakeaways.length > 0 ||
                activeSummary.revisionChecklist.length > 0) && (
                <div className="grid md:grid-cols-2 gap-4 pt-2">
                  {activeSummary.keyTakeaways.length > 0 && (
                    <div className="rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 p-4 space-y-2">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        Key Takeaways
                      </h4>
                      <ul className="space-y-1.5">
                        {activeSummary.keyTakeaways.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-xs text-zinc-800 dark:text-zinc-200"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <MathText text={item} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeSummary.revisionChecklist.length > 0 && (
                    <div className="rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 p-4 space-y-2">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        Exam Revision Checklist
                      </h4>
                      <ul className="space-y-1.5">
                        {activeSummary.revisionChecklist.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-xs text-zinc-800 dark:text-zinc-200"
                          >
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <MathText text={item} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* TAB 3: ACTIVE-RECALL FLASHCARDS */}
      {activeTab === 'flashcards' && (
        <section className="liquid-glass rounded-3xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <BackButton
              variant="compact"
              label={getStepBackLabel()}
              onClick={handleStepBack}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-white/10">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Active-Recall Flashcards
              </span>
              <h3 className="text-base font-extrabold text-zinc-950 dark:text-white">
                Tap any card to flip between question & answer ({flashcards.length}
                )
              </h3>
            </div>
            {flashcards.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setFlippedCardIds(
                      flippedCardIds.length === flashcards.length
                        ? []
                        : flashcards.map((c) => c.id)
                    )
                  }
                  className="liquid-btn-ghost px-3 py-1.5 rounded-xl text-xs font-extrabold"
                >
                  {flippedCardIds.length === flashcards.length
                    ? 'Hide All Answers'
                    : 'Flip All Cards'}
                </button>
              </div>
            )}
          </div>

          {flashcards.length === 0 ? (
            <div className="text-center py-8 space-y-2">
              <Layers className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <p className="text-sm font-extrabold text-zinc-950 dark:text-white">
                No Flashcards Generated Yet
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Click "Active-Recall Flashcards" above to generate tap-to-flip
                revision cards for your selected scope.
              </p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {flashcards.map((card, idx) => {
                const isFlipped = flippedCardIds.includes(card.id);
                return (
                  <div
                    key={card.id}
                    className={`rounded-2xl border p-5 transition-all duration-300 flex flex-col justify-between gap-4 ${
                      isFlipped
                        ? 'bg-emerald-50 dark:bg-emerald-500/12 border-emerald-300 dark:border-emerald-500/55 shadow-lg shadow-emerald-500/10'
                        : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/12 hover:border-emerald-400 dark:hover:border-emerald-500/40 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleCardFlip(card.id)}
                      className="text-left space-y-2.5 w-full"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                            isFlipped
                              ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                              : 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          Card {idx + 1} • {isFlipped ? 'Answer' : 'Prompt'}
                        </span>
                        <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 truncate max-w-[160px]">
                          {card.topic}
                        </span>
                      </div>

                      <p
                        className={`text-sm leading-relaxed ${
                          isFlipped
                            ? 'text-emerald-50 font-semibold'
                            : 'text-zinc-950 dark:text-white font-extrabold'
                        }`}
                      >
                        <MathText
                          text={isFlipped ? card.backAnswer : card.frontPrompt}
                        />
                      </p>

                      <p className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                        {isFlipped
                          ? 'Tap to flip back to prompt'
                          : 'Tap to reveal answer →'}
                      </p>
                    </button>

                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-zinc-200 dark:border-white/10">
                      <span className="text-[10px] font-extrabold uppercase text-zinc-500 dark:text-zinc-400">
                        Confidence:
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            ['learning', 'Need Review'],
                            ['reviewing', 'Getting There'],
                            ['mastered', 'Mastered'],
                          ] as const
                        ).map(([level, label]) => (
                          <button
                            key={level}
                            type="button"
                            onClick={() => handleRateFlashcard(card.id, level)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-extrabold transition-colors border ${
                              card.confidenceLevel === level
                                ? level === 'mastered'
                                  ? 'bg-emerald-600 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-400 text-white dark:text-[#02130C]'
                                  : level === 'reviewing'
                                  ? 'bg-amber-500 border-amber-500 dark:border-amber-400 text-white dark:text-[#181002]'
                                  : 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-zinc-950'
                                : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-white/25 hover:text-zinc-950 dark:hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: CBT PRACTICE QUIZ (WITH MISTAKE BANK SYNC) */}
      {activeTab === 'quiz' && (
        <section className="liquid-glass rounded-3xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <BackButton
              variant="compact"
              label={getStepBackLabel()}
              onClick={handleStepBack}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-white/10">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                CBT Practice Quiz • Auto-Synced with Mistake Bank
              </span>
              <h3 className="text-base font-extrabold text-zinc-950 dark:text-white tabular-nums">
                {quizQuestions.length > 0
                  ? `Answered ${quizStats.answered}/${quizStats.total} • Score: ${quizStats.correct}/${quizStats.total}`
                  : 'Test Your Understanding'}
              </h3>
            </div>

            {quizQuestions.length > 0 && quizStats.answered > 0 && (
              <button
                type="button"
                onClick={handleRetakeQuiz}
                className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retake Quiz</span>
              </button>
            )}
          </div>

          {quizQuestions.length === 0 ? (
            <div className="text-center py-8 space-y-2">
              <Zap className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <p className="text-sm font-extrabold text-zinc-950 dark:text-white">
                No Mastery Check Generated Yet
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Click &ldquo;CBT Practice Quiz&rdquo; above to launch a 5-Question
                Mastery Check. Scoring ≥ 80% immediately upgrades your Topic
                Mastery tier and clears resolved Mistake Bank items.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Closed-Loop Mastery Check Result Banner */}
              {masteryCheckResult && (
                <div
                  role="status"
                  className={`rounded-2xl p-5 border space-y-4 ${
                    masteryCheckResult.passed
                      ? masteryCheckResult.newTier === 'Mastered'
                        ? 'bg-amber-50 dark:bg-amber-500/12 border-amber-400/75 dark:border-amber-500/45 shadow-glow-gold'
                        : 'bg-emerald-50 dark:bg-emerald-500/12 border-emerald-400/70 dark:border-emerald-500/45 shadow-glow-emerald'
                      : 'bg-amber-50 dark:bg-amber-500/10 border-amber-400/60 dark:border-amber-500/35'
                  }`}
                >
                  {masteryCheckResult.passed ? (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                              masteryCheckResult.newTier === 'Mastered'
                                ? 'bg-amber-500 text-[#09090B] border-amber-300'
                                : 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C] border-emerald-400/60'
                            }`}
                          >
                            {masteryCheckResult.newTier === 'Mastered' ? (
                              <Trophy className="w-5 h-5" />
                            ) : (
                              <Award className="w-5 h-5" />
                            )}
                          </div>
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-xs font-extrabold uppercase tracking-wider ${
                                  masteryCheckResult.newTier === 'Mastered'
                                    ? 'text-amber-800 dark:text-amber-300'
                                    : 'text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {masteryCheckResult.tierUpgraded
                                  ? 'Topic Mastery Upgraded!'
                                  : 'Mastery Check Cleared!'}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-white/10 border border-zinc-200 dark:border-white/15 text-zinc-900 dark:text-white text-[11px] font-extrabold tabular-nums">
                                {masteryCheckResult.correctCount}/
                                {masteryCheckResult.totalCount} (
                                {masteryCheckResult.scorePercentage}%)
                              </span>
                            </div>

                            <h4 className="text-base font-extrabold text-zinc-950 dark:text-white flex flex-wrap items-center gap-2">
                              <span>
                                {masteryCheckResult.recoveryRecord.shortTopic}
                              </span>
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-zinc-900/5 dark:bg-white/10 border border-zinc-200 dark:border-white/15 text-xs font-extrabold">
                                <span className="text-zinc-600 dark:text-zinc-300">
                                  {masteryCheckResult.previousTier}
                                </span>
                                <ArrowRight className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span
                                  className={
                                    masteryCheckResult.newTier === 'Mastered'
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-emerald-700 dark:text-emerald-300'
                                  }
                                >
                                  {masteryCheckResult.newTier}
                                </span>
                              </span>
                            </h4>

                            <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                              Your Dashboard Topic Mastery tier has been promoted
                              in real time
                              {masteryCheckResult.resolvedMistakesCount > 0
                                ? ` and ${masteryCheckResult.resolvedMistakesCount} matching Mistake Bank ${
                                    masteryCheckResult.resolvedMistakesCount ===
                                    1
                                      ? 'item was'
                                      : 'items were'
                                  } marked resolved.`
                                : '.'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onLaunchFullTopicCBT(
                                studentClassLevel,
                                masteryCheckResult.recoveryRecord.subject,
                                masteryCheckResult.recoveryRecord.topic
                              )
                            }
                            className="liquid-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold"
                          >
                            <span>Practice Full Topic CBT</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-extrabold tabular-nums">
                          <span className="text-zinc-600 dark:text-zinc-300">
                            Updated Topic Mastery Progress
                          </span>
                          <span className="text-emerald-700 dark:text-emerald-300">
                            {masteryCheckResult.newCumulativeAccuracy}% •{' '}
                            {masteryCheckResult.newTier}
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-zinc-200 dark:bg-white/10 rounded-full overflow-hidden border border-zinc-300/60 dark:border-white/10">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${
                              masteryCheckResult.newTier === 'Mastered'
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{
                              width: `${masteryCheckResult.newCumulativeAccuracy}%`,
                            }}
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase tracking-wider">
                            Status: Recovering
                          </span>
                          <span className="text-xs font-extrabold text-zinc-900 dark:text-white tabular-nums">
                            Score: {masteryCheckResult.correctCount}/
                            {masteryCheckResult.totalCount} (
                            {masteryCheckResult.scorePercentage}%) — Need ≥ 80%
                            to promote
                          </span>
                        </div>
                        <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                          This topic stays in{' '}
                          <strong className="text-amber-800 dark:text-amber-300">
                            Recovering
                          </strong>{' '}
                          and all missed questions have been saved to your
                          Mistake Bank. Read the Gemini explanations below, then
                          retry the quiz to unlock your tier upgrade.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            quizQuestionsListRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }}
                          className="liquid-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>Inspect Explanations</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleRetakeQuiz}
                          className="liquid-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Review Explanations &amp; Retry Quiz</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div ref={quizQuestionsListRef} className="space-y-4">
              {quizQuestions.map((q, idx) => {
                const picked = quizAnswers[q.id];
                const isAnswered = Boolean(picked);
                const isCorrect = picked === q.correctOption;
                const syncedToBank = mistakeSyncedIds.includes(q.id);

                return (
                  <div
                    key={q.id}
                    className={`p-5 rounded-2xl border space-y-4 ${
                      isAnswered && isCorrect
                        ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/45'
                        : isAnswered && !isCorrect
                        ? 'bg-red-50 dark:bg-red-500/10 border-red-300 dark:border-red-500/45'
                        : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-extrabold">
                          Q{idx + 1} • {q.subject}
                        </span>
                        <span className="text-xs font-extrabold text-zinc-800 dark:text-zinc-200">
                          {q.topic}
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-zinc-50 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/10 text-[10px] font-extrabold uppercase text-zinc-700 dark:text-zinc-300">
                        {q.difficulty}
                      </span>
                    </div>

                    <p className="text-sm font-bold text-zinc-950 dark:text-white leading-relaxed">
                      <MathText text={q.questionText} />
                    </p>

                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {(['A', 'B', 'C', 'D'] as CBTOptionKey[]).map((key) => {
                        const isPicked = picked === key;
                        const isRight = key === q.correctOption;

                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={isAnswered}
                            onClick={() => handleSelectQuizOption(q, key)}
                            className={`p-3.5 rounded-xl border text-left text-xs font-bold transition-all flex items-start gap-2 ${
                              isAnswered && isRight
                                ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/70 text-emerald-700 dark:text-emerald-300'
                                : isAnswered && isPicked && !isRight
                                ? 'bg-red-50 dark:bg-red-500/20 border-red-300 dark:border-red-500/70 text-red-700 dark:text-red-400'
                                : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] hover:border-emerald-400 dark:hover:border-emerald-500/40'
                            }`}
                          >
                            <span className="font-mono font-extrabold">
                              {key}.
                            </span>
                            <MathText text={q.options[key]} />
                          </button>
                        );
                      })}
                    </div>

                    {isAnswered && (
                      <div className="p-4 rounded-xl bg-black/70 border border-zinc-200 dark:border-white/10 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {isCorrect ? (
                            <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="w-4 h-4" />
                              Correct! Option {q.correctOption}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-extrabold text-red-700 dark:text-red-400">
                              <XCircle className="w-4 h-4" />
                              Incorrect (You picked {picked}, correct answer is{' '}
                              {q.correctOption})
                            </span>
                          )}

                          {syncedToBank && (
                            <span className="px-2.5 py-0.5 rounded-full bg-red-50 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 text-[10px] font-extrabold">
                              Saved to Dashboard Mistake Bank
                            </span>
                          )}
                        </div>
                        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                          <strong className="text-emerald-700 dark:text-emerald-300">
                            Gemini Explanation:{' '}
                          </strong>
                          <MathText text={q.explanation} />
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: STUDY LIBRARY */}
      {activeTab === 'study-library' && (
        <section className="liquid-glass rounded-3xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <BackButton
              variant="compact"
              label={getStepBackLabel()}
              onClick={handleStepBack}
            />
          </div>
          <h3 className="text-base font-extrabold text-zinc-950 dark:text-white">
            Saved Gemini Lectures in Study Library ({savedSummaries.length})
          </h3>
          {savedSummaries.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              No saved lectures yet. Generate a Gemini Teacher Lecture above and
              it will be saved here automatically.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {savedSummaries.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 hover:border-zinc-300 dark:hover:border-white/20 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-zinc-950 dark:text-white truncate">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {item.subject ? `${item.subject} • ` : ''}
                      {item.overview || item.shortSummary}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSummary(item);
                        setLessonIndex(0);
                        setViewAllLessons(true);
                        setActiveTab('lecture');
                      }}
                      className="liquid-btn-cobalt px-3 py-1.5 rounded-xl text-xs font-extrabold"
                    >
                      Open Lecture
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeSummary?.id === item.id) {
                          setActiveSummary(null);
                        }
                        setSavedSummaries(
                          storageService.deleteStudySummary(item.id)
                        );
                      }}
                      aria-label="Delete saved lecture"
                      title="Delete saved lecture"
                      className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-red-100 dark:hover:bg-red-500/15 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 5. RECENT DOCUMENTS IN PLATFORM STORAGE */}
      {uploadedFiles.length > 0 && (
        <section className="liquid-glass rounded-3xl p-5 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Recent Documents in Platform Storage ({uploadedFiles.length})
          </h3>
          <div className="grid sm:grid-cols-2 gap-3">
            {uploadedFiles.map((file) => {
              const totalTopics = file.learningHierarchy?.topics?.length || 0;
              const doneTopics = (file.completedTopicIds || []).length;

              return (
                <div
                  key={file.id}
                  className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 hover:border-zinc-300 dark:hover:border-white/20 transition-colors flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-zinc-950 dark:text-white truncate">
                        {file.title}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {file.fileSizeLabel}
                        {totalTopics > 0
                          ? ` • ${doneTopics}/${totalTopics} topics completed`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenStoredFile(file)}
                      className="liquid-btn-cobalt px-2.5 py-1 rounded-lg text-[11px] font-extrabold"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeFile?.id === file.id) {
                          setActiveFile(null);
                          setDiagnostics(null);
                          clearArtifacts();
                        }
                        setUploadedFiles(
                          storageService.deleteUploadedStudyFile(file.id)
                        );
                      }}
                      className="p-1 text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-300 transition-colors"
                      aria-label="Delete document"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}