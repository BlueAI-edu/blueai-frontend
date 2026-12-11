import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { BankPageHeader } from '@/components/bank/BankPageHeader';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { Button } from '@/components/ui/button';
import { BankQuestionView } from '@/components/bank/BankQuestionView';
import { DeclarationForm } from '@/components/bank/DeclarationForm';
import { MakeVariantPanel } from '@/components/bank/MakeVariantPanel';
import { DeclarationList, PublicationGate, SimilarityResults } from '@/components/bank/Originality';
import { bankAdminApi } from '@/services/api';
import { handleApiError, showSuccess } from '@/lib/handle-error';
import { bankLabel } from '@/pages/BankReviewQueuePage';

/**
 * Originality and publication for one question version (QB-04), for the
 * administrators of its bank. Declare the question's origin, see every reason
 * the publication gate gives, and run the similarity check. Reviewers record
 * similarity decisions on the review page. School administrators can ask
 * BlueAI to take a school-authored original into the shared bank.
 */

const FLAG_LABELS = {
  scenario_original: 'Scenario original', data_original: 'Data original', diagrams_original: 'Diagrams original',
  wording_original: 'Wording original', mark_scheme_original: 'Mark scheme original',
  past_paper_used_for_drafting: 'Past paper used for drafting', third_party_bank_used: 'Another question bank used',
};
const ORIGIN_LABELS = {
  bank_original: 'BlueAI original', school_original: 'School’s own work', licensed_upload: 'Licensed upload',
};

function Section({ title, children, testId }) {
  return (
    <section className="rounded-lg bg-white p-4 shadow" data-testid={testId}>
      <h3 className="mb-3 font-semibold text-gray-900">{title}</h3>
      {children}
    </section>
  );
}

function PromotionRequest({ versionId, onDone }) {
  const [confirmation, setConfirmation] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    bankAdminApi.getPromotions().then((r) => setConfirmation(r.data.confirmation)).catch((e) => handleApiError(e, 'Promotions could not be loaded'));
  }, []);
  const send = async () => {
    setBusy(true);
    try {
      await bankAdminApi.requestPromotion({ version_id: versionId, confirmation, notes: notes.trim() || null });
      showSuccess('Request sent. A BlueAI administrator decides; an accepted copy is checked again before anyone sees it.');
      onDone();
    } catch (e) {
      handleApiError(e, 'The request could not be sent');
    } finally {
      setBusy(false);
    }
  };
  if (!confirmation) return null;
  return (
    <div className="space-y-2 text-sm" data-testid="promotion-request">
      <p className="text-gray-700">
        Ask BlueAI to add a copy of this question to the shared bank. The copy is checked for originality and similarity, and
        reviewed, before teachers in other schools can see it. Your school’s question is not changed.
      </p>
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} data-testid="promotion-confirm" />
        {confirmation}
      </label>
      <input aria-label="Promotion notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)"
             className="w-full rounded border border-gray-300 px-2 py-1 text-sm" />
      <Button size="sm" disabled={!agreed || busy} onClick={send} data-testid="promotion-send">Ask BlueAI to add it</Button>
    </div>
  );
}

