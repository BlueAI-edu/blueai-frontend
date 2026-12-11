import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { adminApi, bankAdminApi } from '@/services/api';
import { handleApiError, showSuccess } from '@/lib/handle-error';
import { QuestionBankImportPanel } from './QuestionBankImportPanel';

jest.mock('@/services/api', () => ({
  adminApi: { getOrganisations: jest.fn() },
  bankAdminApi: { dryRunImport: jest.fn(), commitImport: jest.fn() },
}));
jest.mock('@/lib/handle-error', () => ({ handleApiError: jest.fn(), showSuccess: jest.fn() }));

const item = (overrides) => ({
  question_id: 'PHY-0001', file: 'questions/PHY-0001.json', outcome: 'created', version_seq: 1,
  source_version: '1.0', errors: [], warnings: [],
  // QB-03: the derived lifecycle replaces bank_status; a source claim is a note, never a badge.
  lifecycle: { workflow: 'open', flags: { checked: true }, badges: ['checked'],
               source_claim_note: "The source file states 'reviewed' by Stephen Ediare (no review date)." },
  ...overrides,
});
const report = (overrides) => ({
  run_id: 'run-1', mode: 'dry_run', committed: false, scope_key: 'shared', checker: 'not_run',
  summary: { created: 1, unchanged: 0, new_version: 0, metadata_updated: 0, rejected: 0 },
  items: [item()], ...overrides,
});

const zip = () => new File(['PK'], 'pack.zip', { type: 'application/zip' });

beforeEach(() => {
  jest.clearAllMocks();
  adminApi.getOrganisations.mockResolvedValue({ data: { organisations: [{ id: 'org-a', name: 'School A' }] } });
});

test('dry run sends the pack and options, shows the report, then commits that run', async () => {
  const user = userEvent.setup();
  bankAdminApi.dryRunImport.mockResolvedValue({ data: report() });
  bankAdminApi.commitImport.mockResolvedValue({ data: report({ mode: 'commit', committed: true }) });
  render(<QuestionBankImportPanel allowShared />);

  const commit = screen.getByRole('button', { name: 'Commit import' });
  expect(commit).toBeDisabled();
  await user.upload(screen.getByLabelText('Pack (.zip)'), zip());
  await user.type(screen.getByLabelText('Questions (optional)'), 'PHY-0001:PHY-0016');
  await user.click(screen.getByRole('button', { name: 'Dry run' }));

  expect(await screen.findByText('Dry run (nothing written yet)')).toBeInTheDocument();
  const form = bankAdminApi.dryRunImport.mock.calls[0][0];
  expect(form.get('scope')).toBe('shared');
  expect(form.get('question_ids')).toBe('PHY-0001:PHY-0016');
  expect(form.get('allow_partial')).toBe('false');
  expect(form.get('organisation_id')).toBeNull();
  expect(screen.getByTestId('bank-badge-checked')).toHaveTextContent('Checked');
  expect(screen.queryByTestId('bank-badge-expert_reviewed')).not.toBeInTheDocument();
  expect(screen.getByText(/states 'reviewed' by Stephen Ediare/)).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Commit import' }));
  await waitFor(() => expect(bankAdminApi.commitImport).toHaveBeenCalledWith('run-1'));
  expect(await screen.findByText('Committed')).toBeInTheDocument();
  expect(showSuccess).toHaveBeenCalledWith('Imported: 1 created');
});

