import { useEffect, useState } from 'react';
import { teacherApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';
import { KIND_LABELS, RESULT_LABELS, RESULT_STYLES, STATUS_LABELS } from '@/components/homework/labels';
import { AssignmentProgressDialog } from '@/components/homework/AssignmentProgressDialog';

function Evidence({ followUpId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    teacherApi.getFollowUpEvidence(followUpId)
      .then((res) => current && setData(res.data))
      .catch((e) => current && setError(getApiErrorMessage(e, 'Could not load the follow-up')));
    return () => { current = false; };
  }, [followUpId]);
  if (error) return <p className="text-xs text-red-700">{error}</p>;
  if (!data) return <p className="text-xs text-gray-500">Loading…</p>;
  return (
    <div className="space-y-2" data-testid={`follow-up-evidence-${followUpId}`}>
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs uppercase text-gray-500">
            <th className="px-2 py-1">Student</th><th className="px-2 py-1">Work</th><th className="px-2 py-1">Score</th>
            <th className="px-2 py-1">Against the original finding</th>
          </tr>
        </thead>
        <tbody>
          {data.students.map((s) => (
            <tr key={s.student_id} className="border-b">
              <td className="px-2 py-1">{s.name}</td>
              <td className="px-2 py-1 text-xs text-gray-600">{STATUS_LABELS[s.status] || s.status}</td>
              <td className="px-2 py-1 text-xs">{s.score ?? '–'}</td>
              <td className="px-2 py-1">
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${RESULT_STYLES[s.result] || ''}`}>
                  {RESULT_LABELS[s.result] || s.result}
                </span>
                {s.reason && <span className="ml-2 text-xs text-gray-500">{s.reason}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-gray-500">
        One answer is evidence about that answer only. "Not observed" does not mean the misconception is gone.
      </p>
    </div>
  );
}

/** QB-09 §5: follow-ups set from this assessment, each with its evidence and progress. */
export function FollowUpList({ assessmentId, refreshKey = 0 }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(null);
  const [progressFor, setProgressFor] = useState(null);

  useEffect(() => {
    let current = true;
    teacherApi.getFollowUps(assessmentId)
      .then((res) => current && setItems(res.data.follow_ups || []))
      .catch(() => current && setItems([]));
    return () => { current = false; };
  }, [assessmentId, refreshKey]);

  if (!items.length) return null;
  return (
    <div className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm" data-testid="follow-up-list">
      <h3 className="text-sm font-semibold text-gray-700">Follow-ups set from this assessment</h3>
      <ul className="mt-2 space-y-2">
        {items.map((f) => (
          <li key={f.id} className="rounded border border-gray-200 px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm">
                <span className="font-medium text-gray-900">{f.title || f.description || f.canonical_tag}</span>
                <span className="ml-2 text-xs text-gray-500">
                  {KIND_LABELS[f.kind] || f.kind} · {f.student_ids.length} student{f.student_ids.length === 1 ? '' : 's'} · code{' '}
                  <span className="font-mono font-bold text-blue-700">{f.join_code}</span>
                </span>
              </div>
              <div className="flex gap-3 text-xs font-medium">
                <button type="button" className="text-blue-700 hover:underline" onClick={() => setProgressFor(f.assignment_id)}>Progress</button>
                <button type="button" className="text-blue-700 hover:underline" onClick={() => setOpen(open === f.id ? null : f.id)}>
                  {open === f.id ? 'Hide evidence' : 'Evidence'}
                </button>
              </div>
            </div>
            {open === f.id && <div className="mt-2"><Evidence followUpId={f.id} /></div>}
          </li>
        ))}
      </ul>
      <AssignmentProgressDialog assignmentId={progressFor} open={!!progressFor} onClose={() => setProgressFor(null)} />
    </div>
  );
}

export default FollowUpList;
