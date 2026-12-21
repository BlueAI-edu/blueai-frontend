import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { adminApi, bankAdminApi } from '@/services/api';
import { handleApiError } from '@/lib/handle-error';
import { BankCoveragePage } from './BankCoveragePage';
import { share } from '@/components/bank/CoverageReport';
import REPORT from '@/components/bank/__fixtures__/coverage-report.json';

// The fixture is the backend engine's own output (services/bank/coverage.build_report over the synthetic
// items in tests/test_bank_coverage.py), so these tests read the report shape the server really sends.

jest.mock('@/components/Navbar', () => ({ Navbar: () => <nav data-testid="navbar" /> }));
jest.mock('@/components/SchoolAdminHeader', () => ({ SchoolAdminHeader: () => <nav data-testid="school-admin-header" /> }));
jest.mock('@/services/api', () => ({
  adminApi: { getOrganisations: jest.fn() },
  bankAdminApi: { getCoverage: jest.fn(), getCoverageMarkdown: jest.fn() },
}));
jest.mock('@/lib/handle-error', () => ({ handleApiError: jest.fn(), showSuccess: jest.fn() }));

const ADMIN = { user_id: 'a1', name: 'Ada Admin', role: 'admin' };
const SCHOOL_ADMIN = { user_id: 's1', name: 'Sam School', role: 'school_admin', organisation_id: 'org-a' };

const renderPage = (user, path = '/admin/bank/coverage') =>
  render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/admin/bank/coverage" element={<BankCoveragePage user={user} />} /></Routes></MemoryRouter>);

beforeEach(() => {
  jest.clearAllMocks();
  adminApi.getOrganisations.mockResolvedValue({ data: { organisations: [{ id: 'org-a', name: 'Alder School' }] } });
  bankAdminApi.getCoverage.mockResolvedValue({ data: REPORT });
});

test('a platform admin sees the shared bank first, with the statement, shortages and totals', async () => {
  renderPage(ADMIN);
  await screen.findByTestId('coverage-statement');
  expect(bankAdminApi.getCoverage).toHaveBeenCalledWith({ scope: 'shared' });
  expect(screen.getByTestId('coverage-statement')).toHaveTextContent('It does not review, trial or verify any question.');
  expect(screen.getByTestId('coverage-header')).toHaveTextContent(REPORT.header.corpus_digest);
  const shortages = screen.getByTestId('coverage-shortages');
  expect(within(shortages).getAllByRole('row')).toHaveLength(REPORT.shortages.length + 1);
  expect(within(shortages).getAllByText('Pilot target')).toHaveLength(2);
  expect(screen.getByTestId('coverage-families')).toHaveTextContent('PHY-0002 ← PHY-0003');
  expect(screen.getByTestId('coverage-excluded')).toHaveTextContent('PHY-0004 (archived)');
  // shortages come before every other section
  const sections = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
  expect(sections[0]).toMatch(/^Shortages/);
});

