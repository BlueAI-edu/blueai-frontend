import { useEffect, useState } from 'react';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { BankBadges } from '@/components/bank/BankBadges';
import { bankApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';

const ORIGINS = {
  bank_original: 'Written for the BlueAI bank',
  school_original: 'Written by your school',
  licensed_upload: 'Licensed material',
};

/**
 * "Why this question" (QB-08): what it covers, where it came from, how far it
 * has been checked and anything to know before setting it. All from the server.
 */
export function WhyThisQuestion({ versionId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let current = true;
    bankApi.getWhy(versionId)
      .then((res) => current && setData(res.data))
      .catch((e) => current && setError(getApiErrorMessage(e, 'These details could not be loaded')));
    return () => { current = false; };
  }, [versionId]);

  if (error) return <p role="alert" className="text-sm text-red-700">{error}</p>;
  if (!data) return <div className="py-3 text-center"><LoadingSpinner size={18} /></div>;

  const ao = Object.entries(data.marks_by_ao || {}).map(([k, v]) => `${k}: ${v}`).join(', ');
  return (
    <div className="space-y-3 text-sm text-gray-800" data-testid="why-this-question">
      <BankBadges badges={data.badges} pilotLabel={data.pilot_label} />
      <p>
        {data.total_marks} marks{data.expected_time_min ? `, about ${data.expected_time_min} minutes` : ''}.
        {ao ? ` Marks by assessment objective: ${ao}.` : ''}
      </p>
      {data.spec_points?.length > 0 && (
        <div>
          <p className="font-medium">Specification</p>
          <ul className="list-disc pl-5">
            {data.spec_points.map((s) => <li key={s.ref}>{s.framework} {s.ref}{s.summary ? `: ${s.summary}` : ''}</li>)}
          </ul>
        </div>
      )}
      {data.knowledge?.length > 0 && (
        <div>
          <p className="font-medium">What students need to know</p>
          <ul className="list-disc pl-5">{data.knowledge.map((k) => <li key={k.id}>{k.statement || k.id}</li>)}</ul>
        </div>
      )}
      <p>
        <span className="font-medium">Source: </span>
        {data.source?.bank === 'school' ? "your school's bank" : 'the shared BlueAI bank'}
        {ORIGINS[data.source?.origin] ? `. ${ORIGINS[data.source.origin]}` : ''}
        {data.source?.variant_of ? `. A variant of ${data.source.variant_of}` : ''}.
      </p>
      {data.blocked?.length > 0 && (
        <div className="rounded border border-amber-300 bg-amber-50 p-2 text-amber-900">
          <p className="font-medium">Parts BlueAI cannot mark yet</p>
          <ul className="list-disc pl-5">{data.blocked.map((b) => <li key={`${b.part}-${b.field}`}>Part ({b.part}): {b.reason}</li>)}</ul>
        </div>
      )}
      {data.warnings?.length > 0 && (
        <details className="text-amber-800">
          <summary>{data.warnings.length} checker warning{data.warnings.length === 1 ? '' : 's'}</summary>
          <ul className="list-disc pl-5">{data.warnings.map((w, i) => <li key={i}>{w.message}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

export default WhyThisQuestion;
