// QB-09: words shown to teachers for homework, quizzes, progress and follow-up evidence.

export const KIND_LABELS = { assessment: 'Assessment', homework: 'Homework', quiz: 'Quiz' };

export const STATUS_LABELS = {
  not_started: 'Not started',
  in_progress: 'In progress',
  waiting_for_marking: 'Waiting for marking',
  needs_teacher_marking: 'Needs your marking',
  marked: 'Marked, not released',
  feedback_released: 'Feedback released',
};

export const OUTCOME_LABELS = {
  blank: 'Blank',
  pending: 'Not marked yet',
  needs_teacher: 'Needs your marking',
};

export const RESULT_LABELS = {
  observed_again: 'Observed again',
  possibly_observed: 'Possibly observed',
  not_observed: 'Not observed',
  not_assessable: 'Not assessable',
  no_automatic_comparison: 'No automatic comparison',
};

export const RESULT_STYLES = {
  observed_again: 'bg-amber-100 text-amber-800',
  possibly_observed: 'bg-yellow-50 text-yellow-800',
  not_observed: 'bg-blue-50 text-blue-800',
  not_assessable: 'bg-gray-100 text-gray-600',
  no_automatic_comparison: 'bg-gray-100 text-gray-600',
};

export function formatDue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

// <input type="datetime-local"> works in local time without a zone; the server wants an ISO instant.
export function localInputToIso(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
