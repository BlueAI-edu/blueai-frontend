import { Info } from 'lucide-react';

/**
 * Why the bank list is empty (QB-03 design §6). The server sends `explain`:
 * the reason, how many questions are hidden at each stage (counted only inside
 * the teacher's own school and the shared bank), and how a pilot is enabled.
 */
export function BankEmptyState({ explain }) {
  if (!explain) return null;
  const hidden = explain.hidden || {};
  const rows = [
    ['Expert reviewed, not yet trialled', hidden.reviewed],
    ['Checked only, waiting for expert review', hidden.checked_not_reviewed],
    ['Changes requested by a reviewer', hidden.needs_revision],
    ['Drafts', hidden.draft],
  ].filter(([, n]) => n);
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-5" data-testid="bank-empty-state" role="status">
      <div className="flex items-start gap-3">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
        <div className="space-y-2 text-sm text-blue-900">
          <p className="font-semibold">
            {explain.reason === 'pilot_has_no_reviewed_questions'
              ? 'Your pilot has no expert-reviewed questions yet.'
              : 'No questions are BlueAI verified yet.'}
          </p>
          <p>
            By default the bank shows only verified questions: expert reviewed, trialled with students and
            calibrated, all for the same version.
          </p>
          {rows.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5" data-testid="bank-empty-hidden">
              {rows.map(([label, n]) => (
                <li key={label}>
                  {label}: <span className="font-semibold">{n}</span>
                </li>
              ))}
            </ul>
          )}
          {explain.pilot?.how_to_enable && <p data-testid="bank-empty-how">{explain.pilot.how_to_enable}</p>}
        </div>
      </div>
    </div>
  );
}

export default BankEmptyState;
