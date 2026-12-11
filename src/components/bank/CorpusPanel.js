import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { bankAdminApi } from '@/services/api';
import { handleApiError, showSuccess } from '@/lib/handle-error';

/**
 * Similarity-reference material for one school (QB-04 §7, decision 2026-11-23).
 *
 * The school's administrator approves the policy text for their own school,
 * then supplies reference items. The server keeps fingerprints and a citation
 * only: the text is read once and discarded, and nothing here can show it
 * again. Nothing is stored until the policy is approved; withdrawing it stops
 * new material at once. Platform admins (organisationId set) can view the
 * state, withdraw the policy and remove items, never approve or add.
 */

const KIND_LABELS = {
  past_paper: 'Past papers', mark_scheme: 'Mark schemes', examiners_report: 'Examiners’ reports',
  licensed_material: 'Other licensed material', other: 'Other material',
};
const day = (s) => (s || '').slice(0, 10);
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const field = 'rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900';

function PolicyText({ text }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded border border-gray-200" data-testid="corpus-policy-text">
      <button type="button" className="w-full px-3 py-2 text-left text-sm font-medium text-blue-700 hover:underline"
              onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {open ? 'Hide the policy' : 'Read the policy you are approving'}
      </button>
      {open && <div className="whitespace-pre-wrap border-t border-gray-200 px-3 py-2 text-sm text-gray-800">{text.replace(/\*\*/g, '')}</div>}
    </div>
  );
}

function ApprovalForm({ user, state, onDone }) {
  const [name, setName] = useState(user?.name || '');
  const [role, setRole] = useState('');
  const [retention, setRetention] = useState(String(state.default_retention_days || 30));
  const [kinds, setKinds] = useState([]);
  const [reviewBy, setReviewBy] = useState(inDays(365));
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const days = Number(retention);
  const ok = name.trim() && role.trim() && kinds.length && agreed && Number.isInteger(days) && days >= 1 && days <= 3650 && reviewBy > inDays(0);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await bankAdminApi.approveCorpus({ approver_name: name.trim(), approver_role: role.trim(), retention_days: days,
                                         permitted_source_kinds: kinds, review_by: reviewBy, confirmation: state.confirmation });
      showSuccess('Policy approved for your school. You can now add reference material.');
      onDone();
    } catch (err) {
      handleApiError(err, 'The approval could not be recorded');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3" data-testid="corpus-approval-form">
      <div className="flex flex-wrap gap-2">
        <input aria-label="Approver name" className={`${field} min-w-[12rem] flex-1`} value={name} onChange={(e) => setName(e.target.value)}
               placeholder="Your name" />
        <input aria-label="Approver role" className={`${field} min-w-[12rem] flex-1`} value={role} onChange={(e) => setRole(e.target.value)}
               placeholder="Your role, e.g. Headteacher or Data protection lead" />
      </div>
      <fieldset>
        <legend className="text-sm text-gray-700">Material the school may supply</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {(state.source_kinds || []).map((k) => (
            <label key={k} className="flex items-center gap-1 text-sm">
              <input type="checkbox" checked={kinds.includes(k)}
                     onChange={(e) => setKinds(e.target.checked ? [...kinds, k] : kinds.filter((x) => x !== k))} />
              {KIND_LABELS[k] || k}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label>Keep each item for
          <input aria-label="Retention days" type="number" min={1} max={3650} value={retention} onChange={(e) => setRetention(e.target.value)}
                 className={`${field} mx-1 w-20`} />days, then delete it</label>
        <label>Review this approval by
          <input aria-label="Review by" type="date" min={inDays(1)} value={reviewBy} onChange={(e) => setReviewBy(e.target.value)}
                 className={`${field} ml-1`} /></label>
      </div>
      <label className="flex items-start gap-2 text-sm text-gray-800">
        <input type="checkbox" className="mt-1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} data-testid="corpus-confirm" />
        {state.confirmation}
      </label>
      <Button type="submit" disabled={!ok || busy} data-testid="corpus-approve">Approve the policy</Button>
    </form>
  );
}

function AddItem({ kinds, onDone }) {
  const blank = { source_kind: kinds[0] || '', board: '', series: '', paper: '', question: '', supplier: '', basis: '', text: '' };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const hasCitation = [f.board, f.series, f.paper, f.question].some((v) => v.trim());
  const ok = f.source_kind && hasCitation && f.supplier.trim() && f.basis.trim() && f.text.trim();
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const citation = Object.fromEntries(['board', 'series', 'paper', 'question'].filter((k) => f[k].trim()).map((k) => [k, f[k].trim()]));
      const res = await bankAdminApi.ingestCorpus([{ source_kind: f.source_kind, citation, supplier: { name: f.supplier.trim() },
                                                     basis: f.basis.trim(), text: f.text }]);
      showSuccess(`Fingerprinted and stored until ${day(res.data.expires_at)}. The text itself was not kept.`);
      setF(blank);
      onDone();
    } catch (err) {
      handleApiError(err, 'The item could not be added');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-2" data-testid="corpus-add-form">
      <p className="rounded bg-amber-50 p-2 text-xs text-amber-900">
        Add only material your school is permitted to hold for this purpose. Never download, scrape or collect material for it.
        BlueAI keeps fingerprints and the citation, not the text, and never uses it to train or prompt AI or shows it to anyone.
      </p>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Kind of material" className={field} value={f.source_kind} onChange={set('source_kind')}>
          {kinds.map((k) => <option key={k} value={k}>{KIND_LABELS[k] || k}</option>)}
        </select>
        <input aria-label="Board" className={`${field} w-32`} value={f.board} onChange={set('board')} placeholder="Board" />
        <input aria-label="Series" className={`${field} w-32`} value={f.series} onChange={set('series')} placeholder="Series, e.g. June 2024" />
        <input aria-label="Paper" className={`${field} w-24`} value={f.paper} onChange={set('paper')} placeholder="Paper" />
        <input aria-label="Question" className={`${field} w-24`} value={f.question} onChange={set('question')} placeholder="Question" />
      </div>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Supplied by" className={`${field} min-w-[12rem] flex-1`} value={f.supplier} onChange={set('supplier')}
               placeholder="Supplied by (name)" />
        <input aria-label="Basis of permission" className={`${field} min-w-[16rem] flex-[2]`} value={f.basis} onChange={set('basis')}
               placeholder="Why the school may hold it, e.g. centre licence for exam materials" />
      </div>
      <Textarea rows={5} aria-label="Reference text" value={f.text} onChange={set('text')}
                placeholder="Paste the question text. It is used once to compute fingerprints and is not stored." />
      <Button type="submit" size="sm" disabled={!ok || busy} data-testid="corpus-add">Fingerprint and add</Button>
    </form>
  );
}

function Items({ items, params, canRemove, onDone }) {
  const [picked, setPicked] = useState([]);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    try {
      const res = await bankAdminApi.removeCorpusItems(picked, notes.trim(), params);
      showSuccess(`${res.data.removed} item(s) removed.`);
      setPicked([]);
      setNotes('');
      onDone();
    } catch (err) {
      handleApiError(err, 'The items could not be removed');
    } finally {
      setBusy(false);
    }
  };
  if (!items.length) return <p className="text-sm text-gray-600">No reference material is held.</p>;
  return (
    <div data-testid="corpus-items">
      <ul className="divide-y divide-gray-100 text-sm">
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-2 py-1">
            {canRemove && <input type="checkbox" aria-label={`Select ${i.citation_text}`} checked={picked.includes(i.id)}
                                 onChange={(e) => setPicked(e.target.checked ? [...picked, i.id] : picked.filter((x) => x !== i.id))} />}
            <span className="font-medium">{i.citation_text}</span>
            <span className="text-xs text-gray-600">{KIND_LABELS[i.source_kind] || i.source_kind} · from {i.supplier?.name} · added {day(i.ingested_at)} · deleted after {day(i.expires_at)}</span>
          </li>
        ))}
      </ul>
      {canRemove && picked.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          <input aria-label="Reason for removal" className={`${field} flex-1`} value={notes} onChange={(e) => setNotes(e.target.value)}
                 placeholder="Reason (kept in the audit with the citation only)" />
          <Button size="sm" variant="outline" disabled={busy || !notes.trim()} onClick={remove}>Remove {picked.length}</Button>
        </div>
      )}
    </div>
  );
}

