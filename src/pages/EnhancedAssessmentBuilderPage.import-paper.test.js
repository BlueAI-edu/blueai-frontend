// Page-level check for #180: "Import a full paper" moves straight into the past-paper route.
import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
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

test('#180: Import a full paper opens the past-paper details step', async () => {
  render(<EnhancedAssessmentBuilderPage />);
  fireEvent.click(await screen.findByText(/Import a full paper/));
  expect(await screen.findByText('Past Paper Details')).toBeInTheDocument();
  expect(screen.queryByText('What kind of assessment?')).not.toBeInTheDocument();
});