test('rejected questions show their reasons and block the commit', async () => {
  const user = userEvent.setup();
  bankAdminApi.dryRunImport.mockResolvedValue({ data: report({
    summary: { created: 1, unchanged: 0, new_version: 0, metadata_updated: 0, rejected: 1 },
    items: [item(), item({ question_id: 'PHY-0003', outcome: 'rejected', version_seq: null, lifecycle: null,
      errors: [{ code: 'ATOM_NOT_FOUND', path: 'parts[0](a).knowledge_atoms', message: "Knowledge atom 'EL-A-999' does not exist." }] })],
  }) });
  render(<QuestionBankImportPanel allowShared />);
  await user.upload(screen.getByLabelText('Pack (.zip)'), zip());
  await user.click(screen.getByRole('button', { name: 'Dry run' }));

  expect(await screen.findByText('ATOM_NOT_FOUND')).toBeInTheDocument();
  expect(screen.getByText(/EL-A-999/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Commit import' })).toBeDisabled();
  expect(bankAdminApi.commitImport).not.toHaveBeenCalled();
});

test('a school bank needs a school, which is sent with the dry run', async () => {
  const user = userEvent.setup();
  bankAdminApi.dryRunImport.mockResolvedValue({ data: report({ scope_key: 'org:org-a' }) });
  render(<QuestionBankImportPanel allowShared />);
  await user.selectOptions(screen.getByLabelText('Bank'), 'school');
  await user.upload(screen.getByLabelText('Pack (.zip)'), zip());
  expect(screen.getByRole('button', { name: 'Dry run' })).toBeDisabled();

  await user.selectOptions(await screen.findByLabelText('School'), 'org-a');
  // QB-04: a school upload is a licensed upload unless the school wrote it; a licensed upload names its licensor.
  expect(screen.getByRole('button', { name: 'Dry run' })).toBeDisabled();
  await user.type(screen.getByLabelText('Licensor'), 'Example Publisher');
  await user.click(screen.getByRole('button', { name: 'Dry run' }));
  await screen.findByText('Dry run (nothing written yet)');
  const form = bankAdminApi.dryRunImport.mock.calls[0][0];
  expect(form.get('scope')).toBe('school');
  expect(form.get('organisation_id')).toBe('org-a');
  expect(form.get('origin_class')).toBe('licensed_upload');
  expect(form.get('licensor')).toBe('Example Publisher');
});

test('a school can declare the upload its own work, which needs no licensor', async () => {
  const user = userEvent.setup();
  bankAdminApi.dryRunImport.mockResolvedValue({ data: report({ scope_key: 'org:org-a' }) });
  render(<QuestionBankImportPanel allowShared />);
  await user.selectOptions(screen.getByLabelText('Bank'), 'school');
  await user.upload(screen.getByLabelText('Pack (.zip)'), zip());
  await user.selectOptions(await screen.findByLabelText('School'), 'org-a');
  await user.click(screen.getByLabelText(/Written by the school/));
  expect(screen.queryByLabelText('Licensor')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Dry run' }));
  await screen.findByText('Dry run (nothing written yet)');
  expect(bankAdminApi.dryRunImport.mock.calls[0][0].get('origin_class')).toBe('school_original');
});

test('changing an option after a dry run clears the preview so a stale run cannot be committed', async () => {
  const user = userEvent.setup();
  bankAdminApi.dryRunImport.mockResolvedValue({ data: report() });
  render(<QuestionBankImportPanel allowShared />);
  await user.upload(screen.getByLabelText('Pack (.zip)'), zip());
  await user.click(screen.getByRole('button', { name: 'Dry run' }));
  await screen.findByText('Dry run (nothing written yet)');

  await user.click(screen.getByLabelText(/still import the others/));
  expect(screen.queryByTestId('bank-import-report')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Commit import' })).toBeDisabled();
});

test('a failed dry run is reported through the shared error handler', async () => {
  const user = userEvent.setup();
  const error = { response: { data: { detail: 'The file is not a valid zip archive. [UPLOAD_NOT_ZIP]' } } };
  bankAdminApi.dryRunImport.mockRejectedValue(error);
  render(<QuestionBankImportPanel allowShared />);
  await user.upload(screen.getByLabelText('Pack (.zip)'), zip());
  await user.click(screen.getByRole('button', { name: 'Dry run' }));
  await waitFor(() => expect(handleApiError).toHaveBeenCalledWith(error, 'The dry run failed'));
  expect(screen.queryByTestId('bank-import-report')).not.toBeInTheDocument();
});

test('QB-02 report: checker summary, assignment blocks and a stored version failing a newer check are shown', async () => {
  const user = userEvent.setup();
  bankAdminApi.dryRunImport.mockResolvedValue({ data: report({
    checker: { version: '1.0.0', summary: { fail: 0, pass_with_warnings: 1, pass: 0, assignment_blocked: 1 } },
    items: [item({
      assignment_blocks: [{ code: 'UNSUPPORTED_MODALITY', path: 'parts[5](f).answer_format', message: "Response type 'matching' (3 marks) cannot be assigned yet." }],
      existing_version_fails_check: true,
    })],
  }) });
  render(<QuestionBankImportPanel allowShared />);
  await user.upload(screen.getByLabelText('Pack (.zip)'), zip());
  await user.click(screen.getByRole('button', { name: 'Dry run' }));
  expect(await screen.findByText(/Checker: v1\.0\.0, 1 with warnings, 1 cannot be assigned yet/)).toBeInTheDocument();
  expect(screen.getByText(/Imports, but cannot be assigned yet/)).toBeInTheDocument();
  expect(screen.getByText('UNSUPPORTED_MODALITY')).toBeInTheDocument();
  expect(screen.getByText(/fails the current checker/)).toBeInTheDocument();
});

test('a school admin version hides the bank picker and does not load organisations', () => {
  render(<QuestionBankImportPanel allowShared={false} />);
  expect(screen.queryByLabelText('Bank')).not.toBeInTheDocument();
  expect(adminApi.getOrganisations).not.toHaveBeenCalled();
});

test('a pack the bank already has says there is nothing to import', async () => {
  const user = userEvent.setup();
  bankAdminApi.dryRunImport.mockResolvedValue({
    data: report({
      summary: { created: 0, unchanged: 1, new_version: 0, metadata_updated: 0, rejected: 0 },
      items: [item({ outcome: 'unchanged' })],
    }),
  });
  render(<QuestionBankImportPanel allowShared />);
  await user.upload(screen.getByLabelText('Pack (.zip)'), zip());
  await user.click(screen.getByRole('button', { name: 'Dry run' }));
  expect(await screen.findByText('Nothing to import: these already match the bank')).toBeInTheDocument();
  expect(screen.queryByText('Dry run (nothing written yet)')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Commit import' })).toBeDisabled();
});
