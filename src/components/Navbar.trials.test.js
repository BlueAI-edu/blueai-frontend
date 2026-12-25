import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { bankTrialApi } from '@/services/api';
import { Navbar } from './Navbar';

// QB-11: "Trial marking" appears only for a teacher holding a marker or adjudicator grant.

jest.mock('@/hooks/useHasNewSubmissions', () => ({ useHasNewSubmissions: () => false }));
jest.mock('@/services/api', () => ({ authApi: { logout: jest.fn() }, bankTrialApi: { getMe: jest.fn() } }));

const TEACHER = { user_id: 't-1', name: 'Tom Teacher', role: 'teacher' };

beforeEach(() => jest.clearAllMocks());

test('a teacher with a trial grant sees the Trial marking link', async () => {
  bankTrialApi.getMe.mockResolvedValue({ data: { grants: [{ trial_id: 'tr-1', role: 'marker' }] } });
  render(<MemoryRouter><Navbar user={TEACHER} /></MemoryRouter>);
  expect(await screen.findByText('Trial marking')).toBeInTheDocument();
});

test('a teacher without a grant does not, and a school admin is never asked', async () => {
  bankTrialApi.getMe.mockResolvedValue({ data: { grants: [] } });
  render(<MemoryRouter><Navbar user={TEACHER} /></MemoryRouter>);
  await waitFor(() => expect(bankTrialApi.getMe).toHaveBeenCalled());
  expect(screen.queryByText('Trial marking')).not.toBeInTheDocument();
  render(<MemoryRouter><Navbar user={{ ...TEACHER, role: 'school_admin' }} /></MemoryRouter>);
  expect(bankTrialApi.getMe).toHaveBeenCalledTimes(1);
});
