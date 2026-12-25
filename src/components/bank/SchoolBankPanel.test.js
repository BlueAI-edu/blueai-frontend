import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { adminApi, bankAdminApi } from '@/services/api';
import { CorpusPanel } from './CorpusPanel';
import { SchoolBankPanel } from './SchoolBankPanel';
import { SchoolAdminPage } from '@/pages/SchoolAdminPage';

jest.mock('@/components/EntraConnectorPanel', () => ({ EntraConnectorPanel: () => <div data-testid="entra" /> }));
jest.mock('@/components/SchoolManagementPanel', () => ({ SchoolManagementPanel: () => <div data-testid="school-management" /> }));
jest.mock('@/services/api', () => ({
  authApi: { logout: jest.fn() },
  adminApi: { getOrganisations: jest.fn(), getSchoolSettings: jest.fn() },
  bankApi: { getAsset: jest.fn() },
  bankAdminApi: {
    listQuestions: jest.fn(), getReviewers: jest.fn(), getSchoolTeachers: jest.fn(), grantReviewer: jest.fn(), revokeReviewer: jest.fn(),
    getPromotions: jest.fn(), getCorpus: jest.fn(), approveCorpus: jest.fn(), ingestCorpus: jest.fn(), withdrawCorpus: jest.fn(),
    removeCorpusItems: jest.fn(), dryRunImport: jest.fn(), commitImport: jest.fn(),
  },
}));
jest.mock('@/lib/handle-error', () => ({ handleApiError: jest.fn(), showSuccess: jest.fn() }));

const SCHOOL_ADMIN = { user_id: 'a-admin', name: 'Sam School', role: 'school_admin', organisation_id: 'org-a' };
const CONFIRM = 'I approve the similarity-reference corpus policy for my school, and I confirm that my school is permitted to hold the material it supplies for this purpose.';
const corpus = (over = {}) => ({
  policy: null, active: false, items: [], policy_sha256: 'x', default_retention_days: 30, can_approve: true,
  policy_text: '# Policy\n\n3. **What is held.** Fingerprints only.', confirmation: CONFIRM,
  source_kinds: ['past_paper', 'mark_scheme', 'examiners_report', 'licensed_material', 'other'], ...over,
});
const APPROVED = { status: 'approved', approver: { name: 'Sam School', role: 'Headteacher' }, approved_at: '2026-11-25T09:00:00Z',
                   review_by: '2027-11-25', retention_days: 30, permitted_source_kinds: ['past_paper'] };

beforeEach(() => {
  jest.clearAllMocks();
  // Set here, not in the jest.mock factory: CRA's Jest preset (resetMocks) clears factory implementations.
  adminApi.getSchoolSettings.mockResolvedValue({ data: { score_visibility_defaults: {} } });
  bankAdminApi.listQuestions.mockResolvedValue({ data: { questions: [
    { id: 'q1', question_id: 'SCH-0001', head_version_id: 'v1', head_version_seq: 1, head: { title: 'Torch circuit' },
      lifecycle: { workflow: 'open', badges: [] } },
  ] } });
  bankAdminApi.getReviewers.mockResolvedValue({ data: { reviewers: [{ user_id: 't1', user_name: 'Tess Teacher', scope_key: 'org:org-a' }] } });
  bankAdminApi.getSchoolTeachers.mockResolvedValue({ data: { teachers: [
    { user_id: 't1', name: 'Tess Teacher', email: 't1@school' }, { user_id: 't2', name: 'Rob Reviewer', email: 't2@school' },
  ] } });
  bankAdminApi.getPromotions.mockResolvedValue({ data: { promotions: [] } });
  bankAdminApi.getCorpus.mockResolvedValue({ data: corpus() });
});

describe('School question bank', () => {
  test('the school admin console has a Question bank tab with the school’s bank', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><SchoolAdminPage user={SCHOOL_ADMIN} /></MemoryRouter>);
    expect(screen.getByTestId('school-admin-header')).toBeInTheDocument();
    expect(screen.queryByTestId('school-bank-panel')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('school-bank-tab'));
    expect(await screen.findByTestId('school-bank-panel')).toBeInTheDocument();
  });

  test('imports go to the school’s own bank only, and each question links to its originality page', async () => {
    render(<MemoryRouter><SchoolBankPanel user={SCHOOL_ADMIN} /></MemoryRouter>);
    expect(screen.queryByLabelText('Bank')).not.toBeInTheDocument();  // no shared-bank option for a school
    expect(screen.getByTestId('import-origin')).toBeInTheDocument();
    const row = await screen.findByTestId('school-question-SCH-0001');
    expect(within(row).getByRole('button', { name: 'Originality' })).toBeInTheDocument();
    expect(screen.getByTestId('originality-statement')).toBeInTheDocument();
  });

  test('a school admin adds a reviewer from their own teachers', async () => {
    const user = userEvent.setup();
    bankAdminApi.grantReviewer.mockResolvedValue({ data: {} });
    render(<MemoryRouter><SchoolBankPanel user={SCHOOL_ADMIN} /></MemoryRouter>);
    const box = await screen.findByTestId('school-reviewers');
    await waitFor(() => expect(within(box).getAllByRole('option')).toHaveLength(2));  // Tess is already a reviewer
    await user.selectOptions(within(box).getByLabelText('Reviewer'), 't2');
    await user.click(within(box).getByRole('button', { name: 'Add reviewer' }));
    expect(bankAdminApi.grantReviewer).toHaveBeenCalledWith({ user_id: 't2', scope: 'school', organisation_id: null });
  });
});

