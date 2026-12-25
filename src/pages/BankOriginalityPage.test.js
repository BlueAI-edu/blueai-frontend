import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { adminApi, bankAdminApi, bankReviewApi } from '@/services/api';
import { BankOriginalityPage } from './BankOriginalityPage';
import { BankReviewDetailPage } from './BankReviewDetailPage';
import { BankOriginalityPanel } from '@/components/bank/BankOriginalityPanel';

jest.mock('@/components/Navbar', () => ({ Navbar: () => <nav data-testid="navbar" /> }));
jest.mock('@/services/api', () => ({
  bankApi: { getAsset: jest.fn() },
  adminApi: { getOrganisations: jest.fn() },
  bankAdminApi: {
    getOriginality: jest.fn(), declare: jest.fn(), withdrawDeclaration: jest.fn(), runSimilarity: jest.fn(), getAsset: jest.fn(),
    getPromotions: jest.fn(), requestPromotion: jest.fn(), decidePromotion: jest.fn(), listQuestions: jest.fn(),
  },
  bankReviewApi: { getVersion: jest.fn(), getOriginality: jest.fn(), decideSimilarity: jest.fn() },
}));
jest.mock('@/lib/handle-error', () => ({ handleApiError: jest.fn(), showSuccess: jest.fn() }));

const HASH = 'c'.repeat(64);
const ADMIN = { user_id: 'admin-1', name: 'Dapo Admin', role: 'admin' };
const SCHOOL_ADMIN = { user_id: 'a-admin', name: 'Sam School', role: 'school_admin', organisation_id: 'org-a' };
const question = { question_id: 'PHY-0011', title: 'Kettle power', stem: 'A kettle.', figures: [], assets: [], spec_tags: [], parts: [] };
const DENY = { allow: false, reasons: [
  { code: 'DECLARATION_MISSING', category: 'declaration', message: 'No originality declaration has been recorded for this version.' },
  { code: 'SIMILARITY_REVIEW_PENDING', category: 'similarity', message: 'A reviewer must record whether this is a copy.' },
] };
const view = (over = {}) => ({
  version: { id: 'v1', question_ref: 'q1', question_id: 'PHY-0011', version_seq: 1, content_hash: HASH, scope_key: 'shared' },
  question,
  lifecycle: { workflow: 'draft', workflow_label: 'Draft: originality checks pending', publication_hold: { reasons: DENY.reasons } },
  source_originality: { scenario_original: true, data_original: true, wording_original: true, diagrams_original: true,
                        mark_scheme_original: true, past_paper_used_for_drafting: false, third_party_bank_used: false },
  source_provenance: { author: 'BlueAI', origin_note: "Based on a teacher's lesson question" },
  origin: { class: 'bank_original', licence: null, inferred: true },
  declarations: [], effective_declaration_id: null, publication: DENY,
  similarity: [{ id: 'r1', outcome: 'doubtful', ran_at: '2026-11-23', targets_compared: 49, thresholds_version: 't1', matches: [] }],
  similarity_decisions: [], can_declare: true, can_run_similarity: true, can_decide_similarity: false,
  ...over,
});
const renderAt = (path, element, pattern) =>
  render(<MemoryRouter initialEntries={[path]}><Routes><Route path={pattern} element={element} /></Routes></MemoryRouter>);

beforeEach(() => {
  jest.clearAllMocks();
  // Set here, not in the jest.mock factory: CRA's Jest preset (resetMocks) clears factory implementations.
  adminApi.getOrganisations.mockResolvedValue({ data: { organisations: [] } });
});

