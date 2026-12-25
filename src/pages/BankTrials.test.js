import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { adminApi, bankAdminApi, bankTrialApi } from '@/services/api';
import { BankTrialsPage, eligibleHead } from './BankTrialsPage';
import { BankTrialDetailPage } from './BankTrialDetailPage';
import { TrialAdjudicationPage, TrialMarkingPage } from './TrialMarkingPage';
import { FacilityPanel } from '@/components/bank/Trials';
import { CoverageReport } from '@/components/bank/CoverageReport';
import REPORT from '@/components/bank/__fixtures__/coverage-report.json';

// QB-11 pages. All data is synthetic. The report and detail shapes follow services/bank/trials.py.

jest.mock('@/components/Navbar', () => ({ Navbar: () => <nav data-testid="navbar" /> }));
jest.mock('@/components/SchoolAdminHeader', () => ({ SchoolAdminHeader: () => <nav data-testid="school-admin-header" /> }));
jest.mock('@/services/api', () => ({
  adminApi: { getOrganisations: jest.fn(), getTeachers: jest.fn() },
  bankAdminApi: {
    listQuestions: jest.fn(), getPilots: jest.fn(), getTrials: jest.fn(), createTrial: jest.fn(), getTrial: jest.fn(),
    approveTrial: jest.fn(), closeTrial: jest.fn(), cancelTrial: jest.fn(), collectTrial: jest.fn(), setTrialGrant: jest.fn(),
    generateTrialReports: jest.fn(), getCalibrationReport: jest.fn(), getCalibrationGates: jest.fn(),
    approveCalibrationGates: jest.fn(), withdrawCalibrationGates: jest.fn(),
  },
  bankTrialApi: { getMe: jest.fn(), getMarkingQueue: jest.fn(), mark: jest.fn(), getAdjudicationQueue: jest.fn(), adjudicate: jest.fn() },
}));
jest.mock('@/lib/handle-error', () => ({ handleApiError: jest.fn(), showSuccess: jest.fn() }));

const ADMIN = { user_id: 'admin-1', name: 'Ada Admin', role: 'admin' };
const TEACHER = { user_id: 't-1', name: 'Tom Teacher', role: 'teacher', organisation_id: 'org-c' };
const SENTENCE = 'I confirm this trial has the permission recorded above and that BlueAI may collect de-identified answers from these schools for marking calibration.';
const GATES = {
  gates: { version: '1', trial_min_responses: 30, min_nonblank_per_part: 30, one_mark: { exact_min: 0.95 }, multi_mark: { within_one_min: 0.9, exact_min: 0.7 },
           mae_max: 0.5, bias_abs_max: 0.25, critical_max: 0, critical: { diff_at_least: 2, full_vs_zero_min_marks: 2 }, min_reference_levels: 3 },
  sha256: 'abcdef0123456789'.repeat(4), version: '1', approved: false, approval: null,
  confirmation: 'I approve these calibration gates (version 1, abcdef012345) as the rule for marking a bank question calibrated.',
};
const head = (qid, extra = {}) => ({
  question_id: qid, head_version_id: `v-${qid}`, head_version_seq: 1, head: { title: `Question ${qid}` },
  lifecycle: { flags: { reviewed: true, checked: true }, workflow: 'open', assignment_blocked: false }, ...extra,
});
const TRIAL = {
  trial_id: 'tr-1', name: 'Autumn electricity trial', state: 'planned', starts_at: '2026-12-01T00:00:00+00:00', ends_at: '2026-12-29T00:00:00+00:00',
  versions: [{ version_id: 'v-PHY-0004', question_id: 'PHY-0004', version_seq: 1 }], organisation_ids: ['org-a'], class_ids: [],
  permission: { basis: 'school_agreement', reference: 'DPA-17', approved_by: { name: 'Head A', role: 'Headteacher', organisation: 'Alder' }, approved_on: '2026-11-20' },
  protocol_ref: 'QB-11 protocol v1', retention_days: 365,
};
const REPORT_DOC = {
  id: 'rep-1', question_id: 'PHY-0004', version_seq: 1, outcome: 'fail', generated_at: '2026-12-10T09:00:00+00:00', generated_by: { name: 'Ada Admin' },
  gates: { version: '1', sha256: GATES.sha256, approved: true },
  marker_stamp: { rule_engine_version: '1.1.0', model: 'gpt-4o', prompt_version: '1', used_ai: true, model_snapshots: ['gpt-4o-2024-08-06'] },
  parts: [{
    part_label: 'a', max_marks: 2, n: 30, n_collected: 34, n_blank: 2, n_not_machine_marked: 0, n_unmarked: 0, n_awaiting_adjudication: 2,
    n_excluded_earlier_marker: 0, result: 'fail', facility: 0.55, distribution: { 0: 8, 1: 11, 2: 11 },
    metrics: { bias: 0.3, critical_over: 1, critical_under: 0, qwk: null }, raw_teacher_agreement: { n: 32, exact: 0.75, within_one: 0.94 },
    gates: [{ gate: 'sample', value: 30, threshold: 30, op: '>=', result: 'pass' }, { gate: 'critical', value: 1, threshold: 0, op: '<=', result: 'fail' },
            { gate: 'exact', value: 0.8, threshold: 0.7, op: '>=', result: 'pass' }],
  }],
};

