import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { bankAdminApi } from '@/services/api';
import { handleApiError, showSuccess } from '@/lib/handle-error';

/**
 * Shared pieces for QB-11 trials and calibration (design §12). Every figure shown here comes from the server;
 * nothing on these screens decides whether a question is trialled, calibrated or verified.
 */

export const STATE_STYLES = {
  planned: 'border-slate-300 bg-slate-50 text-slate-700',
  approved: 'border-blue-300 bg-blue-50 text-blue-800',
  closed: 'border-green-300 bg-green-50 text-green-800',
  cancelled: 'border-gray-300 bg-gray-100 text-gray-600',
};

export const RESULT_LABELS = {
  pass: 'Pass',
  fail: 'Fail',
  insufficient_sample: 'Not enough answers yet',
  not_machine_marked: 'Not machine-marked',
  incomplete: 'Incomplete',
};

const RESULT_STYLES = {
  pass: 'text-green-800 bg-green-50 border-green-300',
  fail: 'text-red-800 bg-red-50 border-red-300',
  insufficient_sample: 'text-amber-900 bg-amber-50 border-amber-300',
  not_machine_marked: 'text-gray-700 bg-gray-50 border-gray-300',
  incomplete: 'text-amber-900 bg-amber-50 border-amber-300',
};

const GATE_LABELS = {
  sample: 'Answers with a reference mark',
  exact: 'Exact agreement',
  within_one: 'Within one mark',
  mae: 'Average difference (marks)',
  bias_abs: 'Average lean, either way (marks)',
  critical: 'Critical errors',
  reference_levels: 'Different reference marks seen',
  qwk: 'Weighted kappa',
};

export const PROGRESS_LABELS = [
  ['collected', 'Collected'], ['blank', 'Blank'], ['not_machine_marked', 'Not machine-marked'], ['unmarked', 'Waiting for a mark'],
  ['agreed', 'Teacher agreed'], ['awaiting_adjudication', 'Waiting for adjudication'], ['adjudicated', 'Adjudicated'],
];

export function StateChip({ state }) {
  return (
    <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${STATE_STYLES[state] || ''}`} data-testid={`trial-state-${state}`}>
      {state}
    </span>
  );
}

export function ResultChip({ result }) {
  return (
    <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${RESULT_STYLES[result] || ''}`} data-testid={`result-${result}`}>
      {RESULT_LABELS[result] || result}
    </span>
  );
}

const pct = (v) => (v === null || v === undefined ? '–' : `${Math.round(v * 1000) / 10}%`);
const num = (v) => (v === null || v === undefined ? '–' : String(v));

function formatGate(row) {
  const percent = ['exact', 'within_one'].includes(row.gate);
  const v = percent ? pct(row.value) : num(row.value);
  const t = percent ? pct(row.threshold) : num(row.threshold);
  return { v, t: `${row.op === '>=' ? 'at least' : 'at most'} ${t}` };
}

