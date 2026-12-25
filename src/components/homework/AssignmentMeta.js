import { useState } from 'react';
import { teacherApi } from '@/services/api';
import { handleApiError, showSuccess } from '@/lib/handle-error';
import { KIND_LABELS, formatDue } from '@/components/homework/labels';
import { AssignmentProgressDialog } from '@/components/homework/AssignmentProgressDialog';

/**
 * QB-09: the kind, due date and audience of one assignment, with Progress, and (when the assessment has been
 * edited since it was set and nobody has joined yet) Update to current version.
 */
export function AssignmentMeta({ assignment, onChanged }) {
  const [showProgress, setShowProgress] = useState(false);
  const [busy, setBusy] = useState(false);
  const a = assignment;

  const refresh = async () => {
    setBusy(true);
    try {
      await teacherApi.refreshAssignmentSnapshot(a.id);
      showSuccess('This class will now get the assessment as it is now.');
      onChanged?.();
    } catch (e) {
      handleApiError(e, 'Could not update this assignment');
    }
    setBusy(false);
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5" data-testid={`assignment-meta-${a.id}`}>
      {a.kind && a.kind !== 'assessment' && (
        <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-xs font-medium text-indigo-700">{KIND_LABELS[a.kind]}</span>
      )}
      {a.follow_up && <span className="rounded-full bg-purple-100 px-1.5 py-0.5 text-xs font-medium text-purple-700">Follow-up</span>}
      {a.due_at && <span className="text-xs text-gray-500">due {formatDue(a.due_at)}</span>}
      {Array.isArray(a.student_ids) && <span className="text-xs text-gray-500">{a.student_ids.length} chosen students</span>}
      <button type="button" onClick={() => setShowProgress(true)} className="text-xs font-medium text-blue-700 hover:underline">
        Progress
      </button>
      {a.snapshot_current === false && (
        <button type="button" onClick={refresh} disabled={busy} className="text-xs font-medium text-amber-700 hover:underline disabled:opacity-50"
                title="You have edited the assessment since this class was set it. Students keep the version they were given.">
          {busy ? 'Updating…' : 'Update to current version'}
        </button>
      )}
      <AssignmentProgressDialog assignmentId={a.id} open={showProgress} onClose={() => setShowProgress(false)} />
    </span>
  );
}

export default AssignmentMeta;
