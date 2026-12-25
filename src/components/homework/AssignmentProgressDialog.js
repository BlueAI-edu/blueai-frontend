import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { teacherApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';
import { KIND_LABELS, OUTCOME_LABELS, STATUS_LABELS, formatDue } from '@/components/homework/labels';

const partName = (p) => (p.part_label ? `Q${p.question_number}(${p.part_label})` : `Q${p.question_number}`);

function Cell({ out }) {
  if (!out) return <td className="px-2 py-1 text-center text-gray-300">–</td>;
  if (out.outcome === 'marked') {
    return <td className="px-2 py-1 text-center text-gray-900">{out.marks}/{out.max_marks}</td>;
  }
  const style = out.outcome === 'blank' ? 'text-gray-500' : 'text-amber-700';
  return <td className={`px-2 py-1 text-center text-xs ${style}`}>{OUTCOME_LABELS[out.outcome] || out.outcome}</td>;
}

/**
 * QB-09 §7: who has started and finished, and per part: marks, blank, not marked yet or needs your marking.
 * Blank, not marked and needs-your-marking are counted apart and never as zero; each average says how many
 * answers it is over.
 */
export function AssignmentProgressDialog({ assignmentId, open, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !assignmentId) return undefined;
    let current = true;
    setData(null);
    setError('');
    teacherApi.getAssignmentProgress(assignmentId)
      .then((res) => current && setData(res.data))
      .catch((e) => current && setError(getApiErrorMessage(e, 'Could not load progress')));
    return () => { current = false; };
  }, [open, assignmentId]);

  const a = data?.assignment || {};
  const summary = data?.summary || {};
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto" data-testid="assignment-progress">
        <DialogHeader>
          <DialogTitle>Progress{data?.title ? `: ${data.title}` : ''}</DialogTitle>
          <DialogDescription>
            {KIND_LABELS[a.kind] || 'Assessment'}
            {a.due_at ? ` · due ${formatDue(a.due_at)}` : ''}
            {a.student_ids ? ` · set for ${a.student_ids.length} chosen students` : ' · whole class'}
          </DialogDescription>
        </DialogHeader>
        {error && <p className="text-sm text-red-700">{error}</p>}
        {!data && !error && <p className="text-sm text-gray-500">Loading…</p>}
        {data && (
          <>
            <div className="flex flex-wrap gap-2 text-xs" data-testid="progress-summary">
              <span className="rounded bg-gray-100 px-2 py-1">{summary.expected} expected</span>
              {Object.entries(STATUS_LABELS).map(([k, label]) => (summary[k] ? (
                <span key={k} className="rounded bg-gray-100 px-2 py-1">{summary[k]} {label.toLowerCase()}</span>
              ) : null))}
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-gray-500">
                    <th className="px-2 py-1">Student</th>
                    <th className="px-2 py-1">Status</th>
                    {data.parts.map((p) => (
                      <th key={p.key} className="px-2 py-1 text-center">
                        {partName(p)}
                        {data.totals[p.key]?.role === 'retrieval' && <span className="block normal-case text-indigo-600">retrieval</span>}
                        {data.totals[p.key]?.role === 'follow_up' && <span className="block normal-case text-purple-700">follow-up</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.students.map((row) => (
                    <tr key={row.student_id || row.attempt_id} className="border-b">
                      <td className="px-2 py-1">
                        {row.name}
                        {!row.expected && <span className="ml-1 text-xs text-amber-700">(not on the list)</span>}
                        {row.answered_earlier_version && <span className="ml-1 text-xs text-gray-500">(earlier version)</span>}
                      </td>
                      <td className="px-2 py-1 text-xs text-gray-700">{STATUS_LABELS[row.status] || row.status}</td>
                      {data.parts.map((p) => <Cell key={p.key} out={row.parts[p.key]} />)}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="text-xs text-gray-600">
                    <td className="px-2 py-2 font-medium" colSpan={2}>Average (marked answers only)</td>
                    {data.parts.map((p) => {
                      const t = data.totals[p.key];
                      return (
                        <td key={p.key} className="px-2 py-2 text-center" data-testid={`total-${p.key}`}>
                          {t.mean_marks === null ? '–' : `${t.mean_marks}/${t.max_marks}`}
                          {t.denominator > 0 && <span className="block text-gray-400">over {t.denominator}</span>}
                          {(t.blank || t.pending || t.needs_teacher) ? (
                            <span className="block text-gray-400">
                              {[t.blank && `${t.blank} blank`, t.pending && `${t.pending} not marked`,
                                t.needs_teacher && `${t.needs_teacher} yours to mark`].filter(Boolean).join(', ')}
                            </span>
                          ) : null}
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
        <div className="flex justify-end"><Button variant="outline" onClick={onClose}>Close</Button></div>
      </DialogContent>
    </Dialog>
  );
}

export default AssignmentProgressDialog;
