/**
 * QB-05 C1: the real student attempt page with a question-bank copy next to a legacy structured
 * question. The bank part renders through BankPartResponses, its figures come from the attempt
 * figure route, autosave sends the bank_response, and the legacy part is unchanged.
 */
import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import axios from 'axios';
import { publicApi } from '@/services/api';
import { EnhancedAttemptPage } from './EnhancedAttemptPage';

jest.mock('axios');
jest.mock('mathlive', () => ({}));
jest.mock('jsxgraph', () => ({}));
jest.mock('@/services/api', () => ({ publicApi: { getAttemptFigure: jest.fn() } }));
jest.mock('../hooks/use-fullscreen-security', () => ({
  useFullscreenSecurity: () => ({
    showWarningModal: false, showFullscreenPrompt: false, fullscreenSupported: false, fullscreenExitCount: 0,
    isLockedOut: false, warningMessage: '', enterFullscreen: jest.fn(), dismissWarning: jest.fn(),
  }),
}));

const ok = { status: 'supported' };
const BANK_Q = {
  questionNumber: 1, questionType: 'STRUCTURED_WITH_PARTS', questionBody: 'A student builds a robot buggy.', maxMarks: 4,
  figures: [
    { id: 'fig1', kind: 'context_picture', caption: 'Figure 1: the buggy', altText: 'A small robot buggy on four wheels.', decorative: true, hasFile: true, data: null },
    { id: 'fig2', kind: 'circuit_interactive', caption: 'Figure 2: the circuit', altText: 'A battery and a motor in a loop with three meter positions.', decorative: false, hasFile: false, data: {} },
    { id: 'tab1', kind: 'table', caption: 'Table 1', altText: 'Results table.', decorative: false, hasFile: false,
      data: { headers: ['t in s', 'Q in C'], rows: [['40', '20.0']] } },
  ],
  stemFigureIds: ['fig1'],
  parts: [
    { partLabel: 'a', partPrompt: 'Name the meter. Then place it in Figure 2.', maxMarks: 2, answerType: 'BANK', figureIds: ['fig2'],
      responses: [
        { id: 'a_name', type: 'short_text', capability: ok },
        { id: 'a_place', type: 'place_component', capability: { status: 'blocked', reason: 'Placing a component needs QB-07.' } },
      ] },
    { partLabel: 'c', partPrompt: 'Calculate the charge. Use Table 1. Give the unit.', maxMarks: 2, answerType: 'BANK', figureIds: ['tab1'],
      responses: [
        { id: 'c_value', type: 'number', unit: null, capability: ok },
        { id: 'c_unit', type: 'choice', options: ['A', 'C', 'J'], capability: ok },
      ] },
  ],
};
const LEGACY_Q = {
  questionNumber: 2, questionType: 'STRUCTURED_WITH_PARTS', questionBody: 'Legacy question.', maxMarks: 2,
  parts: [{ partLabel: 'a', partPrompt: 'Explain why the lamp is dim.', maxMarks: 2, questionType: 'TEXT', answerType: 'TEXT' }],
};

function renderPage(saved = {}) {
  axios.get.mockResolvedValue({ data: {
    attempt: { attempt_id: 'att-1', status: 'in_progress', answers: saved },
    assessment: { id: 'as-1', title: 'QB-05', assessmentMode: 'SUMMATIVE', questions: [BANK_Q, LEGACY_Q] },
  } });
  axios.post.mockResolvedValue({ data: { success: true } });
  return render(
    <MemoryRouter initialEntries={['/enhanced-attempt/att-1']}>
      <Routes><Route path="/enhanced-attempt/:attemptId" element={<EnhancedAttemptPage />} /></Routes>
    </MemoryRouter>,
  );
}

beforeAll(() => {
  global.URL.createObjectURL = jest.fn(() => 'blob:fig');
  global.URL.revokeObjectURL = jest.fn();
});
beforeEach(() => {
  jest.clearAllMocks();
  publicApi.getAttemptFigure.mockResolvedValue({ data: new Blob(['png']) });
});

