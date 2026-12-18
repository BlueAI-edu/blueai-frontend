/**
 * The bank coverage report (QB-10), rendered from GET /admin/bank/coverage. Display only: every number,
 * denominator and shortage comes from the server's one engine (services/bank/coverage.py), so this page
 * and the script's Markdown never disagree. Shortages come first; long per-question tables are folded.
 */

export const SECTIONS = [
  ['shortages', 'Shortages'], ['totals', 'Totals'], ['status', 'Status'], ['ao', 'Assessment objectives'],
  ['tier', 'Demand and tier'], ['maths', 'Maths'], ['spec', 'Spec points'], ['knowledge', 'Knowledge'],
  ['practical', 'Practical work'], ['modalities', 'Answer types and figures'], ['completeness', 'Completeness'],
  ['facility', 'Demand and facility'],
];

const TIER_LABEL = { foundation: 'Foundation', both: 'Both tiers', higher: 'Higher' };
const FLAG_LABEL = { checked: 'Checked', reviewed: 'Reviewed', trialled: 'Trialled', calibrated: 'Calibrated', verified: 'Verified' };

export const share = (marks, percent, total) => (percent === null || percent === undefined ? `${marks} of ${total}` : `${marks} of ${total} (${percent}%)`);
const list = (items) => (items && items.length ? items.join(', ') : '–');
const dash = (v) => (v === null || v === undefined || v === '' ? '–' : v);

