import { useCallback, useEffect, useState } from 'react';
import { teacherApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';
import FollowUpPracticePanel from './FollowUpPracticePanel';

const STALE_TEXT = {
  answer_changed: 'The answer changed.',
  association_removed: 'The misconception was removed from the question.',
  association_changed: 'The misconception was edited.',
  question_changed: 'The question was edited.',
  remarked: 'The work was re-marked.',
  score_revised: 'The score was changed.',
};
const DECISION_TEXT = {
  pending: 'Needs review', confirmed: 'Confirmed', rejected: 'Rejected', insufficient_evidence: 'Not enough evidence',
};
const BUTTON = 'text-xs font-medium border rounded-lg px-3 py-2 hover:bg-gray-50 disabled:opacity-50';

const Finding = ({ f, busy, onAct }) => {
  const weak = f.verdict === 'insufficient_evidence';
  const [text, setText] = useState(f.feedback_text || (weak ? '' : f.proposed_feedback) || '');
  const button = (action, label, needsText = false) => (
    <button
      className={BUTTON}
      disabled={busy || (needsText && !text.trim())}
      onClick={() => onAct(f, action, needsText ? text.trim() : undefined)}
    >
      {label}
    </button>
  );
  return (
    <li className="border border-gray-200 rounded-lg p-4 space-y-2">
      <p className="text-sm font-semibold text-gray-900">
        {DECISION_TEXT[f.decision]}
      </p>
      <p className="text-sm text-gray-700">{f.description || 'Misconception no longer on the question'}</p>
      {weak && <p className="text-xs text-amber-700">Possible cause only: the evidence is weak.</p>}
      {f.outdated && <p className="text-xs text-amber-700">The question or misconception was edited after this was found.</p>}
      {f.stale && <p className="text-xs text-red-700">{STALE_TEXT[f.stale_reason]} This will not reach the student.</p>}
      <blockquote className="border-l-2 border-gray-300 pl-3 text-sm text-gray-700 whitespace-pre-wrap">
        {f.evidence?.quote || f.evidence?.omission_explanation}
      </blockquote>
      {f.evidence?.supporting_working && (
        <p className="text-xs text-gray-500">Working: {f.evidence.supporting_working.quote}</p>
      )}
      {!f.frozen && (
        <>
          <label className="block text-xs font-semibold text-gray-600">Wording for the student</label>
          <textarea
            rows={2}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2"
          />
          {weak && !text && f.proposed_feedback && (
            <button className="text-xs text-indigo-600 underline" onClick={() => setText(f.proposed_feedback)}>
              Use suggested wording
            </button>
          )}
          <div className="flex flex-wrap gap-2">
            {f.stale && button('reconfirm', 'Keep my decision')}
            {!f.stale && f.decision !== 'confirmed' && button('confirm', 'Confirm with this wording', true)}
            {f.decision === 'confirmed' && text.trim() !== f.feedback_text && button('edit_feedback', 'Save wording', true)}
            {f.decision !== 'rejected' && button('reject', 'Reject')}
            {f.decision !== 'insufficient_evidence' && button('insufficient', 'Not enough evidence')}
            {f.decision !== 'pending' && button('reopen', 'Reopen')}
          </div>
        </>
      )}
      {f.frozen && <p className="text-xs text-gray-500">Run diagnosis again to get a fresh finding.</p>}
    </li>
  );
};

const groupByQuestion = (findings) => {
  const groups = {};
  findings.forEach((f) => {
    (groups[f.question_key] = groups[f.question_key] || []).push(f);
  });
  const order = (key) => {
    const [num, part = ''] = String(key).split('-');
    return [parseInt(num, 10) || 0, part];
  };
  return Object.entries(groups).sort(([a], [b]) => {
    const [na, pa] = order(a);
    const [nb, pb] = order(b);
    return na !== nb ? na - nb : pa.localeCompare(pb);
  });
};

const questionLabel = (key) => {
  const [num, part] = String(key).split('-');
  return part ? `Question ${num}(${part})` : `Question ${num}`;
};

const groupByStudent = ({ findings, suggestions }) => {
  const groups = {};
  const groupFor = (item) => {
    const { kind, id } = item.submission_ref;
    // Suggestions carry no student_id, so they stay grouped by submission.
    const key = item.student_id ? `student:${item.student_id}` : `${kind}:${id}`;
    const type = kind === 'ocr_submission' ? 'Paper script' : 'Online answer';
    if (!groups[key]) {
      groups[key] = {
        key,
        name: item.student_name || 'Unnamed student',
        types: new Set(),
        findings: [],
        suggestions: [],
      };
    }
    groups[key].types.add(type);
    return groups[key];
  };
  findings.forEach((f) => {
    const g = groupFor(f);
    g.findings.push(f);
    if (!g.studentId && f.student_id) g.studentId = f.student_id;
    if (!g.assessmentId && f.assessment_id) g.assessmentId = f.assessment_id;
  });
  suggestions.forEach((s) => groupFor(s).suggestions.push(s));
  return Object.values(groups).sort((a, b) => a.name.localeCompare(b.name));
};

const FindingsReview = ({ assessmentId, kind, submissionId, refreshKey }) => {
  const [data, setData] = useState({ findings: [], suggestions: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [openKey, setOpenKey] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = submissionId
        ? await teacherApi.getSubmissionFindings(kind, submissionId)
        : await teacherApi.getAssessmentFindings(assessmentId);
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load findings.'));
    }
  }, [assessmentId, kind, submissionId]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const run = async (call, done = '') => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await call();
      setMessage(done);
    } catch (err) {
      setError(getApiErrorMessage(err, 'That change could not be saved.'));
    }
    await load();
    setBusy(false);
  };

  const onAct = (f, action, text) => run(() => teacherApi.actOnFinding(f.id, {
    action, row_version: f.row_version, ...(text ? { feedback_text: text } : {}),
  }));

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6 space-y-3">
      <div className="flex justify-between items-center">
        <h3 className="text-base font-semibold text-gray-900">Findings to review</h3>
        <button className={BUTTON} onClick={load} disabled={busy}>Refresh</button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {message && <p className="text-sm text-green-700">{message}</p>}
      {data.findings.length === 0 && data.suggestions.length === 0 && (
        <p className="text-sm text-gray-500">No findings yet.</p>
      )}
      {groupByStudent(data).map((g) => {
        const isOpen = openKey === g.key;
        const toReview = g.findings.filter((f) => f.decision === 'pending').length;
        const stale = g.findings.filter((f) => f.stale).length;
        return (
          <section key={g.key} className="border border-gray-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenKey(isOpen ? null : g.key)}
              aria-expanded={isOpen}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-gray-50 hover:bg-gray-100 text-left"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">{g.name}</p>
                <p className="text-xs text-gray-500">
                  {[...g.types].join(' + ')} · {g.findings.length} finding{g.findings.length === 1 ? '' : 's'}
                  {g.suggestions.length > 0 && ` · ${g.suggestions.length} possible new`}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {toReview > 0 && (
                  <span className="text-xs font-medium bg-amber-100 text-amber-800 rounded-full px-2.5 py-1">
                    {toReview} to review
                  </span>
                )}
                {stale > 0 && (
                  <span className="text-xs font-medium bg-red-100 text-red-700 rounded-full px-2.5 py-1">
                    {stale} out of date
                  </span>
                )}
                <span className="text-gray-500 text-sm" aria-hidden="true">{isOpen ? '▲' : '▼'}</span>
              </div>
            </button>
            {/* Kept mounted but hidden, so wording typed in a closed card is not lost */}
            <ul className={`space-y-3 p-4 ${isOpen ? '' : 'hidden'}`}>
              {groupByQuestion(g.findings).map(([questionKey, list]) => (
                <li key={questionKey} className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">
                    {questionLabel(questionKey)} · {list.length} finding{list.length === 1 ? '' : 's'}
                  </p>
                  <ul className="space-y-3 pl-3 border-l-2 border-gray-200">
                    {list.map((f) => (
                      <Finding key={`${f.id}:${f.row_version}`} f={f} busy={busy} onAct={onAct} />
                    ))}
                  </ul>
                </li>
              ))}
              {g.suggestions.map((s) => (
                <li key={s.id} className="border border-dashed border-gray-300 rounded-lg p-4 space-y-2">
                  <p className="text-sm font-medium">Possible new misconception · Q{s.question_key}: {s.description}</p>
                  <p className="text-sm text-gray-600">“{s.evidence?.quote}”</p>
                  <div className="flex gap-2">
                    <button
                      className={BUTTON}
                      disabled={busy}
                      onClick={() => run(
                        () => teacherApi.promoteSuggestion(s.id, { row_version: s.row_version }),
                        'Added to the question. Run diagnosis again to check students against it.',
                      )}
                    >
                      Add to question
                    </button>
                    <button
                      className={BUTTON}
                      disabled={busy}
                      onClick={() => run(() => teacherApi.dismissSuggestion(s.id, { row_version: s.row_version }))}
                    >
                      Dismiss
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            {isOpen && g.studentId && g.assessmentId && (
              <FollowUpPracticePanel assessmentId={g.assessmentId} studentId={g.studentId} />
            )}
          </section>
        );
      })}
    </div>
  );
};

export default FindingsReview;