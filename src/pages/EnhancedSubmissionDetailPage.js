import { useState, useEffect } from 'react';
import { FormativeNextStepsEditor } from '@/components/FormativeNextStepsEditor';
import { ScoreReleasePanel } from '@/components/ScoreReleasePanel';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import LaTeXRenderer from '../components/LaTeXRenderer';
import StudentAnswerDisplay from '../components/StudentAnswerDisplay';
import MarkSchemeExtras, { hasMarkSchemeExtras } from '../components/MarkSchemeExtras';
import { Navbar } from '../components/Navbar';
import { API } from '@/config';
import { handleApiError, showSuccess } from '@/lib/handle-error';
import { useAsync } from '@/hooks/use-async';
import BackButton from '@/components/BackButton';
import FindingsReview from '@/components/analytics/FindingsReview';

// Feedback fields (www / next_steps / overall_feedback) may come back from the
// backend as an array of bullet points or a legacy plain string — normalise
// either into newline-separated text for the textarea.
const toDisplayText = (value) => {
  if (Array.isArray(value)) return value.join('\n');
  return value || '';
};

// Convert the textarea's newline-separated text back into an array of bullets
// for the API, matching the backend's new list-based feedback schema.
const toBulletArray = (text) =>
  (text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

// Expand a bare MCQ option label ("A") into "A - Glucose" when a matching
// option is available, so the teacher isn't left guessing what the letter
// means — mirrors _enrich_model_answer() in enhanced_assessment_marker.py
// (the AI marker gets the same enrichment; this is purely for display here).
const formatModelAnswer = (modelAnswer, options) => {
  const trimmed = (modelAnswer || '').trim();
  if (!trimmed || !options?.length) return trimmed;
  const expand = (label) => {
    const match = options.find((opt) => (opt.label || '').trim().toLowerCase() === label.trim().toLowerCase());
    return match?.text ? `${match.label} - ${match.text}` : null;
  };
  const single = expand(trimmed);
  if (single) return single;
  // Multi-select model answers may list several labels ("A, C")
  const labels = trimmed.split(/[,;]\s*/);
  const expanded = labels.length > 1 ? labels.map(expand) : [];
  return expanded.length && expanded.every(Boolean) ? expanded.join('; ') : trimmed;
};

const SECURITY_VIOLATION_LABELS = {
  gemini_detected: 'Gemini/AI assistance detected during assessment',
  fullscreen_exit_security_breach:
    'Student exited fullscreen during assessment',
};

const SECURITY_VIOLATION_TYPES = new Set(
  Object.keys(SECURITY_VIOLATION_LABELS)
);

export const EnhancedSubmissionDetailPage = ({ user }) => {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [runSave, saving] = useAsync();
  const [runDownload, downloading] = useAsync();
  const [runRegenerate, regenerating] = useAsync();
  const [data, setData] = useState(null);
  // AI feedback rating state
  const [showAIRating, setShowAIRating] = useState(false);
  const [markAccurate, setMarkAccurate] = useState(null);
  const [feedbackUseful, setFeedbackUseful] = useState(null);
  const [aiFlagNote, setAiFlagNote] = useState('');
  const [submittingAIRating, setSubmittingAIRating] = useState(false);

  // Feedback state
  const [questionScores, setQuestionScores] = useState({});
  const [www, setWww] = useState('');
  const [ebi, setEbi] = useState('');
  const [overallFeedback, setOverallFeedback] = useState('');
  // #407 formative report: next-step tasks and misconceptions, reviewed before release
  const [nextStepTasks, setNextStepTasks] = useState([]);
  const isFormativeReport = data?.assessment?.assessmentMode === 'FORMATIVE_SINGLE_LONG_RESPONSE';
  // Manual diagram/graph marking progress: keys the teacher has entered a mark
  // for this session (drives the red→green outlines and the jump panel)
  const [touchedManual, setTouchedManual] = useState(() => new Set());

  useEffect(() => {
    loadData();
  }, [attemptId]);

  const loadData = async () => {
    try {
      const response = await axios.get(`${API}/teacher/submissions/${attemptId}/enhanced`);
      setData(response.data);
      
      // Initialize feedback if already marked
      if (response.data.attempt.status === 'marked') {
        setWww(toDisplayText(response.data.attempt.www));
        setEbi(toDisplayText(response.data.attempt.next_steps));
        setOverallFeedback(toDisplayText(response.data.attempt.overall_feedback));
        setNextStepTasks(response.data.attempt.next_step_targets || []);

        // Initialize question scores if available
        const scores =
          response.data.attempt.questionScores ||
          response.data.attempt.question_scores ||
          {};

        setQuestionScores(scores);
      }
      
      setLoading(false);
    } catch (error) {
      handleApiError(error, 'Failed to load submission');
      setLoading(false);
    }
  };

  const handleScoreChange = (questionNumber, score) => {
    setQuestionScores(prev => ({
      ...prev,
      [questionNumber]: parseInt(score) || 0
    }));
    // Entering a mark for a manual diagram/graph item turns its outline green
    setTouchedManual(prev => {
      const key = String(questionNumber);
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  const scrollToQuestion = (key) => {
    // Part keys like "12-i" live inside the parent question card
    const qn = String(key).split('-')[0];
    document.getElementById(`question-card-${qn}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const calculateTotalScore = () => {
    return Object.values(questionScores).reduce((sum, score) => sum + (score || 0), 0);
  };

  const handleSave = () => runSave(
    async () => {
      const totalScore = calculateTotalScore();

      const payload = {
        questionScores,
        totalScore,
        www: toBulletArray(www),
        next_steps: toBulletArray(ebi),
        overall_feedback: toBulletArray(overallFeedback),
        ...(isFormativeReport
          ? {
              next_step_targets: nextStepTasks.map((t) => t.trim()).filter(Boolean),
            } : {}),
      };

      await axios.post(`${API}/teacher/submissions/${attemptId}/mark-enhanced`, payload);

      showSuccess(data.submission_type === 'ocr' ? 'OCR feedback saved successfully!' : 'Feedback saved successfully!');

      await loadData();
    }, (error) => handleApiError(error, 'Failed to save feedback')
  );

  
  const handleDownloadPDF = () => runDownload(
    async () => {
      const downloadUrl =
        data?.submission_type === 'ocr'
          ? `${API}/ocr/submissions/${attemptId}/download-pdf`
          : `${API}/teacher/submissions/${attemptId}/download-pdf`;

      const response = await axios.get(downloadUrl, {
        responseType: 'blob'
      });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const studentName = data?.attempt?.student_name || 'Student';
      const subject = data?.assessment?.subject || 'Assessment';
      link.download = `${studentName}_${subject}_Feedback.pdf`.replace(/\s+/g, '_');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    }, (error) => handleApiError(error, 'PDF generation failed. Please retry.')
  );

  const handleRegeneratePDF = () => runRegenerate(
    async () => {
      await axios.post(`${API}/teacher/submissions/${attemptId}/regenerate-pdf`);
      showSuccess('PDF regenerated successfully!');
      loadData();
    },
    (error) => handleApiError(error, 'Failed to regenerate PDF')
  );

  const handleSubmitAIRating = async () => {
    setSubmittingAIRating(true);

    try {
      await axios.post(`${API}/teacher/submissions/${attemptId}/ai-feedback-rating`, {
        mark_accurate: markAccurate,
        feedback_useful: feedbackUseful,
        flag_note: aiFlagNote.trim() || null,
      });

      showSuccess('AI feedback submitted successfully!');
      setShowAIRating(false);
    } catch (error) {
      handleApiError(error, 'Failed to submit AI feedback');
    } finally {
      setSubmittingAIRating(false);
    }
  };

  const hasAIRating =
    markAccurate !== null ||
    feedbackUseful !== null ||
    aiFlagNote.trim() !== '';

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading submission...</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-xl text-gray-800">Submission not found</p>
      </div>
    );
  }

  const { attempt, assessment } = data;
  const securityViolations = (attempt.security_events || []).filter(
    (event) => SECURITY_VIOLATION_TYPES.has(event.type)
  );
  const isFormative = assessment.assessmentMode === 'FORMATIVE_SINGLE_LONG_RESPONSE';
  const answers = attempt.answers || {};
  // Numeric ordering (2 < 3-a < 11) — server sorts too; this covers attempts
  // marked before the ordering fix
  const keyOrder = (k) => {
    const m = String(k).match(/^(\d+)(?:-(.+))?$/);
    return m ? [parseInt(m[1], 10), m[2] || ''] : [Number.MAX_SAFE_INTEGER, String(k)];
  };
  const manualQuestions = [...(attempt.manual_marking_questions || [])].sort((a, b) => {
    const [na, sa] = keyOrder(a);
    const [nb, sb] = keyOrder(b);
    return na !== nb ? na - nb : String(sa).localeCompare(String(sb));
  });
  // Strict mode blocks release until marked; review mode means the AI has
  // drafted marks and the teacher double-checks
  const isBlockingMode = Boolean(attempt.manual_marking_required);

  // Per-question manual-marking state for outlines and the jump panel
  const manualKeysFor = (qn) =>
    manualQuestions.filter((k) => String(k) === String(qn) || String(k).startsWith(`${qn}-`));
  const pendingCount = manualQuestions.filter((k) => !touchedManual.has(String(k))).length;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar user={user} />
      <div className="max-w-6xl mx-auto px-6 py-8">
        <BackButton
          to={data.assessment?.id ? `/teacher/assessments/${data.assessment.id}` : null}
          label="Back to Submissions"
        />
        {/* Manual diagram/graph marking gate — feedback release is blocked
            server-side until the teacher enters marks and saves. */}
        {manualQuestions.length > 0 && (
          <div className="bg-amber-50 border-2 border-amber-300 rounded-lg p-4 mb-6" data-testid="manual-marking-banner">
            <div className="flex items-start gap-3">
              <span className="text-2xl" aria-hidden="true">✏️</span>
              <div className="min-w-0">
                <h3 className="font-semibold text-amber-900">
                  {isBlockingMode
                    ? 'Manual marking required before feedback can be released'
                    : 'Diagram/graph answers — double-check the AI marks'}
                </h3>
                <p className="text-sm text-amber-800 mt-1">
                  {isBlockingMode
                    ? 'The questions below contain a diagram or graph and have not been auto-marked. Click one to jump to it, enter its marks, and save — feedback release stays blocked until you do.'
                    : 'The AI has marked the diagram/graph answers below. Click one to jump to it, check the mark against the student’s answer, adjust if needed, and save before releasing feedback.'}
                </p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {manualQuestions.map((k) => (
                    <button
                      key={k}
                      onClick={() => scrollToQuestion(k)}
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold transition-colors ${
                        touchedManual.has(String(k))
                          ? 'bg-green-100 text-green-800 hover:bg-green-200'
                          : 'bg-red-100 text-red-700 hover:bg-red-200'
                      }`}
                    >
                      {touchedManual.has(String(k)) ? '✓' : '✏️'} Q{k}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Floating jump panel — stays in view while scrolling so the teacher
            can hop between the diagram/graph questions that still need marks */}
        {manualQuestions.length > 0 && (
          <div className="hidden md:block fixed right-4 top-28 z-40 w-44 bg-white border-2 border-amber-300 rounded-xl shadow-lg" data-testid="manual-marking-jump-panel">
            <div className="px-3 py-2 border-b border-amber-100 bg-amber-50 rounded-t-[10px]">
              <p className="text-xs font-semibold text-amber-900">
                {isBlockingMode ? 'Manual marking' : 'Double-check marks'}
              </p>
              <p className="text-[11px] text-amber-700">
                {pendingCount === 0
                  ? (isBlockingMode ? 'All entered — now Save ↓' : 'All checked — now Save ↓')
                  : `${pendingCount} of ${manualQuestions.length} remaining`}
              </p>
            </div>
            <div className="p-2 max-h-72 overflow-y-auto flex flex-wrap gap-1.5">
              {manualQuestions.map((k) => (
                <button
                  key={k}
                  onClick={() => scrollToQuestion(k)}
                  title={`Jump to question ${k}`}
                  className={`px-2 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    touchedManual.has(String(k))
                      ? 'bg-green-100 text-green-800 hover:bg-green-200'
                      : 'bg-red-100 text-red-700 hover:bg-red-200'
                  }`}
                >
                  {touchedManual.has(String(k)) ? '✓' : ''} Q{k}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Header */}
        <div className="bg-white p-6 rounded-lg shadow mb-6">
          <div className="flex justify-between items-start">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">{attempt.student_name}'s Submission</h2>
              <p className="text-gray-600">{assessment.title}</p>
              <div className="flex items-center gap-2 mt-2">
                <span className="px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm font-medium">
                  {assessment.assessmentMode?.replace(/_/g, ' ')}
                </span>
                {isFormative && (
                  <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-sm">
                    Formative Feedback
                  </span>
                )}
                {data.submission_type === 'ocr' && (
                  <span className="px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-sm font-medium">
                    OCR Submission
                  </span>
                )}
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-600 mb-1">
                {isFormative ? 'Marks Awarded' : 'Total Score'}
              </p>
              <p className="text-3xl font-bold text-blue-600">
                {calculateTotalScore()} / {assessment.totalMarks}
              </p>
            </div>
          </div>
        </div>

        {/* Security Violations */}
        {securityViolations.length > 0 && (
          <div className="bg-white p-6 rounded-lg shadow mb-6">
            <div className="flex items-start gap-3">
              <svg
                className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>

              <div className="flex-1">
                <h3 className="text-lg font-semibold text-red-800">
                  Assessment Integrity Violations
                </h3>

                <div className="mt-3 space-y-2">
                  {securityViolations.map((event, index) => (
                    <div
                      key={`${event.timestamp}-${index}`}
                      className="bg-red-50 border border-red-200 rounded-lg p-3"
                    >
                      <p className="text-sm font-medium text-red-800">
                        {SECURITY_VIOLATION_LABELS[event.type]}
                      </p>

                      {event.type === 'fullscreen_exit_security_breach' &&
                        event.exit_attempt && (
                          <p className="text-xs text-red-600 mt-1">
                            Fullscreen exit attempt #{event.exit_attempt}
                          </p>
                        )}

                      {event.timestamp && (
                        <p className="text-xs text-gray-500 mt-1">
                          {new Date(event.timestamp).toLocaleString()}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Questions and Answers */}
        <div className="space-y-6 mb-6">
          {assessment.questions?.map((question, index) => {
            const isStructured = question.questionType === 'STRUCTURED_WITH_PARTS' && question.parts && question.parts.length > 0;
            // Red outline until every manual diagram/graph item in this
            // question has a mark entered, then green
            const qManualKeys = manualKeysFor(question.questionNumber);
            const needsManual = qManualKeys.length > 0;
            const manualDone = needsManual && qManualKeys.every((k) => touchedManual.has(String(k)));
            const outline = needsManual
              ? manualDone
                ? 'border-2 border-green-500'
                : 'border-2 border-red-500'
              : '';

            return (
              <div
                key={question.questionNumber}
                id={`question-card-${question.questionNumber}`}
                className={`bg-white p-6 rounded-lg shadow scroll-mt-24 ${outline}`}
              >
                <div className="flex justify-between items-start mb-4">
                  <h3 className="text-lg font-semibold text-gray-900">
                    Question {question.questionNumber}
                  </h3>
                  <div className="flex items-center gap-2">
                    {needsManual && (
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                        manualDone ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'
                      }`}>
                        {manualDone
                          ? '✓ Checked — remember to save'
                          : isBlockingMode ? '✏️ Mark manually' : '✏️ Double-check AI mark'}
                      </span>
                    )}
                    {question.maxMarks && (
                      <span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm font-medium">
                        {question.maxMarks} marks
                      </span>
                    )}
                  </div>
                </div>

                {/* Question Body */}
                <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-600 mb-2 font-medium">Question:</p>
                  <div className="prose max-w-none">
                    <LaTeXRenderer text={question.questionBody || ''} />
                  </div>
                </div>

                {/* Structured Question Parts */}
                {isStructured ? (
                  <div className="space-y-4">
                    {question.parts.map((part, partIdx) => {
                      const partKey = `${question.questionNumber}-${part.partLabel}`;
                      const partAnswer = answers[partKey];
                      
                      return (
                        <div key={partIdx} className="border-l-4 border-blue-500 pl-4 py-2">
                          <div className="flex items-center gap-2 mb-3">
                            <span className="font-bold text-blue-600 text-lg">({part.partLabel})</span>
                            <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs font-medium">
                              {part.maxMarks} {part.maxMarks === 1 ? 'mark' : 'marks'}
                            </span>
                          </div>

                          {/* Part Prompt */}
                          <div className="mb-3 p-3 bg-gray-50 rounded">
                            <div className="prose max-w-none text-sm">
                              <LaTeXRenderer text={part.partPrompt || ''} />
                            </div>
                          </div>

                          {/* Student Answer for this part */}
                          <div className="mb-3 p-3 bg-blue-50 rounded">
                            <p className="text-xs text-gray-600 mb-1 font-medium">Student's Answer:</p>
                            <div className="prose max-w-none">
                              <StudentAnswerDisplay answer={partAnswer} stimulus={part.partStimulus} part={part} />
                            </div>
                          </div>

                          {/* Mark Scheme for part — includes the enriched fields
                              captured during mark-scheme PDF extraction */}
                          {Array.isArray(part.responses) ? (
                            // QB-05: a question-bank part. Its approved scheme lives on the pinned bank
                            // version (bankRef), not in this copy; marks come only from that scheme
                            // (QB-06), never from a teacher's own judgement.
                            <div className="mb-3 p-3 bg-amber-50 border border-amber-300 rounded" role="note"
                                 data-testid={`bank-scheme-note-${part.partLabel}`}>
                              <p className="text-xs text-amber-900">
                                This question comes from the question bank and is marked from its approved mark scheme.
                                That scheme can't be shown or used for marking here until bank marking (QB-06) is built.
                              </p>
                            </div>
                          ) : (part.markScheme || hasMarkSchemeExtras(part)) ? (
                            <div className="mb-3 p-3 bg-green-50 rounded space-y-2">
                              {part.markScheme && (
                                <div>
                                  <p className="text-xs text-gray-600 mb-1 font-medium">Mark Scheme:</p>
                                  <div className="prose max-w-none text-sm">
                                    <LaTeXRenderer text={part.markScheme || ''} />
                                  </div>
                                </div>
                              )}
                              <MarkSchemeExtras item={part} />
                            </div>
                          ) : (
                            <div className="mb-3 p-3 bg-gray-50 border border-dashed border-gray-300 rounded">
                              <p className="text-xs text-gray-500 italic">
                                No mark scheme available for this part — mark using your own judgement.
                              </p>
                            </div>
                          )}

                          {/* Score Input for part */}
                          <div className="mt-3">
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Marks for part {part.partLabel}:
                            </label>
                            <div className="flex items-center gap-2">
                              <select
                                value={questionScores[partKey] || 0}
                                onChange={(e) => handleScoreChange(partKey, e.target.value)}
                                className="w-20 px-3 py-1 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                              >
                                {Array.from({ length: part.maxMarks + 1 }, (_, i) => (
                                  <option key={i} value={i}>{i}</option>
                                ))}
                              </select>
                              <span className="text-sm text-gray-600">out of {part.maxMarks}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    {/* Non-structured question - show as before */}
                    {/* Student Answer */}
                    <div className="mb-4 p-4 bg-blue-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-2 font-medium">Student's Answer:</p>
                      <div className="prose max-w-none">
                        <StudentAnswerDisplay
                          answer={answers[question.questionNumber]}
                          stimulus={question.stimulusBlock}
                        />
                      </div>
                    </div>

                    {/* Mark Scheme (if available) */}
                    {(question.markScheme || hasMarkSchemeExtras(question)) ? (
                      <div className="mb-4 p-4 bg-green-50 rounded-lg space-y-2">
                        {question.markScheme && (
                          <div>
                            <p className="text-sm text-gray-600 mb-2 font-medium">Mark Scheme:</p>
                            <div className="prose max-w-none text-sm">
                              <LaTeXRenderer text={question.markScheme || ''} />
                            </div>
                          </div>
                        )}
                        <MarkSchemeExtras item={question} />
                      </div>
                    ) : !question.modelAnswer && (
                      <div className="mb-4 p-4 bg-gray-50 border border-dashed border-gray-300 rounded-lg">
                        <p className="text-sm text-gray-500 italic">
                          No mark scheme available for this question — mark using your own judgement.
                        </p>
                      </div>
                    )}

                    {/* Model Answer (if available) */}
                    {question.modelAnswer && (
                      <div className="mb-4 p-4 bg-purple-50 rounded-lg">
                        <p className="text-sm text-gray-600 mb-2 font-medium">Model Answer:</p>
                        <div className="prose max-w-none text-sm">
                          <LaTeXRenderer text={formatModelAnswer(question.modelAnswer, question.options)} />
                        </div>
                      </div>
                    )}

                    {/* Score Input */}
                    {question.maxMarks && (
                      <div className="mt-4">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Marks Awarded:
                        </label>
                        <div className="flex items-center gap-2">
                          <select
                            value={questionScores[question.questionNumber] || 0}
                            onChange={(e) => handleScoreChange(question.questionNumber, e.target.value)}
                            className="w-24 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                          >
                            {Array.from({ length: question.maxMarks + 1 }, (_, i) => (
                              <option key={i} value={i}>{i}</option>
                            ))}
                          </select>
                          <span className="text-gray-600">out of {question.maxMarks}</span>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
        
        <FindingsReview
          kind={data.submission_type === 'ocr' ? 'ocr_submission' : 'attempt'}
          submissionId={attemptId}
          refreshKey={data}
        />

        {/* AI Marking Review */}
        <div className="bg-white rounded-lg shadow mb-6 overflow-hidden">
          <div className="flex items-center justify-between p-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-purple-100 flex items-center justify-center">
                <span className="text-lg" aria-hidden="true">✨</span>
              </div>

              <div>
                <h3 className="font-semibold text-gray-900">
                  AI Marking Review
                </h3>
                <p className="text-sm text-gray-500">
                  Help us improve the AI marking
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAIRating(prev => !prev)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg border transition-colors ${
                showAIRating
                  ? 'border-purple-300 bg-purple-50 text-purple-700'
                  : 'border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}
              aria-expanded={showAIRating}
              aria-label="Rate AI marking"
            >
              <span aria-hidden="true">⚑</span>
              <span className="text-sm font-medium">
                Rate AI
              </span>
            </button>
          </div>

          {showAIRating && (
            <div className="border-t border-gray-100 px-4 pb-5 pt-4">
              <div className="space-y-5">

                {/* Mark accuracy */}
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">
                    Was this mark accurate?
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {[
                      { value: 'yes', label: 'Yes' },
                      { value: 'mostly', label: 'Mostly' },
                      { value: 'no', label: 'No' },
                    ].map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setMarkAccurate(option.value)}
                        className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                          markAccurate === option.value
                            ? 'border-purple-500 bg-purple-50 text-purple-700'
                            : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Feedback usefulness */}
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">
                    Was the feedback useful?
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {[
                      { value: 'yes', label: 'Yes' },
                      { value: 'mostly', label: 'Mostly' },
                      { value: 'no', label: 'No' },
                    ].map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setFeedbackUseful(option.value)}
                        className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                          feedbackUseful === option.value
                            ? 'border-purple-500 bg-purple-50 text-purple-700'
                            : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Optional flag note */}
                <div>
                  <label
                    htmlFor="ai-flag-note"
                    className="block text-sm font-medium text-gray-700 mb-2"
                  >
                    Optional note
                  </label>

                  <input
                    id="ai-flag-note"
                    type="text"
                    value={aiFlagNote}
                    onChange={(e) => setAiFlagNote(e.target.value)}
                    placeholder="Tell us what could be improved..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleSubmitAIRating}
                    disabled={!hasAIRating||submittingAIRating}
                    className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 font-medium text-sm"
                  >
                    {submittingAIRating ? 'Submitting...' : 'Submit feedback'}
                  </button>
                </div>

              </div>
            </div>
          )}
        </div>

        {/* Overall Feedback Section */}
        <div className="bg-white p-6 rounded-lg shadow mb-6">
          <h3 className="text-xl font-bold text-gray-900 mb-4">Overall Feedback</h3>

          {/* WWW */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-green-700 mb-2">
              ✅ What Went Well (WWW)
            </label>
            <textarea
              value={www}
              onChange={(e) => setWww(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
              placeholder="What did the student do well?"
            />
          </div>

          {/* EBI */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-orange-700 mb-2">
              📈 Even Better If / Next Steps (EBI)
            </label>
            <textarea
              value={ebi}
              onChange={(e) => setEbi(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500"
              placeholder="What could the student improve?"
            />
          </div>

          {/* Overall */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-blue-700 mb-2">
              💬 Overall Feedback{isFormativeReport ? ' (teacher view only, not on the student report)' : ''}
            </label>
            <textarea
              value={overallFeedback}
              onChange={(e) => setOverallFeedback(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              placeholder="General comments or summary"
            />
          </div>

          {isFormativeReport && attempt.status === 'marked' && (
            <div className="mt-6 pt-6 border-t">
              <FormativeNextStepsEditor
                tasks={nextStepTasks}
                onTasksChange={setNextStepTasks}
              />
            </div>
          )}
        </div>

        <ScoreReleasePanel assessmentId={assessment.id} attempt={attempt} onChanged={loadData} />

        {/* Actions */}
        <div className="flex flex-wrap justify-end gap-3">
          <button
            onClick={() => navigate(`/teacher/assessments/${assessment.id}`)}
            className="px-6 py-3 border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            Cancel
          </button>
          {attempt.status === 'marked' && (
            <>
              <button
                onClick={handleRegeneratePDF}
                disabled={regenerating}
                className="px-6 py-3 border border-blue-300 text-blue-700 rounded-lg hover:bg-blue-50 disabled:opacity-50 font-medium"
              >
                {regenerating ? 'Regenerating...' : 'Regenerate PDF'}
              </button>
              <button
                onClick={handleDownloadPDF}
                disabled={downloading}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium"
              >
                {downloading ? 'Downloading...' : 'Download PDF'}
              </button>
            </>
          )}
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-3 bg-gradient-to-r from-green-600 to-blue-600 text-white rounded-lg hover:from-green-700 hover:to-blue-700 disabled:opacity-50 font-medium"
          >
            {saving ? 'Saving...' : 'Save Feedback'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default EnhancedSubmissionDetailPage;
