// Page-level check for #182: Close only asks when there is unsaved work.
import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useParams: () => ({}),
  useLocation: () => ({ state: null, pathname: '/teacher/assessments/create' }),
}));
// The shared components barrel pulls in Radix (navbar avatar), which this Jest setup can't load.
jest.mock('@/components/common', () => ({ LoadingSpinner: () => null }));
jest.mock('@/services/api', () => ({
  teacherApi: { getClasses: jest.fn(() => Promise.resolve({ data: { classes: [] } })) },
}));

// eslint-disable-next-line import/first
import { EnhancedAssessmentBuilderPage } from './EnhancedAssessmentBuilderPage';

const close = () => fireEvent.click(screen.getByText('✕ Close'));

describe('Create Assessment Close button (#182)', () => {
  beforeEach(() => mockNavigate.mockClear());

  test('leaves straight away when nothing has been entered', async () => {
    render(<EnhancedAssessmentBuilderPage />);
    await screen.findByText('Formative');
    fireEvent.click(screen.getByText('Formative')); // choosing a type alone is not unsaved work
    close();
    expect(screen.queryByText('Leave without saving?')).not.toBeInTheDocument();
    expect(mockNavigate).toHaveBeenCalledWith('/teacher/assessments');
  });

  test('asks first once a title has been typed, and Stay keeps the teacher on the page', async () => {
    render(<EnhancedAssessmentBuilderPage />);
    fireEvent.click(await screen.findByText('Formative'));
    fireEvent.click(screen.getByText(/Next: Assessment Details/));
    const title = await screen.findByPlaceholderText(/Quadratic Equations Mid-Term/);
    fireEvent.change(title, { target: { value: 'Forces quiz' } });

    close();
    expect(screen.getByText('Leave without saving?')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Stay'));
    await waitFor(() => expect(screen.queryByText('Leave without saving?')).not.toBeInTheDocument());
    expect(title).toHaveValue('Forces quiz');

    close();
    fireEvent.click(screen.getByText('Leave without saving'));
    expect(mockNavigate).toHaveBeenCalledWith('/teacher/assessments');
  });
});
