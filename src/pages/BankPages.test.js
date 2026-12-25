import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { bankApi, bankReviewApi } from '@/services/api';
import { handleApiError } from '@/lib/handle-error';
import { BankReviewQueuePage } from './BankReviewQueuePage';
import { BankReviewDetailPage } from './BankReviewDetailPage';
import { TeacherBankPage } from './TeacherBankPage';
import { TeacherBankPreviewPage } from './TeacherBankPreviewPage';

jest.mock('@/components/Navbar', () => ({ Navbar: () => <nav data-testid="navbar" /> }));
jest.mock('@/services/api', () => ({
  bankApi: { listQuestions: jest.fn(), getPreview: jest.fn(), getAsset: jest.fn(), reportProblem: jest.fn(), getMyReports: jest.fn() },
  bankReviewApi: {
    getMe: jest.fn(), getQueue: jest.fn(), getVersion: jest.fn(), acknowledge: jest.fn(), decide: jest.fn(),
    carryOver: jest.fn(), withdraw: jest.fn(), getReports: jest.fn(), resolveReport: jest.fn(),
  },
}));
jest.mock('@/components/QuestionBankImportPanel', () => ({
  QuestionBankImportPanel: ({ allowShared }) => <div data-testid="import-panel" data-allow-shared={String(allowShared)} />,
}));
jest.mock('@/lib/handle-error', () => ({ handleApiError: jest.fn(), showSuccess: jest.fn() }));

const USER = { user_id: 'rev-1', name: 'Rhea Reviewer', role: 'teacher' };
const HASH = 'a'.repeat(64);
const CHECKED = { key: 'checked', label: 'Checked', tooltip: 'Passed the automatic check. Not reviewed by an expert.' };
const SCOPE = ['student_view', 'mark_scheme', 'figures', 'curriculum_mapping', 'diagnostics', 'science', 'provenance'];

const question = {
  question_id: 'PHY-0002', title: 'Pencil lead resistance', total_marks: 3, tier: 'both', topic: 'Electricity',
  stem: 'A student investigates a pencil lead.', stimulus: { figure_ids: [] }, figures: [], assets: [],
  spec_tags: [{ framework: 'AQA-8463', ref: '4.2.1.3' }],
  parts: [{ label: 'a', text: 'Name the meter.', marks: 1, responses: [{ type: 'short_text', supported_by_builder: true }],
            scheme: { points: [{ id: 'a1', marks: 1, answer: 'voltmeter', rule: { type: 'keyword' } }] }, diagnostics: [] }],
};

const detail = (overrides = {}) => ({
  version: { id: 'v1', question_ref: 'q1', question_id: 'PHY-0002', version_seq: 1, content_hash: HASH, scope_key: 'shared' },
  question,
  lifecycle: { badges: [CHECKED], workflow: 'open', flags: { checked: true }, source_claim_note: null },
  findings: [{ finding_id: 'f_0123456789abcdef', rule_id: 'F-04', severity: 'warning', part_path: 'parts(a)', message: 'Feedback mentions kJ.',
               ack: null, earlier_acks: [] }],
  review_notes: ['Pencil lead chosen as an original context.', 'Values assume a 0.5 mm HB lead.'],
  reports: [{ id: 'r1', category: 'mark_scheme', part_label: 'a', message: 'Should accept "V-meter"', reporter: { name: 'Tess Teacher' }, open: true }],
  history: [],
  carry_over: { eligible: false },
  can_approve: { ok: false, blockers: ['1 checker warning(s) not yet acknowledged.'] },
  review_scope: SCOPE,
  ...overrides,
});

const renderAt = (path, element, pattern) =>
  render(<MemoryRouter initialEntries={[path]}><Routes><Route path={pattern} element={element} /></Routes></MemoryRouter>);

beforeEach(() => jest.clearAllMocks());

describe('Review queue', () => {
  test('a user without a reviewer grant is told so and sees no questions', async () => {
    bankReviewApi.getMe.mockResolvedValue({ data: { scopes: [] } });
    bankReviewApi.getQueue.mockResolvedValue({ data: { scopes: [], items: [] } });
    renderAt('/bank/review', <BankReviewQueuePage user={USER} />, '/bank/review');
    expect(await screen.findByTestId('not-a-reviewer')).toBeInTheDocument();
    expect(screen.queryByTestId('review-queue')).not.toBeInTheDocument();
  });

  test('lists questions with their badges, open reports and unacknowledged warnings', async () => {
    bankReviewApi.getMe.mockResolvedValue({ data: { scopes: ['shared'] } });
    bankReviewApi.getQueue.mockResolvedValue({ data: { scopes: ['shared'], items: [{
      version_id: 'v1', question_id: 'PHY-0002', version_seq: 1, title: 'Pencil lead resistance', scope_key: 'shared',
      workflow: 'open', badges: [CHECKED], findings: { error: 0, warning: 2 }, unacknowledged_warnings: 2, open_reports: 1,
      review_notes: 2, attention: true,
    }] } });
    renderAt('/bank/review', <BankReviewQueuePage user={USER} />, '/bank/review');
    const row = await screen.findByTestId('queue-row-PHY-0002');
    expect(row).toHaveTextContent('Shared BlueAI bank');
    expect(row).toHaveTextContent('2 not yet acknowledged');
    expect(row).toHaveTextContent('1 teacher report');
    expect(row).toHaveTextContent('2 notes for review');
    expect(bankReviewApi.getQueue).toHaveBeenCalledWith({ state: 'awaiting_review' });
  });
});

