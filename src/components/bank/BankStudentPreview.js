import { useCallback, useEffect, useState } from 'react';
import LaTeXRenderer from '@/components/LaTeXRenderer';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { BankFigure } from '@/components/bank/attempt/BankFigure';
import { BankPartResponses } from '@/components/bank/attempt/BankPartResponses';
import { bankApi } from '@/services/api';
import { handleApiError } from '@/lib/handle-error';

/**
 * "As students see it" (QB-05 design §3): the adapter output the student attempt page receives,
 * rendered with the same figure and answer components, so a teacher can try every input. Answers
 * typed here are kept in this page only and never saved. Blocked fields are listed with reasons.
 */
export function BankStudentPreview({ versionId, getStudentView = bankApi.getStudentView, getAsset = bankApi.getAsset }) {
  const [data, setData] = useState(null);
  const [answers, setAnswers] = useState({});

  useEffect(() => {
    let cancelled = false;
    getStudentView(versionId)
      .then((res) => !cancelled && setData(res.data))
      .catch((error) => handleApiError(error, 'The student view could not be loaded'));
    return () => { cancelled = true; };
  }, [versionId, getStudentView]);

  const loadFigure = useCallback((figureId) => getAsset(versionId, figureId), [versionId, getAsset]);

  if (!data) return <div className="py-10 text-center"><LoadingSpinner /></div>;
  const q = data.question;
  const figures = Object.fromEntries((q.figures || []).map((f) => [f.id, f]));
  const stemIds = q.stemFigureIds || [];
  const notes = data.notes || {};

  return (
    <div className="space-y-4" data-testid="bank-student-preview">
      {(notes.blocked_responses?.length > 0 || notes.figures_without_renderer?.length > 0) && (
        <div role="note" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">Before you set this question</p>
          <ul className="mt-1 list-disc pl-5">
            {(notes.blocked_responses || []).map((b) => (
              <li key={`${b.part}-${b.field}`}>Part ({b.part}), {b.marks} marks: {b.reason}</li>
            ))}
            {(notes.figures_without_renderer || []).map((id) => (
              <li key={id}>Figure {id} can't be drawn yet; students see its text description.</li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-gray-600">Answers you type here are not saved.</p>
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-bold text-gray-900">Question</h3>
        <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-800">{q.maxMarks} marks</span>
      </div>
      <div className="prose max-w-none"><LaTeXRenderer text={q.questionBody || ''} /></div>
      {stemIds.map((id) => <BankFigure key={id} figureId={id} figure={figures[id]} loadFigure={loadFigure} sourceKey={versionId} />)}
      <div className="space-y-6">
        {(q.parts || []).map((part) => {
          const key = `preview-${part.partLabel}`;
          return (
            <section key={part.partLabel} className="border-l-4 border-blue-500 py-2 pl-4" aria-labelledby={`h-${key}`}>
              <div className="mb-2 flex items-center gap-2">
                <h4 id={`h-${key}`} className="font-bold text-blue-700">({part.partLabel})</h4>
                <span className="rounded bg-blue-100 px-2 py-1 text-xs font-medium text-blue-800">
                  {part.maxMarks} {part.maxMarks === 1 ? 'mark' : 'marks'}
                </span>
              </div>
              <div className="prose max-w-none"><LaTeXRenderer text={part.partPrompt || ''} /></div>
              {(part.figureIds || []).filter((id) => !stemIds.includes(id)).map((id) => (
                <BankFigure key={id} figureId={id} figure={figures[id]} loadFigure={loadFigure} sourceKey={versionId} />
              ))}
              <div className="mt-3">
                <BankPartResponses part={part} fieldIdPrefix="preview" value={answers[key]}
                                   onChange={(v) => setAnswers((a) => ({ ...a, [key]: v }))} />
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default BankStudentPreview;