beforeEach(() => {
  jest.clearAllMocks();
  adminApi.getOrganisations.mockResolvedValue({ data: { organisations: [{ id: 'org-a', name: 'Alder School' }, { id: 'org-b', name: 'Birch School' }] } });
  adminApi.getTeachers.mockResolvedValue({ data: [{ user_id: 't-1', name: 'Tom Teacher', email: 't@example.com', role: 'teacher' },
                                                  { user_id: 'admin-1', name: 'Ada Admin', email: 'a@example.com', role: 'admin' }] });
  bankAdminApi.getCalibrationGates.mockResolvedValue({ data: GATES });
  bankAdminApi.getTrials.mockResolvedValue({ data: { trials: [] } });
  bankAdminApi.listQuestions.mockResolvedValue({ data: { questions: [head('PHY-0004'), head('PHY-0007', { lifecycle: { flags: { reviewed: true, checked: true }, workflow: 'needs_revision' } })] } });
  bankAdminApi.getPilots.mockResolvedValue({ data: { pilots: [{ pilot_id: 'p-1', reason: 'Supervised pilot', ends_at: '2027-01-30', content_scope_key: 'shared', ended: false }] } });
  bankAdminApi.getTrial.mockResolvedValue({ data: { trial: TRIAL, revisions: [{ ...TRIAL, revision: 1, actor: { name: 'Ada Admin' }, recorded_at: '2026-12-01T09:00' }],
                                                    grants: [], progress: { 'v-PHY-0004': { question_id: 'PHY-0004', version_seq: 1, parts: {} } }, reports: [],
                                                    approval_sentence: SENTENCE } });
});

const at = (path, element, route) => render(<MemoryRouter initialEntries={[path]}><Routes><Route path={route || path} element={element} /></Routes></MemoryRouter>);

test('eligible heads are reviewed, checked, open and not blocked', () => {
  expect(eligibleHead(head('A'))).toBe(true);
  expect(eligibleHead(head('A', { lifecycle: { flags: { reviewed: true, checked: true }, workflow: 'open', assignment_blocked: true } }))).toBe(false);
  expect(eligibleHead(head('A', { lifecycle: { flags: { reviewed: false, checked: true }, workflow: 'open' } }))).toBe(false);
});

test('gates are approved only with the exact sentence, naming the file hash', async () => {
  bankAdminApi.approveCalibrationGates.mockResolvedValue({ data: {} });
  at('/admin/bank/trials', <BankTrialsPage user={ADMIN} />);
  const panel = await screen.findByTestId('gates-panel');
  expect(within(panel).getByTestId('gates-state')).toHaveTextContent('Not approved');
  expect(panel).toHaveTextContent('abcdef012345');
  expect(within(panel).getByTestId('gates-list')).toHaveTextContent('One-mark parts: exact agreement at least 95%');
  const button = within(panel).getByTestId('approve-gates');
  expect(button).toBeDisabled();
  await userEvent.type(within(panel).getByLabelText('Gates confirmation'), 'I approve');
  expect(button).toBeDisabled();
  fireEvent.change(within(panel).getByLabelText('Gates confirmation'), { target: { value: GATES.confirmation } });
  await userEvent.click(button);
  expect(bankAdminApi.approveCalibrationGates).toHaveBeenCalledWith(GATES.confirmation);
});

test('planning offers only eligible heads and sends the permission as recorded', async () => {
  bankAdminApi.createTrial.mockResolvedValue({ data: { trial_id: 'tr-9' } });
  at('/admin/bank/trials', <BankTrialsPage user={ADMIN} />);
  await screen.findByTestId('pick-PHY-0004');
  expect(screen.queryByTestId('pick-PHY-0007')).not.toBeInTheDocument();
  expect(bankAdminApi.listQuestions).toHaveBeenCalledWith({ status: 'reviewed', scope_key: 'shared', limit: 200 });
  const create = screen.getByTestId('create-trial');
  expect(create).toBeDisabled();
  await userEvent.type(screen.getByLabelText('Trial name'), 'Autumn trial');
  await userEvent.click(screen.getByTestId('pick-PHY-0004'));
  await userEvent.click(await screen.findByTestId('school-org-a'));
  await userEvent.selectOptions(screen.getByLabelText('Pilot'), 'p-1');
  await userEvent.type(screen.getByLabelText('Permission reference'), 'DPA-17');
  await userEvent.type(screen.getByLabelText('Approver name'), 'Head A');
  await userEvent.type(screen.getByLabelText('Approver role'), 'Headteacher');
  await userEvent.type(screen.getByLabelText('Protocol reference'), 'QB-11 protocol v1');
  await userEvent.click(create);
  const body = bankAdminApi.createTrial.mock.calls[0][0];
  expect(body).toMatchObject({ name: 'Autumn trial', content_scope: 'shared', organisation_id: null, version_ids: ['v-PHY-0004'],
                               organisation_ids: ['org-a'], class_ids: [], pilot_id: 'p-1', protocol_ref: 'QB-11 protocol v1', retention_days: 365 });
  expect(body.permission).toMatchObject({ basis: 'school_agreement', reference: 'DPA-17', approved_by: { name: 'Head A', role: 'Headteacher', organisation: null } });
  for (const k of ['verified', 'trialled', 'calibrated', 'status', 'passed']) expect(body).not.toHaveProperty(k);
});

test('a planned trial shows its permission and is approved only with the sentence', async () => {
  bankAdminApi.approveTrial.mockResolvedValue({ data: {} });
  at('/admin/bank/trials/tr-1', <BankTrialDetailPage user={ADMIN} />, '/admin/bank/trials/:trialId');
  expect(await screen.findByTestId('trial-permission')).toHaveTextContent('School agreement, DPA-17; approved by Head A (Headteacher, Alder) on 2026-11-20');
  const approve = screen.getByTestId('approve-trial');
  expect(approve).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Approval confirmation'), { target: { value: SENTENCE } });
  await userEvent.click(approve);
  expect(bankAdminApi.approveTrial).toHaveBeenCalledWith('tr-1', SENTENCE);
  expect(screen.queryByTestId('collect')).not.toBeInTheDocument();
});

