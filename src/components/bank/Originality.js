import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

/**
 * Originality display pieces (QB-04): the publication gate's reasons, similarity
 * results for reviewers, and recorded declarations. The server decides every
 * rule; these components only show what it returned.
 *
 * Wording rule: a declaration and a similarity check are evidence, not proof.
 * The UI says "declared original, checked for similarity" and never claims more.
 */

export const STATEMENT =
  'Declared original, checked for similarity. Declarations and similarity checks are evidence, not proof of originality.';

export const LIMITATION =
  'This check compares wording, numbers and context with the material BlueAI is permitted to hold. It does not detect ' +
  'paraphrase, translation or copied images, and it only knows the material it holds. "No match found" is not evidence ' +
  'that a question is original.';

export const REASON_TITLES = {
  DECLARATION_MISSING: 'No originality declaration yet',
  DECLARATION_INCOMPLETE: 'The declaration is incomplete',
  DECLARATION_CONTRADICTS_C1: 'The declaration disagrees with the question file',
  DECLARATION_CONTRADICTS_C2: 'The question file names a basis the declaration does not list',
  DECLARATION_CONTRADICTS_C3: 'Past-paper use does not match',
  DECLARATION_CONTRADICTS_C4: 'Third-party bank use does not match',
  DECLARATION_CONTRADICTS_C5: 'AI use does not match',
  DECLARATION_CONTRADICTS_C6: 'The author does not match',
  DECLARATION_CONTRADICTS_C7: 'The declaration is inconsistent',
  SOURCE_NOT_PERMITTED_FOR_SHARED: 'Not allowed in the shared bank',
  SIMILARITY_NOT_RUN: 'The similarity check has not run',
  SIMILARITY_REVIEW_PENDING: 'A possible match needs a reviewer’s decision',
  SIMILARITY_COPY_DETECTED: 'Copy detected',
  SIMILARITY_CONFIRMED_COPY: 'A reviewer confirmed a copy',
  MATCHES_SCHOOL_PRIVATE_CONTENT: 'Resembles school-private content',
  LICENSED_CONTENT_NEVER_SHARED: 'Licensed school content',
  PROMOTION_REQUIRED: 'A school question needs a promotion request',
  ORIGIN_NOT_ALLOWED_IN_SHARED: 'Origin not allowed in the shared bank',
  CHECK_NOT_PASSED: 'The automatic check has not passed',
  REJECTED_IN_REVIEW: 'Rejected in expert review',
};

const CATEGORY_LABELS = {
  declaration: 'Declaration', rights: 'Rights', similarity: 'Similarity check', scope: 'Bank boundary',
  check: 'Automatic check', review: 'Expert review',
};
const HOLDING = ['declaration', 'rights', 'similarity', 'scope'];

export const OUTCOME_LABELS = {
  no_match_found: 'No match found',
  doubtful: 'Possible match: needs a decision',
  copy_detected: 'Copy detected',
};
const OUTCOME_STYLE = {
  no_match_found: 'border-gray-200 bg-gray-50 text-gray-800',
  doubtful: 'border-amber-300 bg-amber-50 text-amber-900',
  copy_detected: 'border-red-300 bg-red-50 text-red-800',
};

const pct = (n) => `${Math.round((n || 0) * 100)}%`;
const day = (s) => (s || '').slice(0, 10);

export function StatementNote({ className = '' }) {
  return <p className={`text-xs text-gray-600 ${className}`} data-testid="originality-statement">{STATEMENT}</p>;
}

export function LimitationNote({ text, className = '' }) {
  return (
    <p className={`rounded bg-gray-50 p-2 text-xs text-gray-700 ${className}`} data-testid="similarity-limitation">
      <span className="font-medium">What this check cannot do. </span>{text || LIMITATION}
    </p>
  );
}

