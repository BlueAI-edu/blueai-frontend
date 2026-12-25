import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DeclarationList, LIMITATION, PublicationGate, SimilarityResults, STATEMENT } from './Originality';
import { DeclarationForm, ELEMENTS, missingFields, toPayload } from './DeclarationForm';

const HASH = 'b'.repeat(64);

describe('Publication gate', () => {
  test('lists every reason with its category, says which ones hold the question, and never claims proof', () => {
    render(<PublicationGate isShared decision={{ allow: false, reasons: [
      { code: 'DECLARATION_MISSING', category: 'declaration', message: 'No originality declaration has been recorded for this version.' },
      { code: 'CHECK_NOT_PASSED', category: 'check', message: 'The version has not passed the automatic check (QB-02).' },
    ] }} />);
    expect(screen.getByTestId('gate-deny')).toHaveTextContent('cannot be published in the shared bank yet (2 reasons)');
    expect(screen.getByTestId('gate-reason-DECLARATION_MISSING')).toHaveTextContent('No originality declaration yet');
    expect(screen.getByTestId('gate-reason-DECLARATION_MISSING')).toHaveTextContent('keeps the question in draft');
    expect(screen.getByTestId('gate-reason-CHECK_NOT_PASSED')).not.toHaveTextContent('keeps the question in draft');
    expect(screen.getByTestId('originality-statement')).toHaveTextContent(STATEMENT);
    expect(document.body.textContent).not.toMatch(/proven original|verified original/i);
  });

  test('an allowed version still carries the evidence-not-proof statement', () => {
    render(<PublicationGate isShared decision={{ allow: true, reasons: [] }} />);
    expect(screen.getByTestId('gate-allow')).toHaveTextContent('Nothing blocks publication in the shared bank.');
    expect(screen.getByTestId('originality-statement')).toHaveTextContent('evidence, not proof of originality');
  });
});

const result = (over = {}) => ({
  id: 'r1', ran_at: '2026-11-23T10:00:00Z', outcome: 'doubtful', targets_compared: 12, thresholds_version: 't1', limitation: LIMITATION,
  matches: [{ target_kind: 'bank', target_label: 'Matches content outside this bank', outcome: 'doubtful', cross_scope: true,
              scores: { wording: 0.3, data: 0.8, scenario: 0.62 }, structure_equal: true,
              spans: [{ path: 'parts[0].text', start: 0, end: 20, text: 'Calculate the power of' }] }],
  ...over,
});

describe('Similarity results', () => {
  test('show scores, the matching passages of this question and the stated limitation', () => {
    render(<SimilarityResults results={[result()]} decisions={[]} />);
    expect(screen.getAllByText('Possible match: needs a decision').length).toBeGreaterThan(0);
    expect(screen.getByTestId('similarity-scores')).toHaveTextContent('Wording 30% · Numbers 80% · Context 62% · same structure');
    expect(screen.getByText('Calculate the power of').tagName).toBe('MARK');
    expect(screen.getByText('Matches content outside this bank')).toBeInTheDocument();
    expect(screen.getByTestId('similarity-limitation')).toHaveTextContent('does not detect paraphrase, translation or copied images');
    expect(screen.queryByTestId('similarity-decision-form')).not.toBeInTheDocument();
  });

  test('a reviewer records a decision only with a reason, on the latest result', async () => {
    const user = userEvent.setup();
    const onDecide = jest.fn().mockResolvedValue(true);
    render(<SimilarityResults results={[result({ id: 'old', outcome: 'doubtful' }), result()]} decisions={[]} canDecide onDecide={onDecide} />);
    expect(screen.getAllByTestId('similarity-decision-form')).toHaveLength(1);
    const form = within(screen.getByTestId('similarity-result-r1')).getByTestId('similarity-decision-form');
    expect(within(form).getByTestId('similarity-decide')).toBeDisabled();
    await user.selectOptions(within(form).getByLabelText('Similarity decision'), 'confirmed_copy');
    await user.type(within(form).getByLabelText('Reason for the decision'), 'Part (a) repeats PHY-0100(a)');
    await user.click(within(form).getByTestId('similarity-decide'));
    expect(onDecide).toHaveBeenCalledWith('r1', 'confirmed_copy', 'Part (a) repeats PHY-0100(a)');
  });

  test('no decision form once the latest result has a decision, and the decision is shown with the reviewer', () => {
    render(<SimilarityResults canDecide onDecide={jest.fn()}
                              results={[result({ id: 'r2', outcome: 'no_match_found', matches: [] }), result({ id: 'r3' })]}
                              decisions={[{ id: 'd1', result_id: 'r3', decision: 'cleared_not_a_copy', reviewer: { name: 'Rhea' },
                                            recorded_at: '2026-11-23T11:00:00Z', notes: 'Common context only' }]} />);
    expect(screen.getByTestId('similarity-decision')).toHaveTextContent('Recorded as not a copy by Rhea on 2026-11-23: Common context only');
    expect(screen.queryByTestId('similarity-decision-form')).not.toBeInTheDocument();
  });
});