export function BankOriginalityPage({ user }) {
  const { versionId } = useParams();
  const navigate = useNavigate();
  const [view, setView] = useState(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await bankAdminApi.getOriginality(versionId);
      setView(res.data);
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
  if (missing || !view) {
    return (
      <div className="min-h-screen bg-gray-50">
        <BankPageHeader user={user} />
        <p className="mx-auto max-w-3xl px-6 py-16 text-gray-700" data-testid="originality-not-found">
          This question is not in a bank you manage.
        </p>
      </div>
    );
  }

  const { version, question, publication: gate, origin } = view;
  const shared = version.scope_key === 'shared';
  const current = (view.declarations || []).find((d) => d.id === view.effective_declaration_id);
  const flags = view.source_originality || {};
  const hold = view.lifecycle?.publication_hold;
  const canPromote = !shared && origin?.class === 'school_original' && ['school_admin', 'admin'].includes(user?.role);

  return (
    <div className="min-h-screen bg-gray-50">
      <BankPageHeader user={user} />
      <div className="mx-auto max-w-7xl px-6 py-6">
        <button onClick={() => navigate(-1)} className="mb-3 flex items-center gap-1 text-sm text-blue-700 hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
        </button>
        <div className="mb-4">
          <h2 className="text-2xl font-bold text-gray-900">
            {version.question_id} <span className="text-gray-500">version {version.version_seq}</span>
          </h2>
          <p className="text-sm text-gray-600">
            {bankLabel(version.scope_key)} · {ORIGIN_LABELS[origin?.class] || origin?.class}
            {origin?.licence?.licensor ? ` from ${origin.licence.licensor}` : ''}
            {origin?.inferred ? ' (imported before origins were recorded)' : ''}
          </p>
          {hold && <p className="mt-1 text-sm font-medium text-amber-800" data-testid="held-label">{view.lifecycle.workflow_label}</p>}
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <div className="space-y-4 lg:col-span-3">
            <Section title="The question"><BankQuestionView question={question} versionId={version.id} showScheme getAsset={bankAdminApi.getAsset} /></Section>
            <MakeVariantPanel versionId={version.id} />
            {view.can_declare && (
              <Section title={current ? 'Correct the declaration' : 'Record the originality declaration'} testId="declare-panel">
                <DeclarationForm key={formKey} contentHash={version.content_hash} previous={current} busy={busy}
                                 hasFigures={(question?.figures || []).some((f) => !f.decorative)}
                                 onSubmit={(payload) => act(() => bankAdminApi.declare(version.id, payload), 'Declaration recorded under your name.')
                                   .then((ok) => ok && setFormKey((k) => k + 1))} />
              </Section>
            )}
          </div>
          <div className="space-y-4 lg:col-span-2">
            <Section title="Publication to the shared bank" testId="gate-panel">
              <PublicationGate decision={gate} isShared={shared} />
            </Section>
            <Section title="What the question file says" testId="source-claims">
              <ul className="grid gap-0.5 text-sm sm:grid-cols-2">
                {Object.keys(FLAG_LABELS).map((k) => (
                  <li key={k}>{FLAG_LABELS[k]}: <span className="font-medium">{flags[k] === true ? 'yes' : flags[k] === false ? 'no' : 'not stated'}</span></li>
                ))}
              </ul>
              {view.source_provenance?.origin_note && (
                <p className="mt-2 text-sm text-gray-700" data-testid="origin-note">Origin note: {view.source_provenance.origin_note}</p>
              )}
              <p className="mt-2 text-xs text-gray-600">These are claims in the file. The declaration below is the record, and the two are compared.</p>
            </Section>
            <Section title="Declarations" testId="declarations-panel">
              <DeclarationList declarations={view.declarations} effectiveId={view.effective_declaration_id} busy={busy}
                               onWithdraw={view.can_declare ? (id, notes) => act(() => bankAdminApi.withdrawDeclaration(id, notes), 'Declaration withdrawn.') : undefined} />
            </Section>
            <Section title="Similarity check" testId="similarity-panel">
              <SimilarityResults results={view.similarity} decisions={view.similarity_decisions} />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {view.can_run_similarity && (
                  <Button size="sm" variant="outline" disabled={busy} data-testid="run-similarity"
                          onClick={() => act(() => bankAdminApi.runSimilarity(version.id), 'Similarity check recorded.')}>
                    Run the check again
                  </Button>
                )}
                <span className="text-xs text-gray-600">Reviewers of this bank record whether a possible match is a copy, on the review page.</span>
              </div>
            </Section>
            {canPromote && (
              <Section title="Share with BlueAI" testId="promotion-panel">
                <PromotionRequest versionId={version.id} onDone={load} />
              </Section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default BankOriginalityPage;
