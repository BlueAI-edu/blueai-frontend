import { setActiveInput } from '@/lib/active-input';
import LaTeXRenderer from '@/components/LaTeXRenderer';

/**
 * Inputs for question-bank answer fields (QB-05 design §8). All native controls, labelled, and
 * operable by keyboard alone; no pointer-only interaction.
 */

const inputClass =
  'rounded-lg border-2 border-gray-300 px-3 py-2 text-base focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600';

/**
 * A number, typed as text so the student's own form is kept ("0.50", "3.0×10^-3", "1.6e-19").
 * The declared unit, if any, is shown next to the box and included in its accessible name.
 */
export function NumberUnitInput({ id, label, unit, value = '', onChange, readOnly = false }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={id} className="text-sm font-medium text-gray-800">{label}</label>
      <span className="inline-flex items-center gap-2">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          value={value}
          readOnly={readOnly}
          onChange={(e) => onChange?.(e.target.value)}
          onFocus={() => setActiveInput(null)}  // the symbol keyboard inserts LaTeX, not into a number box
          aria-label={unit ? `${label}, in ${unit}` : label}
          className={`${inputClass} w-40`}
          data-testid={`${id}-input`}
        />
        {unit && <span className="text-base text-gray-900" aria-hidden="true">{unit}</span>}
      </span>
    </div>
  );
}

/**
 * Multiple choice. select 1 (or none): radios, value = option text. select n > 1: checkboxes,
 * value = ticked option texts in option order. Extra ticks are NOT prevented: the scheme decides
 * what they cost (e.g. PHY-0029(d) "subtract 1 mark for each extra tick"), so evidence is kept as given.
 */
export function ChoiceInput({ id, label, options = [], select, value, onChange, readOnly = false }) {
  const many = Number(select) > 1;
  const ticked = new Set(Array.isArray(value) ? value : []);
  const toggle = (opt) => {
    const next = new Set(ticked);
    if (next.has(opt)) next.delete(opt);
    else next.add(opt);
    onChange?.(options.filter((o) => next.has(o)));
  };
  return (
    <fieldset className="space-y-2" data-testid={`${id}-group`}>
      <legend className="text-sm font-medium text-gray-800">
        {label}{many ? ` (tick ${select})` : ''}
      </legend>
      {options.map((opt, i) => {
        const checked = many ? ticked.has(opt) : value === opt;
        return (
          <label
            key={opt}
            htmlFor={`${id}-${i}`}
            className={`flex cursor-pointer items-start gap-3 rounded-lg border-2 p-3 ${
              checked ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
            }`}
          >
            <input
              id={`${id}-${i}`}
              type={many ? 'checkbox' : 'radio'}
              name={id}
              value={opt}
              checked={checked}
              disabled={readOnly}
              onChange={() => (many ? toggle(opt) : onChange?.(opt))}
              className="mt-1 h-4 w-4"
            />
            <span className="text-gray-900"><LaTeXRenderer text={opt} inline /></span>
          </label>
        );
      })}
    </fieldset>
  );
}

/**
 * Fill in the blanks: the prompt is split on runs of 3+ underscores and one native input sits in
 * each gap, labelled "Blank n of N". Values are stored by position; an empty blank stays "".
 * Only used where the registry marks fill_blanks supported (blocked until QB-06 marks it).
 */
export function BlanksInput({ id, prompt = '', blanks, values = [], onChange, readOnly = false }) {
  const pieces = prompt.split(/_{3,}/);
  const count = Number(blanks) || Math.max(pieces.length - 1, 0);
  const set = (i, v) => {
    const next = Array.from({ length: count }, (_, k) => values[k] ?? '');
    next[i] = v;
    onChange?.(next);
  };
  return (
    <p className="leading-10 text-gray-900" data-testid={`${id}-blanks`}>
      {pieces.map((piece, i) => (
        <span key={i}>
          {piece}
          {i < count && (
            <input
              type="text"
              autoComplete="off"
              value={values[i] ?? ''}
              readOnly={readOnly}
              onChange={(e) => set(i, e.target.value)}
              aria-label={`Blank ${i + 1} of ${count}`}
              className={`${inputClass} mx-1 inline-block w-40 py-1`}
            />
          )}
        </span>
      ))}
    </p>
  );
}

/** A field BlueAI cannot collect or mark yet. Shown, never hidden: the reason and the marks it carries. */
export function BlockedResponse({ partLabel, marks, reason, partial = false }) {
  return (
    <div role="note" className="rounded-lg border-2 border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
         data-testid={`blocked-${partLabel}`}>
      <p className="font-semibold">
        {partial ? 'One answer in this part can’t be given here yet.' : 'You can’t answer this part here yet.'}
      </p>
      <p className="mt-1">{reason || "This answer type can't be collected yet."}</p>
      {marks != null && (
        <p className="mt-1">Part ({partLabel}) is worth {marks} {marks === 1 ? 'mark' : 'marks'}. Your teacher will tell you how to answer it.</p>
      )}
    </div>
  );
}
