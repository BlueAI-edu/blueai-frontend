import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { BankPageHeader } from '@/components/bank/BankPageHeader';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BankBadges } from '@/components/bank/BankBadges';
import { BankQuestionView } from '@/components/bank/BankQuestionView';
import { DeclarationList, PublicationGate, SimilarityResults } from '@/components/bank/Originality';
import { FacilityPanel } from '@/components/bank/Trials';
import { bankReviewApi } from '@/services/api';
import { handleApiError, showSuccess } from '@/lib/handle-error';
import { bankLabel } from '@/pages/BankReviewQueuePage';

/**
 * Review one question version (QB-03). Every action is recorded immutably by
 * the server with the reviewer and the time; the page only collects the
 * decision. Approval needs every review area ticked and every checker warning
 * acknowledged for THIS version; the server enforces both again.
 */

export const SCOPE_LABELS = {
  student_view: 'What students see: stem, parts and figures as rendered',
  mark_scheme: 'Mark scheme and marks',
  figures: 'Figures, tables and alt text',
  curriculum_mapping: 'Specification and knowledge-atom mapping',
  diagnostics: 'Misconceptions and feedback',
  science: 'Scientific accuracy',
  provenance: 'Originality and provenance',
};

const ACK_DECISIONS = [
  { id: 'accepted', label: 'Accept as it is' },
  { id: 'will_fix', label: 'Will fix in a new version' },
  { id: 'false_positive', label: 'Not a real problem (explain)' },
];

const RESOLUTIONS = [
  { id: 'changes_requested', label: 'Changes requested' },
  { id: 'fixed_in_new_version', label: 'Fixed in a new version' },
  { id: 'no_action', label: 'No action needed' },
  { id: 'duplicate', label: 'Duplicate' },
];

const SEVERITY = {
  error: 'border-red-300 bg-red-50 text-red-800',
  warning: 'border-amber-300 bg-amber-50 text-amber-900',
  assignment_block: 'border-blue-300 bg-blue-50 text-blue-900',
};

const DECISION_KINDS = ['approve', 'request_changes', 'reject', 'backfill_review', 'carry_over'];

function Section({ title, children, testId }) {
  return (
    <section className="rounded-lg bg-white p-4 shadow" data-testid={testId}>
      <h3 className="mb-3 font-semibold text-gray-900">{title}</h3>
      {children}
    </section>
  );
}

