import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { BankQuestionView } from './BankQuestionView';

// Synthetic question. QB-07 §5.3: teachers see whether a figure was checked against its data.
const question = {
  title: 'Synthetic',
  question_id: 'PHY-0100',
  total_marks: 1,
  stem: 'Two figures.',
  stimulus: { figure_ids: ['drawn'] },
  figures: [
    { id: 'drawn', alt_text: 'A drawn circuit.', validation: 'validated' },
    { id: 'old', alt_text: 'An older circuit.', validation: 'not_validated' },
  ],
  assets: [],
  parts: [{ label: 'a', text: 'Look at the figure.', figure: 'old', marks: 1, responses: [] }],
};

test('the teacher view says which figures are validated', () => {
  render(<BankQuestionView question={question} versionId="v1" showScheme />);
  expect(screen.getByTestId('bank-figure-drawn')).toHaveTextContent('Figure checked: drawn from its data.');
  expect(screen.getByTestId('bank-figure-old')).toHaveTextContent('Figure not validated');
});

test('the plain preview says nothing about validation', () => {
  render(<BankQuestionView question={question} versionId="v1" />);
  expect(screen.queryByText(/Figure (checked|not validated)/)).not.toBeInTheDocument();
});
