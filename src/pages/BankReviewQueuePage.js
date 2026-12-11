import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, MessageSquareWarning } from 'lucide-react';
import { BankPageHeader } from '@/components/bank/BankPageHeader';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { BankBadges } from '@/components/bank/BankBadges';
import { bankReviewApi } from '@/services/api';
import { handleApiError } from '@/lib/handle-error';

/**
 * Expert review queue (QB-03). Lists the current version of every question in
 * the banks the user reviews (granted per bank: shared BlueAI bank, or one
 * school). The server decides access; without a grant the list is empty.
 */

export const QUEUE_STATES = [
  { id: 'awaiting_review', label: 'Awaiting review' },
  { id: 'needs_revision', label: 'Needs revision' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'reviewed', label: 'Reviewed' },
  { id: 'draft', label: 'Draft' },
  { id: 'archived', label: 'Archived' },
  { id: 'all', label: 'All' },
];

export const bankLabel = (scopeKey) => (scopeKey === 'shared' ? 'Shared BlueAI bank' : 'School bank');

export function BankReviewQueuePage({ user }) {
  const navigate = useNavigate();
  const [me, setMe] = useState(null);
  const [state, setState] = useState('awaiting_review');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (s) => {
    setLoading(true);
    try {
      const [meRes, queueRes] = await Promise.all([bankReviewApi.getMe(), bankReviewApi.getQueue({ state: s })]);
      setMe(meRes.data);
      setItems(queueRes.data.items || []);
    } catch (error) {
      handleApiError(error, 'The review queue could not be loaded');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(state); }, [load, state]);

  const notReviewer = me && (me.scopes || []).length === 0;

  return (
    <div className="min-h-screen bg-gray-50">
      <BankPageHeader user={user} />
      <div className="mx-auto max-w-7xl px-6 py-8">
        <h2 className="mb-1 text-3xl font-bold text-gray-900">Question review</h2>
        <p className="mb-6 text-sm text-gray-600">
          Check each question as students will see it, its mark scheme and the automatic check's findings, then approve,
          request changes or reject. Every decision is recorded under your name.
        </p>

        {notReviewer ? (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-gray-700" data-testid="not-a-reviewer">
            You are not a question bank reviewer. A BlueAI administrator grants reviewers for the shared bank, and your
            school administrator for your school's own questions.
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap gap-1 border-b border-gray-200" role="tablist">
              {QUEUE_STATES.map((s) => (
                <button key={s.id} role="tab" aria-selected={state === s.id} onClick={() => setState(s.id)}
                        className={`rounded-t-lg border-b-2 px-3 py-2 text-sm font-medium ${state === s.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                  {s.label}
                </button>
              ))}
            </div>
            {loading ? (
              <div className="py-10 text-center"><LoadingSpinner /></div>
            ) : items.length === 0 ? (
              <p className="py-10 text-center text-gray-600" data-testid="queue-empty">Nothing here.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg bg-white shadow">
                <table className="w-full text-left text-sm" data-testid="review-queue">
                  <thead className="border-b text-gray-600">
                    <tr>
                      <th className="px-4 py-3">Question</th>
                      <th className="px-4 py-3">Bank</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Checker</th>
                      <th className="px-4 py-3">Needs attention</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.version_id} className="cursor-pointer border-b align-top hover:bg-gray-50"
                          onClick={() => navigate(`/bank/review/${i.version_id}`)} data-testid={`queue-row-${i.question_id}`}>
                        <td className="px-4 py-3">
                          <div className="font-mono font-medium text-gray-900">{i.question_id} <span className="text-gray-500">v{i.version_seq}</span></div>
                          <div className="text-gray-600">{i.title}</div>
                          {i.change_from_previous && (
                            <div className="text-xs text-gray-500">
                              {i.change_from_previous === 'C' ? 'Content changed since the last version' : 'Metadata-only change since the last version'}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-600">{bankLabel(i.scope_key)}</td>
                        <td className="px-4 py-3"><BankBadges badges={i.badges} workflow={i.workflow} /></td>
                        <td className="px-4 py-3 text-gray-600">
                          {(i.findings?.error || 0)} errors · {(i.findings?.warning || 0)} warnings
                          {i.unacknowledged_warnings > 0 && (
                            <div className="text-amber-700">{i.unacknowledged_warnings} not yet acknowledged</div>
                          )}
                        </td>
                        <td className="space-y-1 px-4 py-3">
                          {i.open_reports > 0 && (
                            <div className="flex items-center gap-1 text-red-700">
                              <MessageSquareWarning className="h-4 w-4" aria-hidden="true" /> {i.open_reports} teacher report{i.open_reports === 1 ? '' : 's'}
                            </div>
                          )}
                          {i.review_notes > 0 && <div className="text-gray-700">{i.review_notes} note{i.review_notes === 1 ? '' : 's'} for review</div>}
                          {i.attention && !i.open_reports && (
                            <div className="flex items-center gap-1 text-amber-700">
                              <AlertTriangle className="h-4 w-4" aria-hidden="true" /> Reviewed, but checker warnings are open
                            </div>
                          )}
                          {i.source_claim_note && <div className="text-xs text-gray-500">{i.source_claim_note}</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default BankReviewQueuePage;