test('the filter bar shows one section at a time, and All brings every section back', async () => {
  renderPage(ADMIN);
  await screen.findByTestId('coverage-statement');
  const all = screen.getAllByRole('heading', { level: 3 }).length;
  expect(screen.getByTestId('coverage-filter-all')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByTestId('coverage-filter-shortages')).toHaveTextContent(String(REPORT.shortages.length));
  await userEvent.click(screen.getByTestId('coverage-filter-maths'));
  expect(screen.getByTestId('coverage-filter-maths')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Maths']);
  expect(screen.queryByTestId('coverage-shortages')).not.toBeInTheDocument();
  await userEvent.click(screen.getByTestId('coverage-filter-all'));
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(all);
});

test('status is the derived lifecycle; the files’ claims are shown apart', async () => {
  renderPage(ADMIN);
  const status = await screen.findByTestId('coverage-status');
  const reviewed = within(status).getByText('Reviewed').closest('tr');
  expect(reviewed).toHaveTextContent(`${REPORT.status.flags.reviewed.questions} of ${REPORT.status.denominator_questions}`);
  expect(screen.getByTestId('coverage-source-says')).toHaveTextContent('Never counted as status. checked: 2, reviewed: 1');
});

test('every figure names its denominator; maths, knowledge and facility read the server’s numbers', async () => {
  renderPage(ADMIN);
  await screen.findByTestId('coverage-maths');
  const m = REPORT.maths;
  expect(screen.getByTestId('coverage-maths')).toHaveTextContent(`Maths marks: ${share(m.by_rule.marks, m.by_rule.percent, m.denominator)}`);
  const ao1 = within(screen.getByTestId('coverage-ao')).getByText('AO1').closest('tr');
  const row = REPORT.ao.rows.find((r) => r.key === 'AO1');
  expect(ao1).toHaveTextContent(`${row.percent}%`);
  expect(ao1).toHaveTextContent(`${row.target}%`);
  expect(ao1).toHaveTextContent(`${row.gap} points`);
  expect(screen.getByTestId('coverage-knowledge')).toHaveTextContent(
    `Core knowledge items assessed directly: ${REPORT.knowledge.core_assessed} of ${REPORT.knowledge.core_total}`);
  const link = REPORT.knowledge.prerequisite_links[0];
  expect(screen.getByTestId('coverage-prerequisites')).toHaveTextContent(`Probable prerequisite links for a reviewer to confirm (${REPORT.knowledge.prerequisite_links.length})`);
  expect(screen.getByTestId('coverage-prerequisites')).toHaveTextContent(`${link.question_id}${link.part}${link.atom}${link.atom_spec_ref}`);
  expect(screen.getByTestId('coverage-facility')).toHaveTextContent('No trial data');
  expect(screen.queryByText(/facility.*\d+%/)).not.toBeInTheDocument();
});

test('a platform admin can switch to a school’s bank', async () => {
  renderPage(ADMIN);
  await screen.findByTestId('coverage-statement');
  await screen.findByRole('option', { name: 'Alder School' });
  await userEvent.selectOptions(screen.getByLabelText('Bank'), 'org-a');
  await waitFor(() => expect(bankAdminApi.getCoverage).toHaveBeenLastCalledWith({ scope: 'school', organisation_id: 'org-a' }));
});

test('a school administrator sees only their own school, with no bank picker', async () => {
  renderPage(SCHOOL_ADMIN, '/admin/bank/coverage?organisation_id=org-b');
  await screen.findByTestId('coverage-statement');
  expect(bankAdminApi.getCoverage).toHaveBeenCalledWith({ scope: 'school' });
  expect(screen.queryByLabelText('Bank')).not.toBeInTheDocument();
  expect(adminApi.getOrganisations).not.toHaveBeenCalled();
  expect(screen.getByTestId('school-admin-header')).toBeInTheDocument();
});

test('a refused report says so and shows no numbers', async () => {
  bankAdminApi.getCoverage.mockRejectedValue({ response: { status: 403 } });
  renderPage(ADMIN);
  await screen.findByTestId('coverage-failed');
  expect(handleApiError).toHaveBeenCalled();
  expect(screen.queryByTestId('coverage-shortages')).not.toBeInTheDocument();
});

test('an empty bank says there is nothing to count', async () => {
  bankAdminApi.getCoverage.mockResolvedValue({ data: { ...REPORT, totals: { ...REPORT.totals, questions: 0 } } });
  renderPage(ADMIN);
  await screen.findByTestId('coverage-empty');
  expect(screen.queryByTestId('coverage-shortages')).not.toBeInTheDocument();
});

test('the Markdown and JSON files download', async () => {
  const created = [];
  window.URL.createObjectURL = jest.fn((blob) => { created.push(blob); return 'blob:x'; });
  window.URL.revokeObjectURL = jest.fn();
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  bankAdminApi.getCoverageMarkdown.mockResolvedValue({ data: '# Bank coverage report' });
  renderPage(ADMIN);
  await screen.findByTestId('coverage-statement');
  await userEvent.click(screen.getByRole('button', { name: /Markdown/ }));
  await waitFor(() => expect(bankAdminApi.getCoverageMarkdown).toHaveBeenCalledWith({ scope: 'shared' }));
  await userEvent.click(screen.getByRole('button', { name: /JSON/ }));
  expect(created.map((b) => b.type)).toEqual(['text/markdown', 'application/json']);
  expect(click).toHaveBeenCalledTimes(2);
  click.mockRestore();
});