test('a bank question renders its stem figure, part figures, table and fields; nothing is dropped', async () => {
  renderPage();
  await screen.findByText('A student builds a robot buggy.');
  await waitFor(() => expect(publicApi.getAttemptFigure).toHaveBeenCalledWith('att-1', 1, 'fig1'));
  expect(publicApi.getAttemptFigure).not.toHaveBeenCalledWith('att-1', 1, 'fig2');  // no file: never requested
  expect(screen.getByText("This figure can't be drawn yet.")).toBeInTheDocument();
  expect(screen.getByRole('table', { name: 'Table 1' })).toBeInTheDocument();
  expect(screen.getByTestId('blocked-a')).toHaveTextContent('Placing a component needs QB-07.');
  expect(screen.getByLabelText('Part (a) your answer')).toBeInTheDocument();
  expect(screen.getByLabelText('Answer')).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Unit' })).toBeInTheDocument();
  expect(screen.queryByText('Draw / Plot')).not.toBeInTheDocument();         // requiresDrawing() does not gate bank parts
  expect(screen.queryByText(/sketch your answer/)).not.toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: '(a)' })).getByText('2 marks')).toBeInTheDocument();
});

test('autosave sends the bank_response under the usual part key', async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByText('A student builds a robot buggy.');
  await user.type(screen.getByLabelText('Answer'), '20');
  await user.click(screen.getByLabelText('C'));
  await waitFor(() => expect(axios.post).toHaveBeenCalledWith(
    expect.stringContaining('/public/enhanced-attempt/att-1/autosave'), expect.anything()), { timeout: 4000 });
  const body = axios.post.mock.calls.find(([url]) => url.includes('/autosave'))[1];
  expect(JSON.parse(body.answers['1-c'])).toEqual({
    _type: 'bank_response', formatVersion: '1',
    fields: { c_value: { type: 'number', value: '20' }, c_unit: { type: 'choice', value: 'C' } },
  });
});

test('a saved bank answer is restored on reload', async () => {
  const saved = { '1-c': JSON.stringify({ _type: 'bank_response', formatVersion: '1', fields: {
    c_value: { type: 'number', value: '0.50' }, c_unit: { type: 'choice', value: 'C' } } }) };
  renderPage(saved);
  expect(await screen.findByLabelText('Answer')).toHaveValue('0.50');
  expect(screen.getByLabelText('C')).toBeChecked();
});

test('a legacy structured question renders exactly as before (text input, no bank components)', async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByText('A student builds a robot buggy.');
  await user.click(screen.getByRole('button', { name: /next/i }));
  await screen.findByText('Legacy question.');
  expect(screen.getByTestId('text-answer-input')).toBeInTheDocument();
  expect(screen.queryByTestId(/bank-part-responses/)).not.toBeInTheDocument();
});

describe('phone layout', () => {
  test('the phone bar opens the question list as a panel; choosing a question closes it and returns focus', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('A student builds a robot buggy.');
    const bar = screen.getByTestId('attempt-phone-bar');
    expect(within(bar).getByText('Question 1 of 2')).toBeInTheDocument();
    const toggle = within(bar).getByRole('button', { name: 'Questions' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    const panel = screen.getByRole('dialog', { name: 'Questions' });
    expect(within(panel).getByRole('button', { name: 'Close question list' })).toHaveFocus();
    expect(within(panel).getByRole('button', { name: /Submit Assessment/ })).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: /Question 2/ }));
    expect(screen.queryByRole('dialog', { name: 'Questions' })).not.toBeInTheDocument();
    expect(await screen.findByText('Legacy question.')).toBeInTheDocument();
    expect(toggle).toHaveFocus();
  });

  test('Escape closes the question list', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('A student builds a robot buggy.');
    await user.click(within(screen.getByTestId('attempt-phone-bar')).getByRole('button', { name: 'Questions' }));
    expect(screen.getByRole('dialog', { name: 'Questions' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Questions' })).not.toBeInTheDocument();
  });
});
