import React from 'react';

/**
 * Where do the questions come from? (#360 create flow; backend design note #378 §8)
 *
 * The same sources are offered in every assessment type, both as the first
 * choice (variant "start", when there are no questions yet) and as an "Add
 * more" row afterwards, so one assessment can mix sources.
 *
 * Only sources that work are shown: a source is shown when its handler is
 * passed and `isSourceAvailable` allows it for the mode.
 */
export const SOURCES = [
  { id: 'upload', name: 'Upload a file', description: 'Word or PDF: a worksheet, Blue Task or past paper', icon: '📤' },
  { id: 'ai', name: 'Generate with AI', description: 'Questions on a topic you choose', icon: '🤖' },
  // QB-08: the curated, reviewed BlueAI bank, added as locked copies.
  { id: 'blueai', name: 'BlueAI bank', description: 'Questions BlueAI has already checked', icon: '🔷' },
  // The teacher's own saved questions (QuestionBankPicker).
  { id: 'bank', name: 'My saved questions', description: 'Questions you have saved before', icon: '📚' },
  { id: 'write', name: 'Write my own', description: 'Start from a blank question', icon: '✏️' },
];

export function isSourceAvailable(sourceId, assessmentMode) {
  // Bank questions lose their parts and figures on the way in until the new
  // converter lands (backend #393), so they can't fill structured questions yet.
  if (sourceId === 'bank' && assessmentMode === 'EXAM_STRUCTURED_GCSE_STYLE') return false;
  // BlueAI bank questions are structured; Formative takes long-response questions only (QB-08).
  if (sourceId === 'blueai') return assessmentMode === 'EXAM_STRUCTURED_GCSE_STYLE' || assessmentMode === 'SUMMATIVE_MULTI_QUESTION';
  return true;
}

const QuestionSourcePicker = ({
  assessmentMode,
  variant = 'start',
  onUpload,
  onGenerate,
  onBank,
  onBlueaiBank,
  onWrite,
  writeDisabledReason,
}) => {
  const handlers = { upload: onUpload, ai: onGenerate, blueai: onBlueaiBank, bank: onBank, write: onWrite };
  const shown = SOURCES.filter((s) => handlers[s.id] && isSourceAvailable(s.id, assessmentMode));

  if (variant === 'add') {
    return (
      <div className="flex flex-wrap gap-3" aria-label="Add more questions">
        {shown.map((s) => {
          const disabled = s.id === 'write' && Boolean(writeDisabledReason);
          return (
            <button
              key={s.id}
              type="button"
              onClick={handlers[s.id]}
              disabled={disabled}
              title={disabled ? writeDisabledReason : undefined}
              className="flex-1 min-w-[10rem] py-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-blue-400 hover:bg-blue-50 text-gray-700 hover:text-blue-700 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span aria-hidden="true">{s.icon}</span> {s.id === 'write' ? 'Write a question' : s.name}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-1">Where do the questions come from?</h3>
      <p className="text-sm text-gray-600 mb-4">
        Start with one. You can add more from any source later.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {shown.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={handlers[s.id]}
            className="text-left p-4 rounded-lg border-2 border-gray-200 hover:border-blue-400 hover:bg-blue-50 transition-colors"
          >
            <span className="text-2xl" aria-hidden="true">{s.icon}</span>
            <h4 className="font-semibold text-gray-900 mt-2 mb-1">{s.name}</h4>
            <p className="text-sm text-gray-600">{s.description}</p>
          </button>
        ))}
      </div>
    </div>
  );
};

export default React.memo(QuestionSourcePicker);
