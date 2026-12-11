import { useState, useEffect, useCallback } from 'react';
import { adminApi, bankAdminApi } from '@/services/api';
import { handleApiError, showSuccess } from '@/lib/handle-error';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { BankBadges } from '@/components/bank/BankBadges';
import { OUTCOME_LABELS, REASON_TITLES } from '@/components/bank/Originality';

/**
 * Question bank import (QB-01).
 *
 * Upload a question-bank pack (.zip) → the backend dry-runs it and returns a
 * report (created / unchanged / new version / metadata updated / rejected,
 * with reasons) → "Commit" writes exactly what was previewed. Nothing is
 * written before Commit.
 *
 * QB-02: every question is checked. Checker errors reject it; warnings go with
 * the version to review; "assignment blocks" (e.g. a matching question) import
 * but cannot be assigned until the builder supports that response type.
 *
 * QB-03: there is no stored status. Each item shows the server-derived
 * lifecycle (badges, workflow); a source file's own status claim is shown only
 * as a note and never as a badge.
 *
 * Platform admins choose the shared BlueAI bank or a school's private bank.
 * Reused for a school admin, pass `organisationId={null}` and
 * `allowShared={false}`: the backend always scopes them to their own school.
 */

export const OUTCOMES = [
  { id: 'created', label: 'Created', cls: 'bg-green-100 text-green-700' },
  { id: 'new_version', label: 'New version', cls: 'bg-blue-100 text-blue-700' },
  { id: 'metadata_updated', label: 'Metadata updated', cls: 'bg-indigo-100 text-indigo-700' },
  { id: 'unchanged', label: 'Unchanged', cls: 'bg-gray-100 text-gray-600' },
  { id: 'rejected', label: 'Rejected', cls: 'bg-red-100 text-red-700' },
];

export const outcomeConfig = (id) =>
  OUTCOMES.find((o) => o.id === id) || { id, label: id || 'Unknown', cls: 'bg-gray-100 text-gray-600' };

/** A dry run can be committed when it is a dry run and either nothing was
 * rejected or the admin chose to import the accepted questions only. */
export function canCommit(report, allowPartial) {
  if (!report || report.mode !== 'dry_run') return false;
  const s = report.summary || {};
  const writes = (s.created || 0) + (s.new_version || 0) + (s.metadata_updated || 0);
  if (writes === 0) return false;
  return (s.rejected || 0) === 0 || Boolean(allowPartial);
}

/** A dry run with nothing to write and nothing rejected: the bank already has all of it. */
export function nothingToImport(report) {
  if (!report || report.mode !== 'dry_run') return false;
  const s = report.summary || {};
  return Boolean(s.unchanged) && !s.created && !s.new_version && !s.metadata_updated && !s.rejected;
}

/** One-line description of the checker run. Reports stored before QB-02 carry "not_run". */
export function describeChecker(checker) {
  if (!checker || checker === 'not_run') return 'not run';
  if (typeof checker === 'string') return checker;
  const s = checker.summary || {};
  const parts = [`v${checker.version}`];
  if (s.fail) parts.push(`${s.fail} failed`);
  if (s.pass_with_warnings) parts.push(`${s.pass_with_warnings} with warnings`);
  if (s.pass) parts.push(`${s.pass} clean`);
  if (s.assignment_blocked) parts.push(`${s.assignment_blocked} cannot be assigned yet`);
  return parts.join(', ');
}

/** One-line plain-English summary of a report, for the success message. */
export function describeReport(report) {
  const s = report?.summary || {};
  const parts = OUTCOMES.filter((o) => s[o.id]).map((o) => `${s[o.id]} ${o.label.toLowerCase()}`);
  return parts.length ? parts.join(', ') : 'nothing to import';
}

