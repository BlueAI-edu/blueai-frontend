import { useEffect, useState } from 'react';
import { teacherApi } from '@/services/api';
import { KIND_LABELS } from '@/components/homework/labels';
import { studentName } from '@/components/homework/studentName';

const field = 'mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';

export const EMPTY_WORK = { kind: 'assessment', dueLocal: '', instructions: '', studentIds: null };

/**
 * QB-09 §3: what kind of work this is, when it is due, what students are told, and who it is for.
 * `value.studentIds` is null for the whole class, or a list of chosen students.
 */
export function AssignWorkFields({ classId, value, onChange, kinds = ['assessment', 'homework', 'quiz'] }) {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const set = (patch) => onChange({ ...value, ...patch });
  const choosing = value.studentIds !== null;

  useEffect(() => {
    if (!classId || !choosing) return undefined;
    let current = true;
    setLoading(true);
    teacherApi.getAllStudents(classId)
      .then((res) => current && setStudents((res.data.students || []).filter((s) => !s.archived)))
      .catch(() => current && setStudents([]))
      .finally(() => current && setLoading(false));
    return () => { current = false; };
  }, [classId, choosing]);

  const toggle = (id) => {
    const ids = value.studentIds || [];
    set({ studentIds: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id] });
  };

  return (
    <div className="space-y-4" data-testid="assign-work-fields">
      <label className="block text-sm font-medium text-gray-700">
        Set as
        <select className={field} value={value.kind} onChange={(e) => set({ kind: e.target.value })} aria-label="Set as">
          {kinds.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
        </select>
      </label>

      <label className="block text-sm font-medium text-gray-700">
        Due (optional)
        <input type="datetime-local" className={field} value={value.dueLocal}
               onChange={(e) => set({ dueLocal: e.target.value })} aria-label="Due date" />
        <span className="mt-1 block text-xs font-normal text-gray-500">
          After this, students cannot start. Anyone already working keeps their time limit.
        </span>
      </label>

      <label className="block text-sm font-medium text-gray-700">
        Instructions for students (optional)
        <textarea className={field} rows={2} maxLength={2000} value={value.instructions}
                  onChange={(e) => set({ instructions: e.target.value })} aria-label="Instructions for students" />
      </label>

      <fieldset>
        <legend className="text-sm font-medium text-gray-700">Who is it for?</legend>
        <div className="mt-1 flex gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" checked={!choosing} onChange={() => set({ studentIds: null })} /> The whole class
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={choosing} onChange={() => set({ studentIds: [] })} disabled={!classId} /> Chosen students
          </label>
        </div>
        {choosing && (
          <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-gray-200 p-2" data-testid="student-picker">
            {loading && <p className="text-xs text-gray-500">Loading students…</p>}
            {!loading && students.length === 0 && <p className="text-xs text-gray-500">No students in this class.</p>}
            {students.map((s) => (
              <label key={s.id} className="flex items-center gap-2 py-0.5 text-sm">
                <input type="checkbox" checked={(value.studentIds || []).includes(s.id)} onChange={() => toggle(s.id)} />
                {studentName(s)}
              </label>
            ))}
            <p className="mt-1 text-xs text-gray-500">{(value.studentIds || []).length} chosen. Only they can join with the code.</p>
          </div>
        )}
      </fieldset>
    </div>
  );
}

export default AssignWorkFields;
