// Step labels for Create Assessment (#181). The past-paper route has four steps
// (type, details, upload, review/edit); every other route has three.
export const PAST_PAPER_MODE = 'OCR_GENERATED_GCSE_PAST_PAPER';

export function totalSteps(mode) {
  return mode === PAST_PAPER_MODE ? 4 : 3;
}

// Which numbered step the teacher is on. On the past-paper route, screen 3
// covers upload (step 3) and then review/edit (step 4).
export function stepNumber(mode, currentStep, ocrReviewState) {
  if (mode === PAST_PAPER_MODE && currentStep === 3 && ocrReviewState !== 'uploading') return 4;
  return currentStep;
}

export function stepLabel(mode, currentStep, ocrReviewState) {
  const n = stepNumber(mode, currentStep, ocrReviewState);
  const label = `Step ${n} of ${totalSteps(mode)}`;
  if (mode !== PAST_PAPER_MODE || currentStep !== 3) return label;
  if (ocrReviewState === 'uploading') return `${label} — Upload`;
  if (ocrReviewState === 'reviewing') return `${label} — Review Extraction`;
  return `${label} — Edit Questions`;
}
