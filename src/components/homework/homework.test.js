import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AssignWorkFields, EMPTY_WORK } from '@/components/homework/AssignWorkFields';
import { AssignmentProgressDialog } from '@/components/homework/AssignmentProgressDialog';
import { SetFollowUpDialog, defaultTitle } from '@/components/homework/SetFollowUpDialog';
import { FollowUpList } from '@/components/homework/FollowUpList';
import { QuestionRoleControl } from '@/components/homework/QuestionRoleControl';
import { localInputToIso } from '@/components/homework/labels';
import { teacherApi } from '@/services/api';

jest.mock('@/services/api', () => ({
  teacherApi: {
    getAllStudents: jest.fn(),
    getAssignmentProgress: jest.fn(),
    getFollowUpSuggestions: jest.fn(),
    createFollowUp: jest.fn(),
    getFollowUps: jest.fn(),
    getFollowUpEvidence: jest.fn(),
    refreshAssignmentSnapshot: jest.fn(),
  },
  bankApi: { listQuestions: jest.fn(), getAssessmentCopies: jest.fn(), getWhy: jest.fn(), getStudentView: jest.fn(), getAsset: jest.fn() },
}));

const roster = { data: { students: [
  { id: 's1', first_name: 'Ada', last_name: 'One' },
  { id: 's2', first_name: 'Ben', last_name: 'Two' },
  { id: 's3', first_name: 'Cal', last_name: 'Three' },
] } };

beforeEach(() => {
  jest.clearAllMocks();
  teacherApi.getAllStudents.mockResolvedValue(roster);
});

// ---------------------------------------------------------------- setting work

test('choosing students loads the class and records who is chosen', async () => {
  const onChange = jest.fn();
  const { rerender } = render(<AssignWorkFields classId="c1" value={EMPTY_WORK} onChange={onChange} />);
  fireEvent.click(screen.getByLabelText('Chosen students'));
  expect(onChange).toHaveBeenLastCalledWith({ ...EMPTY_WORK, studentIds: [] });
  rerender(<AssignWorkFields classId="c1" value={{ ...EMPTY_WORK, studentIds: [] }} onChange={onChange} />);
  fireEvent.click(await screen.findByLabelText('Ben Two'));
  expect(onChange).toHaveBeenLastCalledWith({ ...EMPTY_WORK, studentIds: ['s2'] });
  expect(teacherApi.getAllStudents).toHaveBeenCalledWith('c1');
});

test('a local due time becomes an ISO instant, and empty stays empty', () => {
  expect(localInputToIso('')).toBeNull();
  expect(localInputToIso('2030-01-02T09:30')).toBe(new Date('2030-01-02T09:30').toISOString());
});

// ---------------------------------------------------------------- progress

const progress = {
  data: {
    title: 'Circuits', assignment: { id: 'a1', kind: 'homework', due_at: '2030-01-01T09:00:00+00:00', student_ids: null },
    parts: [{ key: '1-a', question_number: 1, part_label: 'a', max_marks: 2 }, { key: '1-b', question_number: 1, part_label: 'b', max_marks: 1 }],
    students: [
      { student_id: 's1', name: 'Ada One', expected: true, status: 'marked', parts: { '1-a': { outcome: 'marked', marks: 2, max_marks: 2 } } },
      { student_id: 's2', name: 'Ben Two', expected: true, status: 'marked', parts: { '1-a': { outcome: 'blank' } } },
      { student_id: 's3', name: 'Cal Three', expected: true, status: 'waiting_for_marking', parts: { '1-a': { outcome: 'pending' } } },
      { student_id: 's4', name: 'Dee Four', expected: true, status: 'not_started', parts: {} },
    ],
    totals: { '1-a': { marked: 1, blank: 1, pending: 1, needs_teacher: 0, not_submitted: 1, max_marks: 2, role: null, denominator: 1, mean_marks: 2 },
              '1-b': { marked: 0, blank: 4, pending: 0, needs_teacher: 0, not_submitted: 1, max_marks: 1, role: null, denominator: 0, mean_marks: null } },
    summary: { expected: 4, marked: 2, waiting_for_marking: 1, not_started: 1 },
  },
};

test('progress keeps blank and not-marked apart and states what the average is over', async () => {
  teacherApi.getAssignmentProgress.mockResolvedValue(progress);
  render(<AssignmentProgressDialog assignmentId="a1" open onClose={() => {}} />);
  await screen.findByText('Ada One');
  const row = (name) => screen.getByText(name).closest('tr');
  expect(within(row('Ada One')).getByText('2/2')).toBeInTheDocument();
  expect(within(row('Ben Two')).getByText('Blank')).toBeInTheDocument();
  expect(within(row('Cal Three')).getByText('Not marked yet')).toBeInTheDocument();
  expect(within(row('Dee Four')).getByText('Not started')).toBeInTheDocument();
  const total = screen.getByTestId('total-1-a');
  expect(total).toHaveTextContent('2/2');
  expect(total).toHaveTextContent('over 1');
  expect(total).toHaveTextContent('1 blank, 1 not marked');
  expect(screen.getByTestId('total-1-b')).not.toHaveTextContent('over');     // nothing marked: no "over 0"
  expect(screen.getByTestId('total-1-b')).toHaveTextContent('–');
  expect(screen.getByText(/Homework/)).toBeInTheDocument();
});

// ---------------------------------------------------------------- set follow-up

const suggestions = (over = {}) => ({
  data: {
    finding: { id: 'f1', description: 'Divides instead of multiplying', misconception_id: 'EL-CUR-01', assessment_id: 'as1',
               assessment_title: 'Circuits test', question_numbers: [1] },
    can_set_follow_up: true, reason: null,
    students: [
      { student_id: 's1', name: 'Ada', confirmed: true, class_id: 'c1', class_name: '11X', finding_ids: ['f1'], unconfirmed_finding_ids: [] },
      { student_id: 's2', name: 'Ben', confirmed: false, class_id: 'c1', class_name: '11X', finding_ids: [], unconfirmed_finding_ids: ['f2'] },
    ],
    counts: [{ question_number: 1, confirmed_students: 1, denominator: 2, denominator_label: 'marked, answered responses', pending: 1, blank: 0 }],
    questions: [{ version_id: 'v2', question_id: 'TST-0002', title: 'Synthetic charge', total_marks: 4, badges: [], assignable: true }],
    suggestions_note: null, explain: null, ...over,
  },
});

