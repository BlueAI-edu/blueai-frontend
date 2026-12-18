import { useState } from 'react';
import { teacherApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';

const REASON = {
  built_before_p5: 'This set was made before findings were reviewed the new way.',
  finding_no_longer_confirmed: 'A finding it uses is no longer confirmed or current.',
  wording_changed: 'The approved wording of a finding it uses has changed.',
  new_finding: 'A newer confirmed finding is not covered.',
};
const BTN = 'text-xs font-medium border rounded-lg px-3 py-2 hover:bg-gray-50 disabled:opacity-50';

const FollowUpPracticePanel = ({ assessmentId, studentId }) => {
  const [practice, setPractice] = useState(undefined); // undefined = not loaded yet
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const act = async (call) => {
    setBusy(true);
    setError('');
    try {
      const res = await call();
      setPractice(res.data.practice || null);
      setDraft(null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'That could not be done.'));
    }
    setBusy(false);
  };

  const label = (id) => practice?.targets?.find((t) => t.id === id)?.label || 'Earlier finding';
  const setField = (i, field, value) =>
    setDraft((d) => d.map((q, n) => (n === i ? { ...q, [field]: value } : q)));
  const rows = draft || practice?.questions || [];

  return (
    <div className="border-t border-gray-100 p-4 space-y-3" data-testid="follow-up-practice">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-700">Follow-up practice (teacher only)</h4>
          <p className="text-xs text-gray-500">Built from this student's confirmed findings. Students do not see it.</p>
        </div>
        {practice === undefined && (
          <button className={BTN} disabled={busy}
            onClick={() => act(() => teacherApi.getFollowUpPractice(assessmentId, studentId))}>
            Load practice set
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
      {practice === null && (
        <button className={BTN} disabled={busy}
          onClick={() => act(() => teacherApi.generateFollowUpPractice(assessmentId, studentId))}>
          {busy ? 'Generating…' : 'Generate follow-up practice'}
        </button>
      )}
      {practice && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-xs font-medium rounded-full px-2.5 py-1 ${
              practice.status === 'approved' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
              {practice.status === 'approved' ? 'Approved' : 'Draft'}
            </span>
            {practice.out_of_date && (
              <span className="text-xs font-medium rounded-full px-2.5 py-1 bg-red-100 text-red-700">Out of date</span>
            )}
          </div>
          {practice.out_of_date && (
            <ul className="text-xs text-red-700 list-disc pl-5">
              {(practice.out_of_date_reasons || []).map((r) => <li key={r}>{REASON[r] || r}</li>)}
            </ul>
          )}
          {rows.map((q, i) => (
            <div key={q.id || i} className="space-y-2 border border-gray-200 rounded-lg p-3">
              {draft ? (
                <>
                  <textarea rows={2} className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2"
                    value={q.question} onChange={(e) => setField(i, 'question', e.target.value)} />
                  <textarea rows={2} className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2"
                    value={q.suggested_answer} onChange={(e) => setField(i, 'suggested_answer', e.target.value)} />
                  <select multiple className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2"
                    value={q.misconception_ids}
                    onChange={(e) => setField(i, 'misconception_ids',
                      Array.from(e.target.selectedOptions, (o) => o.value))}>
                    {(practice.targets || []).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                </>
              ) : (
                <>
                  <p className="text-sm text-gray-800 whitespace-pre-wrap">{q.question}</p>
                  <p className="text-sm text-blue-900 bg-blue-50 rounded px-3 py-2 whitespace-pre-wrap">
                    Suggested answer: {q.suggested_answer}
                  </p>
                  <p className="text-xs text-gray-500">{(q.misconception_ids || []).map(label).join(' · ')}</p>
                </>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {draft && (
              <>
                <button className={BTN} disabled={busy}
                  onClick={() => act(() => teacherApi.updateFollowUpPractice(assessmentId, studentId, { questions: draft }))}>
                  Save changes
                </button>
                <button className={BTN} disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
              </>
            )}
            {!draft && practice.status === 'draft' && (
              <>
                <button className={BTN} disabled={busy}
                  onClick={() => setDraft(practice.questions.map((q) => ({ ...q, misconception_ids: [...q.misconception_ids] })))}>
                  Edit questions
                </button>
                <button className={BTN} disabled={busy || practice.out_of_date}
                  title={practice.out_of_date ? 'Save the questions or regenerate first' : ''}
                  onClick={() => act(() => teacherApi.approveFollowUpPractice(assessmentId, studentId))}>
                  Approve
                </button>
              </>
            )}
            {!draft && (practice.status === 'draft' || practice.out_of_date) && (
              <button className={BTN} disabled={busy}
                onClick={() => act(() => teacherApi.regenerateFollowUpPractice(assessmentId, studentId))}>
                {busy ? 'Working…' : 'Regenerate'}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default FollowUpPracticePanel;