import React from 'react';

/**
 * Step 1: what kind of assessment? (#360 create flow; backend design note #378 §8)
 *
 * Three types, described by purpose. Limits (how many questions, which types)
 * are shown later, when they matter. "Past Paper Upload" is no longer a fourth
 * card: a whole paper is a shortcut below the cards that opens the same
 * full-paper workflow as before (mode OCR_GENERATED_GCSE_PAST_PAPER).
 *
 * #180: the shortcut used to look like a link but only marked the route as
 * selected, so teachers thought it was broken. With `onImportPaper` it starts
 * the past-paper route straight away (the page moves on to its details step).
 */
export const PAST_PAPER_MODE = 'OCR_GENERATED_GCSE_PAST_PAPER';

export const ASSESSMENT_TYPES = [
  {
    id: 'FORMATIVE_SINGLE_LONG_RESPONSE',
    name: 'Formative',
    description: 'Check understanding during a topic, for example extended 6-mark explanations',
    icon: '💡',
  },
  {
    id: 'SUMMATIVE_MULTI_QUESTION',
    name: 'Summative',
    description: 'End-of-topic or end-of-term test mixing multiple choice, short and longer answers',
    icon: '📊',
  },
  {
    id: 'EXAM_STRUCTURED_GCSE_STYLE',
    name: 'GCSE Structured',
    description: 'Exam-style questions with parts (01.1, 01.2) and shared figures',
    icon: '📄',
  },
];

const AssessmentModeSelector = ({ selectedMode, onModeChange, onImportPaper }) => {
  const pastPaperSelected = selectedMode === PAST_PAPER_MODE;

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">What kind of assessment?</h3>
        <p className="text-sm text-gray-600 mb-4">
          This sets how students see it and how it's marked. You'll choose where the questions come from next.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4" role="radiogroup" aria-label="Assessment type">
        {ASSESSMENT_TYPES.map((type) => {
          const selected = selectedMode === type.id;
          return (
            <button
              key={type.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onModeChange(type.id)}
              className={`text-left p-4 rounded-lg border-2 transition-all ${
                selected
                  ? 'ring-2 ring-blue-500 border-blue-500 bg-blue-50'
                  : 'border-gray-200 bg-white hover:border-blue-300 hover:bg-blue-50'
              }`}
            >
              <span className="text-2xl" aria-hidden="true">{type.icon}</span>
              <h4 className="font-semibold text-gray-900 mt-2 mb-1">{type.name}</h4>
              <p className="text-sm text-gray-600">{type.description}</p>
            </button>
          );
        })}
      </div>

      <div
        className={`flex flex-wrap items-center gap-2 text-sm rounded-lg px-4 py-3 ${
          pastPaperSelected ? 'bg-orange-50 border-2 border-orange-300' : 'bg-gray-50'
        }`}
      >
        <span aria-hidden="true">📤</span>
        <span className="text-gray-700">Have a whole past paper?</span>
        <button
          type="button"
          onClick={() => (onImportPaper ? onImportPaper() : onModeChange(PAST_PAPER_MODE))}
          aria-pressed={pastPaperSelected}
          className="font-medium text-blue-700 underline hover:text-blue-900"
        >
          Import a full paper →
        </button>
        {pastPaperSelected && <span className="text-orange-700">· Selected: question paper and mark scheme PDFs, reviewed page by page</span>}
      </div>
    </div>
  );
};

export default React.memo(AssessmentModeSelector);
