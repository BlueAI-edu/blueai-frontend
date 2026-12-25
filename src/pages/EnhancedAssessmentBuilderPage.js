import { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import ScoreVisibilityField from '@/components/EnhancedAssessmentBuilder/ScoreVisibilityField';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { getApiErrorMessage } from '@/lib/handle-error';
import { useAsync } from '@/hooks/use-async';
import { stepLabel, stepNumber, totalSteps } from '@/lib/builder-steps';
import { LoadingSpinner } from '@/components/common';
import { teacherApi } from '@/services/api';
import { isTieredSubject } from '@/lib/subject-profiles';
import { isLongResponseMarksValid, LONG_RESPONSE_MIN_MARKS, LONG_RESPONSE_MAX_MARKS } from '@/lib/long-response';
import { cleanQuestionsForSave, validateAssociations, collectLocalRefs, assignMissingRefs } from '@/lib/misconceptions';
import { BankQuestionCard } from '@/components/bank/BankQuestionCard';
import { QuestionRoleControl } from '@/components/homework/QuestionRoleControl';

import LeaveConfirmDialog from '../components/EnhancedAssessmentBuilder/LeaveConfirmDialog';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
const AssessmentModeSelector = lazy(() => import('../components/EnhancedAssessmentBuilder/AssessmentModeSelector'));
const QuestionEditor = lazy(() => import('../components/EnhancedAssessmentBuilder/QuestionEditor'));
const AIBulkGenerator = lazy(() => import('../components/EnhancedAssessmentBuilder/AIBulkGenerator'));
const QuestionBankPicker = lazy(() => import('../components/EnhancedAssessmentBuilder/QuestionBankPicker'));
const BankQuestionPanel = lazy(() => import('../components/bank/BankQuestionPanel'));
const OCRExtractionReview = lazy(() => import('../components/EnhancedAssessmentBuilder/OCRExtractionReview'));
const OCRUploadStep = lazy(() => import('../components/EnhancedAssessmentBuilder/OCRUploadStep'));
const QuestionSourcePicker = lazy(() => import('../components/EnhancedAssessmentBuilder/QuestionSourcePicker'));
const ImportFromFile = lazy(() => import('../components/EnhancedAssessmentBuilder/ImportFromFile'));

// Upload as a question source (#360) needs the backend import endpoint (backend #99).
// Off until that's deployed: set REACT_APP_IMPORTS_ENABLED=true to switch it on.
const IMPORTS_ENABLED = process.env.REACT_APP_IMPORTS_ENABLED === 'true';

export const SUBJECT_GROUPS = [
  {
    label: 'Science',
    subjects: ['Science', 'Combined Science', 'Biology', 'Chemistry', 'Physics'],
  },
  {
    label: 'Mathematics',
    subjects: ['Mathematics', 'Further Mathematics', 'Statistics'],
  },
  {
    label: 'English',
    subjects: ['English Language', 'English Literature', 'English'],
  },
  {
    label: 'Humanities',
    subjects: ['History', 'Geography', 'Religious Studies', 'Citizenship'],
  },
  {
    label: 'Modern Foreign Languages',
    subjects: ['French', 'Spanish', 'German', 'Italian', 'Mandarin', 'Arabic', 'Latin'],
  },
  {
    label: 'Computer Science & Technology',
    subjects: ['Computer Science', 'ICT', 'Design and Technology', 'Engineering'],
  },
  {
    label: 'Business & Social Sciences',
    subjects: ['Business Studies', 'Economics', 'Accounting', 'Psychology', 'Sociology', 'Politics'],
  },
  {
    label: 'Arts & Creative Subjects',
    subjects: ['Art and Design', 'Photography', 'Drama', 'Music', 'Media Studies', 'Film Studies'],
  },
  {
    label: 'PE & Health',
    subjects: ['Physical Education', 'Health and Social Care', 'Food Preparation and Nutrition'],
  },
  {
    label: 'Vocational / Applied',
    subjects: ['BTEC Science', 'BTEC Business', 'BTEC ICT', 'Applied Science', 'Travel and Tourism'],
  },
  {
    label: 'Other',
    subjects: ['Other'],
  },
];

export const EnhancedAssessmentBuilderPage = ({ user }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { assessmentId } = useParams();
  const isEdit = !!assessmentId;
  // Set when arriving from QuestionsPage's Browse Bank "Create Assessment from Selected"
  // bulk action (navigate(..., { state: { bankQuestionIds } })) — injected
  // once the teacher reaches the question-review step, see the effect below.
  const bankQuestionIdsFromNav = location.state?.bankQuestionIds || null;
  const bankInjectedRef = useRef(false);

  const [loading, setLoading] = useState(isEdit);
  const [runSave, saving] = useAsync();
  const [currentStep, setCurrentStep] = useState(1);
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [questionEntryMethod, setQuestionEntryMethod] = useState('manual');
  
  // Notification state
  const [notification, setNotification] = useState({ show: false, message: '', type: 'info' });

  const [assessmentData, setAssessmentData] = useState({
    assessmentMode: '',
    title: '',
    subject: 'Mathematics',
    stage: 'KS4',
    examBoard: 'AQA',
    tier: 'Higher',
    // Topic focus — filled once in Step 2 and inherited by the AI question
    // generator so teachers never re-enter assessment details (frontend-only;
    // the backend create model ignores unknown fields).
    topic: '',
    subtopic: '',
    difficulty: 'Medium',
    yearSeries: '',
    durationMinutes: 45,
    instructions: '',
    shuffleQuestions: false,
    shuffleOptions: false,
    allowDraftSaving: true,
    markingStrictness: 'STANDARD_STRICT',
    calculatorAllowed: false,
    mathKeyboardEnabled: false,
    scoreVisibility: null,
    questions: [],
    class_id: null
  });

  const [selectedClassIds, setSelectedClassIds] = useState([]);

  // Ask before Close or a refresh throws away unsaved work (#182). Choosing a
  // type on step 1 alone isn't work worth warning about, so the mode is left out.
  const { assessmentMode: _mode, ...workToKeep } = assessmentData;
  const { isDirty, markClean } = useUnsavedChanges({ workToKeep, selectedClassIds }, !loading);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const leave = () => navigate('/teacher/assessments');
  const handleClose = () => (isDirty ? setShowLeaveConfirm(true) : leave());
  const [classes, setClasses] = useState([]);
  const [classesLoading, setClassesLoading] = useState(false);

  const [showAIBulk, setShowAIBulk] = useState(false);
  const [showBankPicker, setShowBankPicker] = useState(false);
  // QB-08: the curated BlueAI bank (not the teacher's saved questions above).
  const [showBlueaiBank, setShowBlueaiBank] = useState(false);
  const [markTarget, setMarkTarget] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState(0);
  const [extractStuck, setExtractStuck] = useState(false);
  const [extractError, setExtractError] = useState(null);
  const [questionPaperFile, setQuestionPaperFile] = useState(null);
  const [markSchemeFile, setMarkSchemeFile] = useState(null);
  const [questionPaperError, setQuestionPaperError] = useState(null);
  const [markSchemeError, setMarkSchemeError] = useState(null);

  // OCR sub-flow state: 'uploading' → 'reviewing' → 'editing'
  const [ocrReviewState, setOcrReviewState] = useState('uploading');
  const [extractionSummary, setExtractionSummary] = useState(null);
  const [pageThumbnails, setPageThumbnails] = useState({});
  const [pageImages, setPageImages] = useState({});
  const [msPageThumbnails, setMsPageThumbnails] = useState({});
  // Server-side extraction session id — pages persist under it so diagram
  // crops can be reproduced later (diagram pipeline D1)
  const [extractionId, setExtractionId] = useState(null);
  const [validation, setValidation] = useState(null);
  const [pipeline, setPipeline] = useState(null);

  const OCR_GCSE_MODE = 'OCR_GENERATED_GCSE_PAST_PAPER';

  const validatePdfFile = (file) => {
    if (!file) return null;
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext !== 'pdf') return `Only PDF files are accepted. Received: "${file.name}". Please re-upload as a PDF.`;
    if (file.size > 50 * 1024 * 1024) return 'File exceeds 50 MB. Please upload a smaller PDF.';
    return null;
  };

  const handleQuestionPaperChange = useCallback((e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const err = validatePdfFile(file);
    if (err) { setQuestionPaperError(err); return; }
    setQuestionPaperError(null);
    setQuestionPaperFile(file);
  }, []);

  const handleMarkSchemeChange = useCallback((e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const err = validatePdfFile(file);
    if (err) { setMarkSchemeError(err); return; }
    setMarkSchemeError(null);
    setMarkSchemeFile(file);
  }, []);

  const handleExtract = useCallback(async () => {
    if (!questionPaperFile && !markSchemeFile) {
      setExtractError('Please upload at least one PDF (question paper or mark scheme) before extracting.');
      return;
    }
    setExtracting(true);
    setExtractError(null);
    setExtractProgress(0);

    // Simulate progress: advances quickly at first then decelerates, asymptotically
    // approaching 98% so the bar keeps moving even on slow extractions.
    const progressInterval = setInterval(() => {
      setExtractProgress(prev => Math.min(98, Math.round(prev + (98 - prev) * 0.04)));
    }, 500);

    const formData = new FormData();
    if (questionPaperFile) formData.append('file', questionPaperFile);
    if (markSchemeFile) formData.append('mark_scheme', markSchemeFile);
    formData.append('subject', assessmentData.subject);
    formData.append('exam_board', assessmentData.examBoard);
    
    try {
      const response = await teacherApi.extractPastPaper(formData);
      clearInterval(progressInterval);
      setExtractProgress(100);
      // Let the user see 100% before the page transitions.
      await new Promise(resolve => setTimeout(resolve, 600));
      const questions = response.data.questions.map((q, i) => ({ ...q, questionNumber: i + 1 }));
      setAssessmentData(prev => ({ ...prev, questions }));
      setExtractionSummary(response.data.extraction_summary || null);
      setPageThumbnails(response.data.page_thumbnails || {});
      setPageImages(response.data.page_images || {});
      setMsPageThumbnails(response.data.ms_page_thumbnails || {});
      setExtractionId(response.data.extraction_id || null);
      setValidation(response.data.validation || null);
      setPipeline(response.data.pipeline || null);
      setOcrReviewState('reviewing');
      showNotification(
        `${questions.length} question${questions.length !== 1 ? 's' : ''} extracted — please review before confirming`,
        'success'
      );
    } catch (error) {
      clearInterval(progressInterval);
      setExtractProgress(0);
      const msg = getApiErrorMessage(error, 'Failed to extract questions from the uploaded PDF');
      setExtractError(msg);
      showNotification(msg, 'error');
    } finally {
      setExtracting(false);
    }
  }, [questionPaperFile, markSchemeFile, assessmentData.subject, assessmentData.examBoard]);

  const handleOcrReviewConfirm = useCallback((reviewedQuestions) => {
    setAssessmentData(prev => ({ ...prev, questions: reviewedQuestions }));
    setOcrReviewState('editing');
    showNotification('Extraction confirmed. You can now edit individual questions in detail.', 'success');
  }, []);

  const handleOcrReviewBack = useCallback(() => {
    setAssessmentData(prev => ({ ...prev, questions: [] }));
    setExtractionSummary(null);
    setPageThumbnails({});
    setPageImages({});
    setMsPageThumbnails({});
    setExtractionId(null);
    setValidation(null);
    setPipeline(null);
    setOcrReviewState('uploading');
  }, []);

  // Show a "do not refresh" warning if extractProgress hasn't changed for 5 seconds.
  // Re-runs every time extractProgress changes, resetting the timer each time.
  useEffect(() => {
    if (!extracting || extractProgress >= 100) {
      setExtractStuck(false);
      return;
    }
    const timer = setTimeout(() => setExtractStuck(true), 5000);
    return () => clearTimeout(timer);
  }, [extractProgress, extracting]);

  useEffect(() => {
    if (isEdit) {
      loadAssessment();
    }
  }, [assessmentId]);

  useEffect(() => {
    const fetchClasses = async () => {
      setClassesLoading(true);
      try {
        const res = await teacherApi.getClasses();
        setClasses(res.data.classes || []);
      } catch (e) {
        // non-fatal — teacher can still see the empty state
      } finally {
        setClassesLoading(false);
      }
    };
    fetchClasses();
  }, []);

  const loadAssessment = async () => {
    try {
      const response = await teacherApi.getEnhancedAssessment(assessmentId);
      const assessment = response.data.assessment;

      if (assessment.status === 'closed') {
        showNotification('This assessment is closed. Reopen it from the Assessments list before editing.', 'error');
        setTimeout(() => navigate('/teacher/assessments'), 2000);
        return;
      }

      if (assessment.status === 'started') {
        showNotification('This assessment is live and cannot be edited while students are taking it.', 'error');
        setTimeout(() => navigate('/teacher/assessments'), 2000);
        return;
      }

      if (assessment.assessmentMode === OCR_GCSE_MODE && assessment.ocrConfirmed) {
        // Locked OCR assessment — redirect to detail page with a message
        showNotification(
          'This past paper assessment is locked after review. To re-extract, use "Unlock for re-extraction" on the assessment detail page.',
          'error'
        );
        setTimeout(() => navigate(`/teacher/assessments/${assessmentId}/enhanced`), 2500);
        return;
      }

      setAssessmentData(assessment);
      setCurrentStep(3);
      setLoading(false);
    } catch (error) {
      showNotification(getApiErrorMessage(error, 'Failed to load assessment'), 'error');
      navigate('/teacher/assessments');
    }
  };

  const updateField = useCallback((field, value) => {
    setAssessmentData(prev => {
      const next = { ...prev, [field]: value };
      // Untiered subjects (History, English...) have no Foundation/Higher; the
      // "Higher" default used to end up printed on their reports (#328 BLU-103).
      if (field === 'subject' && !isTieredSubject(value)) next.tier = 'None';
      return next;
    });
  }, []);

  const toggleClass = useCallback((classId) => {
    setSelectedClassIds(prev =>
      prev.includes(classId) ? prev.filter(id => id !== classId) : [...prev, classId]
    );
  }, []);

  const createAssignments = async (newAssessmentId) => {
    const errors = [];
    
    for (const classId of selectedClassIds) {
      try {
        await teacherApi.createAssignment(newAssessmentId, { class_id: classId });
      } catch (error) {
        if (error.response?.status === 409) {
          const className = classes.find(c => c.id === classId)?.class_name || 'Unknown class';
          errors.push(`${className}: Already assigned to this assessment`);
        } else if (error.response?.status === 404) {
          errors.push('Class or assessment not found');
        } else {
          const detail = error.response?.data?.detail || 'Unknown error';
          errors.push(detail);
        }
      }
    }
    
    if (errors.length > 0) {
      const errorMsg = errors.join('; ');
      showNotification(errorMsg, 'error');
      throw new Error(errorMsg);
    }
  };

  const addQuestion = useCallback(() => {
    setAssessmentData(prev => {
      // const isFormative = prev.assessmentMode === 'FORMATIVE_SINGLE_LONG_RESPONSE';
      const newQuestion = {
        questionNumber: prev.questions.length + 1,
        questionType: '',
        questionBody: '',
        stimulusBlock: null,
        maxMarks: 1,
        subject: prev.subject,
        topic: '',
        difficulty: 'Medium',
        tags: [],
        options: [],
        allowMultiSelect: false,
        parts: [],
        answerType: 'TEXT',
        calculatorAllowed: false,
        markScheme: '',
        modelAnswer: '',
        misconceptions: [],
        source: 'manual'
      };
      return { ...prev, questions: [...prev.questions, newQuestion] };
    });
  }, []);

  const updateQuestion = useCallback((index, updatedQuestion) => {
    setAssessmentData(prev => {
      const newQuestions = [...prev.questions];
      newQuestions[index] = updatedQuestion;
      return { ...prev, questions: newQuestions };
    });
  }, []);

  const removeQuestion = useCallback((index) => {
    setAssessmentData(prev => {
      const newQuestions = prev.questions.filter((_, i) => i !== index);
      const renumbered = newQuestions.map((q, i) => ({ ...q, questionNumber: i + 1 }));
      return { ...prev, questions: renumbered };
    });
  }, []);

  const moveQuestion = useCallback((index, step) => {
    setAssessmentData(prev => {
      const to = index + step;
      if (to < 0 || to >= prev.questions.length) return prev;
      const moved = [...prev.questions];
      [moved[index], moved[to]] = [moved[to], moved[index]];
      return { ...prev, questions: moved.map((q, i) => ({ ...q, questionNumber: i + 1 })) };
    });
  }, []);

  const addFromBlueaiBank = useCallback((questions) => {
    setAssessmentData(prev => ({
      ...prev,
      questions: [...prev.questions, ...questions.map((q, i) => ({ ...q, questionNumber: prev.questions.length + i + 1 }))],
    }));
  }, []);

  // Every source (AI, bank, file upload) adds questions the same way: appended
  // after the existing ones and numbered on from them, so one assessment can mix sources.
  const appendQuestions = useCallback((questions) => {
    setAssessmentData(prev => {
      const numbered = assignMissingRefs(
        questions,
        collectLocalRefs(prev.questions)
      ).map((q, i) => ({
        ...q,
        questionNumber: prev.questions.length + i + 1,
      }));
      return { ...prev, questions: [...prev.questions, ...numbered] };
    });
  }, []);

  const handleAIBulkGenerate = useCallback((questions) => {
    appendQuestions(questions);
    setShowAIBulk(false);
  }, [appendQuestions]);

  const handleImportFromFile = useCallback((questions) => {
    appendQuestions(questions);
    setShowImport(false);
    showNotification(`${questions.length} question${questions.length !== 1 ? 's' : ''} added from your file`, 'success');
  }, [appendQuestions]);

  const handleAddFromBank = useCallback((questions) => {
    appendQuestions(questions);
    setShowBankPicker(false);
  }, [appendQuestions]);

  // Pre-populate questions selected from the Question Bank page, once the
  // teacher reaches the question-review step (currentStep 3) with a fresh
  // (not-yet-edited) assessment — avoids clobbering questions already added
  // manually/via AI/OCR if the teacher navigates back and forth.
  useEffect(() => {
    if (!bankQuestionIdsFromNav || bankInjectedRef.current) return;
    if (currentStep !== 3 || assessmentData.questions.length > 0) return;
    bankInjectedRef.current = true;
    (async () => {
      try {
        const response = await teacherApi.convertBankQuestions(bankQuestionIdsFromNav);
        handleAddFromBank(response.data.questions);
      } catch (err) {
        showNotification(getApiErrorMessage(err, 'Failed to load selected bank questions'), 'error');
      }
    })();
  }, [currentStep, bankQuestionIdsFromNav, assessmentData.questions.length, handleAddFromBank]);

  const showNotification = (message, type = 'info') => {
    // Handle error objects/arrays
    let displayMessage = message;
    if (typeof message === 'object') {
      if (Array.isArray(message)) {
        // Pydantic validation errors
        displayMessage = message.map(err => err.msg || JSON.stringify(err)).join(', ');
      } else {
        displayMessage = message.message || JSON.stringify(message);
      }
    }
    
    setNotification({ show: true, message: displayMessage, type });
    setTimeout(() => {
      setNotification({ show: false, message: '', type: 'info' });
    }, 3000);
  };

  const validateAssessment = () => {
    if (!assessmentData.title.trim()) {
      showNotification('Please enter an assessment title', 'error');
      return false;
    }

    if (!isEdit && selectedClassIds.length === 0) {
      showNotification('Please assign this assessment to at least one class', 'error');
      setCurrentStep(2);
      return false;
    }

    if (assessmentData.questions.length === 0) {
      showNotification('Please add at least one question', 'error');
      return false;
    }

    const assocProblems = validateAssociations(assessmentData.questions);
    if (assocProblems.length) { showNotification(assocProblems[0], 'error'); return false; }

    if (assessmentData.assessmentMode === 'FORMATIVE_SINGLE_LONG_RESPONSE') {
      if (assessmentData.questions.length < 1 || assessmentData.questions.length > 10) {
        showNotification('Formative mode requires 1-10 questions', 'error');
        return false;
      }
    }

    if (assessmentData.assessmentMode === 'SUMMATIVE_MULTI_QUESTION' && (assessmentData.questions.length < 3 || assessmentData.questions.length > 20)) {
      showNotification('Summative mode requires 3-20 questions', 'error');
      return false;
    }

    const isOcrMode = assessmentData.assessmentMode === OCR_GCSE_MODE;

    for (const q of assessmentData.questions) {
      if (!q.questionBody.trim()) {
        showNotification(`Question ${q.questionNumber} is missing question text`, 'error');
        return false;
      }
      // Skip mark-range enforcement for OCR-extracted questions — marks come directly from the
      // mark scheme and may legitimately be outside the 1-15 range used for teacher-authored questions
      if (!isOcrMode && q.questionType === 'LONG_RESPONSE' && !isLongResponseMarksValid(q.maxMarks)) {
        showNotification(`Question ${q.questionNumber} is a Long Response question and must be between ${LONG_RESPONSE_MIN_MARKS} and ${LONG_RESPONSE_MAX_MARKS} marks`, 'error');
        return false;
      }
    }

    return true;
  };

 const saveDraft = ({ thenLeave = false } = {}) => {
  if (!validateAssessment()) return;

  const isOcrMode = assessmentData.assessmentMode === OCR_GCSE_MODE;
  const base = { ...assessmentData, questions: cleanQuestionsForSave(assessmentData.questions) };
  const payload = isOcrMode ? { ...base, ocrConfirmed: true } : base;

  runSave(
    async () => {
      if (isEdit) {
        // Step 1: Update metadata (title, subject, etc.)
        await teacherApi.updateAssessment(assessmentId, {
          title: assessmentData.title,
          subject: assessmentData.subject,
          stage: assessmentData.stage,
          examBoard: assessmentData.examBoard,
          tier: assessmentData.tier,
          durationMinutes: assessmentData.durationMinutes,
          instructions: assessmentData.instructions,
          shuffleQuestions: assessmentData.shuffleQuestions,
          shuffleOptions: assessmentData.shuffleOptions,
          markingStrictness: assessmentData.markingStrictness,
          topic: assessmentData.topic,
          subtopic: assessmentData.subtopic,
          yearSeries: assessmentData.yearSeries,
        });

        // Step 2: Update questions separately
        await teacherApi.updateAssessmentQuestions(assessmentId, {
          questions: cleanQuestionsForSave(assessmentData.questions),
          calculatorAllowed: assessmentData.calculatorAllowed,
          mathKeyboardEnabled: assessmentData.mathKeyboardEnabled,
        });
        const fresh = await teacherApi.getEnhancedAssessment(assessmentId);
        setAssessmentData((prev) => ({ ...prev, questions: fresh.data.assessment.questions }));

        // Step 3: Update class assignments (NEW)
        if (selectedClassIds.length > 0) {
          await teacherApi.updateClassAssignments(assessmentId, selectedClassIds);
        }
        await teacherApi.setScoreVisibility(assessmentId, assessmentData.scoreVisibility || null);
        
        markClean();
        showNotification('Draft saved successfully!', 'success');
        if (thenLeave) leave();
      } else {
        // extractionId links the saved paper to its extraction so corrections are logged (#350)
        const payload = isOcrMode
          ? { ...assessmentData, ocrConfirmed: true, extractionId: extractionId || undefined }
          : assessmentData;
        const response = await teacherApi.createEnhancedAssessment(payload);
        const newId = response.data.assessment.id;
        await createAssignments(newId);
        markClean();
        showNotification('Assessment created as draft!', 'success');
        navigate(thenLeave ? '/teacher/assessments' : `/teacher/assessments/${newId}/enhanced`);
      }
    },
    (error) => {
      showNotification(getApiErrorMessage(error, 'Failed to save'), 'error');
    }
  );
};

  const handlePublishClick = () => {
    if (!validateAssessment()) return;
    setShowPublishConfirm(true);
  };

  const confirmPublish = () => {
    setShowPublishConfirm(false);
    const isOcrMode = assessmentData.assessmentMode === OCR_GCSE_MODE;

    runSave(
      async () => {
        let finalAssessmentId = assessmentId;

        if (!isEdit) {
          const base = {
            ...assessmentData,
            questions: cleanQuestionsForSave(assessmentData.questions),
          };
          const payload = isOcrMode ? { ...base, ocrConfirmed: true, extractionId: extractionId || undefined } : base;
          const response = await teacherApi.createEnhancedAssessment(payload);
          finalAssessmentId = response.data.assessment.id;
          await createAssignments(finalAssessmentId);
        } else {
          await teacherApi.updateAssessmentQuestions(assessmentId, {
            questions: cleanQuestionsForSave(assessmentData.questions),
            calculatorAllowed: assessmentData.calculatorAllowed,
            mathKeyboardEnabled: assessmentData.mathKeyboardEnabled,
          });
          await teacherApi.setScoreVisibility(assessmentId, assessmentData.scoreVisibility || null);
        }

        await teacherApi.publishAssessment(finalAssessmentId);
        showNotification('Assessment published successfully!', 'success');
        setTimeout(() => navigate('/teacher/assessments'), 1500);
      },
      (error) => {
        showNotification(getApiErrorMessage(error, 'Failed to publish'), 'error');
      }
    );
  };

  const cancelPublish = () => {
    setShowPublishConfirm(false);
  };

  const totalMarks = useMemo(() => assessmentData.questions.reduce((sum, q) => {
    if (q.questionType === 'STRUCTURED_WITH_PARTS') {
      return sum + (q.parts || []).reduce((pSum, p) => pSum + (p.maxMarks || 0), 0);
    }
    return sum + (q.maxMarks || 0);
  }, 0), [assessmentData.questions]);

    const usedRefsKey = useMemo(() => collectLocalRefs(assessmentData.questions).join('|'), [assessmentData.questions]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading assessment...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <div className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                {isEdit ? 'Edit Assessment' : 'Create New Assessment'}
              </h1>
              <p className="text-sm text-gray-600">
                {stepLabel(assessmentData.assessmentMode, currentStep, ocrReviewState)}
              </p>
            </div>
            <button
              onClick={handleClose}
              className="text-gray-600 hover:text-gray-900"
            >
              ✕ Close
            </button>
            <LeaveConfirmDialog
              open={showLeaveConfirm}
              saving={saving}
              onStay={() => setShowLeaveConfirm(false)}
              onLeave={() => { setShowLeaveConfirm(false); leave(); }}
              onSaveAndLeave={() => { setShowLeaveConfirm(false); saveDraft({ thenLeave: true }); }}
            />
          </div>

          <div className="mt-4 flex gap-2">
            {Array.from({ length: totalSteps(assessmentData.assessmentMode) }, (_, i) => (
              <div
                key={i}
                className={`flex-1 h-1 rounded ${stepNumber(assessmentData.assessmentMode, currentStep, ocrReviewState) > i ? 'bg-blue-600' : 'bg-gray-200'}`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {currentStep === 1 && (
          <div className="bg-white rounded-lg shadow p-6">
            <Suspense fallback={<div className="p-4 flex justify-center"><LoadingSpinner /></div>}>
              <AssessmentModeSelector
                selectedMode={assessmentData.assessmentMode}
                onModeChange={(mode) => updateField('assessmentMode', mode)}
                onImportPaper={() => { updateField('assessmentMode', OCR_GCSE_MODE); setCurrentStep(2); }}
              />
            </Suspense>
            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setCurrentStep(2)}
                disabled={!assessmentData.assessmentMode}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next: Assessment Details →
              </button>
            </div>
          </div>
        )}

        {currentStep === 2 && assessmentData.assessmentMode === OCR_GCSE_MODE && (
          <div className="bg-white rounded-lg shadow p-6 space-y-4">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Past Paper Details</h2>
              <p className="text-sm text-gray-500 mt-1">Enter the metadata for this past paper session. Title and subject are required.</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Assessment Title *</label>
              <input
                type="text"
                value={assessmentData.title}
                onChange={(e) => updateField('title', e.target.value)}
                placeholder="e.g., AQA Mathematics Higher — June 2023 Paper 1"
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 ${!assessmentData.title.trim() ? 'border-red-300' : ''}`}
              />
              {!assessmentData.title.trim() && <p className="mt-1 text-xs text-red-500">Title is required</p>}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Subject *</label>
                <select
                  value={assessmentData.subject}
                  onChange={(e) => updateField('subject', e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  {SUBJECT_GROUPS.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.subjects.map((subject) => (
                        <option key={subject} value={subject}>{subject}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Exam Board / Source</label>
                <select
                  value={assessmentData.examBoard}
                  onChange={(e) => updateField('examBoard', e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option>AQA</option>
                  <option>Edexcel</option>
                  <option>OCR</option>
                  <option>WJEC</option>
                  <option>CIE</option>
                  <option>Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tier <span className="text-gray-400 font-normal">(optional)</span></label>
                <select
                  value={assessmentData.tier}
                  onChange={(e) => updateField('tier', e.target.value)}
                  disabled={!isTieredSubject(assessmentData.subject)}
                  title={isTieredSubject(assessmentData.subject) ? undefined : `${assessmentData.subject} is not tiered`}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-500"
                >
                  <option>Higher</option>
                  <option>Foundation</option>
                  <option>Intermediate</option>
                  <option>None</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Year / Series <span className="text-gray-400 font-normal">(optional)</span></label>
                <input
                  type="text"
                  value={assessmentData.yearSeries}
                  onChange={(e) => updateField('yearSeries', e.target.value)}
                  placeholder="e.g., June 2023 Paper 1"
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Time limit</label>
              <select
                value={assessmentData.durationMinutes}
                onChange={(e) => updateField('durationMinutes', parseInt(e.target.value))}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value={1}>1 min</option>
                {Array.from({ length: 24 }, (_, i) => (i + 1) * 5).map(mins => (
                  <option key={mins} value={mins}>{mins} mins</option>
                ))}
              </select>
            </div>

            <div>
              <p className="text-sm font-medium text-gray-700 mb-2">Student tools</p>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={assessmentData.calculatorAllowed}
                    onChange={(e) => updateField('calculatorAllowed', e.target.checked)}
                    className="rounded"
                  />
                  <span className="text-sm">Calculator</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={assessmentData.mathKeyboardEnabled}
                    onChange={(e) => updateField('mathKeyboardEnabled', e.target.checked)}
                    className="rounded"
                  />
                  <span className="text-sm">Maths keyboard</span>
                </label>
              </div>
              <p className="text-xs text-gray-400 mt-1">Enabled tools appear as toggle buttons on the right side of the student's screen during the assessment.</p>
            </div>

            <ScoreVisibilityField
              value={assessmentData.scoreVisibility}
              assessmentMode={assessmentData.assessmentMode}
              onChange={(value) => updateField('scoreVisibility', value)}
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Assign to Classes *
                <span className="ml-1 font-normal text-gray-400 text-xs">— at least one required</span>
              </label>
              {classesLoading ? (
                <p className="text-sm text-gray-400">Loading classes...</p>
              ) : classes.length === 0 ? (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-700">
                  No classes yet. <a href="/teacher/classes" className="underline font-medium">Create a class first</a>, then come back.
                </div>
              ) : (
                <div className={`border rounded-lg divide-y max-h-48 overflow-y-auto ${selectedClassIds.length === 0 ? 'border-red-300' : 'border-gray-200'}`}>
                  {classes.map(cls => (
                    <label key={cls.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 cursor-pointer">
                      <input
                        type="checkbox"
                        className="rounded"
                        checked={selectedClassIds.includes(cls.id)}
                        onChange={() => toggleClass(cls.id)}
                      />
                      <span className="text-sm text-gray-800 flex-1">{cls.class_name}</span>
                      <span className="text-xs text-gray-400">{cls.student_count} student{cls.student_count !== 1 ? 's' : ''}</span>
                    </label>
                  ))}
                </div>
              )}
              {selectedClassIds.length === 0 && classes.length > 0 && (
                <p className="mt-1 text-xs text-red-500">Select at least one class to continue.</p>
              )}
            </div>

            <div className="flex justify-between pt-4 border-t">
              <button onClick={() => setCurrentStep(1)} className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">← Back</button>
              <button
                onClick={() => {
                  if (!assessmentData.title.trim()) { showNotification('Assessment title is required', 'error'); return; }
                  if (!assessmentData.subject) { showNotification('Subject is required', 'error'); return; }
                  if (selectedClassIds.length === 0) { showNotification('Please assign this assessment to at least one class', 'error'); return; }
                  setCurrentStep(3);
                }}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Next: Upload Papers →
              </button>
            </div>
          </div>
        )}

        {currentStep === 2 && assessmentData.assessmentMode !== OCR_GCSE_MODE && (
          <div className="bg-white rounded-lg shadow p-6 space-y-4">
            <h2 className="text-xl font-semibold text-gray-900">Assessment Details</h2>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Assessment Title *</label>
              <input
                type="text"
                value={assessmentData.title}
                onChange={(e) => updateField('title', e.target.value)}
                placeholder="e.g., Quadratic Equations Mid-Term Assessment"
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
                <select
                  value={assessmentData.subject}
                  onChange={(e) => updateField('subject', e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  {SUBJECT_GROUPS.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.subjects.map((subject) => (
                        <option key={subject} value={subject}>{subject}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Stage</label>
                <select
                  value={assessmentData.stage}
                  onChange={(e) => updateField('stage', e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option>KS3</option>
                  <option>KS4</option>
                  <option>KS5</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Exam Board</label>
                <select
                  value={assessmentData.examBoard}
                  onChange={(e) => updateField('examBoard', e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option>AQA</option>
                  <option>Edexcel</option>
                  <option>OCR</option>
                  <option>WJEC</option>
                  <option>CIE</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tier</label>
                <select
                  value={assessmentData.tier}
                  onChange={(e) => updateField('tier', e.target.value)}
                  disabled={!isTieredSubject(assessmentData.subject)}
                  title={isTieredSubject(assessmentData.subject) ? undefined : `${assessmentData.subject} is not tiered`}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-500"
                >
                  <option>Foundation</option>
                  <option>Higher</option>
                  <option>Intermediate</option>
                  <option>None</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Time limit</label>
              <select
                value={assessmentData.durationMinutes}
                onChange={(e) => updateField('durationMinutes', parseInt(e.target.value))}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value={1}>1 min</option>
                {Array.from({ length: 24 }, (_, i) => (i + 1) * 5).map(mins => (
                  <option key={mins} value={mins}>{mins} mins</option>
                ))}
              </select>
            </div>

            {/* Topic focus — feeds the AI question generator so it needs no re-entry */}
            <div className="rounded-lg border border-purple-100 bg-purple-50/40 p-4 space-y-3">
              <div>
                <p className="text-sm font-semibold text-gray-800">What is this assessment about?</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Set the topic once — question generation with AI will use it automatically, along with the subject, stage, board, and tier above.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Topic</label>
                  <input
                    type="text"
                    value={assessmentData.topic}
                    onChange={(e) => updateField('topic', e.target.value)}
                    placeholder="e.g., Quadratic Equations"
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Subtopic (Optional)</label>
                  <input
                    type="text"
                    value={assessmentData.subtopic}
                    onChange={(e) => updateField('subtopic', e.target.value)}
                    placeholder="e.g., Completing the square"
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Difficulty</label>
                  <select
                    value={assessmentData.difficulty}
                    onChange={(e) => updateField('difficulty', e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option>Easy</option>
                    <option>Medium</option>
                    <option>Hard</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Instructions (Optional)</label>
              <textarea
                value={assessmentData.instructions}
                onChange={(e) => updateField('instructions', e.target.value)}
                placeholder="Add any special instructions for students..."
                rows={3}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {assessmentData.assessmentMode === 'FORMATIVE_SINGLE_LONG_RESPONSE' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Formative Marking Strictness</label>
                <select
                  value={assessmentData.markingStrictness}
                  onChange={(e) => updateField('markingStrictness', e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="STANDARD_STRICT">Standard Strict</option>
                  <option value="SUPPORTIVE_STRICT">Supportive-Strict</option>
                </select>
              </div>
            )}

            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={assessmentData.shuffleQuestions}
                  onChange={(e) => updateField('shuffleQuestions', e.target.checked)}
                  disabled={assessmentData.assessmentMode !== 'SUMMATIVE_MULTI_QUESTION'}
                  className="rounded"
                />
                <span className="text-sm">Shuffle questions</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={assessmentData.shuffleOptions}
                  onChange={(e) => updateField('shuffleOptions', e.target.checked)}
                  className="rounded"
                />
                <span className="text-sm">Shuffle MCQ options</span>
              </label>
            </div>

            <div>
              <p className="text-sm font-medium text-gray-700 mb-2">Student tools</p>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={assessmentData.calculatorAllowed}
                    onChange={(e) => updateField('calculatorAllowed', e.target.checked)}
                    className="rounded"
                  />
                  <span className="text-sm">Calculator</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={assessmentData.mathKeyboardEnabled}
                    onChange={(e) => updateField('mathKeyboardEnabled', e.target.checked)}
                    className="rounded"
                  />
                  <span className="text-sm">Maths keyboard</span>
                </label>
              </div>
              <p className="text-xs text-gray-400 mt-1">Enabled tools appear as toggle buttons on the right side of the student's screen during the assessment.</p>
            </div>

            <ScoreVisibilityField
              value={assessmentData.scoreVisibility}
              assessmentMode={assessmentData.assessmentMode}
              onChange={(value) => updateField('scoreVisibility', value)}
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Assign to Classes *
                <span className="ml-1 font-normal text-gray-400 text-xs">— at least one required</span>
              </label>
              {classesLoading ? (
                <p className="text-sm text-gray-400">Loading classes...</p>
              ) : classes.length === 0 ? (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-700">
                  No classes yet. <a href="/teacher/classes" className="underline font-medium">Create a class first</a>, then come back.
                </div>
              ) : (
                <div className={`border rounded-lg divide-y max-h-48 overflow-y-auto ${selectedClassIds.length === 0 ? 'border-red-300' : 'border-gray-200'}`}>
                  {classes.map(cls => (
                    <label key={cls.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 cursor-pointer">
                      <input
                        type="checkbox"
                        className="rounded"
                        checked={selectedClassIds.includes(cls.id)}
                        onChange={() => toggleClass(cls.id)}
                      />
                      <span className="text-sm text-gray-800 flex-1">{cls.class_name}</span>
                      <span className="text-xs text-gray-400">{cls.student_count} student{cls.student_count !== 1 ? 's' : ''}</span>
                    </label>
                  ))}
                </div>
              )}
              {selectedClassIds.length === 0 && classes.length > 0 && (
                <p className="mt-1 text-xs text-red-500">Select at least one class to continue.</p>
              )}
            </div>

            <div className="flex justify-between pt-4 border-t">
              <button onClick={() => setCurrentStep(1)} className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">← Back</button>
              <button
                onClick={() => {
                  if (selectedClassIds.length === 0) {
                    showNotification('Please assign this assessment to at least one class', 'error');
                    return;
                  }
                  setQuestionEntryMethod('manual');
                  setCurrentStep(3);
                }}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Next: Add Questions →
              </button>
            </div>
          </div>
        )}

        {currentStep === 3 && (
          <>
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg shadow-lg p-6">
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-2xl font-bold mb-2">{assessmentData.title || 'Untitled Assessment'}</h2>
                  <div className="flex flex-wrap gap-4 text-sm opacity-90">
                    <span>📚 {assessmentData.subject}</span>
                    <span>📝 {assessmentData.questions.length} questions</span>
                    <span>🎯 {totalMarks} marks</span>
                  </div>
                </div>
                <button
                  onClick={() => setCurrentStep(2)}
                  className="px-4 py-2 bg-white text-blue-600 rounded-lg hover:bg-blue-50 text-sm font-medium"
                >
                  Edit Details
                </button>
              </div>
            </div>

            {assessmentData.assessmentMode === OCR_GCSE_MODE && ocrReviewState === 'uploading' && (
              <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading…</div>}>
                <OCRUploadStep
                  questionPaperFile={questionPaperFile}
                  markSchemeFile={markSchemeFile}
                  questionPaperError={questionPaperError}
                  markSchemeError={markSchemeError}
                  extractError={extractError}
                  extracting={extracting}
                  extractProgress={extractProgress}
                  extractStuck={extractStuck}
                  onQuestionPaperChange={handleQuestionPaperChange}
                  onMarkSchemeChange={handleMarkSchemeChange}
                  onExtract={handleExtract}
                  onRemoveQuestionPaper={() => setQuestionPaperFile(null)}
                  onRemoveMarkScheme={() => setMarkSchemeFile(null)}
                />
              </Suspense>
            )}

            {/* ── OCR Review step ── */}
            {assessmentData.assessmentMode === OCR_GCSE_MODE && ocrReviewState === 'reviewing' && (
              <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading review…</div>}>
                <OCRExtractionReview
                  questions={assessmentData.questions}
                  pageThumbnails={pageThumbnails}
                  pageImages={pageImages}
                  msPageThumbnails={msPageThumbnails}
                  extractionId={extractionId}
                  validation={validation}
                  pipeline={pipeline}
                  onConfirm={handleOcrReviewConfirm}
                  onBack={handleOcrReviewBack}
                />
              </Suspense>
            )}

            {(assessmentData.assessmentMode !== OCR_GCSE_MODE || ocrReviewState === 'editing') && (
              <div className="space-y-4">
                {assessmentData.questions.map((question, index) => (
                  <div key={question.bankRef ? question.bankRef.versionId : `q-${index}`}>
                    <QuestionRoleControl question={question} index={index} onChange={updateQuestion} />
                    {question.bankRef ? (
                      <BankQuestionCard
                        question={question}
                        index={index}
                        count={assessmentData.questions.length}
                        onMove={moveQuestion}
                        onRemove={removeQuestion}
                      />
                    ) : (
                      <Suspense fallback={<div className="p-4 bg-white rounded-lg shadow text-center text-gray-500">Loading question...</div>}>
                        <QuestionEditor
                          key={index}
                          question={question}
                          questionIndex={index}
                          onQuestionChange={updateQuestion}
                          onRemove={removeQuestion}
                          assessmentMode={assessmentData.assessmentMode}
                          assessmentId={assessmentId}
                          assessmentContext={{
                            subject: assessmentData.subject,
                            stage: assessmentData.stage,
                            examBoard: assessmentData.examBoard,
                            tier: assessmentData.tier,
                            topic: assessmentData.topic,
                            subtopic: assessmentData.subtopic,
                            difficulty: assessmentData.difficulty,
                          }}
                          usedRefsKey={usedRefsKey}
                          canShareWithSchool={Boolean(user?.organisation_id)}
                        />
                      </Suspense>
                    )}
                  </div>
                ))}

              {/* Where questions come from (#360): the same sources in every type, and teachers can mix them. */}
              <Suspense fallback={<div className="p-4 text-center text-gray-500">Loading…</div>}>
              <QuestionSourcePicker
                assessmentMode={assessmentData.assessmentMode}
                variant={assessmentData.questions.length === 0 ? 'start' : 'add'}
                onWrite={addQuestion}
                onUpload={IMPORTS_ENABLED && assessmentData.assessmentMode !== OCR_GCSE_MODE ? () => setShowImport(true) : undefined}
                onGenerate={assessmentData.assessmentMode !== OCR_GCSE_MODE ? () => setShowAIBulk(true) : undefined}
                onBank={assessmentData.assessmentMode !== OCR_GCSE_MODE ? () => setShowBankPicker(true) : undefined}
                onBlueaiBank={assessmentData.assessmentMode !== OCR_GCSE_MODE ? () => setShowBlueaiBank(true) : undefined}
                writeDisabledReason={
                  assessmentData.assessmentMode === 'FORMATIVE_SINGLE_LONG_RESPONSE' && assessmentData.questions.length >= 10
                    ? 'Formative assessments hold up to 10 questions'
                    : undefined
                }
              />
              </Suspense>
            </div>
            )}

            {showImport && (
              <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-lg shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-xl font-bold">Upload a file</h3>
                      <button onClick={() => setShowImport(false)} className="text-gray-400 hover:text-gray-600" aria-label="Close">✕</button>
                    </div>
                    <Suspense fallback={<div className="p-4 text-center text-gray-500">Loading…</div>}>
                      <ImportFromFile
                        assessmentMode={assessmentData.assessmentMode}
                        subject={assessmentData.subject}
                        examBoard={assessmentData.examBoard}
                        onImport={handleImportFromFile}
                        onCancel={() => setShowImport(false)}
                      />
                    </Suspense>
                  </div>
                </div>
              </div>
            )}

            {showBankPicker && (
              <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-lg shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-xl font-bold">My saved questions</h3>
                      <button
                        onClick={() => setShowBankPicker(false)}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        ✕
                      </button>
                    </div>
                    <Suspense fallback={<div className="p-4 text-center text-gray-500">Loading question bank...</div>}>
                      <QuestionBankPicker
                        onQuestionsAdded={handleAddFromBank}
                        onCancel={() => setShowBankPicker(false)}
                      />
                    </Suspense>
                  </div>
                </div>
              </div>
            )}

            {showBlueaiBank && (
              <Suspense fallback={null}>
                <BankQuestionPanel
                  open
                  onClose={() => setShowBlueaiBank(false)}
                  onAdd={addFromBlueaiBank}
                  addedVersionIds={assessmentData.questions.map(q => q.bankRef?.versionId).filter(Boolean)}
                  totalMarks={totalMarks}
                  target={markTarget}
                  onTargetChange={setMarkTarget}
                />
              </Suspense>
            )}

            {showAIBulk && (
              <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-lg shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-xl font-bold">AI Bulk Question Generator</h3>
                      <button
                        onClick={() => setShowAIBulk(false)}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        ✕
                      </button>
                    </div>
                    <Suspense fallback={<div className="p-4 text-center text-gray-500">Loading AI generator...</div>}>
                      <AIBulkGenerator
                        onQuestionsGenerated={handleAIBulkGenerate}
                        assessmentMode={assessmentData.assessmentMode}
                        assessmentContext={{
                          subject: assessmentData.subject,
                          key_stage: assessmentData.stage,
                          exam_board: assessmentData.examBoard,
                          tier: assessmentData.tier,
                          topic: assessmentData.topic,
                          subtopic: assessmentData.subtopic,
                          difficulty: assessmentData.difficulty,
                          calculator_allowed: assessmentData.calculatorAllowed,
                        }}
                      />
                    </Suspense>
                  </div>
                </div>
              </div>
            )}

            {/* Hide Save/Publish while the OCR review is in progress — teacher must complete review first */}
            {(assessmentData.assessmentMode !== OCR_GCSE_MODE || ocrReviewState === 'editing') && (
              <div className="bg-white rounded-lg shadow p-6 flex justify-between items-center sticky bottom-0">
                <button
                  onClick={() => saveDraft()}
                  disabled={saving}
                  className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : '💾 Save Draft'}
                </button>
                <button
                  onClick={handlePublishClick}
                  disabled={saving}
                  className="px-6 py-3 bg-gradient-to-r from-green-600 to-blue-600 text-white rounded-lg hover:from-green-700 hover:to-blue-700 font-medium disabled:opacity-50"
                >
                  {saving ? 'Publishing...' : '🚀 Publish Assessment'}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Custom Publish Confirmation Modal */}
      {showPublishConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl max-w-md w-full p-6">
            <div className="mb-4">
              <div className="flex items-center justify-center w-12 h-12 mx-auto mb-4 bg-green-100 rounded-full">
                <span className="text-2xl">🚀</span>
              </div>
              <h3 className="text-xl font-bold text-center text-gray-900 mb-2">
                Publish Assessment?
              </h3>
              <p className="text-center text-gray-600">
                Are you sure you want to publish this assessment? Students will be able to access it immediately.
              </p>
            </div>
            
            <div className="flex gap-3 mt-6">
              <button
                onClick={cancelPublish}
                disabled={saving}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 font-medium disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmPublish}
                disabled={saving}
                className="flex-1 px-4 py-2 bg-gradient-to-r from-green-600 to-blue-600 text-white rounded-lg hover:from-green-700 hover:to-blue-700 font-medium disabled:opacity-50"
              >
                {saving ? 'Publishing...' : 'Publish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notification Toast */}
      {notification.show && (
        <div className="fixed top-4 right-4 z-50 animate-slide-in">
          <div className={`px-6 py-4 rounded-lg shadow-lg ${
            notification.type === 'success' ? 'bg-green-600' :
            notification.type === 'error' ? 'bg-red-600' :
            'bg-blue-600'
          } text-white`}>
            <p className="font-medium">{notification.message}</p>
          </div>
        </div>
      )}
    </div>
  );
};