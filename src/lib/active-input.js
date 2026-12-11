/**
 * The answer field the student used last, so the maths & science keyboard inserts into THAT field
 * (not into whichever maths field mounted last), including after Tab moves focus to the panel.
 *
 * A field registers on focus with:
 *   { insertLatex(latex) }   for a MathLive field, and/or
 *   { insertText(text) }     for a plain textarea (text mode), which gets the Unicode character.
 */
let active = null;

export function setActiveInput(target) {
  active = target || null;
}

export function clearActiveInput(target) {
  if (active === target) active = null;
}

export function getActiveInput() {
  return active;
}

/** Insert `text` at the textarea's selection and return the new value (the caller sets state). */
export function spliceAtSelection(el, value, text) {
  const start = el?.selectionStart ?? value.length;
  const end = el?.selectionEnd ?? value.length;
  return { value: value.slice(0, start) + text + value.slice(end), caret: start + text.length };
}
