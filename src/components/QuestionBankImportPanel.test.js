import { canCommit, describeChecker, describeReport, outcomeConfig } from './QuestionBankImportPanel';

describe('describeChecker (QB-02)', () => {
  test('reports stored before QB-02 say the checker did not run', () => {
    expect(describeChecker('not_run')).toBe('not run');
    expect(describeChecker(undefined)).toBe('not run');
  });
  test('a QB-02 checker summary is described in plain words', () => {
    const checker = { version: '1.0.0', summary: { fail: 1, pass_with_warnings: 14, pass: 1, assignment_blocked: 6 } };
    expect(describeChecker(checker)).toBe('v1.0.0, 1 failed, 14 with warnings, 1 clean, 6 cannot be assigned yet');
  });
});

const dryRun = (summary) => ({
  mode: 'dry_run',
  summary: { created: 0, unchanged: 0, new_version: 0, metadata_updated: 0, rejected: 0, ...summary },
});

describe('QuestionBankImportPanel helpers', () => {
  test('a clean dry run with something to write can be committed', () => {
    expect(canCommit(dryRun({ created: 13, new_version: 2, metadata_updated: 1 }), false)).toBe(true);
  });

  test('rejections block the commit unless a partial import was chosen', () => {
    expect(canCommit(dryRun({ created: 2, rejected: 1 }), false)).toBe(false);
    expect(canCommit(dryRun({ created: 2, rejected: 1 }), true)).toBe(true);
  });

  test('nothing to write, a committed report, or no report cannot be committed', () => {
    expect(canCommit(dryRun({ unchanged: 16 }), false)).toBe(false);
    expect(canCommit({ ...dryRun({ created: 1 }), mode: 'commit' }, false)).toBe(false);
    expect(canCommit(null, false)).toBe(false);
  });

  test('describes a report in plain words, skipping empty outcomes', () => {
    expect(describeReport(dryRun({ created: 13, new_version: 2, metadata_updated: 1 })))
      .toBe('13 created, 2 new version, 1 metadata updated');
    expect(describeReport(dryRun({}))).toBe('nothing to import');
  });

  test('labels statuses without ever implying verification', () => {
    expect(outcomeConfig('rejected').label).toBe('Rejected');
    expect(outcomeConfig('something_new').label).toBe('something_new');
  });
});
