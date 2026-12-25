import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { BankBadges, BADGE_LABELS } from './BankBadges';
import { BankEmptyState } from './BankEmptyState';

const CHECKED = { key: 'checked', label: 'Checked', tooltip: "Passed BlueAI's automatic rules check (checker 1.0.0, 2026-11-20). Not reviewed by an expert." };
const REVIEWED = { key: 'expert_reviewed', label: 'Expert reviewed', tooltip: 'Reviewed by Stephen Ediare on 2026-09-28. Not yet trialled with students.' };
const ALL_TRUST = ['Expert reviewed', 'Trialled', 'Calibrated', 'BlueAI verified', 'Verified'];

describe('BankBadges (QB-03)', () => {
  test('a checked-only question shows "Checked" and nothing that implies review, trial, calibration or verification', () => {
    render(<BankBadges badges={[CHECKED]} />);
    expect(screen.getByTestId('bank-badge-checked')).toHaveTextContent('Checked');
    for (const label of ALL_TRUST) expect(screen.queryByText(label)).not.toBeInTheDocument();
  });

  test('shows exactly the badges the server sent, in order, and never adds one', () => {
    render(<BankBadges badges={[CHECKED, REVIEWED]} />);
    const shown = screen.getAllByTestId(/^bank-badge-/).map((el) => el.getAttribute('data-testid'));
    expect(shown).toEqual(['bank-badge-checked', 'bank-badge-expert_reviewed']);
    expect(screen.queryByText('Trialled')).not.toBeInTheDocument();
    expect(screen.queryByText('BlueAI verified')).not.toBeInTheDocument();
  });

  test('the reviewer and date from the server are available to assistive technology', () => {
    render(<BankBadges badges={[REVIEWED]} />);
    expect(screen.getByLabelText(/Reviewed by Stephen Ediare on 2026-09-28/)).toBeInTheDocument();
  });

  test('summary keys (import reports) get standard labels; workflow and pilot labels are separate chips', () => {
    render(<BankBadges badges={['checked']} workflow="needs_revision" pilotLabel="Pilot, not yet trialled" />);
    expect(screen.getByTestId('bank-badge-checked')).toHaveTextContent(BADGE_LABELS.checked);
    expect(screen.getByTestId('bank-workflow-needs_revision')).toHaveTextContent('Needs revision');
    expect(screen.getByTestId('bank-pilot-label')).toHaveTextContent('Pilot, not yet trialled');
  });

  test('an open workflow adds no chip, and no badges says so plainly', () => {
    render(<BankBadges badges={[]} workflow="open" />);
    expect(screen.getByTestId('bank-badges-none')).toHaveTextContent('No trust badges');
  });

  test('AI-generated checked questions say so', () => {
    render(<BankBadges badges={[{ key: 'ai_checked', label: 'AI-generated, checked', tooltip: 'x' }]} />);
    expect(screen.getByText('AI-generated, checked')).toBeInTheDocument();
    expect(screen.queryByText('Checked')).not.toBeInTheDocument();
  });
});

describe('BankEmptyState (QB-03)', () => {
  test('explains what is hidden and how a pilot is enabled', () => {
    render(<BankEmptyState explain={{
      reason: 'no_verified_questions',
      hidden: { reviewed: 1, checked_not_reviewed: 15, needs_revision: 0, draft: 0 },
      pilot: { active_for_you: false, how_to_enable: 'A BlueAI administrator can start a supervised pilot for your school.' },
    }} />);
    expect(screen.getByText('No questions are BlueAI verified yet.')).toBeInTheDocument();
    expect(screen.getByTestId('bank-empty-hidden')).toHaveTextContent('Expert reviewed, not yet trialled: 1');
    expect(screen.getByTestId('bank-empty-hidden')).toHaveTextContent('Checked only, waiting for expert review: 15');
    expect(screen.getByTestId('bank-empty-hidden')).not.toHaveTextContent('Drafts');
    expect(screen.getByTestId('bank-empty-how')).toHaveTextContent('supervised pilot');
  });
});
