import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { BankPageHeader } from '@/components/bank/BankPageHeader';
import { AboutThis } from '@/components/bank/AboutThis';
import { BankBackLink } from '@/components/bank/BankBackLink';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { GatesPanel, StateChip } from '@/components/bank/Trials';
import { adminApi, bankAdminApi } from '@/services/api';
import { handleApiError, showSuccess } from '@/lib/handle-error';

/**
 * Student trials and calibration (QB-11, design §12). Platform admins plan a trial over reviewed, checked,
 * assignable questions under a supervised pilot and record the permission it runs under. Approval, collection,
 * marking grants, closing and reports happen on the trial's own page.
 */

const SHARED = 'shared';
const BASES = [
  ['school_agreement', 'School agreement'],
  ['data_protection_assessment', 'Data protection assessment'],
  ['other', 'Other (say which in the reference)'],
];
const today = () => new Date().toISOString().slice(0, 10);
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

/** A head the server would accept: reviewed, checked, open workflow, not blocked. The server checks again. */
export function eligibleHead(q) {
  const lc = q.lifecycle || {};
  return Boolean(lc.flags?.reviewed && lc.flags?.checked && lc.workflow === 'open' && !lc.assignment_blocked);
}

function PlanForm({ orgs, onCreated }) {
  const [bank, setBank] = useState(SHARED);
  const [questions, setQuestions] = useState([]);
  const [pilots, setPilots] = useState([]);
  const [form, setForm] = useState({
    name: '', version_ids: [], organisation_ids: [], class_ids: '', pilot_id: '', starts_at: today(), ends_at: inDays(28),
    basis: 'school_agreement', reference: '', approver_name: '', approver_role: '', approver_org: '', approved_on: today(),
    protocol_ref: '', retention_days: 365, notes: '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const toggle = (k, id) => setForm((f) => ({ ...f, [k]: f[k].includes(id) ? f[k].filter((x) => x !== id) : [...f[k], id] }));
  const scopeKey = bank === SHARED ? SHARED : `org:${bank}`;

  useEffect(() => {
    bankAdminApi.listQuestions({ status: 'reviewed', scope_key: scopeKey, limit: 200 })
      .then((r) => setQuestions((r.data.questions || []).filter(eligibleHead)))
      .catch((e) => handleApiError(e, 'Questions could not be loaded'));
    bankAdminApi.getPilots().then((r) => setPilots((r.data.pilots || []).filter((p) => !p.ended && p.content_scope_key === scopeKey)))
      .catch(() => {});
    setForm((f) => ({ ...f, version_ids: [], pilot_id: '', organisation_ids: bank === SHARED ? f.organisation_ids : [bank] }));
  }, [bank, scopeKey]);

  const ready = form.name.trim() && form.version_ids.length && form.organisation_ids.length && form.pilot_id && form.reference.trim()
    && form.approver_name.trim() && form.approver_role.trim() && form.protocol_ref.trim() && form.ends_at > form.starts_at;

  const submit = async () => {
    setBusy(true);
    try {
      const res = await bankAdminApi.createTrial({
        name: form.name.trim(), content_scope: bank === SHARED ? 'shared' : 'school', organisation_id: bank === SHARED ? null : bank,
        version_ids: form.version_ids, organisation_ids: form.organisation_ids,
        class_ids: form.class_ids.split(',').map((s) => s.trim()).filter(Boolean),
        pilot_id: form.pilot_id, starts_at: form.starts_at, ends_at: form.ends_at,
        permission: { basis: form.basis, reference: form.reference.trim(), approved_on: form.approved_on,
                      approved_by: { name: form.approver_name.trim(), role: form.approver_role.trim(), organisation: form.approver_org.trim() || null } },
        protocol_ref: form.protocol_ref.trim(), retention_days: Number(form.retention_days) || null, notes: form.notes.trim() || null,
      });
      showSuccess('Trial planned. A platform admin approves it on the next page.');
      onCreated(res.data);
    } catch (e) {
      handleApiError(e, 'The trial could not be planned');
    } finally {
      setBusy(false);
    }
  };

  const input = 'rounded border border-gray-300 px-2 py-1 text-sm';
  return (
    <details className="rounded-lg bg-white p-5 shadow" data-testid="plan-trial">
      <summary className="cursor-pointer text-lg font-semibold text-gray-900">Plan a trial</summary>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <label className="block text-sm">Name
            <input className={`${input} mt-1 w-full`} value={form.name} onChange={(e) => set('name', e.target.value)} aria-label="Trial name" />
          </label>
          <label className="block text-sm">Bank{' '}
            <select className={input} value={bank} onChange={(e) => setBank(e.target.value)} aria-label="Trial bank">
              <option value={SHARED}>Shared BlueAI bank</option>
              {orgs.map((o) => <option key={o.id} value={o.id}>{o.name || o.id}</option>)}
            </select>
          </label>
          <fieldset>
            <legend className="text-sm font-medium text-gray-700">Questions (reviewed, checked and assignable only)</legend>
            {questions.length === 0 ? <p className="text-sm text-gray-600" data-testid="no-eligible">No question in this bank can be trialled yet.</p> : (
              <div className="max-h-48 overflow-y-auto rounded border border-gray-200 p-2">
                {questions.map((q) => (
                  <label key={q.head_version_id} className="flex items-center gap-2 py-0.5 text-sm">
                    <input type="checkbox" checked={form.version_ids.includes(q.head_version_id)} onChange={() => toggle('version_ids', q.head_version_id)}
                           data-testid={`pick-${q.question_id}`} />
                    {q.question_id} <span className="text-gray-500">v{q.head_version_seq} · {q.head?.title}</span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          <fieldset>
            <legend className="text-sm font-medium text-gray-700">Schools</legend>
            <div className="max-h-32 overflow-y-auto rounded border border-gray-200 p-2">
              {(bank === SHARED ? orgs : orgs.filter((o) => o.id === bank)).map((o) => (
                <label key={o.id} className="flex items-center gap-2 py-0.5 text-sm">
                  <input type="checkbox" checked={form.organisation_ids.includes(o.id)} disabled={bank !== SHARED}
                         onChange={() => toggle('organisation_ids', o.id)} data-testid={`school-${o.id}`} />
                  {o.name || o.id}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm">Classes (optional, comma-separated ids)
            <input className={`${input} mt-1 w-full`} value={form.class_ids} onChange={(e) => set('class_ids', e.target.value)} aria-label="Class ids" />
          </label>
          <label className="block text-sm">Pilot{' '}
            <select className={input} value={form.pilot_id} onChange={(e) => set('pilot_id', e.target.value)} aria-label="Pilot">
              <option value="">Choose the pilot this trial runs under</option>
              {pilots.map((p) => <option key={p.pilot_id} value={p.pilot_id}>{p.reason} (until {p.ends_at?.slice(0, 10)})</option>)}
            </select>
          </label>
          <div className="flex flex-wrap gap-3 text-sm">
            <label>Starts <input type="date" className={input} value={form.starts_at} onChange={(e) => set('starts_at', e.target.value)} aria-label="Starts" /></label>
            <label>Ends <input type="date" className={input} value={form.ends_at} onChange={(e) => set('ends_at', e.target.value)} aria-label="Ends" /></label>
          </div>
        </div>
        <div className="space-y-3">
          <fieldset className="space-y-2 rounded border border-gray-200 p-3">
            <legend className="px-1 text-sm font-medium text-gray-700">Permission</legend>
            <label className="block text-sm">Basis{' '}
              <select className={input} value={form.basis} onChange={(e) => set('basis', e.target.value)} aria-label="Permission basis">
                {BASES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <label className="block text-sm">Reference
              <input className={`${input} mt-1 w-full`} value={form.reference} onChange={(e) => set('reference', e.target.value)} aria-label="Permission reference" />
            </label>
            <div className="grid gap-2 sm:grid-cols-3">
              <input className={input} placeholder="Approved by (name)" value={form.approver_name} onChange={(e) => set('approver_name', e.target.value)} aria-label="Approver name" />
              <input className={input} placeholder="Their role" value={form.approver_role} onChange={(e) => set('approver_role', e.target.value)} aria-label="Approver role" />
              <input className={input} placeholder="Their organisation" value={form.approver_org} onChange={(e) => set('approver_org', e.target.value)} aria-label="Approver organisation" />
            </div>
            <label className="block text-sm">Approved on <input type="date" className={input} value={form.approved_on} max={today()}
                                                                  onChange={(e) => set('approved_on', e.target.value)} aria-label="Approved on" /></label>
          </fieldset>
          <label className="block text-sm">Protocol reference
            <input className={`${input} mt-1 w-full`} value={form.protocol_ref} onChange={(e) => set('protocol_ref', e.target.value)} aria-label="Protocol reference" />
          </label>
          <label className="block text-sm">Keep collected answers for{' '}
            <input type="number" min={30} max={3650} className={`${input} w-24`} value={form.retention_days}
                   onChange={(e) => set('retention_days', e.target.value)} aria-label="Retention days" /> days after the trial ends
          </label>
          <Textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Notes (optional)" aria-label="Trial notes" />
          <Button onClick={submit} disabled={busy || !ready} data-testid="create-trial">Plan the trial</Button>
          <p className="text-xs text-gray-500">
            Answers are de-identified and visible to platform admins only.
          </p>
        </div>
      </div>
    </details>
  );
}

export function BankTrialsPage({ user }) {
  const navigate = useNavigate();
  const [trials, setTrials] = useState(null);
  const [orgs, setOrgs] = useState([]);
  const load = useCallback(() => {
    bankAdminApi.getTrials().then((r) => setTrials(r.data.trials || []))
      .catch((e) => { setTrials([]); handleApiError(e, 'Trials could not be loaded'); });
  }, []);
  useEffect(() => {
    load();
    adminApi.getOrganisations().then((r) => setOrgs(r.data.organisations || [])).catch(() => {});
  }, [load]);
  const orgName = useMemo(() => Object.fromEntries(orgs.map((o) => [o.id, o.name || o.id])), [orgs]);

  return (
    <div className="min-h-screen bg-gray-50">
      <BankPageHeader user={user} />
      <div className="mx-auto max-w-7xl space-y-6 px-6 py-8">
        <BankBackLink fallback="/admin/dashboard?tab=bank" className="" />
        <div>
          <h2 className="mb-1 text-3xl font-bold text-gray-900">Trials and calibration</h2>
          <AboutThis>
            <p>
              A question is trialled when a closed trial collected enough answers, and calibrated when teachers marking blind agreed with
              BlueAI’s marks under the approved gates. Both are written by the trial, never typed in.
            </p>
          </AboutThis>
        </div>
        <GatesPanel />
        <PlanForm orgs={orgs} onCreated={(t) => navigate(`/admin/bank/trials/${t.trial_id}`)} />
        <section className="rounded-lg bg-white p-5 shadow">
          <h3 className="mb-3 text-lg font-semibold text-gray-900">Trials</h3>
          {trials === null ? <LoadingSpinner /> : trials.length === 0 ? (
            <p className="text-sm text-gray-600" data-testid="no-trials">No trials yet.</p>
          ) : (
            <table className="w-full text-left text-sm" data-testid="trial-list">
              <thead><tr className="text-gray-500"><th className="py-1">Trial</th><th>State</th><th>Dates</th><th>Questions</th><th>Schools</th></tr></thead>
              <tbody>
                {trials.map((t) => (
                  <tr key={t.trial_id} className="border-t border-gray-100">
                    <td className="py-1.5">
                      <button className="text-blue-700 hover:underline" onClick={() => navigate(`/admin/bank/trials/${t.trial_id}`)}
                              data-testid={`open-trial-${t.trial_id}`}>{t.name}</button>
                    </td>
                    <td><StateChip state={t.state} /></td>
                    <td>{t.starts_at?.slice(0, 10)} to {t.ends_at?.slice(0, 10)}</td>
                    <td>{(t.versions || []).map((v) => v.question_id).join(', ')}</td>
                    <td>{(t.organisation_ids || []).map((o) => orgName[o] || o).join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}

export default BankTrialsPage;
