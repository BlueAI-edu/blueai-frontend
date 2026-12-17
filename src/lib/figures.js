/**
 * Figures on a question or part (#378 design note 3.2a).
 *
 * New questions can have several figures: `stimuli` on the question and
 * `partStimuli` on each part, in order. The older single fields
 * (`stimulusBlock`, `partStimulus`) always hold the first one, so code that
 * only knows about one figure keeps working. Use these helpers to read and
 * change figures so the two stay in step.
 */

const asList = (list, single) => {
  if (Array.isArray(list) && list.length) return list.filter(Boolean);
  return single ? [single] : [];
};

export const getFigures = (question) => asList(question?.stimuli, question?.stimulusBlock);

export const getPartFigures = (part) => asList(part?.partStimuli, part?.partStimulus);

/** Question with figure `index` removed; keeps `stimulusBlock` equal to the first figure. */
export const removeFigure = (question, index) => {
  const next = getFigures(question).filter((_, i) => i !== index);
  return { ...question, stimuli: next, stimulusBlock: next[0] || null };
};

/** Part with figure `index` removed; keeps `partStimulus` equal to the first figure. */
export const removePartFigure = (part, index) => {
  const next = getPartFigures(part).filter((_, i) => i !== index);
  return { ...part, partStimuli: next, partStimulus: next[0] || null };
};

/** Question with a figure added at the end (e.g. a teacher upload). */
export const addFigure = (question, figure) => {
  const next = [...getFigures(question), figure];
  return { ...question, stimuli: next, stimulusBlock: next[0] };
};