describe('Review detail', () => {
  test('shows the question, findings, review notes and reports; approval waits for acknowledgements and every area', async () => {
    const user = userEvent.setup();
    bankReviewApi.getVersion.mockResolvedValue({ data: detail() });
    renderAt('/bank/review/v1', <BankReviewDetailPage user={USER} />, '/bank/review/:versionId');
    expect(await screen.findByText('Pencil lead resistance')).toBeInTheDocument();
    expect(screen.getByTestId('review-notes')).toHaveTextContent('Values assume a 0.5 mm HB lead.');
    expect(screen.getByTestId('report-r1')).toHaveTextContent('Should accept "V-meter"');
    expect(screen.getByTestId('approve-blockers')).toHaveTextContent('not yet acknowledged');
    expect(screen.getByTestId('decide-approve')).toBeDisabled();

    bankReviewApi.acknowledge.mockResolvedValue({ data: {} });
    bankReviewApi.getVersion.mockResolvedValue({ data: detail({
      findings: [{ ...detail().findings[0], ack: { decision: 'accepted', reviewer: { name: 'Rhea Reviewer' } } }],
      can_approve: { ok: true, blockers: [] },
    }) });
    await user.click(screen.getByTestId('finding-ack'));
    await waitFor(() => expect(bankReviewApi.acknowledge).toHaveBeenCalledWith('v1', { finding_id: 'f_0123456789abcdef', decision: 'accepted', note: null }));
    expect(await screen.findByTestId('finding-acked')).toHaveTextContent('Acknowledged by Rhea Reviewer');

    expect(screen.getByTestId('decide-approve')).toBeDisabled(); // not every review area is ticked yet
    for (const s of SCOPE.slice(0, 6)) await user.click(screen.getByTestId(`scope-${s}`));
    expect(screen.getByTestId('decide-approve')).toBeDisabled();
    await user.click(screen.getByTestId('scope-provenance'));
    expect(screen.getByTestId('decide-approve')).toBeEnabled();

    bankReviewApi.decide.mockResolvedValue({ data: {} });
    await user.click(screen.getByTestId('decide-approve'));
    await waitFor(() => expect(bankReviewApi.decide).toHaveBeenCalledWith('v1', {
      decision: 'approve', notes: null, review_scope: SCOPE, expected_content_hash: HASH,
    }));
  });

  test('request changes and reject need a note', async () => {
    const user = userEvent.setup();
    bankReviewApi.getVersion.mockResolvedValue({ data: detail() });
    bankReviewApi.decide.mockResolvedValue({ data: {} });
    renderAt('/bank/review/v1', <BankReviewDetailPage user={USER} />, '/bank/review/:versionId');
    await screen.findByText('Pencil lead resistance');
    expect(screen.getByTestId('decide-request-changes')).toBeDisabled();
    expect(screen.getByTestId('decide-reject')).toBeDisabled();
    await user.type(screen.getByLabelText('Decision notes'), 'Part (a) should accept V-meter');
    await user.click(screen.getByTestId('decide-request-changes'));
    await waitFor(() => expect(bankReviewApi.decide).toHaveBeenCalledWith('v1', expect.objectContaining({
      decision: 'request_changes', notes: 'Part (a) should accept V-meter', review_scope: [],
    })));
  });

  test('a version outside the reviewer\'s banks shows a plain not-found message', async () => {
    bankReviewApi.getVersion.mockRejectedValue({ response: { status: 404 } });
    renderAt('/bank/review/other', <BankReviewDetailPage user={USER} />, '/bank/review/:versionId');
    expect(await screen.findByTestId('review-not-found')).toBeInTheDocument();
    expect(handleApiError).not.toHaveBeenCalled();
  });
});