/** One calibration report: outcome, marker, gates and per-part figures with each gate row. Aggregates only. */
export function ReportView({ report }) {
  if (!report) return null;
  return (
    <div className="space-y-3" data-testid="calibration-report">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-gray-900">{report.question_id} version {report.version_seq}</span>
        <ResultChip result={report.outcome} />
        <span className="text-gray-600">
          Gates {report.gates?.version} ({report.gates?.sha256?.slice(0, 12)}){' '}
          {report.gates?.approved ? 'approved' : <strong className="text-amber-800">not approved: this report changes nothing</strong>}
        </span>
      </div>
      <p className="text-xs text-gray-600" data-testid="report-marker">
        Marker: rule engine {report.marker_stamp?.rule_engine_version}
        {report.marker_stamp?.used_ai ? `, model ${report.marker_stamp.model} (${(report.marker_stamp.model_snapshots || []).join(', ')}), prompt ${report.marker_stamp.prompt_version}` : ', code rules only'}
        {' · '}generated {report.generated_at?.slice(0, 16).replace('T', ' ')} by {report.generated_by?.name}
      </p>
      {(report.parts || []).map((p) => (
        <div key={p.part_label} className="rounded border border-gray-200 p-3" data-testid={`report-part-${p.part_label}`}>
          <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">Part ({p.part_label}), {p.max_marks} mark{p.max_marks === 1 ? '' : 's'}</span>
            <ResultChip result={p.result} />
            <span className="text-xs text-gray-600">
              {p.n} with a reference mark of {p.n_collected} collected · {p.n_blank} blank · {p.n_not_machine_marked} not machine-marked ·{' '}
              {p.n_unmarked} waiting for a mark · {p.n_awaiting_adjudication} waiting for adjudication · {p.n_excluded_earlier_marker} by an earlier marker
            </span>
          </div>
          {p.gates?.length > 0 && (
            <table className="w-full text-left text-xs">
              <thead><tr className="text-gray-500"><th className="py-1">Gate</th><th>Value</th><th>Rule</th><th>Result</th></tr></thead>
              <tbody>
                {p.gates.map((g) => {
                  const f = formatGate(g);
                  return (
                    <tr key={g.gate} className="border-t border-gray-100">
                      <td className="py-1">{GATE_LABELS[g.gate] || g.gate}</td><td>{f.v}</td><td>{f.t}</td>
                      <td className={g.result === 'pass' ? 'text-green-800' : 'font-semibold text-red-800'}>{g.result}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="mt-2 text-xs text-gray-600">
            Bias {num(p.metrics?.bias)} (positive: BlueAI gives more) · critical over {num(p.metrics?.critical_over)}, under {num(p.metrics?.critical_under)}
            {p.metrics?.qwk !== null && p.metrics?.qwk !== undefined ? ` · weighted kappa ${p.metrics.qwk}` : ''}
            {' · '}before adjudication: exact {pct(p.raw_teacher_agreement?.exact)}, within one {pct(p.raw_teacher_agreement?.within_one)} (n {p.raw_teacher_agreement?.n})
          </p>
          <FacilityLine part={p} />
        </div>
      ))}
    </div>
  );
}

function FacilityLine({ part }) {
  const dist = part.distribution || {};
  return (
    <p className="text-xs text-gray-600" data-testid={`facility-${part.part_label}`}>
      Facility {part.facility === null || part.facility === undefined ? '–' : pct(part.facility)} from {part.n} reference marks ·{' '}
      {Object.entries(dist).map(([m, c]) => `${m} marks: ${c}`).join(', ')}
    </p>
  );
}

/** Empirical facility beside estimated demand (review detail). Never replaces the estimate. */
export function FacilityPanel({ facility }) {
  if (!facility) return <p className="text-sm text-gray-600" data-testid="facility-none">No trial data yet. Difficulty above is the author’s estimate.</p>;
  return (
    <div className="space-y-1 text-sm" data-testid="facility-panel">
      <p className="text-gray-700">
        From the calibration report of {facility.generated_at?.slice(0, 10)} ({RESULT_LABELS[facility.outcome] || facility.outcome},{' '}
        {facility.marker_current ? 'current marker' : 'earlier marker'}). Teacher reference marks; the author’s difficulty estimate is unchanged.
      </p>
      {facility.question_facility !== null && facility.question_facility !== undefined && (
        <p className="text-gray-700">Whole question: {pct(facility.question_facility)} of available marks.</p>
      )}
      {(facility.parts || []).map((p) => <FacilityLine key={p.part_label} part={p} />)}
    </div>
  );
}

/** The gate file, its hash and whether that exact hash is approved. Approving needs the typed sentence. */
export function GatesPanel() {
  const [state, setState] = useState(null);
  const [typed, setTyped] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    bankAdminApi.getCalibrationGates().then((r) => setState(r.data)).catch((e) => handleApiError(e, 'The calibration gates could not be loaded'));
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!state) return null;
  const g = state.gates || {};
  const act = async (fn, msg) => {
    setBusy(true);
    try {
      await fn();
      showSuccess(msg);
      setTyped('');
      setNotes('');
      load();
    } catch (e) {
      handleApiError(e, 'That did not work');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="rounded-lg bg-white p-5 shadow" data-testid="gates-panel">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-gray-900">Calibration gates</h3>
        <span className={`rounded border px-2 py-0.5 text-xs font-medium ${state.approved ? 'border-green-300 bg-green-50 text-green-800' : 'border-amber-300 bg-amber-50 text-amber-900'}`}
              data-testid="gates-state">
          {state.approved ? `Approved by ${state.approval?.approved_by?.name} on ${state.approval?.recorded_at?.slice(0, 10)}` : 'Not approved'}
        </span>
      </div>
      <p className="text-sm text-gray-700">
        Version {state.version} · file hash <code className="text-xs">{state.sha256?.slice(0, 12)}</code>. A report marks a question calibrated
        only when these exact gates are approved; any edit to the file needs a new approval.
      </p>
      <ul className="mt-2 grid gap-x-6 gap-y-0.5 text-sm text-gray-700 sm:grid-cols-2" data-testid="gates-list">
        <li>At least {g.min_nonblank_per_part} non-blank reference marks per part</li>
        <li>One-mark parts: exact agreement at least {pct(g.one_mark?.exact_min)}</li>
        <li>Multi-mark parts: within one mark at least {pct(g.multi_mark?.within_one_min)}, exact at least {pct(g.multi_mark?.exact_min)}</li>
        <li>Average difference at most {g.mae_max} marks; average lean at most {g.bias_abs_max} either way</li>
        <li>Critical errors: at most {g.critical_max} (a difference of {g.critical?.diff_at_least}+ marks, or full against zero on parts of {g.critical?.full_vs_zero_min_marks}+ marks)</li>
        <li>At least {g.min_reference_levels} different reference marks (fewer on short parts)</li>
        <li>Trialled: at least {g.trial_min_responses} answered attempts in a closed trial</li>
      </ul>
      {!state.approved ? (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-gray-700">To approve, type: <q className="font-medium" data-testid="gates-sentence">{state.confirmation}</q></p>
          <Textarea rows={2} value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Gates confirmation" />
          <Button size="sm" disabled={busy || typed.trim() !== state.confirmation} data-testid="approve-gates"
                  onClick={() => act(() => bankAdminApi.approveCalibrationGates(typed.trim()), 'Calibration gates approved under your name.')}>
            Approve these gates
          </Button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Why withdraw (recorded)" aria-label="Withdraw reason"
                 className="min-w-[14rem] flex-1 rounded border px-2 py-1 text-sm" />
          <Button size="sm" variant="outline" disabled={busy || !notes.trim()}
                  onClick={() => act(() => bankAdminApi.withdrawCalibrationGates(notes.trim()), 'Approval withdrawn.')}>
            Withdraw approval
          </Button>
        </div>
      )}
    </section>
  );
}

/** What a marker sees: the part, its scheme and the student's answer. The item carries no AI mark. */
export function TrialItem({ item }) {
  const scheme = item.mark_scheme || {};
  return (
    <div className="space-y-3" data-testid="trial-item">
      <div className="text-xs text-gray-500">{item.question_id} · part ({item.part_label}) · {item.max_marks} mark{item.max_marks === 1 ? '' : 's'}</div>
      {item.stem && <p className="text-gray-900">{item.stem}</p>}
      {(item.figures || []).map((f) => (
        <p key={f.id} className="rounded bg-gray-50 p-2 text-sm text-gray-700">{f.caption ? `${f.caption}: ` : ''}{f.alt_text}</p>
      ))}
      <p className="font-medium text-gray-900">({item.part_label}) {item.part_text}</p>
      <div className="rounded border border-blue-200 bg-blue-50 p-3" data-testid="trial-answer">
        <div className="mb-1 text-xs font-semibold uppercase text-blue-900">Student’s answer</div>
        {(item.answer_format || []).length > 0 ? (item.answer_format || []).map((a) => (
          <p key={a.id} className="whitespace-pre-wrap text-gray-900">
            {item.answer?.[a.id] ? item.answer[a.id] : <span className="text-gray-500">(nothing written)</span>}
            {a.unit && item.answer?.[a.id] ? ` ${a.unit}` : ''}
          </p>
        )) : Object.entries(item.answer || {}).map(([k, v]) => <p key={k} className="whitespace-pre-wrap text-gray-900">{v}</p>)}
        {Object.entries(item.answer || {}).filter(([k]) => !(item.answer_format || []).some((a) => a.id === k) && (item.answer_format || []).length > 0)
          .map(([k, v]) => v ? <p key={k} className="whitespace-pre-wrap text-sm text-gray-700">Working: {v}</p> : null)}
      </div>
      <div className="rounded border border-gray-200 p-3 text-sm" data-testid="trial-scheme">
        <div className="mb-1 text-xs font-semibold uppercase text-gray-600">Mark scheme</div>
        <ul className="list-disc space-y-0.5 pl-5">
          {(scheme.points || []).map((p) => <li key={p.id}>{p.answer} <span className="text-gray-500">({p.marks} mark{p.marks === 1 ? '' : 's'})</span></li>)}
        </ul>
        {(scheme.partial_credit || []).length > 0 && (
          <ul className="mt-1 list-disc pl-5 text-gray-700">
            {scheme.partial_credit.map((p, i) => <li key={i}>Partial credit ({p.marks}): {p.description}</li>)}
          </ul>
        )}
        {scheme.levels && <pre className="mt-1 whitespace-pre-wrap text-xs text-gray-700">{typeof scheme.levels === 'string' ? scheme.levels : JSON.stringify(scheme.levels, null, 2)}</pre>}
        {scheme.notes && <p className="mt-1 text-gray-700">Notes: {typeof scheme.notes === 'string' ? scheme.notes : JSON.stringify(scheme.notes)}</p>}
      </div>
    </div>
  );
}