describe('Corpus approval', () => {
  test('nothing can be added before approval, and approval sends the exact confirmation', async () => {
    const user = userEvent.setup();
    bankAdminApi.approveCorpus.mockResolvedValue({ data: {} });
    render(<CorpusPanel user={SCHOOL_ADMIN} />);
    expect(await screen.findByTestId('corpus-state')).toHaveTextContent('Not approved. Nothing can be stored');
    expect(screen.queryByTestId('corpus-add-form')).not.toBeInTheDocument();
    await user.click(within(screen.getByTestId('corpus-policy-text')).getByRole('button'));
    expect(screen.getByTestId('corpus-policy-text')).toHaveTextContent('What is held. Fingerprints only.');
    const approve = screen.getByTestId('corpus-approve');
    expect(approve).toBeDisabled();
    expect(screen.getByLabelText('Approver name')).toHaveValue('Sam School');
    await user.type(screen.getByLabelText('Approver role'), 'Headteacher');
    await user.click(screen.getByLabelText('Past papers'));
    expect(screen.getByLabelText('Retention days')).toHaveValue(30);
    expect(approve).toBeDisabled();
    await user.click(screen.getByTestId('corpus-confirm'));
    await user.click(approve);
    const body = bankAdminApi.approveCorpus.mock.calls[0][0];
    expect(body).toMatchObject({ approver_name: 'Sam School', approver_role: 'Headteacher', retention_days: 30,
                                 permitted_source_kinds: ['past_paper'], confirmation: CONFIRM });
    expect(body.review_by).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  }, 30000);

  test('once approved, the admin adds an item with a citation, supplier and basis, and the text is not kept', async () => {
    const user = userEvent.setup();
    bankAdminApi.getCorpus.mockResolvedValue({ data: corpus({ policy: APPROVED, active: true }) });
    bankAdminApi.ingestCorpus.mockResolvedValue({ data: { stored: 1, expires_at: '2026-12-25T09:00:00Z' } });
    render(<CorpusPanel user={SCHOOL_ADMIN} />);
    expect(await screen.findByTestId('corpus-state')).toHaveTextContent('Approved by Sam School (Headteacher)');
    expect(screen.queryByTestId('corpus-approval-form')).not.toBeInTheDocument();
    const form = screen.getByTestId('corpus-add-form');
    expect(form).toHaveTextContent('Never download, scrape or collect material');
    expect(within(form).getAllByRole('option').map((o) => o.value)).toEqual(['past_paper']);  // only approved kinds
    const add = within(form).getByTestId('corpus-add');
    await user.type(within(form).getByLabelText('Board'), 'Board X');
    await user.type(within(form).getByLabelText('Series'), 'June 2024');
    await user.type(within(form).getByLabelText('Supplied by'), 'Head of Science');
    await user.type(within(form).getByLabelText('Basis of permission'), 'Centre licence');
    expect(add).toBeDisabled();
    await user.type(within(form).getByLabelText('Reference text'), 'Some question text');
    await user.click(add);
    expect(bankAdminApi.ingestCorpus).toHaveBeenCalledWith([{ source_kind: 'past_paper', citation: { board: 'Board X', series: 'June 2024' },
                                                               supplier: { name: 'Head of Science' }, basis: 'Centre licence', text: 'Some question text' }]);
  }, 30000);

  test('items show citations only, and removal and withdrawal need a reason', async () => {
    const user = userEvent.setup();
    bankAdminApi.getCorpus.mockResolvedValue({ data: corpus({ policy: APPROVED, active: true, items: [
      { id: 'i1', source_kind: 'past_paper', citation_text: 'Board X June 2024 1 3', supplier: { name: 'Head of Science' },
        ingested_at: '2026-11-25T09:00:00Z', expires_at: '2026-12-25T09:00:00Z' }] }) });
    bankAdminApi.removeCorpusItems.mockResolvedValue({ data: { removed: 1 } });
    bankAdminApi.withdrawCorpus.mockResolvedValue({ data: {} });
    render(<CorpusPanel user={SCHOOL_ADMIN} />);
    const items = await screen.findByTestId('corpus-items');
    expect(items).toHaveTextContent('Board X June 2024 1 3');
    expect(items).toHaveTextContent('deleted after 2026-12-25');
    await user.click(within(items).getByLabelText('Select Board X June 2024 1 3'));
    const remove = within(items).getByRole('button', { name: 'Remove 1' });
    expect(remove).toBeDisabled();
    await user.type(within(items).getByLabelText('Reason for removal'), 'Licence ended');
    await user.click(remove);
    expect(bankAdminApi.removeCorpusItems).toHaveBeenCalledWith(['i1'], 'Licence ended', undefined);
    const w = screen.getByTestId('corpus-withdraw');
    await user.type(within(w).getByLabelText('Reason for withdrawing'), 'Pausing');
    await user.click(within(w).getByRole('button', { name: 'Withdraw approval' }));
    expect(bankAdminApi.withdrawCorpus).toHaveBeenCalledWith('Pausing', undefined);
  }, 30000);

  test('a platform admin sees a school’s state but cannot approve or add', async () => {
    bankAdminApi.getCorpus.mockResolvedValue({ data: corpus({ can_approve: false }) });
    render(<CorpusPanel organisationId="org-a" />);
    expect(await screen.findByTestId('corpus-state')).toBeInTheDocument();
    expect(bankAdminApi.getCorpus).toHaveBeenCalledWith({ organisation_id: 'org-a' });
    expect(screen.queryByTestId('corpus-approval-form')).not.toBeInTheDocument();
    expect(screen.queryByTestId('corpus-add-form')).not.toBeInTheDocument();
  });
});