function Section({ id, title, children, note }) {
  return (
    <section id={`coverage-${id}`} className="scroll-mt-6 rounded-lg bg-white p-6 shadow" data-testid={`coverage-section-${id}`}>
      <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
      {note && <p className="mt-1 max-w-4xl text-sm text-gray-600">{note}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function Table({ headers, rows, testId, numeric = [] }) {
  if (!rows.length) return <p className="text-sm text-gray-500">None.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm" data-testid={testId}>
        <thead className="border-b text-gray-600">
          <tr>{headers.map((h, i) => <th key={h} className={`px-3 py-2 font-medium ${numeric.includes(i) ? 'text-right' : ''}`}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-b align-top last:border-0">
              {r.map((c, ci) => <td key={ci} className={`px-3 py-2 ${numeric.includes(ci) ? 'text-right tabular-nums' : ''}`}>{dash(c)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Fold({ summary, children, testId }) {
  return (
    <details className="rounded border border-gray-200" data-testid={testId}>
      <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium text-blue-700">{summary}</summary>
      <div className="border-t border-gray-200 p-3">{children}</div>
    </details>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div className="rounded border border-gray-200 px-4 py-3">
      <div className="text-2xl font-semibold tabular-nums text-gray-900">{value}</div>
      <div className="text-sm text-gray-600">{label}</div>
      {sub && <div className="text-xs text-gray-500">{sub}</div>}
    </div>
  );
}

function Items({ items }) {
  if (!items || !items.length) return '–';
  if (items.length <= 8) return items.join(', ');
  return (
    <details>
      <summary className="cursor-pointer text-blue-700">{items.length} items</summary>
      <span className="text-gray-700">{items.join(', ')}</span>
    </details>
  );
}

function Basis({ basis }) {
  const target = basis === 'pilot target';
  return (
    <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${target ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-700'}`}>
      {target ? 'Pilot target' : 'Coverage rule'}
    </span>
  );
}

export function CoverageHeader({ report }) {
  const h = report.header;
  return (
    <div className="space-y-2 text-sm text-gray-700" data-testid="coverage-header">
      <p className="rounded border border-blue-200 bg-blue-50 px-3 py-2 font-medium text-blue-900" data-testid="coverage-statement">{h.statement}</p>
      <p>
        {h.source === 'pack' ? 'From a pack folder' : 'From the bank’s current versions'}, generated {new Date(h.generated_at).toLocaleString()}.
        {' '}Report {h.report_version} · checker {h.checker_version} · capabilities {h.capabilities_version} · settings v{h.config?.version}
        {' '}· schema {Object.entries(h.schema_versions || {}).map(([k, v]) => `${k} (${v})`).join(', ')}
      </p>
      <p className="break-all text-xs text-gray-500">Corpus digest <span className="font-mono">{h.corpus_digest}</span></p>
      <p className="text-xs text-gray-500">
        Reference sets: {(h.reference_sets || []).map((s) => `${s.kind} ${s.path} (${s.source_version})`).join('; ') || 'none'}
      </p>
      {report.excluded?.count > 0 && (
        <p className="text-xs text-gray-600" data-testid="coverage-excluded">
          Not counted: {report.excluded.questions.map((q) => `${q.question_id} (${q.workflow})`).join(', ')}.
        </p>
      )}
    </div>
  );
}

export function CoverageReport({ report }) {
  const t = report.totals;
  const s = report.status;
  const m = report.maths;
  const k = report.knowledge;
  const total = t.marks;
  return (
    <div className="space-y-6">
      <nav aria-label="Report sections" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {SECTIONS.map(([id, label]) => <a key={id} href={`#coverage-${id}`} className="text-blue-700 hover:underline">{label}</a>)}
      </nav>

      <Section id="shortages" title={`Shortages (${report.shortages.length})`}
               note="A brief for authors of original BlueAI content. Pilot targets are planning targets, not subject rules. The report writes nothing and promotes nothing; enrichment knowledge never raises a shortage.">
        <Table testId="coverage-shortages" headers={['Area', 'Measure', 'Value', 'Target or threshold', 'Basis', 'Questions or items']}
               rows={report.shortages.map((x) => [x.area, x.measure, String(x.value), x.target_or_threshold, <Basis basis={x.basis} />, <Items items={x.items} />])} />
      </Section>

      <Section id="totals" title="Totals" note="Every current version counts, variants included. Variant families group a question with its variants.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Questions" value={t.questions} />
          <Stat label="Variant families" value={t.families} />
          <Stat label="Parts" value={t.parts} />
          <Stat label="Marks" value={t.marks} />
          <Stat label="Original questions" value={t.root_questions} sub="not variants" />
          <Stat label="Marks on originals" value={t.root_marks} />
        </div>
        <p className="text-sm text-gray-700" data-testid="coverage-families">
          Variant families: {t.variant_families.length ? t.variant_families.map((f) => `${f.root} ← ${f.variants.join(', ')}`).join('; ') : 'none'}.
        </p>
        <p className="text-sm text-gray-700">
          Declared totals that differ from their parts: {t.declared_total_mismatches.length}. Parts whose mark points do not add up: {t.point_sum_mismatches.length}.
        </p>
      </Section>

      <Section id="status" title="Status" note={s.available ? 'Worked out from review records. What the question files claim is shown separately and never counted.' : null}>
        {s.available ? (
          <>
            <Table testId="coverage-status" numeric={[1, 2]} headers={['Status', 'Questions', 'Marks']}
                   rows={Object.entries(s.flags).map(([f, v]) => [FLAG_LABEL[f] || f, `${v.questions} of ${s.denominator_questions}`, v.marks])} />
            <p className="text-sm text-gray-700">
              Workflow: {Object.entries(s.workflow).map(([w, n]) => `${w} ${n}`).join(', ')}. Cannot be assigned as they stand: {s.assignment_blocked.questions} questions ({s.assignment_blocked.marks} marks).
              {' '}Last checked by an older checker than {s.stale_check.current_checker}: {s.stale_check.count}.
            </p>
            {s.calibration && (
              <p className="text-sm text-gray-700" data-testid="coverage-calibration">
                Trials: {s.calibration.trialled.questions} trialled, {s.calibration.calibrated.questions} calibrated,{' '}
                {s.calibration.calibration_stale.questions} calibrated with an earlier marker, {s.calibration.calibration_failed.questions} failed calibration.
              </p>
            )}
          </>
        ) : <p className="text-sm text-gray-700">{s.reason}</p>}
        <p className="text-sm text-gray-500" data-testid="coverage-source-says">
          {s.source_says.label} {Object.entries(s.source_says.counts).map(([c, n]) => `${c}: ${n}`).join(', ')}.
        </p>
      </Section>

      <Section id="ao" title="Assessment objectives" note={`${report.ao.target_label || 'Targets'}. Shares are of ${report.ao.denominator} marks.`}>
        <Table testId="coverage-ao" numeric={[1, 2, 3, 4]} headers={['AO', 'Marks', 'Share', 'Target', 'Gap']}
               rows={report.ao.rows.map((r) => [r.key, r.marks, `${r.percent}%`, r.target === null || r.target === undefined ? '–' : `${r.target}%`,
                 r.gap === null || r.gap === undefined ? '–' : `${r.gap > 0 ? '+' : ''}${r.gap} points`])} />
      </Section>

      <Section id="tier" title="Demand and tier" note={report.tier.note}>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="min-w-0">
            <h4 className="mb-2 text-sm font-semibold text-gray-800">{report.demand.label}</h4>
            <Table numeric={[1, 2]} headers={['Band', 'Marks', 'Share']} rows={report.demand.rows.map((r) => [r.key, r.marks, `${r.percent}%`])} />
          </div>
          <div className="min-w-0">
            <h4 className="mb-2 text-sm font-semibold text-gray-800">Tier (of {report.tier.denominator} marks)</h4>
            <Table testId="coverage-tier" numeric={[1, 2, 3, 4, 5]} headers={['Tier', 'Marks', 'Share', 'AO1', 'AO2', 'AO3']}
                   rows={report.tier.rows.map((r) => [TIER_LABEL[r.key] || r.key, r.marks, `${r.percent}%`,
                     ...['AO1', 'AO2', 'AO3'].map((a) => report.tier.ao_by_tier[r.key]?.[a] || 0)])} />
          </div>
        </div>
      </Section>

      <Section id="maths" title="Maths" note={`${m.by_rule.basis} (${m.by_rule.rule_types.join(', ')}). The other counts are cross-checks.`}>
        <p className="text-sm font-medium text-gray-900" data-testid="coverage-maths">Maths marks: {share(m.by_rule.marks, m.by_rule.percent, m.denominator)}</p>
        <Table numeric={[1, 2]} headers={['Cross-check', 'Marks', 'Share']} rows={m.cross_checks.map((c) => [c.key, c.marks, `${c.percent}%`])} />
        <Fold summary={`Disagreements between marking rules and skill labels (${m.disagreements.length})`}>
          <Table headers={['Question', 'Part', 'Marks', 'Maths marks by rule', 'MS codes', 'Labels', 'Issue']}
                 rows={m.disagreements.map((d) => [d.question_id, d.part, d.marks, d.maths_marks_by_rule, list(d.ms_codes), list(d.labels), d.issue])} />
        </Fold>
      </Section>

      <Section id="spec" title="Spec points" note={`${report.spec_points.note} Sum of incidences: ${report.spec_points.incidence_total} (total marks ${total}).`}>
        <Table testId="coverage-spec" numeric={[2, 3, 4, 5, 6, 7]}
               headers={['Spec point', 'Summary', 'Questions', 'Marks (incidence)', 'Open to Foundation', 'Open to Higher', 'AO3 marks', 'Foundation / both / Higher marks']}
               rows={report.spec_points.rows.map((r) => [
                 <span className="whitespace-nowrap font-mono">{r.ref}</span>,
                 <span>{r.summary || 'Not in the reference data'}{r.flags.includes('required_practical') && <span className="ml-1 text-xs text-gray-500">(required practical)</span>}
                   {r.flags.includes('physics_only') && <span className="ml-1 text-xs text-gray-500">(physics only)</span>}
                   {r.cross_topic && <span className="ml-1 text-xs text-gray-500">(cross-topic)</span>}</span>,
                 r.questions, r.marks_incidence, r.open_to_foundation, r.open_to_higher, r.ao3_marks,
                 `${r.marks_by_tier.foundation} / ${r.marks_by_tier.both} / ${r.marks_by_tier.higher}`])} />
      </Section>

      <Section id="knowledge" title="Knowledge" note={`${k.rule} ${k.note}`}>
        <p className="text-sm font-medium text-gray-900" data-testid="coverage-knowledge">
          Core knowledge items assessed directly: {k.core_assessed} of {k.core_total}.
          {k.core_prerequisite_only.length > 0 && ` Linked only as a prerequisite: ${k.core_prerequisite_only.join(', ')}.`}
          {k.core_not_linked.length > 0 && ` Not linked: ${k.core_not_linked.join(', ')}.`}
        </p>
        <div>
          <h4 className="mb-2 text-sm font-semibold text-gray-800">Enrichment (not counted as gaps)</h4>
          <Table testId="coverage-enrichment" headers={['Item', 'Spec', 'Statement', 'Reason', 'Source']}
                 rows={k.enrichment.map((e) => [e.atom, e.spec_ref, e.statement, e.reason, e.source])} />
        </div>
        <Fold testId="coverage-prerequisites" summary={`Probable prerequisite links for a reviewer to confirm (${k.prerequisite_links.length})`}>
          <Table headers={['Question', 'Part', 'Item', 'Item’s spec point', 'Question’s spec tags']}
                 rows={k.prerequisite_links.map((x) => [x.question_id, x.part, x.atom, x.atom_spec_ref, list(x.question_spec_refs)])} />
        </Fold>
        <Fold summary={`Every knowledge item (${k.atoms.length})`}>
          <Table numeric={[3, 4, 5, 6]} headers={['Item', 'Spec', 'Core', 'Assessed parts', 'Assessed marks', 'Prerequisite parts', 'Prerequisite marks']}
                 rows={k.atoms.map((a) => [a.atom, a.spec_ref, a.core ? 'Core' : 'Enrichment', a.assessed_parts, a.assessed_marks, a.prerequisite_parts, a.prerequisite_marks])} />
        </Fold>
      </Section>

      <Section id="practical" title="Practical work" note={report.practical.basis}>
        <p className="text-sm text-gray-700">
          Required-practical spec points: {list(report.practical.required_practical_spec_points)}. Questions considered: {report.practical.questions_considered.length}.
        </p>
        <Table testId="coverage-practical" numeric={[1, 2]} headers={['Stage', 'Parts', 'Marks', 'Parts (inferred)']}
               rows={Object.entries(report.practical.stages).map(([stage, v]) => [stage[0].toUpperCase() + stage.slice(1), v.parts, v.marks,
                 <Items items={v.items.map((x) => `${x.question_id} (${x.part})`)} />])} />
      </Section>

      <Section id="modalities" title="Answer types and figures" note={report.modalities.note}>
        <Table testId="coverage-modalities" numeric={[2, 3]} headers={['Answer type', 'Status', 'Parts', 'Marks']}
               rows={report.modalities.rows.map((r) => [r.type, r.status === 'adaptation_required' ? 'adaptation required' : r.status, r.parts, r.marks])} />
        <p className="text-sm text-gray-700">
          Questions with a part that cannot be assigned as it stands: {report.modalities.questions.length} ({report.modalities.not_supported_marks} marks)
          {report.modalities.questions.length > 0 && `: ${report.modalities.questions.map((q) => `${q.question_id} (${q.parts.map((p) => `${p.part}: ${p.types.join('/')}`).join('; ')})`).join(', ')}`}.
        </p>
        <p className="text-sm text-gray-700" data-testid="coverage-figures">
          {report.figures.total} figures ({Object.entries(report.figures.by_kind).map(([kind, n]) => `${kind.replace(/_/g, ' ')} ${n}`).join(', ')}).
          {' '}Interactive: {report.figures.interactive.length}. Missing files: {report.figures.missing_files.length}. Missing alt text: {report.figures.missing_alt_text.length}. {report.figures.alt_text_rule}
        </p>
        {report.figures.missing_files.length > 0 && (
          <Table headers={['Question', 'Figure', 'Field', 'Path']} rows={report.figures.missing_files.map((x) => [x.question_id, x.figure, x.field, x.path])} />
        )}
      </Section>

      <Section id="completeness" title="Completeness" note={[report.completeness.rule, report.completeness.check_note].filter(Boolean).join(' ')}>
        <p className="text-sm font-medium text-gray-900">Complete: {report.completeness.complete} of {report.completeness.of}.</p>
        <Fold summary="Every question">
          <Table numeric={[3, 4, 5, 6, 7, 8, 9]}
                 headers={['Question', 'Check', 'Checker', 'Errors', 'Warnings', 'Unsupported marks', 'Missing figures', 'Missing alt text', 'Review notes', 'Parts without worked solution', 'Complete']}
                 rows={report.completeness.rows.map((x) => [x.question_id, x.check_outcome, x.checker_version, x.errors, x.warnings, x.unsupported_marks,
                   x.missing_figures, x.missing_alt_text, x.review_notes, x.parts_without_worked_solution, x.complete ? 'Yes' : 'No'])} />
        </Fold>
        <p className="text-sm text-gray-700" data-testid="coverage-roles">
          Roles: {Object.entries(report.roles.counts).map(([r, n]) => `${r} ${n}`).join(', ')}. Follow-up questions: {report.roles.follow_up_questions}.
          {' '}Priority objectives: {report.roles.follow_up_priorities.map((p) => p.objective).join(', ') || 'none'}. {report.roles.note}
        </p>
      </Section>

      <Section id="facility" title="Estimated demand and empirical facility" note={report.demand_facility.note}>
        <Fold summary="Every question" testId="coverage-facility">
          <Table numeric={[3, 4]} headers={['Question', 'Estimated demand (marks by band)', 'Demand source', 'Trial records', 'Calibration records', 'Empirical facility', 'Per part (n)']}
                 rows={report.demand_facility.rows.map((x) => [x.question_id, Object.entries(x.estimated_demand).map(([b, n]) => `${b} ${n}`).join(', '),
                   x.demand_source, x.trial_records, x.calibration_records,
                   x.empirical_facility === null || x.empirical_facility === undefined ? 'No trial data'
                     : <span title={x.facility_note}>{`${Math.round(x.empirical_facility * 1000) / 10}%`}{x.empirical && !x.empirical.marker_current ? ' (earlier marker)' : ''}</span>,
                   x.empirical ? x.empirical.parts.map((p) => `(${p.part_label}) ${p.facility === null || p.facility === undefined ? '–' : `${Math.round(p.facility * 1000) / 10}%`} n ${p.n}`).join('; ') : ''])} />
        </Fold>
      </Section>
    </div>
  );
}

export default CoverageReport;
