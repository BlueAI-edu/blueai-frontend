import { stepLabel, totalSteps, stepNumber, PAST_PAPER_MODE } from './builder-steps';

describe('Create Assessment step counter (#181)', () => {
  test('ordinary routes count to 3', () => {
    expect(totalSteps('FORMATIVE_SINGLE_LONG_RESPONSE')).toBe(3);
    expect(stepLabel('', 1)).toBe('Step 1 of 3');
    expect(stepLabel('SUMMATIVE_MULTI_QUESTION', 2)).toBe('Step 2 of 3');
    expect(stepLabel('SUMMATIVE_MULTI_QUESTION', 3, 'uploading')).toBe('Step 3 of 3');
  });

  test('past-paper route counts to 4 on every screen', () => {
    expect(stepLabel(PAST_PAPER_MODE, 1)).toBe('Step 1 of 4');
    expect(stepLabel(PAST_PAPER_MODE, 2)).toBe('Step 2 of 4');
    expect(stepLabel(PAST_PAPER_MODE, 3, 'uploading')).toBe('Step 3 of 4 — Upload');
    expect(stepLabel(PAST_PAPER_MODE, 3, 'reviewing')).toBe('Step 4 of 4 — Review Extraction');
    expect(stepLabel(PAST_PAPER_MODE, 3, 'editing')).toBe('Step 4 of 4 — Edit Questions');
  });

  test('progress bar fills one segment per step reached', () => {
    expect(stepNumber(PAST_PAPER_MODE, 2)).toBe(2);
    expect(stepNumber(PAST_PAPER_MODE, 3, 'reviewing')).toBe(4);
    expect(stepNumber('SUMMATIVE_MULTI_QUESTION', 3, 'reviewing')).toBe(3);
  });
});
