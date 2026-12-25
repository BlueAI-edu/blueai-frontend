import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import { BankStudentPreview } from './BankStudentPreview';

jest.mock('@/services/api', () => ({ bankApi: { getStudentView: jest.fn(), getAsset: jest.fn() } }));

const view = {
  version: { id: 'v1', question_id: 'PHY-0001', version_seq: 1 },
  question: {
    questionBody: 'Stem text.', maxMarks: 3, stemFigureIds: ['fig1'],
    figures: [{ id: 'fig1', kind: 'circuit', caption: 'Figure 1', altText: 'A circuit with a lamp.', decorative: false, hasFile: true, data: null }],
    parts: [{ partLabel: 'a', partPrompt: 'Plot the results.', maxMarks: 3, figureIds: [],
              responses: [{ id: 'a_plot', type: 'plot_graph', capability: { status: 'blocked', reason: 'Plotting needs an approved adaptation.' } }] }],
  },
  notes: { blocked_responses: [{ part: 'a', field: 'a_plot', marks: 3, status: 'blocked', reason: 'Plotting needs an approved adaptation.' }],
           figures_without_renderer: [], unreferenced_figures: [] },
};

beforeAll(() => {
  global.URL.createObjectURL = jest.fn(() => 'blob:x');
  global.URL.revokeObjectURL = jest.fn();
});

test('teachers see the student view, its figures through the bank asset route, and why a part is blocked', async () => {
  const getStudentView = jest.fn().mockResolvedValue({ data: view });
  const getAsset = jest.fn().mockResolvedValue({ data: new Blob(['<svg/>']) });
  render(<BankStudentPreview versionId="v1" getStudentView={getStudentView} getAsset={getAsset} />);
  expect(await screen.findByText('Stem text.')).toBeInTheDocument();
  await waitFor(() => expect(getAsset).toHaveBeenCalledWith('v1', 'fig1'));
  expect(screen.getByText('Before you set this question')).toBeInTheDocument();
  expect(screen.getByText('Part (a), 3 marks: Plotting needs an approved adaptation.')).toBeInTheDocument();
  expect(screen.getByTestId('blocked-a')).toBeInTheDocument();
  expect(screen.getByText('Answers you type here are not saved.')).toBeInTheDocument();
});