test('an approved trial collects, shows progress and opens a report with each gate row', async () => {
  const approved = { ...TRIAL, state: 'approved' };
  bankAdminApi.getTrial.mockResolvedValue({ data: {
    trial: approved, revisions: [], grants: [{ user_id: 't-1', user_name: 'Tom Teacher', role: 'marker' }], approval_sentence: SENTENCE,
    progress: { 'v-PHY-0004': { question_id: 'PHY-0004', version_seq: 1, parts: { a: { collected: 34, blank: 2, agreed: 25, awaiting_adjudication: 2, adjudicated: 5 } } } },
    reports: [{ id: 'rep-1', question_id: 'PHY-0004', version_seq: 1, outcome: 'fail', generated_at: '2026-12-10T09:00', gates: { approved: true } }],
  } });
  bankAdminApi.collectTrial.mockResolvedValue({ data: { counts: { added: 34, already_collected: 0, skipped_outside_window: 3 } } });
  bankAdminApi.getCalibrationReport.mockResolvedValue({ data: REPORT_DOC });
  at('/admin/bank/trials/tr-1', <BankTrialDetailPage user={ADMIN} />, '/admin/bank/trials/:trialId');
  await userEvent.click(await screen.findByTestId('collect'));
  expect(await screen.findByTestId('collect-counts')).toHaveTextContent('34 added · 0 already collected · 3 marked outside the dates');
  const row = screen.getByTestId('progress-PHY-0004-a');
  expect(row).toHaveTextContent('PHY-0004 (a)342002525');
  expect(screen.getByTestId('trial-grants')).toHaveTextContent('Tom Teacher · marker');
  await userEvent.click(screen.getByTestId('open-report-rep-1'));
  const rep = await screen.findByTestId('calibration-report');
  expect(within(rep).getByTestId('report-part-a')).toHaveTextContent('Critical errors1at most 0fail');
  expect(within(rep).getByTestId('report-part-a')).toHaveTextContent('Exact agreement80%at least 70%pass');
  expect(within(rep).getByTestId('facility-a')).toHaveTextContent('Facility 55% from 30 reference marks');
  expect(within(rep).getByTestId('report-marker')).toHaveTextContent('gpt-4o-2024-08-06');
  expect(rep).not.toHaveTextContent('answer');
});

const ITEM = {
  response_id: 'r-1', trial_id: 'tr-1', question_id: 'PHY-0004', version_seq: 1, part_label: 'a', max_marks: 2, stem: 'A circuit.',
  part_text: 'Calculate the charge.', answer_format: [{ id: 'a_value', type: 'number', unit: 'C' }], figures: [],
  mark_scheme: { points: [{ id: 'a1', marks: 1, answer: 'Q = I t' }, { id: 'a2', marks: 1, answer: '20' }], partial_credit: [] },
  answer: { a_value: '20' },
};

test('the marking queue is blind, keyboard friendly and never says whether the mark agreed', async () => {
  bankTrialApi.getMarkingQueue.mockResolvedValueOnce({ data: { items: [ITEM, { ...ITEM, response_id: 'r-2', answer: { a_value: '19' } }], remaining: 2 } });
  bankTrialApi.mark.mockResolvedValue({ data: { recorded: true, response_id: 'r-1' } });
  const { container } = at('/bank/trials/marking', <TrialMarkingPage user={TEACHER} />);
  expect(await screen.findByTestId('trial-answer')).toHaveTextContent('20 C');
  expect(screen.getByTestId('trial-scheme')).toHaveTextContent('Q = I t (1 mark)');
  expect(screen.getByTestId('trial-item')).not.toHaveTextContent(/BlueAI|ai_mark|gpt|score/i);
  expect(screen.queryByTestId('adjudication-marks')).not.toBeInTheDocument();
  fireEvent.keyDown(window, { key: '2' });
  expect(screen.getByTestId('mark-2')).toHaveAttribute('aria-checked', 'true');
  fireEvent.keyDown(window, { key: '3' });                                  // above the maximum: ignored
  expect(screen.getByTestId('mark-2')).toHaveAttribute('aria-checked', 'true');
  fireEvent.keyDown(window, { key: 'Enter' });
  await waitFor(() => expect(bankTrialApi.mark).toHaveBeenCalledWith('r-1', { mark: 2, note: null }));
  expect(await screen.findByTestId('trial-answer')).toHaveTextContent('19 C');
  expect(screen.getByTestId('queue-position')).toHaveTextContent('1 saved');
  expect(container).not.toHaveTextContent(/agree/i);
});