function FindingRow({ finding, onAck }) {
  const [decision, setDecision] = useState('accepted');
  const [note, setNote] = useState('');
  const ackable = finding.severity !== 'error';
  return (
    <li className={`rounded border p-3 text-sm ${SEVERITY[finding.severity] || ''}`} data-testid={`finding-${finding.finding_id}`}>
      <div className="font-medium">
        {finding.rule_id} · {finding.severity.replace('_', ' ')} · <span className="font-mono text-xs">{finding.part_path}</span>
      </div>
      <p className="mt-1">{finding.message}</p>
      {finding.earlier_acks?.length > 0 && (
        <p className="mt-1 text-xs opacity-80">
          Acknowledged on an earlier version ({finding.earlier_acks.map((a) => `v${a.version_seq}: ${a.decision}`).join(', ')}); confirm it again for this version.
        </p>
      )}
      {finding.ack ? (
        <p className="mt-2 text-xs" data-testid="finding-acked">
          Acknowledged by {finding.ack.reviewer?.name}: {finding.ack.decision.replace('_', ' ')}{finding.ack.note ? `. ${finding.ack.note}` : ''}
        </p>
      ) : !ackable ? (
        <p className="mt-2 text-xs">Checker errors cannot be acknowledged; the question must change.</p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select aria-label="Acknowledgement" value={decision} onChange={(e) => setDecision(e.target.value)}
                  className="rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-900">
            {ACK_DECISIONS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
          <input aria-label="Acknowledgement note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note"
                 className="min-w-[10rem] flex-1 rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-900" />
          <Button size="sm" variant="outline" data-testid="finding-ack"
                  disabled={decision === 'false_positive' && !note.trim()}
                  onClick={() => onAck(finding.finding_id, decision, note.trim() || null)}>
            Acknowledge
          </Button>
        </div>
      )}
    </li>
  );
}

function ReportRow({ report, onResolve }) {
  const [resolution, setResolution] = useState('changes_requested');
  const [note, setNote] = useState('');
  return (
    <li className="rounded border border-gray-200 p-3 text-sm" data-testid={`report-${report.id}`}>
      <div className="font-medium">
        {report.category.replace('_', ' ')}{report.part_label ? ` · part (${report.part_label})` : ''} · from {report.reporter?.name}
      </div>
      <p className="mt-1 text-gray-700">{report.message}</p>
      {report.open ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select aria-label="Resolution" value={resolution} onChange={(e) => setResolution(e.target.value)}
                  className="rounded border border-gray-300 px-2 py-1 text-xs">
            {RESOLUTIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          <input aria-label="Resolution note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Internal note"
                 className="min-w-[10rem] flex-1 rounded border border-gray-300 px-2 py-1 text-xs" />
          <Button size="sm" variant="outline" onClick={() => onResolve(report.id, resolution, note.trim() || null)}>Resolve</Button>
        </div>
      ) : (
        <p className="mt-1 text-xs text-gray-500">Resolved: {report.resolution?.resolution?.replace(/_/g, ' ')}</p>
      )}
    </li>
  );
}

function HistoryRow({ event, canWithdraw, onWithdraw }) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const who = event.reviewer?.name || event.actor?.name;
  return (
    <li className="text-sm" data-testid={`history-${event.id}`}>
      <span className={event.withdrawn ? 'text-gray-400 line-through' : 'text-gray-800'}>
        v{event.version_seq ?? '–'} · {event.kind.replace(/_/g, ' ')} · {who} · {(event.reviewed_at || event.recorded_at || '').slice(0, 10)}
      </span>
      {event.withdrawn && <span className="ml-1 text-xs text-gray-500">(withdrawn)</span>}
      {event.notes && <div className="text-xs text-gray-600">{event.notes}</div>}
      {canWithdraw && !open && (
        <button className="ml-2 text-xs text-blue-700 hover:underline" onClick={() => setOpen(true)}>Withdraw</button>
      )}
      {open && (
        <div className="mt-1 flex gap-2">
          <input aria-label="Reason for withdrawal" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Why?"
                 className="flex-1 rounded border border-gray-300 px-2 py-1 text-xs" />
          <Button size="sm" variant="outline" disabled={!notes.trim()} onClick={() => onWithdraw(event.id, notes.trim())}>Withdraw</Button>
        </div>
      )}
    </li>
  );
}