/** The gate's answer for one version: may it be published in the shared bank, and every reason why not. */
export function PublicationGate({ decision, isShared = true }) {
  if (!decision) return null;
  const reasons = decision.reasons || [];
  return (
    <div data-testid="publication-gate">
      {decision.allow ? (
        <p className="rounded border border-green-300 bg-green-50 p-3 text-sm text-green-900" data-testid="gate-allow">
          Nothing blocks publication in the shared bank.
        </p>
      ) : (
        <>
          <p className="mb-2 text-sm text-gray-800" data-testid="gate-deny">
            {isShared
              ? `This version cannot be published in the shared bank yet (${reasons.length} reason${reasons.length === 1 ? '' : 's'}).`
              : 'School questions are not held. This shows what would stop the question entering the shared bank.'}
          </p>
          <ul className="space-y-2">
            {reasons.map((r, i) => (
              <li key={`${r.code}-${i}`} className="rounded border border-gray-200 p-2 text-sm" data-testid={`gate-reason-${r.code}`}>
                <div className="font-medium text-gray-900">
                  {REASON_TITLES[r.code] || r.code}
                  <span className="ml-2 text-xs font-normal text-gray-500">
                    {CATEGORY_LABELS[r.category] || r.category}
                    {isShared && HOLDING.includes(r.category) ? ' · keeps the question in draft' : ''}
                  </span>
                </div>
                <p className="mt-0.5 text-gray-700">{r.message}</p>
              </li>
            ))}
          </ul>
        </>
      )}
      <StatementNote className="mt-2" />
    </div>
  );
}

