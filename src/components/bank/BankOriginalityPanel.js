import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { REASON_TITLES, StatementNote } from '@/components/bank/Originality';
import { adminApi, bankAdminApi } from '@/services/api';
import { CorpusPanel } from '@/components/bank/CorpusPanel';
import { handleApiError, showSuccess } from '@/lib/handle-error';

/**
 * Platform-admin overview (QB-04): shared questions held in draft until their
 * originality is declared and their similarity results are settled, and
 * requests from schools to add their own questions to the shared bank.
 */

function Held() {
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);
  useEffect(() => {
    bankAdminApi.listQuestions({ scope_key: 'shared', status: 'draft', limit: 200 })
      .then((r) => setRows((r.data.questions || []).filter((q) => q.lifecycle?.publication_hold)))
      .catch((e) => { setRows([]); handleApiError(e, 'Held questions could not be loaded'); });
  }, []);
  if (rows === null) return <p className="text-sm text-gray-600">Loading…</p>;
  return (
    <div data-testid="held-questions">
      <h4 className="mb-1 font-semibold text-gray-900">Held for originality checks ({rows.length})</h4>
      <p className="mb-2 text-xs text-gray-600">
        These shared questions stay in draft, unseen by teachers and not open for expert review, until a named person records
        an originality declaration and any possible similarity match has a reviewer’s decision.
      </p>
      {rows.length === 0 ? <p className="text-sm text-gray-600">Nothing is held.</p> : (
        <ul className="divide-y divide-gray-100 text-sm">
          {rows.map((q) => {
            const codes = [...new Set((q.lifecycle.publication_hold.reasons || []).map((r) => r.code))];
            return (
              <li key={q.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5" data-testid={`held-${q.question_id}`}>
                <span>
                  <span className="font-medium">{q.question_id}</span> {q.head?.title}
                  <span className="ml-2 text-xs text-amber-800">{codes.map((c) => REASON_TITLES[c] || c).join(' · ')}</span>
                </span>
                <Button size="sm" variant="outline" onClick={() => navigate(`/admin/bank/originality/${q.head_version_id}`)}>Open</Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function PromotionRow({ p, onDone, canDecide }) {
  const [sharedId, setSharedId] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const decide = async (decision) => {
    setBusy(true);
    try {
      const res = await bankAdminApi.decidePromotion(p.promotion_id, { decision, notes: notes.trim(),
                                                                       shared_question_id: decision === 'accept' ? sharedId.trim() : null });
      if (decision === 'accept' && res.data?.accepted === false) {
        const errors = res.data.import_report?.items?.[0]?.errors || [];
        handleApiError({ message: errors.map((e) => e.message).join(' ') || 'The copy could not be imported.' }, 'Not accepted');
      } else {
        showSuccess(decision === 'accept' ? `Added to the shared bank as ${sharedId.trim()}, held until it is declared and checked.` : 'Request rejected.');
        onDone();
      }
    } catch (e) {
      handleApiError(e, 'The decision could not be recorded');
    } finally {
      setBusy(false);
    }
  };
  const req = p.request;
  return (
    <li className="py-2 text-sm" data-testid={`promotion-${p.promotion_id}`}>
      <div>
        <span className="font-medium">{req.question_id}</span> v{req.version_seq} from {req.requested_by?.name} ·{' '}
        <span className="text-gray-600">{p.state}</span>
        {p.decision?.shared_question_id ? ` as ${p.decision.shared_question_id}` : ''}
      </div>
      {req.notes && <p className="text-xs text-gray-600">{req.notes}</p>}
      {canDecide && p.state === 'pending' && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <input aria-label="Shared question id" value={sharedId} onChange={(e) => setSharedId(e.target.value)} placeholder="New shared id, e.g. PHY-0101"
                 className="rounded border border-gray-300 px-2 py-1 text-xs" />
          <input aria-label="Decision notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reason (required)"
                 className="min-w-[10rem] flex-1 rounded border border-gray-300 px-2 py-1 text-xs" />
          <Button size="sm" disabled={busy || !notes.trim() || !sharedId.trim()} onClick={() => decide('accept')}>Accept</Button>
          <Button size="sm" variant="outline" disabled={busy || !notes.trim()} onClick={() => decide('reject')}>Reject</Button>
        </div>
      )}
    </li>
  );
}

export function Promotions({ canDecide, schoolView = false }) {
  const [rows, setRows] = useState([]);
  const load = useCallback(() => {
    bankAdminApi.getPromotions().then((r) => setRows(r.data.promotions || [])).catch((e) => handleApiError(e, 'Promotions could not be loaded'));
  }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <div data-testid="promotions">
      <h4 className="mb-1 font-semibold text-gray-900">{schoolView ? 'Your requests to add questions to the shared bank' : 'Requests to add school questions'}</h4>
      <p className="mb-2 text-xs text-gray-600">
        {schoolView
          ? 'Offer a question your school wrote from its originality page. BlueAI decides; an accepted copy is declared, checked for similarity and reviewed before other schools see it. Licensed uploads can never be offered.'
          : 'Schools can offer questions they wrote. Accepting adds a copy to the shared bank, held until it is declared, checked for similarity and reviewed. Licensed school uploads can never be offered.'}
      </p>
      {rows.length === 0 ? <p className="text-sm text-gray-600">No requests.</p> : (
        <ul className="divide-y divide-gray-100">{rows.map((p) => <PromotionRow key={p.promotion_id} p={p} onDone={load} canDecide={canDecide} />)}</ul>
      )}
    </div>
  );
}

function SchoolCorpora() {
  const [orgs, setOrgs] = useState([]);
  const [orgId, setOrgId] = useState('');
  useEffect(() => {
    adminApi.getOrganisations().then((r) => setOrgs(r.data.organisations || [])).catch(() => setOrgs([]));
  }, []);
  return (
    <div data-testid="school-corpora">
      <h4 className="mb-1 font-semibold text-gray-900">Schools’ reference material</h4>
      <p className="mb-2 text-xs text-gray-600">
        Each school’s administrator approves the policy and supplies material for their own school. You can see the state,
        withdraw an approval and remove items, but not approve or add.
      </p>
      <select aria-label="School for reference material" value={orgId} onChange={(e) => setOrgId(e.target.value)}
              className="mb-3 rounded border px-2 py-1 text-sm">
        <option value="">Choose a school…</option>
        {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
      {orgId && <CorpusPanel key={orgId} organisationId={orgId} />}
    </div>
  );
}

export function BankOriginalityPanel({ canDecidePromotions = true }) {
  return (
    <div className="mt-6 space-y-6 rounded-lg bg-white p-6 shadow" data-testid="bank-originality-panel">
      <div>
        <h3 className="text-xl font-semibold text-gray-900">Originality and publication</h3>
        <StatementNote className="mt-1" />
      </div>
      <Held />
      <Promotions canDecide={canDecidePromotions} />
      <SchoolCorpora />
    </div>
  );
}

export default BankOriginalityPanel;
