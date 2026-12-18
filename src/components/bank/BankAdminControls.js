import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { adminApi, bankAdminApi } from '@/services/api';
import { handleApiError, showSuccess } from '@/lib/handle-error';

/**
 * Platform-admin controls for the review lifecycle (QB-03): who may review the
 * shared bank (or a school's), and supervised pilots. Every change is recorded
 * by the server as a new, audited record; nothing here edits a question's
 * status. A pilot exposes expert-reviewed questions only (decision D-4).
 */

const today = () => new Date().toISOString().slice(0, 10);
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

function Reviewers({ users, orgs }) {
  const [rows, setRows] = useState([]);
  const [userId, setUserId] = useState('');
  const [scope, setScope] = useState('shared');
  const [orgId, setOrgId] = useState('');

  const load = useCallback(() => {
    bankAdminApi.getReviewers().then((r) => setRows(r.data.reviewers || [])).catch((e) => handleApiError(e, 'Reviewers could not be loaded'));
  }, []);
  useEffect(() => { load(); }, [load]);

  const grant = async () => {
    try {
      await bankAdminApi.grantReviewer({ user_id: userId, scope, organisation_id: scope === 'school' ? orgId : null });
      showSuccess('Reviewer added.');
      setUserId('');
      load();
    } catch (e) {
      handleApiError(e, 'The reviewer could not be added');
    }
  };
  const revoke = async (r) => {
    try {
      await bankAdminApi.revokeReviewer({ user_id: r.user_id, scope: r.scope_key === 'shared' ? 'shared' : 'school',
                                          organisation_id: r.organisation_id || undefined });
      showSuccess('Reviewer removed.');
      load();
    } catch (e) {
      handleApiError(e, 'The reviewer could not be removed');
    }
  };
  const orgName = (id) => orgs.find((o) => o.id === id)?.name || id;

  return (
    <div data-testid="bank-reviewers">
      <h4 className="mb-2 font-semibold text-gray-900">Reviewers</h4>
      {rows.length === 0 ? <p className="text-sm text-gray-600">No reviewers yet.</p> : (
        <ul className="mb-3 space-y-1 text-sm">
          {rows.map((r) => (
            <li key={`${r.user_id}-${r.scope_key}`} className="flex items-center justify-between gap-2">
              <span>{r.user_name} · {r.scope_key === 'shared' ? 'Shared BlueAI bank' : orgName(r.organisation_id)}</span>
              <button className="text-xs text-red-700 hover:underline" onClick={() => revoke(r)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Reviewer" value={userId} onChange={(e) => setUserId(e.target.value)} className="rounded border px-2 py-1 text-sm">
          <option value="">Choose a person…</option>
          {users.map((u) => <option key={u.user_id} value={u.user_id}>{u.name} ({u.email})</option>)}
        </select>
        <select aria-label="Bank" value={scope} onChange={(e) => setScope(e.target.value)} className="rounded border px-2 py-1 text-sm">
          <option value="shared">Shared BlueAI bank</option>
          <option value="school">A school's bank</option>
        </select>
        {scope === 'school' && (
          <select aria-label="School" value={orgId} onChange={(e) => setOrgId(e.target.value)} className="rounded border px-2 py-1 text-sm">
            <option value="">Choose a school…</option>
            {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        )}
        <Button size="sm" onClick={grant} disabled={!userId || (scope === 'school' && !orgId)}>Add reviewer</Button>
      </div>
    </div>
  );
}

function Pilots({ orgs }) {
  const [pilots, setPilots] = useState([]);
  const [schools, setSchools] = useState([]);
  const [ends, setEnds] = useState(inDays(90));
  const [reason, setReason] = useState('');

  const load = useCallback(() => {
    bankAdminApi.getPilots().then((r) => setPilots(r.data.pilots || [])).catch((e) => handleApiError(e, 'Pilots could not be loaded'));
  }, []);
  useEffect(() => { load(); }, [load]);

  const start = async () => {
    try {
      await bankAdminApi.savePilot({ content_scope: 'shared', audience: { organisation_ids: schools }, expose: ['reviewed'],
                                     starts_at: today(), ends_at: ends, reason: reason.trim() });
      showSuccess('Pilot started.');
      setSchools([]);
      setReason('');
      load();
    } catch (e) {
      handleApiError(e, 'The pilot could not be started');
    }
  };
  const end = async (p) => {
    try {
      await bankAdminApi.savePilot({ pilot_id: p.pilot_id, content_scope: 'shared', audience: p.audience, expose: p.expose,
                                     starts_at: p.starts_at, ends_at: p.ends_at, reason: 'Ended by an administrator', end: true });
      showSuccess('Pilot ended.');
      load();
    } catch (e) {
      handleApiError(e, 'The pilot could not be ended');
    }
  };
  const orgName = (id) => orgs.find((o) => o.id === id)?.name || id;

  return (
    <div data-testid="bank-pilots">
      <h4 className="mb-1 font-semibold text-gray-900">Supervised pilots</h4>
      <p className="mb-2 text-xs text-gray-600">
        Lets the chosen schools see expert-reviewed questions before they are trialled and calibrated, labelled
        "Pilot, not yet trialled". Checked-only questions are never shown.
      </p>
      {pilots.length > 0 && (
        <ul className="mb-3 space-y-1 text-sm">
          {pilots.map((p) => (
            <li key={p.pilot_id} className="flex items-center justify-between gap-2">
              <span>
                {(p.audience?.organisation_ids || []).map(orgName).join(', ') || 'Named teachers'} · until {p.ends_at?.slice(0, 10)}
                {p.ended ? ' · ended' : p.active ? ' · active' : ' · not active'}
              </span>
              {!p.ended && <button className="text-xs text-red-700 hover:underline" onClick={() => end(p)}>End pilot</button>}
            </li>
          ))}
        </ul>
      )}
      <fieldset className="space-y-1">
        <legend className="text-sm text-gray-700">Schools</legend>
        {orgs.map((o) => (
          <label key={o.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={schools.includes(o.id)}
                   onChange={(e) => setSchools(e.target.checked ? [...schools, o.id] : schools.filter((s) => s !== o.id))} />
            {o.name}
          </label>
        ))}
      </fieldset>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="text-sm">Ends <input type="date" value={ends} min={inDays(1)} onChange={(e) => setEnds(e.target.value)}
                                               className="ml-1 rounded border px-2 py-1 text-sm" /></label>
        <input aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (recorded)"
               className="min-w-[12rem] flex-1 rounded border px-2 py-1 text-sm" />
        <Button size="sm" onClick={start} disabled={!schools.length || !reason.trim()}>Start pilot</Button>
      </div>
    </div>
  );
}

export function BankAdminControls() {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [orgs, setOrgs] = useState([]);
  useEffect(() => {
    adminApi.getTeachers().then((r) => setUsers(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    adminApi.getOrganisations().then((r) => setOrgs(r.data.organisations || [])).catch(() => {});
  }, []);
  return (
    <div className="mt-6 space-y-6 rounded-lg bg-white p-6 shadow" data-testid="bank-admin-controls">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-semibold text-gray-900">Review and pilots</h3>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate('/admin/bank/coverage')}>Coverage report</Button>
          <Button variant="outline" size="sm" onClick={() => navigate('/admin/bank/trials')} data-testid="open-trials">Trials and calibration</Button>
          <Button variant="outline" size="sm" onClick={() => navigate('/bank/review')}>Open the review queue</Button>
        </div>
      </div>
      <Reviewers users={users} orgs={orgs} />
      <Pilots orgs={orgs} />
    </div>
  );
}

export default BankAdminControls;
