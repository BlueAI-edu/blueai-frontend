import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Lock, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BankBadges } from '@/components/bank/BankBadges';
import { BankStudentPreview } from '@/components/bank/BankStudentPreview';
import { bankApi } from '@/services/api';

/**
 * A bank question inside the assessment builder (QB-08): locked, so it can only
 * be moved or removed. The preview shows the stored copy, which is what students
 * get even if the bank question has since been replaced or withdrawn.
 */
export function BankQuestionCard({ question, index, count, onMove, onRemove }) {
  const ref = question.bankRef || {};
  const [details, setDetails] = useState(null);
  const [gone, setGone] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let current = true;
    bankApi.getWhy(ref.versionId)
      .then((res) => current && setDetails(res.data))
      .catch((e) => current && e?.response?.status === 404 && setGone(true));
    return () => { current = false; };
  }, [ref.versionId]);

  const storedCopy = useCallback(() => Promise.resolve({ data: { question, notes: {} } }), [question]);
  const title = details?.title || (question.questionBody || '').slice(0, 80);

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4 shadow" data-testid={`bank-card-${ref.questionId}`}
             aria-label={`Question ${index + 1}, from the BlueAI bank`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-gray-500">
            <Lock className="h-3 w-3" aria-hidden="true" /> Question {index + 1} · BlueAI bank
          </p>
          <p className="mt-1 font-semibold text-gray-900">{title}</p>
          <p className="text-xs text-gray-500">{ref.questionId} · version {ref.versionSeq} · {question.maxMarks} marks</p>
          {details && <BankBadges badges={details.badges} pilotLabel={details.pilot_label} className="mt-1" />}
          {gone && (
            <p className="mt-1 text-xs text-amber-800" data-testid="bank-card-gone">
              This question has since been replaced or withdrawn from the bank. This copy still works.
            </p>
          )}
        </div>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" disabled={index === 0} onClick={() => onMove(index, -1)} aria-label={`Move question ${index + 1} up`}>
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button size="sm" variant="outline" disabled={index === count - 1} onClick={() => onMove(index, 1)} aria-label={`Move question ${index + 1} down`}>
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button size="sm" variant="outline" onClick={() => onRemove(index)} aria-label={`Remove question ${index + 1}`}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="mt-2 text-sm text-blue-700 hover:underline">
        {open ? 'Hide preview' : 'Preview as students see it'}
      </button>
      {open && (
        <div className="mt-3 border-t border-gray-200 pt-3">
          <BankStudentPreview versionId={ref.versionId} getStudentView={storedCopy} />
        </div>
      )}
    </section>
  );
}

export default BankQuestionCard;
