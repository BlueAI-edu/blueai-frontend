/**
 * QB-05: the teacher's submission view for a question-bank copy next to a legacy question.
 * Bank answers read with field labels; a bank part says it is marked from the approved bank
 * scheme instead of "mark using your own judgement"; legacy parts are unchanged.
 */
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import axios from 'axios';
import { EnhancedSubmissionDetailPage } from './EnhancedSubmissionDetailPage';

jest.mock('axios');
jest.mock('mathlive', () => ({}));
jest.mock('jsxgraph', () => ({}));
jest.mock('@/components/Navbar', () => ({ Navbar: () => null }));
jest.mock('@/components/ScoreReleasePanel', () => ({ ScoreReleasePanel: () => null }));  // main #407; loads services/api
jest.mock('@/components/analytics/FindingsReview', () => ({ __esModule: true, default: () => null }));  // main's diagnosis review; loads services/api

const ok = { status: 'supported' };
const data = {
  attempt: {
    attempt_id: 'att-1', status: 'submitted', student_name: 'Student', security_events: [],
    answers: {
      '1-a': JSON.stringify({ _type: 'bank_response', formatVersion: '1', fields: { a_name: { type: 'short_text', value: 'Ammeter' } } }),
      '1-c': JSON.stringify({ _type: 'bank_response', formatVersion: '1', fields: {
        c_value: { type: 'number', value: '20' }, c_unit: { type: 'choice', value: 'C' } } }),
      '2-a': 'Because the lamp is in parallel.',
    },
  },
  assessment: {
    id: 'as-1', title: 'QB-05', assessmentMode: 'SUMMATIVE_MULTI_QUESTION',
    questions: [
      { questionNumber: 1, questionType: 'STRUCTURED_WITH_PARTS', questionBody: 'Robot buggy.', maxMarks: 4, markScheme: '',
        parts: [
          { partLabel: 'a', partPrompt: 'Name the meter.', maxMarks: 2, markScheme: '', answerType: 'BANK',
            responses: [{ id: 'a_name', type: 'short_text', capability: ok },
                        { id: 'a_place', type: 'place_component', capability: { status: 'blocked', reason: 'r' } }] },
          { partLabel: 'c', partPrompt: 'Calculate the charge.', maxMarks: 2, markScheme: '', answerType: 'BANK',
            responses: [{ id: 'c_value', type: 'number', unit: null, capability: ok },
                        { id: 'c_unit', type: 'choice', options: ['A', 'C'], capability: ok }] },
        ] },
      { questionNumber: 2, questionType: 'STRUCTURED_WITH_PARTS', questionBody: 'Legacy.', maxMarks: 2, markScheme: '',
        parts: [{ partLabel: 'a', partPrompt: 'Explain.', maxMarks: 2, markScheme: '' }] },
    ],
  },
};

test('bank parts show labelled answers and the bank-scheme note; legacy parts keep their message', async () => {
  axios.get.mockResolvedValue({ data });
  render(
    <MemoryRouter initialEntries={['/teacher/submissions/att-1/enhanced']}>
      <Routes><Route path="/teacher/submissions/:attemptId/enhanced" element={<EnhancedSubmissionDetailPage user={{ role: 'teacher' }} />} /></Routes>
    </MemoryRouter>,
  );
  expect(await screen.findByText('Name the meter.')).toBeInTheDocument();
  const shown = screen.getAllByTestId('bank-response-display');
  expect(shown[0]).toHaveTextContent('Answer:Ammeter');
  expect(shown[1]).toHaveTextContent('Answer:20');
  expect(shown[1]).toHaveTextContent('Unit:C');
  expect(screen.queryByText(/short text/)).not.toBeInTheDocument();
  for (const label of ['a', 'c']) {
    expect(screen.getByTestId(`bank-scheme-note-${label}`)).toHaveTextContent('marked from its approved mark scheme');
  }
  // only the legacy part still says "use your own judgement"
  expect(screen.getAllByText(/No mark scheme available for this part/)).toHaveLength(1);
});
