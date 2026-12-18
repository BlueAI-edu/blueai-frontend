import { useEffect, useState } from 'react';
import { teacherApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';

const ConfirmedMisconceptionsPanel = ({ assessmentId, classId, refreshKey }) => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const call = classId
      ? teacherApi.getClassDiagnosisSummary(classId)
      : teacherApi.getAssessmentDiagnosisSummary(assessmentId);
    call
      .then((res) => { if (alive) { setData(res.data); setError(''); } })
      .catch((err) => { if (alive) setError(getApiErrorMessage(err, 'Unable to load confirmed misconceptions.')); });
    return () => { alive = false; };
  }, [assessmentId, classId, refreshKey]);

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!data) return null;
  const rows = data.rows || [];

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3" data-testid="confirmed-misconceptions">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-gray-900">Confirmed misconceptions</h3>
        <div className="flex gap-2">
          <span className="text-xs font-medium bg-green-100 text-green-800 rounded-full px-2.5 py-1">
            {data.confirmed_total} confirmed
          </span>
          <span className="text-xs font-medium bg-amber-100 text-amber-800 rounded-full px-2.5 py-1">
            {data.awaiting_review_total} awaiting review (not counted)
          </span>
        </div>
      </div>
      <p className="text-xs text-gray-500">
        Only findings you have confirmed are counted. Rejected, out-of-date and earlier-tool results are left out.
      </p>
      {data.unmatched_scripts > 0 && (
        <p className="text-xs text-amber-700">
          {data.unmatched_scripts} confirmed finding{data.unmatched_scripts === 1 ? '' : 's'} on paper scripts not
          matched to a student: counted in the totals, but not in any student's list.
        </p>
      )}
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500">Nothing confirmed yet. Confirm findings below to see them here.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {rows.map((r) => (
            <li key={`${r.assessment_id}:${r.question_key}:${r.association_id}`} className="py-3">
              <p className="text-sm font-medium text-gray-900">{r.description}</p>
              <p className="text-xs text-gray-500 mt-1">
                {classId && r.assessment_title ? `${r.assessment_title} · ` : ''}Question {r.question_key} ·{' '}
                {r.confirmed_count} confirmed · {r.affected_student_count} student{r.affected_student_count === 1 ? '' : 's'}
                {r.from_paper > 0 && ` · ${r.from_paper} from paper scripts`}
                {r.awaiting_review > 0 && ` · ${r.awaiting_review} awaiting review`}
              </p>
              {r.affected_students.length > 0 && (
                <p className="text-xs text-gray-400 mt-0.5">{r.affected_students.join(', ')}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ConfirmedMisconceptionsPanel;