import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BankQuestionPanel } from '@/components/bank/BankQuestionPanel';
import { BankQuestionCard } from '@/components/bank/BankQuestionCard';
import { bankApi } from '@/services/api';

jest.mock('@/services/api', () => ({
  bankApi: {
    listQuestions: jest.fn(),
    getAssessmentCopies: jest.fn(),
    getWhy: jest.fn(),
    getStudentView: jest.fn(),
    getAsset: jest.fn(),
  },
}));

const item = {
  version_id: 'v1', question_id: 'TST-0001', title: 'Synthetic ramp', tier: 'both',
  total_marks: 6, ao: ['AO1', 'AO2'], badges: [], pilot_label: null,
};
const listing = (over = {}) => ({
  data: { items: [item], total: 1, facets: { tier: { both: 1 }, topic: { Motion: 1 } }, explain: null, ...over },
});
const copy = {
  questionNumber: 1, questionType: 'STRUCTURED_WITH_PARTS', answerType: 'BANK', maxMarks: 6,
  questionBody: 'A made-up trolley rolls.', figures: [], stemFigureIds: [], parts: [],
  bankRef: { versionId: 'v1', questionId: 'TST-0001', versionSeq: 2 },
};
const why = {
  data: {
    title: 'Synthetic ramp', total_marks: 6, badges: [], marks_by_ao: { AO1: 2 }, spec_points: [], knowledge: [],
    source: { bank: 'shared', origin: 'bank_original' }, warnings: [], blocked: [],
  },
};

const panel = (props = {}) => render(
  <BankQuestionPanel open onClose={() => {}} onAdd={() => {}} onTargetChange={() => {}} {...props} />,
);

beforeEach(() => {
  jest.clearAllMocks();
  bankApi.listQuestions.mockResolvedValue(listing());
  bankApi.getWhy.mockResolvedValue(why);
  bankApi.getAssessmentCopies.mockResolvedValue({ data: { questions: [copy] } });
});

test('asks only for questions that can be added, and sends the chosen filter', async () => {
  panel();
  await screen.findByText('Synthetic ramp');
  expect(bankApi.listQuestions).toHaveBeenLastCalledWith({ purpose: 'add_to_assessment' });
  fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'Motion' } });
  await waitFor(() => expect(bankApi.listQuestions).toHaveBeenLastCalledWith({ purpose: 'add_to_assessment', topic: 'Motion' }));
});

test('adds the copy the server builds', async () => {
  const onAdd = jest.fn();
  panel({ onAdd });
  fireEvent.click(await screen.findByRole('button', { name: 'Add Synthetic ramp' }));
  await waitFor(() => expect(onAdd).toHaveBeenCalledWith([copy]));
  expect(bankApi.getAssessmentCopies).toHaveBeenCalledWith(['v1']);
});

test('a question already in the assessment cannot be added twice', async () => {
  panel({ addedVersionIds: ['v1'] });
  expect(await screen.findByRole('button', { name: 'Add Synthetic ramp' })).toBeDisabled();
});

test('shows why the server refused', async () => {
  bankApi.getAssessmentCopies.mockRejectedValue({ response: { status: 422, data: { detail: 'No longer available [BANK_QUESTION_NOT_AVAILABLE]' } } });
  const onAdd = jest.fn();
  panel({ onAdd });
  fireEvent.click(await screen.findByRole('button', { name: 'Add Synthetic ramp' }));
  expect(await screen.findByTestId('bank-panel-error')).toHaveTextContent('No longer available');
  expect(onAdd).not.toHaveBeenCalled();
});

test.each([
  ['', 18, '18 marks so far'],
  ['20', 18, '18 of 20 marks'],
  ['20', 20, '20 of 20 marks (target met)'],
  ['20', 23, '23 of 20 marks (3 over)'],
])('running total with target "%s" and %i marks', async (target, totalMarks, text) => {
  panel({ target, totalMarks });
  await screen.findByText('Synthetic ramp');
  expect(screen.getByTestId('bank-running-total').textContent).toBe(text);
});

test('opens "Why this question"', async () => {
  panel();
  fireEvent.click(await screen.findByRole('button', { name: 'Why this question' }));
  expect(await screen.findByTestId('why-this-question')).toHaveTextContent('Marks by assessment objective: AO1: 2');
});

const card = (props = {}) => render(
  <BankQuestionCard question={copy} index={0} count={2} onMove={() => {}} onRemove={() => {}} {...props} />,
);

test('the locked card can be moved and removed but has nothing to edit', async () => {
  const onMove = jest.fn();
  const onRemove = jest.fn();
  card({ onMove, onRemove });
  expect(await screen.findByText('Synthetic ramp')).toBeInTheDocument();
  expect(screen.getByText('TST-0001 · version 2 · 6 marks')).toBeInTheDocument();
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Move question 1 up' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Move question 1 down' }));
  expect(onMove).toHaveBeenCalledWith(0, 1);
  fireEvent.click(screen.getByRole('button', { name: 'Remove question 1' }));
  expect(onRemove).toHaveBeenCalledWith(0);
});

test('a withdrawn question still shows, and previews from the stored copy', async () => {
  bankApi.getWhy.mockRejectedValue({ response: { status: 404 } });
  card();
  expect(await screen.findByTestId('bank-card-gone')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Preview as students see it' }));
  expect(await screen.findByTestId('bank-student-preview')).toBeInTheDocument();
  expect(bankApi.getStudentView).not.toHaveBeenCalled();
});
