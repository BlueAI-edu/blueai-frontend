import { useState, useEffect } from 'react';
import { teacherApi } from '@/services/api';
import DiagnosisRunPanel from './DiagnosisRunPanel';
import FindingsReview from './FindingsReview';
import ConfirmedMisconceptionsPanel from './ConfirmedMisconceptionsPanel';
import { SetFollowUpDialog } from '@/components/homework/SetFollowUpDialog';
import { FollowUpList } from '@/components/homework/FollowUpList';
// ------------------------------------------------------------------ //
// Tab: Misconceptions (#279)
// ------------------------------------------------------------------ //

/**
 * BlueAI surfaces and suggests; the teacher stays fully in control. This
 * tab never runs anything automatically — "Analyse Misconceptions" is a
 * deliberate teacher click, and every detected instance sits as
 * "unconfirmed" until the teacher confirms, corrects, or dismisses it.
 * Aggregated rows (one per canonical_tag, grouping the same misconception
 * across students) expand to the individual per-student instances, since
 * moderation acts on one instance at a time.
 */

const MisconceptionsTab = ({ assessmentId, questions = [] }) => {
  const [misconceptions, setMisconceptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedTag, setExpandedTag] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState('');
  const [followUpFor, setFollowUpFor] = useState(null); // QB-09: finding id the Set follow-up dialog starts from
  const [followUpsKey, setFollowUpsKey] = useState(0);

  const questionByNumber = new Map(
    questions.map((question) => [
      String(question.questionNumber),
      question,
    ])
  );

  const load = () => {
    return teacherApi
        .getAssessmentMisconceptions(assessmentId)
        .then((res) => {
        setMisconceptions(res.data.misconceptions || []);
        })
        .catch(() => {
        setActionError('Unable to refresh misconception results. Please reload the tab.');
        })
        .finally(() => setLoading(false));
    };

  useEffect(() => {
    load();
  }, [assessmentId]);

  const handleAction = async (instanceId, action, payload) => {
    setBusyId(instanceId);
    setActionError('');

    try {
      if (action === 'confirm') {
        await teacherApi.confirmMisconception(instanceId);
      }  else if (action === 'dismiss') {
        await teacherApi.dismissMisconception(instanceId);
      } else if (action === 'correct') {
        await teacherApi.correctMisconception(instanceId, payload);
        setEditingId(null);
     }

      await load();
    } catch (err) {
      setActionError(
        err.response?.data?.detail ||
        'The review action could not be completed. Please try again.'
      );
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg border border-gray-100 p-8 text-center">
        <p className="text-sm text-gray-500">Loading misconception analysis…</p>
      </div>
    );
  }

  // Group the backend's question-level aggregates by question number.
  const groupedByQuestion = misconceptions.reduce((groups, misconception) => {
    const questionNumber = misconception.question_number;
    const groupKey =
      questionNumber == null ? 'unassigned' : String(questionNumber);

    if (!groups[groupKey]) {
      groups[groupKey] = [];
    }

    groups[groupKey].push(misconception);
    return groups;
  }, {});

  const questionGroups = Object.entries(groupedByQuestion).sort(([a], [b]) => {
    if (a === 'unassigned') return 1;
    if (b === 'unassigned') return -1;
    return Number(a) - Number(b);
  });

  const allInstances = misconceptions.flatMap((m) => m.instances || []);

  const pendingCount = allInstances.filter(
    (instance) => instance.status === 'unconfirmed'
  ).length;

  const confirmedCount = allInstances.filter(
    (instance) => instance.status === 'confirmed'
  ).length;

  const dismissedCount = allInstances.filter(
    (instance) => instance.status === 'dismissed'
  ).length;

  const studentKeys = new Set(
    allInstances
      .map((instance) => instance.student_id || instance.student_name)
      .filter(Boolean)
      .map(String)
  );

  const statusStyle = (status) => {
    const styles = {
      'Needs review': 'bg-amber-100 text-amber-800',
      'Confirmed': 'bg-green-100 text-green-800',
      'Dismissed': 'bg-gray-100 text-gray-600',
      'Mixed status': 'bg-indigo-100 text-indigo-700',
    };

    return styles[status] || 'bg-gray-100 text-gray-600';
  };

  const getFindingStatus = (instances) => {
    const statuses = new Set(instances.map((instance) => instance.status));

    if (statuses.size > 1) return 'Mixed status';
    if (statuses.has('unconfirmed')) return 'Needs review';
    if (statuses.has('confirmed')) return 'Confirmed';
    if (statuses.has('dismissed')) return 'Dismissed';

    return 'Needs review';
  };

  return (
    <div className="space-y-5">
      <DiagnosisRunPanel assessmentId={assessmentId} />
      <FindingsReview assessmentId={assessmentId} />
      <ConfirmedMisconceptionsPanel assessmentId={assessmentId} />
      {misconceptions.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="text-base font-semibold text-gray-900">Earlier analysis results</h3>
          <p className="text-sm text-gray-500 mt-1">
            These come from the previous analysis tool. New findings appear under Findings to review.
          </p>
        </div>
      )}

      {/* Action feedback */}
      {actionError && (
        <div className="flex items-start justify-between gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          <p className="text-sm text-red-700">{actionError}</p>
          <button
            onClick={() => setActionError('')}
            className="text-red-500 hover:text-red-700 text-sm"
            aria-label="Dismiss error"
          >
            ✕
          </button>
        </div>
      )}

      {/* QB-09: follow-ups set from these findings, and the dialog that sets one */}
      <FollowUpList assessmentId={assessmentId} refreshKey={followUpsKey} />
      <SetFollowUpDialog
        open={!!followUpFor}
        findingId={followUpFor}
        onClose={() => setFollowUpFor(null)}
        onDone={() => setFollowUpsKey((k) => k + 1)}
      />

      {/* Overview */}
      {misconceptions.length > 0 && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs font-medium text-gray-500">
              Misconceptions identified
            </p>
            <p className="text-2xl font-semibold text-gray-900 mt-1">
              {misconceptions.length}
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Across {questionGroups.length} question{questionGroups.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs font-medium text-gray-500">
              Instances to review
            </p>
            <p className="text-2xl font-semibold text-amber-600 mt-1">
              {pendingCount}
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Awaiting teacher decision
            </p>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs font-medium text-gray-500">
              Confirmed instances
            </p>
            <p className="text-2xl font-semibold text-green-600 mt-1">
              {confirmedCount}
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Accepted by the teacher
            </p>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs font-medium text-gray-500">
              Students represented
            </p>
            <p className="text-2xl font-semibold text-gray-900 mt-1">
              {studentKeys.size}
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Across detected instances
            </p>
          </div>
        </section>
      )}

      {/* Question groups */}
      {questionGroups.length > 0 && (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-gray-800">
                Findings by question
              </h4>
              <p className="text-xs text-gray-500 mt-0.5">
                Review each misunderstanding in the context of the question that produced it.
              </p>
            </div>
            <span className="text-xs text-gray-400">
              {misconceptions.length} finding{misconceptions.length === 1 ? '' : 's'}
            </span>
          </div>

          {questionGroups.map(([questionKey, questionMisconceptions]) => {
            const question =
              questionKey === 'unassigned'
                ? null
                : questionByNumber.get(questionKey);

            const questionNumber =
              questionKey === 'unassigned' ? null : questionKey;

            const questionInstances = questionMisconceptions.flatMap(
              (m) => m.instances || []
            );

            const questionPending = questionInstances.filter(
              (instance) => instance.status === 'unconfirmed'
            ).length;

            return (
              <section
                key={questionKey}
                className="bg-white rounded-xl border border-gray-200 overflow-hidden"
              >
                {/* Question heading */}
                <div className="px-5 py-4 bg-gray-50 border-b border-gray-200">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="min-w-0">
                      <h5 className="text-sm font-semibold text-gray-900">
                        {questionNumber != null
                          ? `Question ${questionNumber}`
                          : 'Question not specified'}
                      </h5>

                      {question?.questionBody && (
                        <p className="text-sm text-gray-600 mt-1 leading-relaxed">
                          {question.questionBody}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-gray-500">
                        {questionMisconceptions.length} finding{questionMisconceptions.length === 1 ? '' : 's'}
                      </span>

                      {questionPending > 0 && (
                        <span className="text-xs font-medium bg-amber-100 text-amber-800 rounded-full px-2.5 py-1">
                          {questionPending} to review
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Findings */}
                <div className="divide-y divide-gray-100">
                  {questionMisconceptions.map((m, index) => {
                    const misconceptionKey =
                      `${questionKey}:${m.canonical_tag || index}`;

                    const isExpanded = expandedTag === misconceptionKey;
                    const instances = m.instances || [];
                    const findingStatus = getFindingStatus(instances);

                    const findingPending = instances.filter(
                      (instance) => instance.status === 'unconfirmed'
                    ).length;

                    return (
                      <article key={misconceptionKey} className="p-4 sm:p-5">

                        {/* Finding summary */}
                        <div className="flex items-start gap-3">
                          <div className="hidden sm:flex shrink-0 w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 items-center justify-center text-sm font-semibold">
                            {index + 1}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                              <span className={`text-xs font-medium rounded-full px-2.5 py-1 ${statusStyle(findingStatus)}`}>
                                {findingStatus}
                              </span>

                              {m.topic && (
                                <span className="text-xs text-gray-500">
                                  {m.topic}{m.subtopic ? ` · ${m.subtopic}` : ''}
                                </span>
                              )}
                            </div>

                            <h6 className="text-sm font-semibold text-gray-900 leading-relaxed">
                              {m.description}
                            </h6>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-gray-500">
                              <span>
                                {m.affected_student_count} student{m.affected_student_count === 1 ? '' : 's'} affected
                              </span>
                              <span>
                                {m.occurrence_count} occurrence{m.occurrence_count === 1 ? '' : 's'}
                              </span>
                              {findingPending > 0 && (
                                <span className="text-amber-700 font-medium">
                                  {findingPending} awaiting review
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 flex flex-col sm:flex-row items-end sm:items-center gap-2">
                            {(() => {
                              // QB-09 §4: only a confirmed finding can start a follow-up; the dialog is a review, not a send.
                              const confirmed = instances.find((i) => i.status === 'confirmed');
                              return (
                                <button
                                  onClick={() => confirmed && setFollowUpFor(confirmed.id)}
                                  disabled={!confirmed}
                                  title={confirmed ? 'Choose students and questions, then approve' : 'Confirm at least one finding in this row first'}
                                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-indigo-300 text-indigo-700 hover:bg-indigo-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                                  data-testid={`set-follow-up-${m.canonical_tag}`}
                                >
                                  Set follow-up
                                </button>
                              );
                            })()}
                            <button
                              onClick={() =>
                                setExpandedTag(isExpanded ? null : misconceptionKey)
                              }
                              aria-expanded={isExpanded}
                              className="text-xs font-medium text-indigo-600 hover:text-indigo-800 px-2 py-1"
                            >
                              {isExpanded ? 'Hide details ↑' : 'Review details ↓'}
                            </button>
                          </div>
                        </div>

                        {/* Expanded finding details */}
                        {isExpanded && (
                          <div className="mt-5 pt-4 border-t border-gray-100 space-y-5">

                            {/* Teaching response */}
                            <section>
                              <div className="flex items-center gap-2 mb-2">
                                <span className="text-indigo-600">✦</span>
                                <h6 className="text-xs font-semibold uppercase tracking-wide text-gray-700">
                                  Suggested teaching response
                                </h6>
                              </div>

                              {m.suggested_intervention ? (
                                <div className="rounded-lg bg-indigo-50 border border-indigo-100 px-4 py-3">
                                  <p className="text-sm text-indigo-900 leading-relaxed">
                                    {m.suggested_intervention}
                                  </p>
                                  <p className="text-xs text-indigo-600 mt-2">
                                    AI-generated guidance — use your professional judgement.
                                  </p>
                                </div>
                              ) : (
                                <p className="text-sm text-gray-400">
                                  No teaching response was suggested for this finding.
                                </p>
                              )}
                            </section>

                            {/* Student evidence */}
                            <section>
                              <div className="flex items-center justify-between gap-3 mb-3">
                                <div>
                                  <h6 className="text-xs font-semibold uppercase tracking-wide text-gray-700">
                                    Student evidence
                                  </h6>
                                  <p className="text-xs text-gray-400 mt-0.5">
                                    Actual responses associated with this finding.
                                  </p>
                                </div>
                                <span className="text-xs text-gray-500">
                                  {instances.length} instance{instances.length === 1 ? '' : 's'}
                                </span>
                              </div>

                              {instances.length === 0 ? (
                                <p className="text-sm text-gray-400">
                                  No individual evidence is available for this finding.
                                </p>
                              ) : (
                                <div className="space-y-3">
                                  {instances.map((inst) => {
                                    const isEditing = editingId === inst.id;
                                    const isBusy = busyId === inst.id;

                                    return (
                                      <div
                                        key={inst.id}
                                        className="rounded-lg border border-gray-200 p-3 sm:p-4"
                                      >
                                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                                          <div className="min-w-0">
                                            <p className="text-sm font-medium text-gray-800">
                                              {inst.student_name || 'Unnamed student'}
                                            </p>
                                          </div>

                                          <div className="flex items-center gap-2 shrink-0">
                                            <span className={`text-xs font-medium rounded-full px-2.5 py-1 ${
                                              inst.status === 'confirmed'
                                                ? 'bg-green-100 text-green-800'
                                                : inst.status === 'dismissed'
                                                  ? 'bg-gray-100 text-gray-600'
                                                  : 'bg-amber-100 text-amber-800'
                                            }`}>
                                              {inst.status === 'unconfirmed'
                                                ? 'Needs review'
                                                : inst.status === 'confirmed'
                                                  ? 'Confirmed'
                                                  : inst.status === 'dismissed'
                                                    ? 'Dismissed'
                                                    : inst.status}
                                            </span>
                                          </div>
                                        </div>

                                        <div className="mt-3">
                                          <p className="text-xs font-medium text-gray-500 mb-1.5">
                                            Student's response
                                          </p>

                                          <blockquote className="border-l-2 border-gray-300 pl-3 py-1 text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                                            {inst.evidence || 'No response text available.'}
                                          </blockquote>
                                        </div>

                                        {isEditing && (
                                          <div className="mt-4 p-3 rounded-lg bg-blue-50 border border-blue-100">
                                            <label className="block text-xs font-semibold text-blue-900 mb-2">
                                              Correct the misconception description
                                            </label>

                                            <textarea
                                              value={editText}
                                              onChange={(e) => setEditText(e.target.value)}
                                              rows={3}
                                              className="w-full text-sm px-3 py-2 border border-blue-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            />

                                            <div className="flex items-center gap-2 mt-3">
                                              <button
                                                onClick={() =>
                                                  handleAction(inst.id, 'correct', {
                                                    description: editText,
                                                  })
                                                }
                                                disabled={!editText.trim() || isBusy}
                                                className="text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg px-3 py-2"
                                              >
                                                {isBusy ? 'Saving…' : 'Save correction'}
                                              </button>

                                              <button
                                                onClick={() => setEditingId(null)}
                                                disabled={isBusy}
                                                className="text-xs font-medium text-gray-600 hover:text-gray-900 px-2 py-2"
                                              >
                                                Cancel
                                              </button>
                                            </div>
                                          </div>
                                        )}

                                        {inst.status === 'unconfirmed' && !isEditing && (
                                          <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-gray-100">
                                            <button
                                              onClick={() =>
                                                handleAction(inst.id, 'confirm')
                                              }
                                              disabled={isBusy}
                                              className="text-xs font-medium text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 rounded-lg px-3 py-2"
                                            >
                                              {isBusy ? 'Updating…' : 'Confirm finding'}
                                            </button>

                                            <button
                                              onClick={() => {
                                                setEditingId(inst.id);
                                                setEditText(m.description || '');
                                                setActionError('');
                                              }}
                                              disabled={isBusy}
                                              className="text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 rounded-lg px-3 py-2"
                                            >
                                              Correct description
                                            </button>

                                            <button
                                              onClick={() =>
                                                handleAction(inst.id, 'dismiss')
                                              }
                                              disabled={isBusy}
                                              className="text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 rounded-lg px-3 py-2"
                                            >
                                              Dismiss finding
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </section>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Review summary */}
      {misconceptions.length > 0 && dismissedCount > 0 && (
        <p className="text-xs text-gray-400 text-right">
          {dismissedCount} instance{dismissedCount === 1 ? '' : 's'} dismissed and excluded from further review.
        </p>
      )}
    </div>
  );
};
export { MisconceptionsTab };
export default MisconceptionsTab;