function OutcomeBadge({ outcome }) {
  const c = outcomeConfig(outcome);
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${c.cls}`}>{c.label}</span>;
}

function IssueList({ issues, tone }) {
  if (!issues?.length) return null;
  const cls = { error: 'text-red-700', block: 'text-blue-700' }[tone] || 'text-amber-700';
  return (
    <ul className={`mt-1 space-y-0.5 text-xs ${cls}`}>
      {issues.map((i, n) => (
        <li key={n}>
          <span className="font-mono">{i.code}</span>
          {i.path ? <span className="text-gray-500"> at {i.path}</span> : null}: {i.message}
        </li>
      ))}
    </ul>
  );
}

function ReportItem({ item }) {
  const [showWarnings, setShowWarnings] = useState(false);
  const notes = [];
  if (item.variant_of) {
    notes.push(`Variant of ${item.variant_of.question_id} v${item.variant_of.version_seq} (${item.variant_of.relation.replace('_', ' ')})`);
  }
  if (item.change_note) notes.push(`Change: ${item.change_note}`);
  return (
    <tr className="border-t border-gray-100 align-top">
      <td className="py-2 pr-3 font-mono text-sm text-gray-900">{item.question_id || item.file}</td>
      <td className="py-2 pr-3"><OutcomeBadge outcome={item.outcome} /></td>
      <td className="py-2 pr-3 text-sm text-gray-700">{item.version_seq ? `v${item.version_seq}` : '–'}</td>
      <td className="py-2 pr-3 text-sm text-gray-500">{item.source_version || '–'}</td>
      <td className="py-2 text-sm text-gray-700">
        {item.lifecycle && (
          <BankBadges badges={item.lifecycle.badges} workflow={item.lifecycle.workflow} className="mb-1" />
        )}
        {item.lifecycle?.source_claim_note && <div className="text-xs text-gray-500">{item.lifecycle.source_claim_note}</div>}
        {item.lifecycle?.publication_hold?.length > 0 && (
          <div className="text-xs font-medium text-amber-800" data-testid="import-hold">
            Held in draft: {item.lifecycle.publication_hold.map((c) => REASON_TITLES[c] || c).join(' · ')}
          </div>
        )}
        {item.similarity && (
          <div className="text-xs text-gray-600" data-testid="import-similarity">
            Similarity check: {OUTCOME_LABELS[item.similarity.outcome] || item.similarity.outcome}
            {item.similarity.matches ? ` (${item.similarity.matches} possible match${item.similarity.matches === 1 ? '' : 'es'})` : ''}
          </div>
        )}
        {notes.map((n) => <div key={n}>{n}</div>)}
        <IssueList issues={item.errors} tone="error" />
        {item.assignment_blocks?.length > 0 && (
          <div className="mt-1 text-xs font-medium text-blue-700">
            Imports, but cannot be assigned yet:
            <IssueList issues={item.assignment_blocks} tone="block" />
          </div>
        )}
        {item.existing_version_fails_check && (
          <div className="mt-1 text-xs text-red-700">
            The stored version fails the current checker. Nothing was changed; it needs review.
          </div>
        )}
        {item.warnings?.length > 0 && (
          <button
            type="button"
            onClick={() => setShowWarnings((v) => !v)}
            className="mt-1 text-xs font-medium text-amber-700 hover:underline"
          >
            {showWarnings ? 'Hide' : 'Show'} {item.warnings.length} warning{item.warnings.length === 1 ? '' : 's'}
          </button>
        )}
        {showWarnings && <IssueList issues={item.warnings} tone="warning" />}
      </td>
    </tr>
  );
}

function ImportReport({ report }) {
  const s = report.summary || {};
  return (
    <div className="mt-6" data-testid="bank-import-report">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-gray-900">
          {nothingToImport(report)
            ? 'Nothing to import: these already match the bank'
            : report.mode === 'dry_run' ? 'Dry run (nothing written yet)' : report.committed ? 'Committed' : 'Not committed'}
        </span>
        {OUTCOMES.map((o) => (
          <span key={o.id} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${o.cls}`}>
            {o.label}: {s[o.id] || 0}
          </span>
        ))}
      </div>
      <p className="mt-1 text-xs text-gray-500">
        Bank: <span className="font-mono">{report.scope_key}</span> · Checker: {describeChecker(report.checker)}
      </p>
      {report.blocked_reason && (
        <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{report.blocked_reason}</p>
      )}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-gray-500">
              <th className="pb-2 pr-3">Question</th>
              <th className="pb-2 pr-3">Outcome</th>
              <th className="pb-2 pr-3">Bank version</th>
              <th className="pb-2 pr-3">Source version</th>
              <th className="pb-2">Details</th>
            </tr>
          </thead>
          <tbody>
            {(report.items || []).map((item) => <ReportItem key={`${item.question_id}-${item.file}`} item={item} />)}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function QuestionBankImportPanel({ allowShared = true }) {
  const [scope, setScope] = useState(allowShared ? 'shared' : 'school');
  const [orgs, setOrgs] = useState([]);
  const [orgId, setOrgId] = useState('');
  const [file, setFile] = useState(null);
  const [questionIds, setQuestionIds] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [allowPartial, setAllowPartial] = useState(false);
  // QB-04: a school upload is the school's own work or a licensed upload. Unstated = licensed, never shareable.
  const [originClass, setOriginClass] = useState('licensed_upload');
  const [licensor, setLicensor] = useState('');
  const [licenceRef, setLicenceRef] = useState('');
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(null); // 'dry_run' | 'commit' | null

  useEffect(() => {
    if (!allowShared) return;
    adminApi
      .getOrganisations()
      .then((res) => setOrgs(res.data.organisations || []))
      .catch((error) => handleApiError(error, 'Failed to load organisations'));
  }, [allowShared]);

  const needsOrg = allowShared && scope === 'school';

  const handleDryRun = useCallback(async (e) => {
    e.preventDefault();
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    form.append('scope', scope);
    if (needsOrg) form.append('organisation_id', orgId);
    if (questionIds.trim()) form.append('question_ids', questionIds.trim());
    if (changeNote.trim()) form.append('change_note', changeNote.trim());
    form.append('allow_partial', allowPartial ? 'true' : 'false');
    if (scope === 'school') {
      form.append('origin_class', originClass);
      if (originClass === 'licensed_upload' && licensor.trim()) form.append('licensor', licensor.trim());
      if (originClass === 'licensed_upload' && licenceRef.trim()) form.append('licence_ref', licenceRef.trim());
    }
    setBusy('dry_run');
    setReport(null);
    try {
      const res = await bankAdminApi.dryRunImport(form);
      setReport(res.data);
    } catch (error) {
      handleApiError(error, 'The dry run failed');
    } finally {
      setBusy(null);
    }
  }, [file, scope, needsOrg, orgId, questionIds, changeNote, allowPartial, originClass, licensor, licenceRef]);
  const needsLicensor = scope === 'school' && originClass === 'licensed_upload' && !licensor.trim();

  const handleCommit = useCallback(async () => {
    if (!report) return;
    setBusy('commit');
    try {
      const res = await bankAdminApi.commitImport(report.run_id);
      setReport(res.data);
      if (res.data.committed) showSuccess(`Imported: ${describeReport(res.data)}`);
    } catch (error) {
      handleApiError(error, 'The import could not be committed');
    } finally {
      setBusy(null);
    }
  }, [report]);

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-6" data-testid="bank-import-panel">
      <h3 className="text-lg font-semibold text-gray-900">Import bank questions</h3>
      <p className="mt-1 max-w-3xl text-sm text-gray-500">
        Upload a question-bank pack as a .zip (with <span className="font-mono">questions/</span>,{' '}
        <span className="font-mono">schema/</span>, <span className="font-mono">knowledge/</span> and{' '}
        <span className="font-mono">misconceptions/</span>). You will see what would change before anything is written.
        Unchanged questions are left alone; edited questions become a new version; earlier versions are never changed.
      </p>

      <form onSubmit={handleDryRun} className="mt-4 grid gap-4 md:grid-cols-2">
        {allowShared && (
          <label className="block text-sm">
            <span className="font-medium text-gray-700">Bank</span>
            <select
              value={scope}
              onChange={(e) => { setScope(e.target.value); setReport(null); }}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="shared">Shared BlueAI bank</option>
              <option value="school">A school's private bank</option>
            </select>
          </label>
        )}
        {needsOrg && (
          <label className="block text-sm">
            <span className="font-medium text-gray-700">School</span>
            <select
              value={orgId}
              onChange={(e) => { setOrgId(e.target.value); setReport(null); }}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              required
            >
              <option value="">Choose a school…</option>
              {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>
        )}
        <label className="block text-sm">
          <span className="font-medium text-gray-700">Pack (.zip)</span>
          <input
            type="file"
            accept=".zip,application/zip"
            onChange={(e) => { setFile(e.target.files?.[0] || null); setReport(null); }}
            className="mt-1 block w-full text-sm"
            required
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-gray-700">Questions (optional)</span>
          <input
            type="text"
            value={questionIds}
            onChange={(e) => { setQuestionIds(e.target.value); setReport(null); }}
            placeholder="All questions, or e.g. PHY-0001:PHY-0016"
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm md:col-span-2">
          <span className="font-medium text-gray-700">Change note (optional)</span>
          <input
            type="text"
            value={changeNote}
            onChange={(e) => { setChangeNote(e.target.value); setReport(null); }}
            placeholder="Used for edited questions whose file has no new version-history note"
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          />
        </label>
        {scope === 'school' && (
          <fieldset className="rounded-md border border-gray-200 p-3 text-sm md:col-span-2" data-testid="import-origin">
            <legend className="px-1 font-medium text-gray-700">Where these questions come from</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="origin" value="school_original" checked={originClass === 'school_original'}
                     onChange={() => { setOriginClass('school_original'); setReport(null); }} />
              Written by the school (the school may later offer them to the shared BlueAI bank)
            </label>
            <label className="mt-1 flex items-center gap-2">
              <input type="radio" name="origin" value="licensed_upload" checked={originClass === 'licensed_upload'}
                     onChange={() => { setOriginClass('licensed_upload'); setReport(null); }} />
              Licensed or bought material (stays in this school's bank and never enters the shared bank)
            </label>
            {originClass === 'licensed_upload' && (
              <div className="mt-2 grid gap-2 md:grid-cols-2">
                <input aria-label="Licensor" value={licensor} onChange={(e) => { setLicensor(e.target.value); setReport(null); }}
                       placeholder="Who licensed it to the school (required)" className="rounded-md border border-gray-300 px-3 py-2 text-sm" />
                <input aria-label="Licence reference" value={licenceRef} onChange={(e) => { setLicenceRef(e.target.value); setReport(null); }}
                       placeholder="Licence reference (optional)" className="rounded-md border border-gray-300 px-3 py-2 text-sm" />
              </div>
            )}
          </fieldset>
        )}
        <label className="flex items-center gap-2 text-sm text-gray-700 md:col-span-2">
          <input type="checkbox" checked={allowPartial} onChange={(e) => { setAllowPartial(e.target.checked); setReport(null); }} />
          If some questions are rejected, still import the others
        </label>
        <div className="flex items-center gap-3 md:col-span-2">
          <button
            type="submit"
            disabled={!file || busy !== null || (needsOrg && !orgId) || needsLicensor}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy === 'dry_run' ? 'Checking…' : 'Dry run'}
          </button>
          <button
            type="button"
            onClick={handleCommit}
            disabled={!canCommit(report, allowPartial) || busy !== null}
            className="rounded-md border border-blue-600 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
          >
            {busy === 'commit' ? 'Importing…' : 'Commit import'}
          </button>
          {busy && <LoadingSpinner size={18} />}
        </div>
      </form>

      {report && <ImportReport report={report} />}
    </section>
  );
}

export default QuestionBankImportPanel;