function MatchRow({ match }) {
  return (
    <li className="rounded border border-gray-200 p-2 text-sm" data-testid="similarity-match">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium text-gray-900">
          {match.target_kind === 'corpus' ? `Reference: ${match.target_label}` : match.target_label}
          {match.exact_content_match ? ' · identical content' : ''}
        </span>
        <span className="text-xs text-gray-600">{OUTCOME_LABELS[match.outcome] || match.outcome}</span>
      </div>
      <p className="mt-0.5 text-xs text-gray-600" data-testid="similarity-scores">
        Wording {pct(match.scores?.wording)} · Numbers {pct(match.scores?.data)} · Context {pct(match.scores?.scenario)}
        {match.structure_equal ? ' · same structure' : ''}
      </p>
      {(match.spans || []).length > 0 && (
        <div className="mt-1">
          <p className="text-xs text-gray-500">Matching passages in this question:</p>
          <ul className="mt-0.5 space-y-0.5">
            {match.spans.slice(0, 8).map((s, i) => (
              <li key={`${s.path}-${s.start}-${i}`} className="text-xs">
                <span className="font-mono text-gray-500">{s.path}</span>{' '}
                <mark className="rounded bg-amber-100 px-0.5 text-gray-900">{s.text}</mark>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

function DecisionForm({ onDecide, busy }) {
  const [decision, setDecision] = useState('cleared_not_a_copy');
  const [notes, setNotes] = useState('');
  return (
    <div className="mt-2 rounded border border-gray-200 p-2" data-testid="similarity-decision-form">
      <p className="mb-1 text-xs text-gray-700">Record whether this is a copy. Your decision and reason are kept with your name.</p>
      <select aria-label="Similarity decision" value={decision} onChange={(e) => setDecision(e.target.value)}
              className="rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-900">
        <option value="cleared_not_a_copy">Not a copy</option>
        <option value="confirmed_copy">This is a copy</option>
      </select>
      <Textarea className="mt-2" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Reason for the decision"
                placeholder="Reason (required)" />
      <Button size="sm" className="mt-2" variant="outline" disabled={busy || !notes.trim()} data-testid="similarity-decide"
              onClick={() => onDecide(decision, notes.trim()).then((ok) => ok && setNotes(''))}>
        Record decision
      </Button>
    </div>
  );
}

/** Similarity results for a version, newest first. `onDecide(resultId, decision, notes)` returns a promise of success. */
export function SimilarityResults({ results = [], decisions = [], canDecide = false, onDecide, busy = false }) {
  const ordered = [...results].reverse();
  const latestId = ordered[0]?.id;
  return (
    <div data-testid="similarity-results">
      {ordered.length === 0 && <p className="text-sm text-gray-600">The similarity check has not run on this version.</p>}
      <ul className="space-y-3">
        {ordered.map((r) => {
          const mine = decisions.filter((d) => d.result_id === r.id);
          return (
            <li key={r.id} className={`rounded border p-3 ${OUTCOME_STYLE[r.outcome] || ''}`} data-testid={`similarity-result-${r.id}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">{OUTCOME_LABELS[r.outcome] || r.outcome}</span>
                <span className="text-xs">
                  Checked {day(r.ran_at)} against {r.targets_compared ?? 0} item{r.targets_compared === 1 ? '' : 's'} · thresholds {r.thresholds_version}
                </span>
              </div>
              {(r.matches || []).length > 0 && <ul className="mt-2 space-y-2 bg-white">{r.matches.map((m, i) => <MatchRow key={i} match={m} />)}</ul>}
              {mine.map((d) => (
                <p key={d.id} className="mt-2 text-xs" data-testid="similarity-decision">
                  {d.decision === 'confirmed_copy' ? 'Confirmed as a copy' : 'Recorded as not a copy'} by {d.reviewer?.name} on {day(d.recorded_at)}: {d.notes}
                </p>
              ))}
              {canDecide && r.id === latestId && r.outcome !== 'no_match_found' && mine.length === 0 && (
                <DecisionForm busy={busy} onDecide={(decision, notes) => onDecide(r.id, decision, notes)} />
              )}
            </li>
          );
        })}
      </ul>
      <LimitationNote className="mt-3" text={ordered[0]?.limitation} />
    </div>
  );
}

const STATUS_LABELS = { original: 'original', adapted: 'adapted', copied: 'copied', licensed: 'licensed', none: 'none' };
const ELEMENT_LABELS = { scenario: 'Scenario', data: 'Data', wording: 'Wording', diagrams: 'Diagrams', mark_scheme: 'Mark scheme' };

/** Recorded declarations, newest first. `onWithdraw(id, notes)` is optional. */
export function DeclarationList({ declarations = [], effectiveId, onWithdraw, busy = false }) {
  const declared = declarations.filter((d) => d.kind === 'declare').reverse();
  const [withdrawing, setWithdrawing] = useState(null);
  const [notes, setNotes] = useState('');
  if (declared.length === 0) return <p className="text-sm text-gray-600" data-testid="no-declarations">No declaration has been recorded.</p>;
  return (
    <ul className="space-y-3" data-testid="declarations">
      {declared.map((d) => (
        <li key={d.id} className={`rounded border p-3 text-sm ${d.withdrawn ? 'border-gray-200 text-gray-400' : 'border-gray-300'}`}
            data-testid={`declaration-${d.id}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-medium">
              Declared by {d.declared_by?.name} on {day(d.declared_at)}{d.basis === 'backfill' ? ' (backfill)' : ''}
              {d.id === effectiveId ? ' · current' : ''}{d.withdrawn ? ' · withdrawn' : ''}
            </span>
          </div>
          <p className="mt-1">
            Author: {d.author?.name}{d.author?.organisation ? ` (${d.author.organisation})` : ''} · AI use: {d.ai_use?.level}
            {d.ai_use?.description ? ` (${d.ai_use.description})` : ''}
          </p>
          <p className="mt-0.5">
            Sources: {(d.sources || []).map((s) => (s.kind === 'none' ? 'none' : `${s.description} (${s.kind.replace(/_/g, ' ')}, rights: ${s.rights})`)).join('; ')}
          </p>
          <ul className="mt-1 grid gap-0.5 sm:grid-cols-2">
            {Object.keys(ELEMENT_LABELS).map((k) => (
              <li key={k} className="text-xs">
                <span className="font-medium">{ELEMENT_LABELS[k]}:</span> {STATUS_LABELS[d.elements?.[k]?.status] || '–'}. {d.elements?.[k]?.evidence}
              </li>
            ))}
          </ul>
          {onWithdraw && !d.withdrawn && withdrawing !== d.id && (
            <button className="mt-1 text-xs text-blue-700 hover:underline" onClick={() => setWithdrawing(d.id)}>Withdraw</button>
          )}
          {withdrawing === d.id && (
            <div className="mt-1 flex gap-2">
              <input aria-label="Reason for withdrawing" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Why?"
                     className="flex-1 rounded border border-gray-300 px-2 py-1 text-xs" />
              <Button size="sm" variant="outline" disabled={busy || !notes.trim()}
                      onClick={() => onWithdraw(d.id, notes.trim()).then((ok) => { if (ok) { setWithdrawing(null); setNotes(''); } })}>
                Withdraw
              </Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
