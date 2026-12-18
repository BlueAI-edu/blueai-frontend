import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { BankPageHeader } from '@/components/bank/BankPageHeader';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { PROGRESS_LABELS, ReportView, ResultChip, StateChip } from '@/components/bank/Trials';
import { adminApi, bankAdminApi } from '@/services/api';
import { handleApiError, showSuccess } from '@/lib/handle-error';

/**
 * One trial (QB-11, design §12): its plan and permission, approval with the typed sentence, marker and
 * adjudicator grants, collection, progress per question part, closing or cancelling, and calibration reports.
 * Counts only; no answer or student is shown here.
 */

const BASIS = { school_agreement: 'School agreement', data_protection_assessment: 'Data protection assessment', other: 'Other' };
const COUNT_LABELS = {
  added: 'added', already_collected: 'already collected', skipped_outside_window: 'marked outside the dates',
  skipped_other_class: 'from another class', skipped_other_scheme: 'marked against another scheme',
};

function Section({ title, children, testId }) {
  return (
    <section className="rounded-lg bg-white p-5 shadow" data-testid={testId}>
      <h3 className="mb-3 text-lg font-semibold text-gray-900">{title}</h3>
      {children}
    </section>
  );
}

function Grants({ trial, grants, teachers, onChange }) {
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState('marker');
  const name = (id) => teachers.find((t) => (t.user_id || t.id) === id)?.name || id;
  const set = async (uid, r, active) => {
    try {
      await bankAdminApi.setTrialGrant(trial.trial_id, { user_id: uid, role: r, active });
      showSuccess(active ? 'Grant added.' : 'Grant removed.');
      setUserId('');
      onChange();
    } catch (e) {
      handleApiError(e, 'The grant could not be changed');
    }
  };
  return (
    <div data-testid="trial-grants">
      <p className="mb-2 text-sm text-gray-600">
        Markers mark collected answers blind and never get answers from their own classes. Adjudicators settle the answers where the
        marker and BlueAI disagree; an adjudicator never settles an answer they marked.
      </p>
      {grants.length === 0 ? <p className="mb-2 text-sm text-gray-600">Nobody yet.</p> : (
        <ul className="mb-3 space-y-1 text-sm">
          {grants.map((g) => (
            <li key={`${g.user_id}-${g.role}`} className="flex items-center justify-between gap-2">
              <span>{g.user_name || name(g.user_id)} · {g.role}</span>
              <button className="text-xs text-red-700 hover:underline" onClick={() => set(g.user_id, g.role, false)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <select className="rounded border px-2 py-1 text-sm" value={userId} onChange={(e) => setUserId(e.target.value)} aria-label="Teacher">
          <option value="">Choose a teacher</option>
          {teachers.map((t) => <option key={t.user_id || t.id} value={t.user_id || t.id}>{t.name} ({t.email})</option>)}
        </select>
        <select className="rounded border px-2 py-1 text-sm" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
          <option value="marker">Marker</option>
          <option value="adjudicator">Adjudicator</option>
        </select>
        <Button size="sm" disabled={!userId} onClick={() => set(userId, role, true)} data-testid="add-grant">Add</Button>
      </div>
    </div>
  );
}

export function BankTrialDetailPage({ user }) {
  const { trialId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [missing, setMissing] = useState(false);
  const [teachers, setTeachers] = useState([]);
  const [typed, setTyped] = useState('');
  const [cancelNotes, setCancelNotes] = useState('');
  const [counts, setCounts] = useState(null);
  const [closeResult, setCloseResult] = useState(null);
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await bankAdminApi.getTrial(trialId);
      setData(res.data);
    } catch (e) {
      setMissing(true);
      handleApiError(e, 'The trial could not be loaded');
    }
  }, [trialId]);
  useEffect(() => {
    load();
    adminApi.getTeachers().then((r) => setTeachers((Array.isArray(r.data) ? r.data : []).filter((t) => t.role === 'teacher'))).catch(() => {});
  }, [load]);

  const act = async (fn, msg, after) => {
    setBusy(true);
    try {
      const res = await fn();
      if (msg) showSuccess(msg);
      if (after) after(res.data);
      await load();
    } catch (e) {
      handleApiError(e, 'That did not work');
    } finally {
      setBusy(false);
    }
  };
  const openReport = (id) => bankAdminApi.getCalibrationReport(id).then((r) => setReport(r.data)).catch((e) => handleApiError(e, 'The report could not be loaded'));

  if (missing) {
    return (
      <div className="min-h-screen bg-gray-50">
        <BankPageHeader user={user} />
        <p className="mx-auto max-w-3xl px-6 py-16 text-gray-700" data-testid="trial-not-found">This trial could not be found.</p>
      </div>
    );
  }
  if (!data) return <div className="min-h-screen bg-gray-50"><BankPageHeader user={user} /><div className="py-16 text-center"><LoadingSpinner /></div></div>;

  const t = data.trial;
  const p = t.permission || {};
  return (
    <div className="min-h-screen bg-gray-50">
      <BankPageHeader user={user} />
      <div className="mx-auto max-w-7xl space-y-5 px-6 py-6">
        <button onClick={() => navigate('/admin/bank/trials')} className="flex items-center gap-1 text-sm text-blue-700 hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All trials
        </button>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-bold text-gray-900">{t.name}</h2>
          <StateChip state={t.state} />
        </div>

        <Section title="Plan" testId="trial-plan">
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            <div><dt className="inline text-gray-500">Questions: </dt><dd className="inline">{t.versions.map((v) => `${v.question_id} v${v.version_seq}`).join(', ')}</dd></div>
            <div><dt className="inline text-gray-500">Dates: </dt><dd className="inline">{t.starts_at.slice(0, 10)} to {t.ends_at.slice(0, 10)}</dd></div>
            <div><dt className="inline text-gray-500">Schools: </dt><dd className="inline">{t.organisation_ids.join(', ')}{t.class_ids?.length ? ` (classes ${t.class_ids.join(', ')})` : ''}</dd></div>
            <div><dt className="inline text-gray-500">Protocol: </dt><dd className="inline">{t.protocol_ref}</dd></div>
            <div data-testid="trial-permission"><dt className="inline text-gray-500">Permission: </dt>
              <dd className="inline">{BASIS[p.basis] || p.basis}, {p.reference}; approved by {p.approved_by?.name} ({p.approved_by?.role}
                {p.approved_by?.organisation ? `, ${p.approved_by.organisation}` : ''}) on {p.approved_on}</dd></div>
            <div><dt className="inline text-gray-500">Answers kept: </dt><dd className="inline">{t.retention_days} days after the trial ends</dd></div>
          </dl>
          {t.notes && <p className="mt-2 text-sm text-gray-700">Notes: {t.notes}</p>}
          <p className="mt-2 text-xs text-gray-500">
            {data.revisions.map((r) => `${r.state} by ${r.actor?.name} ${r.recorded_at?.slice(0, 16).replace('T', ' ')}`).join(' · ')}
          </p>
        </Section>

        {t.state === 'planned' && (
          <Section title="Approve" testId="trial-approve">
            <p className="mb-2 text-sm text-gray-700">Check the permission above, then type: <q className="font-medium">{data.approval_sentence}</q></p>
            <Textarea rows={2} value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Approval confirmation" />
            <Button className="mt-2" size="sm" disabled={busy || typed.trim() !== data.approval_sentence} data-testid="approve-trial"
                    onClick={() => act(() => bankAdminApi.approveTrial(t.trial_id, typed.trim()), 'Trial approved under your name.')}>
              Approve the trial
            </Button>
          </Section>
        )}

        {t.state === 'approved' && (
          <Section title="Collect and mark" testId="trial-actions">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} data-testid="collect"
                      onClick={() => act(() => bankAdminApi.collectTrial(t.trial_id), null, (r) => setCounts(r.counts))}>Collect answers now</Button>
              <Button size="sm" variant="outline" disabled={busy} data-testid="generate-reports"
                      onClick={() => act(() => bankAdminApi.generateTrialReports(t.trial_id), 'Reports generated.')}>Generate reports</Button>
              <Button size="sm" variant="outline" disabled={busy} data-testid="close-trial"
                      onClick={() => act(() => bankAdminApi.closeTrial(t.trial_id), 'Trial closed.', (r) => setCloseResult(r.versions))}>
                Close the trial
              </Button>
            </div>
            {counts && (
              <p className="mt-2 text-sm text-gray-700" data-testid="collect-counts">
                {Object.entries(counts).map(([k, n]) => `${n} ${COUNT_LABELS[k] || k}`).join(' · ')}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input value={cancelNotes} onChange={(e) => setCancelNotes(e.target.value)} placeholder="Why cancel (recorded)" aria-label="Cancel reason"
                     className="min-w-[14rem] flex-1 rounded border px-2 py-1 text-sm" />
              <Button size="sm" variant="outline" className="text-red-700" disabled={busy || !cancelNotes.trim()}
                      onClick={() => act(() => bankAdminApi.cancelTrial(t.trial_id, cancelNotes.trim()), 'Trial cancelled.')}>Cancel the trial</Button>
            </div>
            <p className="mt-2 text-xs text-gray-500">
              Closing stops collection and records the question as trialled where enough students answered. Reports can still be generated after closing.
            </p>
          </Section>
        )}

        {t.state === 'closed' && (
          <Section title="Reports" testId="trial-closed-actions">
            <Button size="sm" disabled={busy} data-testid="generate-reports"
                    onClick={() => act(() => bankAdminApi.generateTrialReports(t.trial_id), 'Reports generated.')}>Generate reports</Button>
          </Section>
        )}

        {closeResult && (
          <ul className="rounded-lg bg-white p-4 text-sm shadow" data-testid="close-result">
            {closeResult.map((v) => (
              <li key={v.version_id}>{v.question_id}: {v.trialled ? `recorded as trialled with ${v.sample_size} students` : `not trialled (${v.reason})`}</li>
            ))}
          </ul>
        )}

        {['planned', 'approved', 'closed'].includes(t.state) && (
          <Section title="Markers and adjudicators" testId="trial-grants-section">
            <Grants trial={t} grants={data.grants} teachers={teachers} onChange={load} />
          </Section>
        )}

        <Section title="Progress" testId="trial-progress">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-gray-500"><th className="py-1">Question part</th>{PROGRESS_LABELS.map(([k, l]) => <th key={k}>{l}</th>)}</tr>
            </thead>
            <tbody>
              {Object.entries(data.progress).flatMap(([vid, v]) => {
                const parts = Object.entries(v.parts || {});
                if (!parts.length) return [<tr key={vid} className="border-t border-gray-100"><td className="py-1">{v.question_id}</td><td colSpan={PROGRESS_LABELS.length}>Nothing collected yet.</td></tr>];
                return parts.map(([label, c]) => (
                  <tr key={`${vid}-${label}`} className="border-t border-gray-100" data-testid={`progress-${v.question_id}-${label}`}>
                    <td className="py-1">{v.question_id} ({label})</td>
                    {PROGRESS_LABELS.map(([k]) => <td key={k}>{c[k] || 0}</td>)}
                  </tr>
                ));
              })}
            </tbody>
          </table>
        </Section>

        <Section title={`Calibration reports (${data.reports.length})`} testId="trial-reports">
          {data.reports.length === 0 ? <p className="text-sm text-gray-600">No reports yet.</p> : (
            <ul className="mb-3 space-y-1 text-sm">
              {[...data.reports].reverse().map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2">
                  <button className="text-blue-700 hover:underline" onClick={() => openReport(r.id)} data-testid={`open-report-${r.id}`}>
                    {r.question_id} v{r.version_seq} · {r.generated_at?.slice(0, 16).replace('T', ' ')}
                  </button>
                  <ResultChip result={r.outcome} />
                  {!r.gates?.approved && <span className="text-xs text-amber-800">gates not approved</span>}
                </li>
              ))}
            </ul>
          )}
          <ReportView report={report} />
        </Section>
      </div>
    </div>
  );
}

export default BankTrialDetailPage;