test('set follow-up ticks only confirmed students, needs a question, and asks before setting', async () => {
  teacherApi.getFollowUpSuggestions.mockResolvedValue(suggestions());
  teacherApi.createFollowUp.mockResolvedValue({ data: { follow_up: { id: 'fu1', student_ids: ['s1'], join_code: 'ABC123' } } });
  const onDone = jest.fn();
  render(<SetFollowUpDialog open findingId="f1" onClose={() => {}} onDone={onDone} />);

  const ada = await screen.findByRole('checkbox', { name: /Ada/ });
  expect(ada).toBeChecked();
  expect(screen.getByRole('checkbox', { name: /Ben/ })).not.toBeChecked();
  expect(screen.getByTestId('follow-up-counts')).toHaveTextContent('1 student with a confirmed finding, out of 2 marked, answered responses');

  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();       // no question yet
  fireEvent.click(screen.getByRole('button', { name: 'Add Synthetic charge' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByDisplayValue('Follow-up: Circuits test, question 1')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(teacherApi.createFollowUp).not.toHaveBeenCalled();                  // nothing is set before the review
  expect(screen.getByTestId('follow-up-review')).toHaveTextContent('Students (1): Ada');

  fireEvent.click(screen.getByRole('button', { name: 'Set follow-up' }));
  await screen.findByTestId('follow-up-done');
  const sent = teacherApi.createFollowUp.mock.calls[0][0];
  expect(sent).toMatchObject({ finding_id: 'f1', class_id: 'c1', student_ids: ['s1'], kind: 'homework',
                               questions: [expect.objectContaining({ bankRef: { versionId: 'v2' } })] });
  expect(sent.request_id).toBeTruthy();
  expect(screen.getByText('ABC123')).toBeInTheDocument();
  expect(onDone).toHaveBeenCalled();
});

test('a retry after a failure reuses the same request id', async () => {
  teacherApi.getFollowUpSuggestions.mockResolvedValue(suggestions());
  teacherApi.createFollowUp
    .mockRejectedValueOnce({ response: { data: { detail: 'Network trouble' } } })
    .mockResolvedValueOnce({ data: { follow_up: { id: 'fu1', student_ids: ['s1'], join_code: 'ABC123' } } });
  render(<SetFollowUpDialog open findingId="f1" onClose={() => {}} />);
  await screen.findByRole('checkbox', { name: /Ada/ });
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add Synthetic charge' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Set follow-up' }));
  await screen.findByText('Network trouble');
  fireEvent.click(screen.getByRole('button', { name: 'Set follow-up' }));
  await screen.findByTestId('follow-up-done');
  const [first, second] = teacherApi.createFollowUp.mock.calls.map((c) => c[0].request_id);
  expect(first).toBe(second);
});

test('a row with nothing confirmed explains why and offers no steps', async () => {
  teacherApi.getFollowUpSuggestions.mockResolvedValue(suggestions({ can_set_follow_up: false, reason: 'No finding in this row has been confirmed yet' }));
  render(<SetFollowUpDialog open findingId="f1" onClose={() => {}} />);
  expect(await screen.findByText('No finding in this row has been confirmed yet')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
});

// ---------------------------------------------------------------- evidence

test('evidence shows each result with its reason and never claims mastery', async () => {
  teacherApi.getFollowUps.mockResolvedValue({ data: { follow_ups: [
    { id: 'fu1', description: 'Divides instead', kind: 'homework', student_ids: ['s1', 's2'], join_code: 'ABC123', assignment_id: 'a9' },
  ] } });
  teacherApi.getFollowUpEvidence.mockResolvedValue({ data: { students: [
    { student_id: 's1', name: 'Ada', status: 'marked', score: 1, result: 'observed_again', reason: '' },
    { student_id: 's2', name: 'Ben', status: 'not_started', score: null, result: 'not_assessable', reason: 'Not started' },
  ] } });
  render(<FollowUpList assessmentId="as1" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Evidence' }));
  const table = await screen.findByTestId('follow-up-evidence-fu1');
  expect(table).toHaveTextContent('Observed again');
  expect(table).toHaveTextContent('Not assessable');
  expect(table).toHaveTextContent('Not started');
  expect(table.textContent.toLowerCase()).not.toMatch(/mastered|resolved/);
});

// ---------------------------------------------------------------- role label

test('the retrieval label toggles, and a follow-up label is shown not chosen', () => {
  const onChange = jest.fn();
  const q = { questionNumber: 1, questionBody: 'x' };
  const { rerender } = render(<QuestionRoleControl question={q} index={0} onChange={onChange} />);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(onChange).toHaveBeenCalledWith(0, { ...q, role: 'retrieval' });
  rerender(<QuestionRoleControl question={{ ...q, role: 'follow_up' }} index={0} onChange={onChange} />);
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(screen.getByText('Follow-up question')).toBeInTheDocument();
});

test('a follow-up is named after the work it follows, not the finding wording', () => {
  expect(defaultTitle({ assessment_title: 'Circuits test', question_numbers: [2, 3], description: 'This answer matches…' }))
    .toBe('Follow-up: Circuits test, questions 2, 3');
  expect(defaultTitle({ assessment_title: '', question_numbers: [] })).toBe('Follow-up: earlier work');
});