test('without a grant the queue is simply empty', async () => {
  bankTrialApi.getMarkingQueue.mockResolvedValue({ data: { items: [], remaining: 0 } });
  at('/bank/trials/marking', <TrialMarkingPage user={TEACHER} />);
  expect(await screen.findByTestId('queue-empty')).toHaveTextContent('Nothing is waiting for you to mark.');
});

test('adjudication shows both marks and needs a reason', async () => {
  bankTrialApi.getAdjudicationQueue.mockResolvedValueOnce({ data: { items: [{ ...ITEM, teacher_mark: 1, teacher_note: 'No unit', ai_mark: 2,
    ai_points: [{ id: 'a2', awarded: true, evidence: 'value 20' }] }], remaining: 1 } });
  bankTrialApi.getAdjudicationQueue.mockResolvedValue({ data: { items: [], remaining: 0 } });
  bankTrialApi.adjudicate.mockResolvedValue({ data: { recorded: true } });
  at('/bank/trials/adjudication', <TrialAdjudicationPage user={TEACHER} />);
  const marks = await screen.findByTestId('adjudication-marks');
  expect(marks).toHaveTextContent('Teacher’s mark: 1 (“No unit”)');
  expect(marks).toHaveTextContent('BlueAI’s mark: 2');
  await userEvent.click(screen.getByTestId('mark-2'));
  expect(screen.getByTestId('save-mark')).toBeDisabled();
  await userEvent.type(screen.getByLabelText('Reason'), 'The unit is in the working.');
  await userEvent.click(screen.getByTestId('save-mark'));
  expect(bankTrialApi.adjudicate).toHaveBeenCalledWith('r-1', { mark: 2, reason: 'The unit is in the working.' });
  expect(await screen.findByTestId('queue-empty')).toHaveTextContent('1 saved');
});

test('facility sits beside the estimate and says where it came from', () => {
  const { rerender } = render(<FacilityPanel facility={null} />);
  expect(screen.getByTestId('facility-none')).toHaveTextContent('No trial data yet');
  rerender(<FacilityPanel facility={{ generated_at: '2026-12-01T10:00', outcome: 'pass', marker_current: false, question_facility: 0.5,
                                       parts: [{ part_label: 'a', n: 34, facility: 0.6176, distribution: { 0: 6, 1: 14, 2: 14 } }] }} />);
  const panel = screen.getByTestId('facility-panel');
  expect(panel).toHaveTextContent('earlier marker');
  expect(panel).toHaveTextContent('author’s difficulty estimate is unchanged');
  expect(panel).toHaveTextContent('Facility 61.8% from 34 reference marks');
});

test('coverage shows empirical facility per part and the calibration counts', () => {
  render(<CoverageReport report={REPORT} />);
  const table = screen.getByTestId('coverage-facility');
  const row = within(table).getByText('PHY-0002').closest('tr');
  expect(row).toHaveTextContent('50%');
  expect(row).toHaveTextContent('(a) 61.8% n 34; (b) 41.9% n 31');
  expect(within(within(table).getByText('PHY-0001').closest('tr')).getByText('No trial data')).toBeInTheDocument();
  expect(screen.getByTestId('coverage-calibration')).toHaveTextContent('1 calibrated with an earlier marker');
  expect(screen.getByTestId('coverage-shortages')).toHaveTextContent('questions calibrated with an earlier marker');
});
