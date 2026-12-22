import React, { useEffect, useRef } from 'react';

/**
 * Asks before Close throws away an assessment that hasn't been saved (#182).
 * Three choices: save it as a draft and leave, leave without saving, or stay.
 * Styled like the builder's other confirm boxes (e.g. Publish). Escape means stay.
 */
const LeaveConfirmDialog = ({ open, onSaveAndLeave, onLeave, onStay, saving = false }) => {
  const stayRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    stayRef.current?.focus();
    const onKey = (event) => { if (event.key === 'Escape') onStay(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onStay]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="leave-confirm-title"
        aria-describedby="leave-confirm-text"
        className="bg-white rounded-lg shadow-2xl max-w-md w-full p-6"
      >
        <div className="flex items-center justify-center w-12 h-12 mx-auto mb-4 bg-amber-100 rounded-full">
          <span className="text-2xl" aria-hidden="true">⚠️</span>
        </div>
        <h3 id="leave-confirm-title" className="text-xl font-bold text-center text-gray-900 mb-2">
          Leave without saving?
        </h3>
        <p id="leave-confirm-text" className="text-center text-gray-600">
          You have changes that haven&apos;t been saved. If you leave now, your questions and details will be lost.
        </p>
        <div className="flex flex-col gap-2 mt-6">
          <button
            type="button"
            onClick={onSaveAndLeave}
            disabled={saving}
            className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save draft and leave'}
          </button>
          <button
            type="button"
            onClick={onLeave}
            disabled={saving}
            className="w-full px-4 py-2 border border-red-300 text-red-700 rounded-lg hover:bg-red-50 font-medium disabled:opacity-50"
          >
            Leave without saving
          </button>
          <button
            type="button"
            ref={stayRef}
            onClick={onStay}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 font-medium"
          >
            Stay
          </button>
        </div>
      </div>
    </div>
  );
};

export default LeaveConfirmDialog;
