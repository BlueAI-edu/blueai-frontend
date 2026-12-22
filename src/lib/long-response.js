// Marks allowed for a long-response question, in every assessment type.
// Extracted past-paper questions are exempt: their marks come from the mark scheme.
export const LONG_RESPONSE_MIN_MARKS = 1;
export const LONG_RESPONSE_MAX_MARKS = 15;
// What a new long-response question starts at; the teacher can change it.
export const LONG_RESPONSE_DEFAULT_MARKS = 6;

export const longResponseMarkOptions = () =>
  Array.from({ length: LONG_RESPONSE_MAX_MARKS - LONG_RESPONSE_MIN_MARKS + 1 }, (_, i) => i + LONG_RESPONSE_MIN_MARKS);

export const isLongResponseMarksValid = (marks) =>
  Number.isInteger(Number(marks)) && Number(marks) >= LONG_RESPONSE_MIN_MARKS && Number(marks) <= LONG_RESPONSE_MAX_MARKS;
