/**
 * QB-05 C1: question-bank answer inputs, figures, stored answers and teacher display.
 * Fixtures are synthetic, shaped exactly like the server adapter's output
 * (blueai-backend services/bank/student_adapter.py); the pack's own text stays outside the repo.
 * The optional last block renders the real adapter golden file for all 50 questions when present.
 */
import '@testing-library/jest-dom';
import fs from 'fs';
import path from 'path';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { BankPartResponses } from './BankPartResponses';
import { BankFigure } from './BankFigure';
import { BlanksInput } from './BankInputs';
import StudentAnswerDisplay from '@/components/StudentAnswerDisplay';
import DiagramRenderer from '@/components/DiagramRenderer';
import TextAnswerInput from '@/components/TextAnswerInput';
import MathsliveKeyboardPanel from '@/components/MathsliveKeyboardPanel';
import { hasAnswer } from '@/lib/utils';
import { bankFieldLabel, parseBankResponse, serialiseBankResponse } from '@/lib/bank-response';
import { setActiveInput } from '@/lib/active-input';

const ok = { status: 'supported' };
const NUMBER_AND_UNIT = {
  partLabel: 'c', partPrompt: 'Calculate the charge. Give the unit.', maxMarks: 2, figureIds: [],
  responses: [
    { id: 'c_value', type: 'number', unit: null, capability: ok },
    { id: 'c_unit', type: 'choice', options: ['A', 'C', 'J', 's', 'V'], capability: ok },
  ],
};
const NUMBER_WITH_UNIT_LABEL = {
  partLabel: 'c', partPrompt: 'Find the resistance at 400 lux.', maxMarks: 1, figureIds: ['fig1'],
  responses: [{ id: 'c_value', type: 'number', unit: 'kΩ', capability: ok }],
};
const MIXED_BLOCKED = {
  partLabel: 'a', partPrompt: 'Name the meter. Then place it in the circuit.', maxMarks: 2, figureIds: ['fig2'],
  responses: [
    { id: 'a_name', type: 'short_text', capability: ok },
    { id: 'a_place', type: 'place_component', figure: 'fig2',
      capability: { status: 'blocked', reason: 'No component-placement widget.' } },
  ],
};
const TICK_TWO = {
  partLabel: 'd', partPrompt: 'Which two statements are true? Tick two boxes.', maxMarks: 2, figureIds: [],
  responses: [{ id: 'd_choice', type: 'choice', select: 2, options: ['one', 'two', 'three', 'four'], capability: ok }],
};

/** Holds the stored answer string like the attempt page's `answers` state does. */
function Harness({ part, initial, onStored }) {
  const [value, setValue] = useState(initial);
  return (
    <BankPartResponses part={part} fieldIdPrefix="t" value={value}
                       onChange={(v) => { setValue(v); onStored?.(v); }} />
  );
}

describe('numeric answer with a separate unit (PHY-0001(c) shape)', () => {
  test('value and unit are entered separately, by keyboard alone, and stored as typed', async () => {
    const user = userEvent.setup();
    let stored;
    render(<Harness part={NUMBER_AND_UNIT} onStored={(v) => { stored = v; }} />);
    await user.tab();
    expect(screen.getByLabelText('Answer')).toHaveFocus();
    await user.keyboard('20.0');
    await user.tab();                         // into the unit radio group
    await user.keyboard('{ArrowDown}');       // radios move with arrow keys
    const fields = parseBankResponse(stored).fields;
    expect(fields.c_value).toEqual({ type: 'number', value: '20.0' });  // "20.0" not 20
    expect(['A', 'C']).toContain(fields.c_unit.value);
    await user.keyboard(' ');
    expect(screen.getByRole('group', { name: 'Unit' })).toBeInTheDocument();
  });

  test('a stored answer re-mounts with the same values (round trip)', () => {
    const stored = serialiseBankResponse({ c_value: { type: 'number', value: '0.50' }, c_unit: { type: 'choice', value: 'C' } });
    const again = JSON.parse(JSON.stringify(stored));  // as it comes back from autosave + reload
    render(<Harness part={NUMBER_AND_UNIT} initial={again} />);
    expect(screen.getByLabelText('Answer')).toHaveValue('0.50');
    expect(screen.getByLabelText('C')).toBeChecked();
    expect(screen.getByLabelText('A')).not.toBeChecked();
  });

  test('a declared unit is shown next to the box and is part of its accessible name', () => {
    render(<Harness part={NUMBER_WITH_UNIT_LABEL} />);
    const box = screen.getByLabelText('Your answer, in kΩ');
    expect(box).toHaveAttribute('inputmode', 'decimal');
    expect(screen.getByText('kΩ')).toBeInTheDocument();
  });
});