export function CorpusPanel({ user, organisationId = null }) {
  const [state, setState] = useState(null);
  const [withdrawNotes, setWithdrawNotes] = useState('');
  const params = organisationId ? { organisation_id: organisationId } : undefined;
  const load = useCallback(() => {
    bankAdminApi.getCorpus(organisationId ? { organisation_id: organisationId } : undefined)
      .then((r) => setState(r.data)).catch((e) => handleApiError(e, 'Reference material could not be loaded'));
  }, [organisationId]);
  useEffect(() => { load(); }, [load]);
  if (!state) return null;
  const p = state.policy;
  const withdraw = async () => {
    try {
      await bankAdminApi.withdrawCorpus(withdrawNotes.trim(), params);
      showSuccess('Policy withdrawn. No new material can be added.');
      setWithdrawNotes('');
      load();
    } catch (err) {
      handleApiError(err, 'The policy could not be withdrawn');
    }
  };
  const changed = p?.status === 'approved' && !state.active;
  return (
    <div className="space-y-4" data-testid="corpus-panel">
      <div>
        <h4 className="font-semibold text-gray-900">Reference material for the similarity check</h4>
        <p className="mt-1 text-sm text-gray-600">
          Lets the similarity check compare new questions with material your school already holds, such as past papers it is
          licensed to use. It only catches close copies, not paraphrase, translation or copied images.
        </p>
      </div>
      <div className={`rounded border p-3 text-sm ${state.active ? 'border-green-300 bg-green-50 text-green-900' : 'border-gray-200 bg-gray-50 text-gray-800'}`}
           data-testid="corpus-state">
        {state.active ? (
          <>Approved by {p.approver?.name} ({p.approver?.role}) on {day(p.approved_at)}. Items are deleted after {p.retention_days} days.
            Review by {p.review_by}. Allowed: {(p.permitted_source_kinds || []).map((k) => KIND_LABELS[k] || k).join(', ')}.</>
        ) : p?.status === 'withdrawn' ? 'The policy was withdrawn. Nothing new can be added until it is approved again.'
          : changed ? 'The approval no longer counts (the policy text changed or the review date passed). Approve it again to add material.'
            : 'Not approved. Nothing can be stored until your school approves the policy.'}
      </div>
      <PolicyText text={state.policy_text || ''} />
      {state.can_approve && !state.active && <ApprovalForm user={user} state={state} onDone={load} />}
      {state.active && (
        <div className="flex flex-wrap gap-2" data-testid="corpus-withdraw">
          <input aria-label="Reason for withdrawing" className={`${field} flex-1`} value={withdrawNotes}
                 onChange={(e) => setWithdrawNotes(e.target.value)} placeholder="Reason for withdrawing the approval" />
          <Button size="sm" variant="outline" disabled={!withdrawNotes.trim()} onClick={withdraw}>Withdraw approval</Button>
        </div>
      )}
      <Items items={state.items || []} params={params} canRemove onDone={load} />
      {state.can_approve && state.active && <AddItem kinds={p.permitted_source_kinds || []} onDone={load} />}
    </div>
  );
}

export default CorpusPanel;
