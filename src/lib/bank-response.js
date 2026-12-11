/**
 * Stored answers for question-bank parts (QB-05 design §8.1).
 *
 * One answer per part, under the usual `${questionNumber}-${partLabel}` key, as a JSON string:
 *   {"_type": "bank_response", "formatVersion": "1",
 *    "fields": {"c_value": {"type": "number", "value": "20"},
 *               "c_unit":  {"type": "choice", "value": "C"},
 *               "a_blanks": {"type": "fill_blanks", "values": ["step-up", ""]},
 *               "d_choice": {"type": "choice", "value": ["…", "…"]}}}
 *
 * Field ids are the bank's answer_format ids, the ones the mark scheme's rule.field names.
 * Values are stored exactly as typed (strings), so "0.50" keeps its significant figures.
 */
export const BANK_RESPONSE = 'bank_response';
// Version of this stored answer format (not of the server adapter, which bankRef records).
export const FORMAT_VERSION = '1';

export function parseBankResponse(raw) {
  if (!raw) return null;
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return parsed && typeof parsed === 'object' && parsed._type === BANK_RESPONSE ? parsed : null;
}

export function serialiseBankResponse(fields) {
  return JSON.stringify({ _type: BANK_RESPONSE, formatVersion: FORMAT_VERSION, fields });
}

function fieldHasValue(field) {
  if (!field || typeof field !== 'object') return false;
  if (Array.isArray(field.values)) return field.values.some((v) => typeof v === 'string' && v.trim());
  if (Array.isArray(field.value)) return field.value.length > 0;
  return typeof field.value === 'string' && field.value.trim() !== '';
}

/** Answered = at least one field holds something. An all-empty response is unanswered. */
export function bankResponseHasAnswer(parsed) {
  return Object.values(parsed?.fields || {}).some(fieldHasValue);
}

/** Display text for one stored field, for teacher views. Unknown shapes are shown raw, never dropped. */
export function describeField(field) {
  if (!field || typeof field !== 'object') return { text: String(field ?? ''), known: false };
  if (Array.isArray(field.values)) {
    return { text: field.values.map((v, i) => `${i + 1}: ${v || '(blank)'}`).join('   '), known: true };
  }
  if (Array.isArray(field.value)) return { text: field.value.join('; '), known: true };
  if (typeof field.value === 'string') return { text: field.value, known: true };
  return { text: JSON.stringify(field), known: false };
}

const UNIT_FIELD = /(^|_)unit$/;

/**
 * The label of one answer field, the same on the student page and in teacher views.
 * Bank data declares no field labels, so this is a fixed rule (unit pickers are fields whose id
 * ends in "unit", e.g. PHY-0001(c) c_unit). `forTeacher` words it for someone reading the answer.
 */
export function bankFieldLabel(response, index, all, { forTeacher = false } = {}) {
  const list = all || [response];
  if (response?.role === 'working') return forTeacher ? 'Working' : 'Working (show your method)';
  if (response?.type === 'choice' && UNIT_FIELD.test(response.id || '')) return 'Unit';
  if (list.length === 1) return forTeacher ? 'Answer' : 'Your answer';
  if (response?.type === 'number') return 'Answer';
  if (response?.type === 'choice') return forTeacher ? 'Choice' : 'Choose';
  if (response?.type === 'fill_blanks') return 'Blanks';
  if (response?.type === 'short_text' || response?.type === 'long_text') {
    const texts = list.filter((r) => r.type === 'short_text' || r.type === 'long_text');
    if (texts.length > 1) return `Answer ${texts.indexOf(response) + 1}`;
    return forTeacher ? 'Answer' : 'Your answer';
  }
  return `Answer ${index + 1}`;
}