describe('blocked fields are shown, never dropped', () => {
  test('the answerable field works and the blocked one shows its reason and the marks', async () => {
    const user = userEvent.setup();
    let stored;
    render(<Harness part={MIXED_BLOCKED} onStored={(v) => { stored = v; }} />);
    const note = screen.getByTestId('blocked-a');
    expect(note).toHaveAttribute('role', 'note');
    expect(note).toHaveTextContent('One answer in this part can’t be given here yet.');
    expect(note).toHaveTextContent('No component-placement widget.');
    expect(note).toHaveTextContent('worth 2 marks');
    await user.type(screen.getByLabelText('Part (a) your answer'), 'ammeter');
    expect(parseBankResponse(stored).fields).toEqual({ a_name: { type: 'short_text', value: 'ammeter' } });
  });

  test('a part whose only field is blocked says the part cannot be answered here', () => {
    const part = { ...MIXED_BLOCKED, responses: [MIXED_BLOCKED.responses[1]] };
    render(<Harness part={part} />);
    expect(screen.getByTestId('blocked-a')).toHaveTextContent('You can’t answer this part here yet.');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  test('a supported type this page has no input for is still shown as a notice', () => {
    const part = { ...NUMBER_AND_UNIT, responses: [{ id: 'x', type: 'future_type', capability: ok }] };
    render(<Harness part={part} />);
    expect(screen.getByTestId('blocked-c')).toHaveTextContent('"future_type"');
  });
});

describe('choice', () => {
  test('tick two uses checkboxes, keeps option order, and does not prevent extra ticks', async () => {
    const user = userEvent.setup();
    let stored;
    render(<Harness part={TICK_TWO} onStored={(v) => { stored = v; }} />);
    expect(screen.getByRole('group', { name: 'Your answer (tick 2)' })).toBeInTheDocument();
    await user.click(screen.getByLabelText('three'));
    await user.click(screen.getByLabelText('one'));
    await user.click(screen.getByLabelText('four'));
    expect(parseBankResponse(stored).fields.d_choice.value).toEqual(['one', 'three', 'four']);
  });
});

describe('fill in the blanks', () => {
  test('one labelled input per gap; values stored by position with empty blanks kept', async () => {
    const user = userEvent.setup();
    let values;
    function B() {
      const [v, setV] = useState([]);
      return <BlanksInput id="b" prompt="Transformer A is a ______ transformer. It ______ the p.d." blanks={2}
                          values={v} onChange={(n) => { setV(n); values = n; }} />;
    }
    render(<B />);
    await user.tab();
    expect(screen.getByLabelText('Blank 1 of 2')).toHaveFocus();
    await user.keyboard('step-up');
    expect(values).toEqual(['step-up', '']);
    expect(screen.getByLabelText('Blank 2 of 2')).toHaveValue('');
  });
});

describe('stored answers in the sidebar count and the teacher views', () => {
  const answered = serialiseBankResponse({ c_value: { type: 'number', value: '3.0' } });
  const empty = serialiseBankResponse({ c_value: { type: 'number', value: '' } });

  test('hasAnswer counts a bank response only when a field holds something', () => {
    expect(hasAnswer(answered)).toBe(true);
    expect(hasAnswer(empty)).toBe(false);
    expect(hasAnswer(serialiseBankResponse({ b: { type: 'fill_blanks', values: ['', ''] } }))).toBe(false);
    expect(hasAnswer('plain text answer')).toBe(true);  // unchanged for legacy answers
  });

  test('the teacher sees each field with its unit, in declared order', () => {
    render(<StudentAnswerDisplay answer={answered} part={NUMBER_WITH_UNIT_LABEL} />);
    expect(screen.getByTestId('bank-response-display')).toHaveTextContent('Answer:3.0 kΩ');
  });

  test('unit choice, blanks and unknown shapes are all shown; nothing is dropped', () => {
    const a = serialiseBankResponse({
      c_value: { type: 'number', value: '20' }, c_unit: { type: 'choice', value: 'C' },
      odd: { type: 'mystery', payload: [1, 2] },
    });
    render(<StudentAnswerDisplay answer={a} part={NUMBER_AND_UNIT} />);
    const shown = screen.getByTestId('bank-response-display');
    expect(shown).toHaveTextContent('Answer:20');
    expect(shown).toHaveTextContent('Unit:C');
    expect(shown).toHaveTextContent('odd:');
    expect(shown).toHaveTextContent('unrecognised answer format, shown as stored');
  });

  test('teachers see field labels, never internal type names', () => {
    const a = serialiseBankResponse({ a_name: { type: 'short_text', value: 'Ammeter' } });
    render(<StudentAnswerDisplay answer={a} part={MIXED_BLOCKED} />);
    const shown = screen.getByTestId('bank-response-display');
    expect(shown).toHaveTextContent('Answer:Ammeter');
    expect(shown).not.toHaveTextContent('short text');
    expect(shown).not.toHaveTextContent('short_text');
  });

  test('student and teacher labels come from one rule', () => {
    const [v, u] = NUMBER_AND_UNIT.responses;
    expect([bankFieldLabel(v, 0, NUMBER_AND_UNIT.responses), bankFieldLabel(u, 1, NUMBER_AND_UNIT.responses)]).toEqual(['Answer', 'Unit']);
    const one = NUMBER_WITH_UNIT_LABEL.responses;
    expect(bankFieldLabel(one[0], 0, one)).toBe('Your answer');
    expect(bankFieldLabel(one[0], 0, one, { forTeacher: true })).toBe('Answer');
    const two = [{ id: 'a', type: 'short_text' }, { id: 'b', type: 'long_text' }];
    expect(two.map((r, i) => bankFieldLabel(r, i, two))).toEqual(['Answer 1', 'Answer 2']);
  });

  test('the Working box (QB-06) is labelled for what it is and is read as part of the answer', () => {
    const rs = [{ id: 'b_value', type: 'number', unit: null }, { id: 'b_working', type: 'long_text', role: 'working' }];
    expect(rs.map((r, i) => bankFieldLabel(r, i, rs))).toEqual(['Answer', 'Working (show your method)']);
    expect(bankFieldLabel(rs[1], 1, rs, { forTeacher: true })).toBe('Working');
  });

  test('an all-empty bank response reads as no answer', () => {
    render(<StudentAnswerDisplay answer={empty} part={NUMBER_WITH_UNIT_LABEL} />);
    expect(screen.getByText('No answer provided')).toBeInTheDocument();
  });
});

describe('figures', () => {
  // Set per test: CRA's Jest preset (resetMocks) clears mock implementations before each one.
  const loadFigure = jest.fn();
  beforeEach(() => {
    global.URL.createObjectURL = jest.fn(() => 'blob:fig');
    global.URL.revokeObjectURL = jest.fn();
    loadFigure.mockImplementation(() => Promise.resolve({ data: new Blob(['<svg/>']) }));
  });

  test('alt text comes from altText, not the caption; the caption stays visible', async () => {
    render(<BankFigure figure={{ id: 'fig3', kind: 'circuit', caption: 'Figure 3: two ammeters', altText: 'A series circuit with A1 and A2.', decorative: false, hasFile: true }}
                       loadFigure={loadFigure} />);
    // while loading, a placeholder carries the same accessible name; then the real image appears
    await waitFor(() => expect(screen.getByRole('img', { name: 'A series circuit with A1 and A2.' }))
      .toHaveAttribute('src', 'blob:fig'));
    expect(screen.getByText('Figure 3: two ammeters')).toBeInTheDocument();
  });

  test('re-rendering with a new loader function does not re-fetch or revoke the image', async () => {
    // The attempt page re-renders every second (timer) and passes a fresh loader each time.
    const fig = { id: 'fig3', kind: 'circuit', caption: 'c', altText: 'A circuit.', decorative: false, hasFile: true };
    const load = jest.fn(() => Promise.resolve({ data: new Blob(['<svg/>']) }));
    const revokedBefore = global.URL.revokeObjectURL.mock.calls.length;
    const { rerender } = render(<BankFigure figure={fig} loadFigure={(id) => load(id)} sourceKey={1} />);
    await waitFor(() => expect(screen.getByRole('img', { name: 'A circuit.' })).toHaveAttribute('src', 'blob:fig'));
    for (let i = 0; i < 5; i += 1) rerender(<BankFigure figure={fig} loadFigure={(id) => load(id)} sourceKey={1} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(load).toHaveBeenCalledTimes(1);
    expect(global.URL.revokeObjectURL.mock.calls.length).toBe(revokedBefore);
    rerender(<BankFigure figure={fig} loadFigure={(id) => load(id)} sourceKey={2} />);  // another question: fetch again
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  });

  test('a decorative picture gets empty alt text', async () => {
    const { container } = render(<BankFigure figure={{ id: 'fig1', kind: 'context_picture', caption: 'Figure 1', altText: 'A robot buggy with a battery pack on top.', decorative: true, hasFile: true }}
                                             loadFigure={loadFigure} />);
    await screen.findByText('Figure 1');
    await new Promise((r) => setTimeout(r, 0));
    const img = container.querySelector('img');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('aria-hidden', 'true');
  });

  test('a table stays a table: caption, column headers, cells exactly as stored', () => {
    render(<BankFigure figure={{ id: 'tab1', kind: 'table', caption: 'Table 1: results', altText: 'x', hasFile: false,
                                 data: { headers: ['Length in cm', 'Resistance in Ω'], rows: [['1.0', '1.6'], ['2.0', '3.0']] } }} />);
    const table = screen.getByRole('table', { name: 'Table 1: results' });
    const headers = within(table).getAllByRole('columnheader');
    expect(headers.map((h) => h.textContent)).toEqual(['Length in cm', 'Resistance in Ω']);
    headers.forEach((h) => expect(h).toHaveAttribute('scope', 'col'));
    expect(within(table).getByText('1.0')).toBeInTheDocument();
    expect(within(table).getByText('3.0')).toBeInTheDocument();
  });

  test('a data-only figure shows its description and says it cannot be drawn yet', () => {
    render(<BankFigure figure={{ id: 'fig2', kind: 'circuit_interactive', caption: 'Figure 2', altText: 'A battery and a motor in a loop.', hasFile: false, data: {} }} />);
    expect(screen.getByRole('note')).toHaveTextContent("This figure can't be drawn yet.A battery and a motor in a loop.");
  });

  test('a reference with no figure behind it is reported, not skipped', () => {
    render(<BankFigure figureId="fig9" figure={undefined} />);
    expect(screen.getByTestId('bank-figure-missing-fig9')).toBeInTheDocument();
  });

  test('legacy image stimulus blocks keep caption-as-alt; altText overrides when present', () => {
    const { rerender } = render(<DiagramRenderer diagram={{ type: 'image', content: 'data:image/png;base64,x', caption: 'Old caption' }} />);
    expect(screen.getByRole('img')).toHaveAttribute('alt', 'Old caption');
    rerender(<DiagramRenderer diagram={{ type: 'image', content: 'data:image/png;base64,x', caption: 'Figure 1', altText: 'Described' }} />);
    expect(screen.getByRole('img')).toHaveAttribute('alt', 'Described');
  });
});

describe('maths and science keyboard', () => {
  afterEach(() => setActiveInput(null));

  function TextWithPanel({ questionType }) {
    const [v, setV] = useState('R = 4000 ');
    return (
      <>
        <TextAnswerInput ariaLabel="answer" value={v} onChange={setV} />
        <MathsliveKeyboardPanel shown questionType={questionType} onClose={() => {}} />
      </>
    );
  }

  test.each(['NUMERIC', 'EXPRESSION', 'ALGEBRA'])('Ω is offered for %s questions', (qt) => {
    render(<MathsliveKeyboardPanel shown questionType={qt} onClose={() => {}} />);
    expect(screen.getAllByRole('button', { name: /ohms|omega/i }).length).toBeGreaterThan(0);
  });

  test('keyboard only: focus the answer, Tab to Ω, press Enter, and Ω lands in that answer', async () => {
    const user = userEvent.setup();
    render(<TextWithPanel questionType="NUMERIC" />);
    const box = screen.getByLabelText('answer');
    await user.click(box);
    box.setSelectionRange(box.value.length, box.value.length);
    const omega = screen.getByRole('button', { name: 'Ohms (omega)' });
    omega.focus();
    await user.keyboard('{Enter}');
    expect(box).toHaveValue('R = 4000 Ω');
    await waitFor(() => expect(box).toHaveFocus());  // focus returns to the answer to keep typing
    omega.focus();
    await user.keyboard(' ');                        // Space activates the button too
    expect(box).toHaveValue('R = 4000 ΩΩ');
  });

  test('a mouse click inserts once (mousedown no longer inserts as well)', async () => {
    const user = userEvent.setup();
    render(<TextWithPanel questionType="ALGEBRA" />);
    const box = screen.getByLabelText('answer');
    await user.click(box);
    await user.click(screen.getByRole('button', { name: 'Omega' }));
    expect(box).toHaveValue('R = 4000 Ω');
  });
});

// ---------------------------------------------------------------- the real 50 (optional)
const GOLDEN = path.resolve(__dirname, '../../../../../question-bank-history/qb05/adapter_v2.json');
const describeIfGolden = fs.existsSync(GOLDEN) ? describe : describe.skip;

describeIfGolden('all 50 adapted questions (golden file)', () => {
  const golden = fs.existsSync(GOLDEN) ? JSON.parse(fs.readFileSync(GOLDEN, 'utf8')) : {};
  test.each(Object.keys(golden))('%s: every field renders as an input or a visible blocked notice', (qid) => {
    for (const part of golden[qid].parts) {
      const { unmount } = render(<Harness part={part} />);
      const box = screen.getByTestId(`bank-part-responses-${part.partLabel}`);
      const blocked = part.responses.filter((r) => r.capability.status !== 'supported').length;
      expect(within(box).queryAllByRole('note')).toHaveLength(blocked);
      const supported = part.responses.length - blocked;
      const controls = within(box).queryAllByRole('textbox').length + within(box).queryAllByRole('group').length;
      expect(controls).toBe(supported);
      unmount();
    }
  });
});
