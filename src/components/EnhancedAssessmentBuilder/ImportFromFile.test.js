import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ImportFromFile, { remainingFitProblems } from './ImportFromFile';
import { teacherApi } from '@/services/api';

jest.mock('@/services/api', () => ({ teacherApi: { importExtract: jest.fn() } }));
jest.mock('@/components/DiagramRenderer', () => ({ diagram }) => <div data-testid="figure">{diagram.caption}</div>);

const img = (caption) => ({ type: 'image', content: 'data:image/png;base64,AAAA', caption });

const RESPONSE = {
  source: 'uploaded_file',
  total_marks: 5,
  flags: [],
  questions: [
    {
      questionNumber: 1, printedNumber: '01', topic: 'Forces', questionType: 'STRUCTURED_WITH_PARTS',
      questionBody: 'A trolley rolls down a ramp.',
      stimuli: [img('Figure 1'), img('Figure 2')], stimulusBlock: img('Figure 1'),
      parts: [
        { partLabel: '01.1', partPrompt: 'Describe the motion.', maxMarks: 2, markScheme: 'speeds up (1)', partStimuli: [] },
        { partLabel: '01.2', partPrompt: 'Calculate the speed.', maxMarks: 3, markScheme: 'v = s / t (1)', partStimuli: [img('Figure 3')] },
      ],
      extractionFlags: [], review: { status: 'needs_review' },
    },
    {
      questionNumber: 2, printedNumber: '02', topic: 'Waves', questionType: 'STRUCTURED_WITH_PARTS', questionBody: '',
      stimuli: [], parts: [{ partLabel: '02.1', partPrompt: 'Define frequency.', maxMarks: 1, markScheme: '', partStimuli: [] }],
      extractionFlags: ['Part 02.1: no mark scheme found.'], review: { status: 'needs_review' },
    },
  ],
  fit: {
    SUMMATIVE_MULTI_QUESTION: {
      verdict: 'suitable_with_change',
      reasons: [{ code: 'needs_approval', blocking: true, message: 'x' }, { code: 'structured_needs_split', blocking: false, message: 'y' }],
      offers: [{ code: 'split_parts', message: "Summative can't hold questions with parts. Split them into 3 single questions?" }],
    },
    EXAM_STRUCTURED_GCSE_STYLE: { verdict: 'not_supported', reasons: [{ code: 'needs_approval', blocking: true, message: 'x' }], offers: [] },
  },
};

function upload(mode = 'EXAM_STRUCTURED_GCSE_STYLE', onImport = jest.fn()) {
  teacherApi.importExtract.mockResolvedValue({ data: RESPONSE });
  render(<ImportFromFile assessmentMode={mode} subject="Physics" examBoard="AQA" onImport={onImport} onCancel={jest.fn()} />);
  const input = screen.getByLabelText('Questions file');
  fireEvent.change(input, { target: { files: [new File(['x'], 'task.docx')] } });
  fireEvent.click(screen.getByText('Read file'));
  return onImport;
}

beforeEach(() => jest.clearAllMocks());

test('asks for a file first', () => {
  render(<ImportFromFile assessmentMode="SUMMATIVE_MULTI_QUESTION" onImport={jest.fn()} onCancel={jest.fn()} />);
  fireEvent.click(screen.getByText('Read file'));
  expect(screen.getByRole('alert')).toHaveTextContent('Choose a Word or PDF file first.');
  expect(teacherApi.importExtract).not.toHaveBeenCalled();
});

test('shows every figure, the mark scheme and flags, and adds only approved questions', async () => {
  const onImport = upload();
  await screen.findByText('Question 01 · Forces');
  expect(screen.getAllByTestId('figure').map((f) => f.textContent)).toEqual(['Figure 1', 'Figure 2', 'Figure 3']);
  expect(screen.getByText('Part 02.1: no mark scheme found.')).toBeInTheDocument();
  expect(screen.getByText('Add 0 questions')).toBeDisabled();

  fireEvent.click(screen.getByText('Approve all without warnings'));
  expect(screen.getByText('1 of 2 approved')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Add 1 question'));

  const added = onImport.mock.calls[0][0];
  expect(added).toHaveLength(1);
  expect(added[0].printedNumber).toBe('01');
  expect(added[0].review.status).toBe('approved');
  expect(added[0].review.approvedAt).toBeTruthy();
});

test('sends the chosen type and offers the split for Summative', async () => {
  upload('SUMMATIVE_MULTI_QUESTION');
  await screen.findByText(/Split them into 3 single questions/);
  const form = teacherApi.importExtract.mock.calls[0][0];
  expect(form.get('assessment_mode')).toBe('SUMMATIVE_MULTI_QUESTION');
  expect(form.get('split_parts')).toBeNull();

  fireEvent.click(screen.getByText('Split into single questions'));
  await waitFor(() => expect(teacherApi.importExtract).toHaveBeenCalledTimes(2));
  expect(teacherApi.importExtract.mock.calls[1][0].get('split_parts')).toBe('true');
});

test('shows the paper-check message when the mark scheme is from another paper', async () => {
  teacherApi.importExtract.mockRejectedValue({ response: { data: { detail: {
    message: 'The question paper is 8463/2H but the mark scheme is for 8463/1H.' } } } });
  render(<ImportFromFile assessmentMode="SUMMATIVE_MULTI_QUESTION" onImport={jest.fn()} onCancel={jest.fn()} />);
  fireEvent.change(screen.getByLabelText('Questions file'), { target: { files: [new File(['x'], 'qp.pdf')] } });
  fireEvent.change(screen.getByLabelText(/Mark scheme PDF/), { target: { files: [new File(['y'], 'ms.pdf')] } });
  fireEvent.click(screen.getByText('Read file'));
  expect(await screen.findByRole('alert')).toHaveTextContent('8463/2H but the mark scheme is for 8463/1H');
  expect(teacherApi.importExtract.mock.calls[0][0].get('mark_scheme')).toBeTruthy();
});

test('approval is handled on screen, so it is not reported as a fit problem', () => {
  expect(remainingFitProblems(RESPONSE.fit.EXAM_STRUCTURED_GCSE_STYLE)).toEqual([]);
  expect(remainingFitProblems({ reasons: [{ code: 'too_many', blocking: true, message: 'Too many' }] })).toHaveLength(1);
});