export function BankReviewDetailPage({ user }) {
  const { versionId } = useParams();
  const navigate = useNavigate();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [scope, setScope] = useState({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [originality, setOriginality] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await bankReviewApi.getVersion(versionId);
      setDetail(res.data);
      // QB-04: declarations, the publication gate and similarity results. Not fatal if unavailable.
      bankReviewApi.getOriginality?.(versionId).then((r) => setOriginality(r.data)).catch(() => setOriginality(null));
    } catch (error) {
      if (error?.response?.status === 404) setMissing(true);
      else handleApiError(error, 'The question could not be loaded');
    } finally {
      setLoading(false);
    }
  }, [versionId]);

  useEffect(() => { load(); }, [load]);

  const act = async (fn, success) => {
    setBusy(true);
    try {
      await fn();
      if (success) showSuccess(success);
      await load();
      return true;
    } catch (error) {
      handleApiError(error, 'That did not work');
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="min-h-screen bg-gray-50"><BankPageHeader user={user} /><div className="py-16 text-center"><LoadingSpinner /></div></div>;
  if (missing || !detail) {
    return (
      <div className="min-h-screen bg-gray-50">
        <BankPageHeader user={user} />
        <p className="mx-auto max-w-3xl px-6 py-16 text-gray-700" data-testid="review-not-found">
          This question is not in a bank you review.
        </p>
      </div>
    );
  }

  const { version, lifecycle, findings = [], review_scope: allScope = [], can_approve: canApprove, carry_over: carry } = detail;
  const hash = version.content_hash;
  const allTicked = allScope.every((s) => scope[s]);
  const decide = (decision) =>
    act(() => bankReviewApi.decide(versionId, {
      decision,
      notes: notes.trim() || null,
      review_scope: decision === 'approve' ? allScope.filter((s) => scope[s]) : [],
      expected_content_hash: hash,
    }), decision === 'approve' ? 'Approved and recorded under your name.' : 'Decision recorded.').then((ok) => ok && setNotes(''));

  return (
    <div className="min-h-screen bg-gray-50">
      <BankPageHeader user={user} />
      <div className="mx-auto max-w-7xl px-6 py-6">
        <button onClick={() => navigate('/bank/review')} className="mb-3 flex items-center gap-1 text-sm text-blue-700 hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to the review queue
        </button>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              {version.question_id} <span className="text-gray-500">version {version.version_seq}</span>
            </h2>
            <p className="text-sm text-gray-600">{bankLabel(version.scope_key)}{version.change_note ? ` · Change: ${version.change_note}` : ''}</p>
            {lifecycle.source_claim_note && <p className="mt-1 text-sm text-gray-600" data-testid="source-claim-note">{lifecycle.source_claim_note}</p>}
          </div>
          <BankBadges badges={lifecycle.badges} workflow={lifecycle.workflow} workflowLabel={lifecycle.workflow_label} />
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <div className="space-y-4 lg:col-span-3">
            <Section title="The question">
              <Tabs defaultValue="student">
                <TabsList>
                  <TabsTrigger value="student">As students see it</TabsTrigger>
                  <TabsTrigger value="scheme">With mark scheme</TabsTrigger>
                </TabsList>
                <TabsContent value="student"><BankQuestionView question={detail.question} versionId={version.id} /></TabsContent>
                <TabsContent value="scheme"><BankQuestionView question={detail.question} versionId={version.id} showScheme /></TabsContent>
              </Tabs>
            </Section>
            <Section title="Trial facility" testId="facility">
              {lifecycle.calibration_failed && (
                <p className="mb-2 rounded bg-amber-50 p-2 text-sm text-amber-900" data-testid="calibration-failed">
                  BlueAI’s marking of part{lifecycle.calibration_failed.failed_parts.length === 1 ? '' : 's'}{' '}
                  {lifecycle.calibration_failed.failed_parts.map((x) => `(${x})`).join(', ')} did not meet the calibration gates
                  ({lifecycle.calibration_failed.recorded_on}). A revised version needs its own trial.
                </p>
              )}
              <FacilityPanel facility={detail.facility} />
            </Section>
            {detail.change_from_previous && (
              <Section title={`What changed since version ${detail.change_from_previous.from_version_seq}`}>
                <p className="text-sm text-gray-700">
                  {detail.change_from_previous.class === 'C'
                    ? 'Content changed, so earlier reviews do not carry over.'
                    : 'Only metadata changed (title, topic, times or skills).'}
                </p>
                <ul className="mt-1 list-disc pl-5 font-mono text-xs text-gray-600">
                  {[...(detail.change_from_previous.content_paths || []), ...(detail.change_from_previous.carry_candidate_paths || [])]
                    .slice(0, 20).map((p) => <li key={p}>{p}</li>)}
                </ul>
              </Section>
            )}
          </div>

          <div className="space-y-4 lg:col-span-2">
            <Section title="Decision" testId="decision-panel">
              {!canApprove.ok && (
                <ul className="mb-3 list-disc space-y-0.5 rounded bg-amber-50 p-3 pl-7 text-sm text-amber-900" data-testid="approve-blockers">
                  {canApprove.blockers.map((b) => <li key={b}>{b}</li>)}
                </ul>
              )}
              <fieldset>
                <legend className="mb-1 text-sm font-medium text-gray-700">I have reviewed:</legend>
                {allScope.map((s) => (
                  <label key={s} className="flex items-start gap-2 py-0.5 text-sm text-gray-800">
                    <input type="checkbox" className="mt-1" checked={!!scope[s]} onChange={(e) => setScope({ ...scope, [s]: e.target.checked })}
                           data-testid={`scope-${s}`} />
                    {SCOPE_LABELS[s] || s}
                  </label>
                ))}
              </fieldset>
              <Textarea className="mt-3" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Decision notes"
                        placeholder="Notes (required to request changes or reject)" />
              <div className="mt-3 flex flex-wrap gap-2">
                <Button onClick={() => decide('approve')} disabled={busy || !canApprove.ok || !allTicked} data-testid="decide-approve">Approve</Button>
                <Button variant="outline" onClick={() => decide('request_changes')} disabled={busy || !notes.trim()} data-testid="decide-request-changes">
                  Request changes
                </Button>
                <Button variant="outline" className="text-red-700" onClick={() => decide('reject')} disabled={busy || !notes.trim()} data-testid="decide-reject">
                  Reject
                </Button>
              </div>
              {carry?.eligible && (
                <div className="mt-3 rounded bg-blue-50 p-3 text-sm text-blue-900">
                  Only metadata changed since the reviewed earlier version, so you may carry its review over. This is recorded as your decision.
                  <div className="mt-2">
                    <Button size="sm" variant="outline" disabled={busy} data-testid="carry-over"
                            onClick={() => act(() => bankReviewApi.carryOver(versionId, { from_version_id: carry.from_version_id, expected_content_hash: hash }),
                              'Review carried over.')}>
                      Carry over the earlier review
                    </Button>
                  </div>
                </div>
              )}
            </Section>

            {originality && (
              <Section title="Originality and similarity" testId="originality">
                {lifecycle.publication_hold && (
                  <p className="mb-2 rounded bg-amber-50 p-2 text-sm text-amber-900" data-testid="publication-hold">
                    {lifecycle.workflow_label}. Expert review opens once the declaration is recorded and any possible match below has a decision.
                  </p>
                )}
                {version.scope_key === 'shared' && <PublicationGate decision={originality.publication} isShared />}
                <h4 className="mb-1 mt-3 text-sm font-semibold text-gray-900">Declarations</h4>
                <DeclarationList declarations={originality.declarations} effectiveId={originality.effective_declaration_id} />
                <h4 className="mb-1 mt-3 text-sm font-semibold text-gray-900">Similarity check</h4>
                <SimilarityResults results={originality.similarity} decisions={originality.similarity_decisions} busy={busy}
                                   canDecide={originality.can_decide_similarity}
                                   onDecide={(resultId, decision, n) => act(() => bankReviewApi.decideSimilarity(resultId, {
                                     decision, notes: n, expected_content_hash: hash,
                                   }), 'Decision recorded under your name.')} />
              </Section>
            )}

            <Section title={`Checker findings (${findings.length})`} testId="findings">
              {findings.length === 0 ? <p className="text-sm text-gray-600">No findings.</p> : (
                <ul className="space-y-2">
                  {findings.map((f) => (
                    <FindingRow key={f.finding_id} finding={f}
                                onAck={(fid, decision, note) => act(() => bankReviewApi.acknowledge(versionId, { finding_id: fid, decision, note }))} />
                  ))}
                </ul>
              )}
            </Section>

            {detail.review_notes?.length > 0 && (
              <Section title="Notes for the reviewer" testId="review-notes">
                <ul className="list-disc space-y-1 pl-5 text-sm text-gray-800">
                  {detail.review_notes.map((n, i) => <li key={i}>{typeof n === 'string' ? n : JSON.stringify(n)}</li>)}
                </ul>
              </Section>
            )}

            <Section title={`Teacher reports (${(detail.reports || []).filter((r) => r.open).length} open)`} testId="reports">
              {(detail.reports || []).length === 0 ? <p className="text-sm text-gray-600">No reports.</p> : (
                <ul className="space-y-2">
                  {detail.reports.map((r) => (
                    <ReportRow key={r.id} report={r}
                               onResolve={(id, resolution, note) => act(() => bankReviewApi.resolveReport(id, { resolution, note }), 'Report resolved.')} />
                  ))}
                </ul>
              )}
            </Section>

            <Section title="History" testId="history">
              {(detail.history || []).length === 0 ? <p className="text-sm text-gray-600">No decisions yet.</p> : (
                <ul className="space-y-1">
                  {detail.history.map((e) => (
                    <HistoryRow key={e.id} event={e}
                                canWithdraw={!e.withdrawn && DECISION_KINDS.includes(e.kind) && e.actor?.user_id === user?.user_id}
                                onWithdraw={(id, n) => act(() => bankReviewApi.withdraw(id, n), 'Decision withdrawn.')} />
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BankReviewDetailPage;