describe('Declarations', () => {
  const decl = {
    id: 'd1', kind: 'declare', declared_by: { name: 'Dapo Admin' }, declared_at: '2026-11-23T09:00:00Z', basis: 'backfill',
    author: { name: 'Dana Writer', organisation: 'BlueAI' }, ai_use: { level: 'none' },
    sources: [{ id: 's1', kind: 'teacher_material', description: 'Year 10 lesson question', rights: 'permitted' }],
    elements: Object.fromEntries(ELEMENTS.map((e) => [e.id, { status: e.id === 'scenario' ? 'adapted' : 'original', evidence: `${e.id} evidence` }])),
  };

  test('show who declared what, with sources and per-element evidence', () => {
    render(<DeclarationList declarations={[decl]} effectiveId="d1" />);
    const row = screen.getByTestId('declaration-d1');
    expect(row).toHaveTextContent('Declared by Dapo Admin on 2026-11-23 (backfill) · current');
    expect(row).toHaveTextContent('Year 10 lesson question (teacher material, rights: permitted)');
    expect(row).toHaveTextContent('Scenario: adapted. scenario evidence');
    expect(screen.queryByText('Withdraw')).not.toBeInTheDocument();
  });

  test('a withdrawal needs a reason', async () => {
    const user = userEvent.setup();
    const onWithdraw = jest.fn().mockResolvedValue(true);
    render(<DeclarationList declarations={[decl]} effectiveId="d1" onWithdraw={onWithdraw} />);
    await user.click(screen.getByText('Withdraw'));
    const button = screen.getByRole('button', { name: 'Withdraw' });
    expect(button).toBeDisabled();
    await user.type(screen.getByLabelText('Reason for withdrawing'), 'Wrong author');
    await user.click(button);
    expect(onWithdraw).toHaveBeenCalledWith('d1', 'Wrong author');
  });
});

describe('Declaration form', () => {
  test('lists what is still needed and sends a complete payload pinned to the content hash', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn();
    render(<DeclarationForm contentHash={HASH} hasFigures onSubmit={onSubmit} />);
    expect(screen.getByTestId('declaration-submit')).toBeDisabled();
    expect(screen.getByTestId('declaration-missing')).toHaveTextContent('the author’s name');
    await user.type(screen.getByLabelText('Author name'), 'Dana Writer');
    await user.type(screen.getByLabelText('Author organisation'), 'BlueAI');
    await user.click(screen.getByTestId('add-source'));
    await user.type(screen.getByLabelText('Source 1 description'), 'Year 10 lesson question');
    await user.selectOptions(screen.getByLabelText('Scenario status'), 'adapted');
    expect(screen.getByTestId('declaration-missing')).toHaveTextContent('the source of the scenario');
    await user.click(within(screen.getByTestId('element-scenario')).getByRole('checkbox'));
    for (const e of ELEMENTS) await user.type(screen.getByLabelText(`${e.label} evidence`), `${e.id} evidence`);
    await user.click(screen.getByTestId('rights-confirmed'));
    expect(screen.queryByTestId('declaration-missing')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('declaration-submit'));
    const payload = onSubmit.mock.calls[0][0];
    expect(payload.expected_content_hash).toBe(HASH);
    expect(payload.author).toEqual({ name: 'Dana Writer', kind: 'person', organisation: 'BlueAI' });
    expect(payload.sources).toEqual([{ id: 's1', kind: 'teacher_material', description: 'Year 10 lesson question', rights: 'permitted' }]);
    expect(payload.elements.scenario).toEqual({ status: 'adapted', source_ids: ['s1'], evidence: 'scenario evidence' });
    expect(payload.elements.wording).toEqual({ status: 'original', source_ids: [], evidence: 'wording evidence' });
    expect(payload.rights_confirmed).toBe(true);
  }, 30000);

  test('with no sources the payload says so explicitly, and AI use needs a description', () => {
    const form = {
      author: { name: 'A', kind: 'person', organisation: '' }, ai_use: { level: 'drafted', description: '' }, sources: [],
      elements: Object.fromEntries(ELEMENTS.map((e) => [e.id, { status: 'original', source_ids: [], evidence: 'e' }])),
      rights_confirmed: true, notes: '',
    };
    expect(missingFields(form, false)).toEqual(['how AI was used']);
    const p = toPayload({ ...form, ai_use: { level: 'none', description: '' } }, HASH);
    expect(p.sources).toEqual([{ id: 's0', kind: 'none' }]);
    expect(p.ai_use).toEqual({ level: 'none', tools: [], description: null });
    expect(missingFields({ ...form, ai_use: { level: 'none', description: '' }, elements: { ...form.elements, diagrams: { status: 'none', source_ids: [], evidence: 'e' } } }, true))
      .toEqual(['the diagrams (the question has figures)']);
  });
});