describe('Originality page', () => {
  test('shows the hold, every gate reason, the file’s claims and the origin note', async () => {
    bankAdminApi.getOriginality.mockResolvedValue({ data: view() });
    renderAt('/admin/bank/originality/v1', <BankOriginalityPage user={ADMIN} />, '/admin/bank/originality/:versionId');
    expect(await screen.findByTestId('held-label')).toHaveTextContent('Draft: originality checks pending');
    expect(screen.getByTestId('gate-reason-DECLARATION_MISSING')).toBeInTheDocument();
    expect(screen.getByTestId('gate-reason-SIMILARITY_REVIEW_PENDING')).toBeInTheDocument();
    expect(screen.getByTestId('origin-note')).toHaveTextContent("Based on a teacher's lesson question");
    expect(screen.getByTestId('source-claims')).toHaveTextContent('Past paper used for drafting: no');
    expect(screen.getByTestId('no-declarations')).toBeInTheDocument();
    expect(screen.getByTestId('similarity-limitation')).toBeInTheDocument();
    expect(screen.queryByTestId('promotion-panel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('similarity-decision-form')).not.toBeInTheDocument();  // decisions belong to reviewers
  });

  test('a declaration is sent for this version with its content hash, then the page reloads', async () => {
    const user = userEvent.setup();
    bankAdminApi.getOriginality.mockResolvedValue({ data: view() });
    bankAdminApi.declare.mockResolvedValue({ data: {} });
    renderAt('/admin/bank/originality/v1', <BankOriginalityPage user={ADMIN} />, '/admin/bank/originality/:versionId');
    await screen.findByTestId('declaration-form');
    await user.type(screen.getByLabelText('Author name'), 'Dana Writer');
    for (const label of ['Scenario', 'Data', 'Wording', 'Diagrams', 'Mark scheme']) {
      await user.type(screen.getByLabelText(`${label} evidence`), 'Written for BlueAI');
    }
    await user.click(screen.getByTestId('rights-confirmed'));
    await user.click(screen.getByTestId('declaration-submit'));
    await waitFor(() => expect(bankAdminApi.declare).toHaveBeenCalledTimes(1));
    expect(bankAdminApi.declare.mock.calls[0][0]).toBe('v1');
    expect(bankAdminApi.declare.mock.calls[0][1].expected_content_hash).toBe(HASH);
    await waitFor(() => expect(bankAdminApi.getOriginality).toHaveBeenCalledTimes(2));
  }, 30000);

  test('the similarity check can be run again', async () => {
    const user = userEvent.setup();
    bankAdminApi.getOriginality.mockResolvedValue({ data: view() });
    bankAdminApi.runSimilarity.mockResolvedValue({ data: {} });
    renderAt('/admin/bank/originality/v1', <BankOriginalityPage user={ADMIN} />, '/admin/bank/originality/:versionId');
    await user.click(await screen.findByTestId('run-similarity'));
    expect(bankAdminApi.runSimilarity).toHaveBeenCalledWith('v1');
  });

  test('a school administrator can offer a school original, only after confirming the rights', async () => {
    const user = userEvent.setup();
    const school = view({ version: { ...view().version, scope_key: 'org:org-a' }, origin: { class: 'school_original' },
                          lifecycle: { workflow: 'open' }, publication: { allow: false, reasons: [] } });
    bankAdminApi.getOriginality.mockResolvedValue({ data: school });
    bankAdminApi.getPromotions.mockResolvedValue({ data: { promotions: [], confirmation: 'I confirm the rights.' } });
    bankAdminApi.requestPromotion.mockResolvedValue({ data: {} });
    renderAt('/admin/bank/originality/v1', <BankOriginalityPage user={SCHOOL_ADMIN} />, '/admin/bank/originality/:versionId');
    const send = await screen.findByTestId('promotion-send');
    expect(send).toBeDisabled();
    await user.click(screen.getByTestId('promotion-confirm'));
    await user.click(send);
    expect(bankAdminApi.requestPromotion).toHaveBeenCalledWith({ version_id: 'v1', confirmation: 'I confirm the rights.', notes: null });
  });

  test('a licensed upload is never offered for promotion', async () => {
    bankAdminApi.getOriginality.mockResolvedValue({ data: view({ version: { ...view().version, scope_key: 'org:org-b' },
                                                                   origin: { class: 'licensed_upload', licence: { licensor: 'Publisher B' } } }) });
    renderAt('/admin/bank/originality/v1', <BankOriginalityPage user={SCHOOL_ADMIN} />, '/admin/bank/originality/:versionId');
    expect(await screen.findByText(/Licensed upload from Publisher B/)).toBeInTheDocument();
    expect(screen.queryByTestId('promotion-panel')).not.toBeInTheDocument();
  });

  test('another bank’s question is simply not found', async () => {
    bankAdminApi.getOriginality.mockRejectedValue({ response: { status: 404 } });
    renderAt('/admin/bank/originality/v9', <BankOriginalityPage user={SCHOOL_ADMIN} />, '/admin/bank/originality/:versionId');
    expect(await screen.findByTestId('originality-not-found')).toBeInTheDocument();
  });
});

describe('Review page originality section', () => {
  const detail = {
    version: { id: 'v1', question_ref: 'q1', question_id: 'PHY-0011', version_seq: 1, content_hash: HASH, scope_key: 'shared' },
    question, findings: [], reports: [], history: [], review_scope: [], carry_over: { eligible: false },
    lifecycle: { badges: [], workflow: 'draft', workflow_label: 'Draft: originality checks pending', publication_hold: { reasons: DENY.reasons } },
    can_approve: { ok: false, blockers: ['The version is draft.'] },
  };

  test('a reviewer sees why the question is held and records a similarity decision against this content', async () => {
    const user = userEvent.setup();
    bankReviewApi.getVersion.mockResolvedValue({ data: detail });
    bankReviewApi.getOriginality.mockResolvedValue({ data: view({ can_decide_similarity: true }) });
    bankReviewApi.decideSimilarity.mockResolvedValue({ data: {} });
    renderAt('/bank/review/v1', <BankReviewDetailPage user={{ user_id: 'rev', name: 'Rhea', role: 'teacher' }} />, '/bank/review/:versionId');
    expect(await screen.findByTestId('publication-hold')).toHaveTextContent('Expert review opens once the declaration is recorded');
    const section = screen.getByTestId('originality');
    await user.type(within(section).getByLabelText('Reason for the decision'), 'Shared context only');
    await user.click(within(section).getByTestId('similarity-decide'));
    expect(bankReviewApi.decideSimilarity).toHaveBeenCalledWith('r1', { decision: 'cleared_not_a_copy', notes: 'Shared context only',
                                                                         expected_content_hash: HASH });
  });
});

describe('Admin originality panel', () => {
  test('lists only questions held for originality, with their reasons, and lets an admin accept a promotion', async () => {
    const user = userEvent.setup();
    bankAdminApi.listQuestions.mockResolvedValue({ data: { questions: [
      { id: 'q1', question_id: 'PHY-0011', head_version_id: 'v1', head: { title: 'Kettle power' },
        lifecycle: { workflow: 'draft', publication_hold: { reasons: DENY.reasons } } },
      { id: 'q2', question_id: 'PHY-0099', head_version_id: 'v2', head: { title: 'Source draft' }, lifecycle: { workflow: 'draft', publication_hold: null } },
    ] } });
    bankAdminApi.getPromotions.mockResolvedValue({ data: { promotions: [
      { promotion_id: 'p1', state: 'pending', request: { question_id: 'SCH-0001', version_seq: 1, requested_by: { name: 'Sam School' } } },
    ] } });
    bankAdminApi.decidePromotion.mockResolvedValue({ data: { accepted: true } });
    render(<MemoryRouter><BankOriginalityPanel /></MemoryRouter>);
    expect(await screen.findByTestId('held-PHY-0011')).toHaveTextContent('No originality declaration yet');
    expect(screen.queryByTestId('held-PHY-0099')).not.toBeInTheDocument();
    expect(bankAdminApi.listQuestions).toHaveBeenCalledWith({ scope_key: 'shared', status: 'draft', limit: 200 });
    const row = await screen.findByTestId('promotion-p1');
    await user.type(within(row).getByLabelText('Shared question id'), 'PHY-0501');
    await user.type(within(row).getByLabelText('Decision notes'), 'Good original');
    await user.click(within(row).getByRole('button', { name: 'Accept' }));
    expect(bankAdminApi.decidePromotion).toHaveBeenCalledWith('p1', { decision: 'accept', notes: 'Good original', shared_question_id: 'PHY-0501' });
  });
});