describe('Teacher bank', () => {
  test('with nothing visible, explains what is hidden and how to enable a pilot', async () => {
    bankApi.listQuestions.mockResolvedValue({ data: { items: [], pilots: [], explain: {
      reason: 'no_verified_questions', hidden: { reviewed: 0, checked_not_reviewed: 16 },
      pilot: { active_for_you: false, how_to_enable: 'A BlueAI administrator can start a supervised pilot for your school.' } } } });
    bankReviewApi.getMe.mockResolvedValue({ data: { scopes: [] } });
    renderAt('/teacher/bank', <TeacherBankPage user={USER} />, '/teacher/bank');
    expect(await screen.findByTestId('bank-empty-state')).toHaveTextContent('Checked only, waiting for expert review: 16');
    expect(screen.queryByTestId('open-review-queue')).not.toBeInTheDocument();
  });

  test('a teacher in a school can import into their own school bank; others see no import section', async () => {
    bankApi.listQuestions.mockResolvedValue({ data: { items: [], pilots: [], explain: null } });
    bankReviewApi.getMe.mockResolvedValue({ data: { scopes: [] } });
    const { unmount } = renderAt('/teacher/bank', <TeacherBankPage user={{ ...USER, role: 'teacher', organisation_id: 'org-a' }} />, '/teacher/bank');
    const section = await screen.findByTestId('teacher-import');
    expect(section).toHaveTextContent("Import questions into your school's bank");
    expect(section).toHaveTextContent('private bank only');
    expect(screen.getByTestId('import-panel')).toHaveAttribute('data-allow-shared', 'false');   // never the shared bank
    unmount();
    renderAt('/teacher/bank', <TeacherBankPage user={{ ...USER, role: 'teacher', organisation_id: null }} />, '/teacher/bank');
    expect(await screen.findByRole('heading', { name: 'Question bank' })).toBeInTheDocument();
    await waitFor(() => expect(bankApi.listQuestions).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('teacher-import')).not.toBeInTheDocument();
  });

  test('pilot questions carry the pilot label next to their badges', async () => {
    bankApi.listQuestions.mockResolvedValue({ data: {
      pilots: [{ pilot_id: 'p1', label: 'Pilot, not yet trialled', ends_at: '2027-02-20T00:00:00+00:00' }], explain: null,
      items: [{ version_id: 'v1', question_id: 'PHY-0001', title: 'Robot buggy', total_marks: 14, tier: 'both', spec_tags: [],
                badges: [CHECKED, { key: 'expert_reviewed', label: 'Expert reviewed', tooltip: 'Reviewed by S on 2026-09-28.' }],
                pilot_label: 'Pilot, not yet trialled' }] } });
    bankReviewApi.getMe.mockResolvedValue({ data: { scopes: ['shared'] } });
    renderAt('/teacher/bank', <TeacherBankPage user={USER} />, '/teacher/bank');
    const item = await screen.findByTestId('bank-item-PHY-0001');
    expect(item).toHaveTextContent('Expert reviewed');
    expect(item).toHaveTextContent('Pilot, not yet trialled');
    expect(item).not.toHaveTextContent('Trialled');
    expect(screen.getByTestId('pilot-banner')).toHaveTextContent('2027-02-20');
    expect(await screen.findByTestId('open-review-queue')).toBeInTheDocument();
  });

  test('"Report a problem" sends the exact version and part', async () => {
    const user = userEvent.setup();
    bankApi.getPreview.mockResolvedValue({ data: {
      version: { id: 'v7', question_id: 'PHY-0002', version_seq: 3 }, question, badges: [CHECKED], workflow: 'open', pilot_label: null } });
    bankApi.reportProblem.mockResolvedValue({ data: { id: 'r9' } });
    renderAt('/teacher/bank/v7', <TeacherBankPreviewPage user={USER} />, '/teacher/bank/:versionId');
    await user.click(await screen.findByTestId('report-problem-open'));
    await user.selectOptions(screen.getByLabelText('Part'), 'a');
    await user.selectOptions(screen.getByLabelText('What kind of problem?'), 'wording');
    await user.type(screen.getByLabelText('Describe it'), 'Say "voltmeter" not "meter"');
    await user.click(screen.getByTestId('report-problem-send'));
    await waitFor(() => expect(bankApi.reportProblem).toHaveBeenCalledWith('v7', {
      part_label: 'a', category: 'wording', message: 'Say "voltmeter" not "meter"' }));
  });

  test('a question the teacher may not see shows "not available", never its content', async () => {
    bankApi.getPreview.mockRejectedValue({ response: { status: 404 } });
    renderAt('/teacher/bank/hidden', <TeacherBankPreviewPage user={USER} />, '/teacher/bank/:versionId');
    expect(await screen.findByTestId('preview-not-found')).toBeInTheDocument();
    expect(screen.queryByTestId('bank-question-view')).not.toBeInTheDocument();
  });
});
