import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { BankBadges } from '@/components/bank/BankBadges';
import { BankQuestionPanel } from '@/components/bank/BankQuestionPanel';
import { BankStudentPreview } from '@/components/bank/BankStudentPreview';
import { teacherApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';
import { KIND_LABELS, formatDue, localInputToIso } from '@/components/homework/labels';
import { studentName } from '@/components/homework/studentName';

const STEPS = ['Students', 'Questions', 'Settings', 'Review'];
const field = 'mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';

const newRequestId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID()
  : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);

// The least the server needs: it rebuilds every bank copy from the version id (QB-08).
const pickFor = (q, i) => ({ questionNumber: i + 1, questionType: 'STRUCTURED_WITH_PARTS', questionBody: 'x', maxMarks: 0,
                             subject: '', topic: '', bankRef: { versionId: q.versionId } });

// Named after the work it follows, not the finding's wording: a bank finding's description is the same cautious
// sentence for every trigger, so it would make every follow-up look alike.
export function defaultTitle(finding) {
  const source = (finding?.assessment_title || '').trim() || 'earlier work';
  const nums = finding?.question_numbers || [];
  const where = nums.length ? `, question${nums.length > 1 ? 's' : ''} ${nums.join(', ')}` : '';
  return `Follow-up: ${source}${where}`.slice(0, 500);
}

function Counts({ counts }) {
  if (!counts?.length) return null;
  return (
    <ul className="space-y-1 text-xs text-gray-600" data-testid="follow-up-counts">
      {counts.map((c) => (
        <li key={c.question_number}>
          Question {c.question_number}: {c.confirmed_students} student{c.confirmed_students === 1 ? '' : 's'} with a confirmed
          finding, out of {c.denominator} {c.denominator_label}
          {c.pending ? ` · ${c.pending} not marked yet` : ''}{c.blank ? ` · ${c.blank} blank` : ''}.
          {' '}No finding does not show understanding.
        </li>
      ))}
    </ul>
  );
}

/**
 * QB-09 §4: Set follow-up opens a review, never sends work in one click. The teacher chooses students (those with
 * a confirmed finding are ticked), questions (suggested from the bank for a bank misconception), settings, then
 * approves. Nothing is sent to students: they still need the join code. Feedback and findings are untouched.
 */
export function SetFollowUpDialog({ open, findingId, onClose, onDone }) {
  const [step, setStep] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [classId, setClassId] = useState('');
  const [chosen, setChosen] = useState([]);
  const [classStudents, setClassStudents] = useState([]);
  const [picked, setPicked] = useState([]); // {versionId, title, marks}
  const [preview, setPreview] = useState(null);
  const [bankOpen, setBankOpen] = useState(false);
  const [settings, setSettings] = useState({ kind: 'homework', title: '', minutes: 30, dueLocal: '', instructions: '' });
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const requestId = useMemo(() => (open ? newRequestId() : ''), [open, findingId]);

  useEffect(() => {
    if (!open || !findingId) return undefined;
    let current = true;
    setStep(0); setData(null); setError(''); setPicked([]); setResult(null); setPreview(null);
    teacherApi.getFollowUpSuggestions(findingId)
      .then((res) => {
        if (!current) return;
        const d = res.data;
        setData(d);
        const confirmed = d.students.filter((s) => s.confirmed);
        const byClass = confirmed.reduce((acc, s) => ({ ...acc, [s.class_id]: (acc[s.class_id] || 0) + 1 }), {});
        const first = Object.entries(byClass).sort((x, y) => y[1] - x[1])[0]?.[0] || '';
        setClassId(first);
        setChosen(confirmed.filter((s) => s.class_id === first).map((s) => s.student_id));
        setSettings((st) => ({ ...st, title: defaultTitle(d.finding) }));
      })
      .catch((e) => current && setError(getApiErrorMessage(e, 'Could not load the follow-up')));
    return () => { current = false; };
  }, [open, findingId]);

  useEffect(() => {
    if (!classId) { setClassStudents([]); return undefined; }
    let current = true;
    teacherApi.getAllStudents(classId)
      .then((res) => current && setClassStudents((res.data.students || []).filter((s) => !s.archived)))
      .catch(() => current && setClassStudents([]));
    return () => { current = false; };
  }, [classId]);

  const classes = useMemo(() => [...new Set((data?.students || []).map((s) => s.class_id).filter(Boolean))], [data]);
  const findingStudents = (data?.students || []).filter((s) => s.class_id === classId);
  const others = classStudents.filter((s) => !findingStudents.some((f) => f.student_id === s.id));
  const toggle = (id) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const nameOf = (id) => findingStudents.find((s) => s.student_id === id)?.name || studentName(classStudents.find((s) => s.id === id)) || id;

  const addPick = (q) => setPicked((p) => (p.some((x) => x.versionId === q.versionId) ? p : [...p, q]));
  const removePick = (versionId) => setPicked((p) => p.filter((x) => x.versionId !== versionId));
  const marks = picked.reduce((n, q) => n + (q.marks || 0), 0);

  const canNext = [chosen.length > 0 && !!classId, picked.length > 0, settings.title.trim() && settings.minutes > 0, true][step];

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await teacherApi.createFollowUp({
        request_id: requestId, finding_id: findingId, class_id: classId, student_ids: chosen,
        questions: picked.map(pickFor), kind: settings.kind, title: settings.title.trim(),
        durationMinutes: Number(settings.minutes), due_at: localInputToIso(settings.dueLocal), instructions: settings.instructions,
      });
      setResult(res.data.follow_up);
      onDone?.(res.data.follow_up);
    } catch (e) {
      setError(getApiErrorMessage(e, 'The follow-up could not be set'));
    }
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto" data-testid="set-follow-up">
        <DialogHeader>
          <DialogTitle>Set follow-up</DialogTitle>
          <DialogDescription>
            {data?.finding?.description || 'Loading…'}
            {data?.finding?.misconception_id ? ` (${data.finding.misconception_id})` : ''}
          </DialogDescription>
        </DialogHeader>

        {!result && (
          <ol className="flex gap-2 text-xs" aria-label="Steps">
            {STEPS.map((s, i) => (
              <li key={s} className={`rounded-full px-2 py-1 ${i === step ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'}`}
                  aria-current={i === step ? 'step' : undefined}>{i + 1}. {s}</li>
            ))}
          </ol>
        )}
        {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700" role="alert">{error}</p>}
        {data && !data.can_set_follow_up && <p className="text-sm text-amber-800">{data.reason}</p>}

        {result ? (
          <div className="space-y-3 text-center" data-testid="follow-up-done">
            <p className="font-semibold text-gray-900">Follow-up set for {result.student_ids.length} student{result.student_ids.length === 1 ? '' : 's'}.</p>
            <div className="rounded-lg bg-blue-50 p-4">
              <p className="text-xs text-gray-500">Join code</p>
              <p className="font-mono text-3xl font-bold tracking-widest text-blue-700">{result.join_code}</p>
              <p className="mt-2 text-xs text-gray-600">Share it with the chosen students. BlueAI does not send it, and only they can join.</p>
            </div>
            <Button onClick={onClose}>Done</Button>
          </div>
        ) : data && data.can_set_follow_up && (
          <div className="space-y-4">
            {step === 0 && (
              <div className="space-y-3">
                <Counts counts={data.counts} />
                {classes.length > 1 && (
                  <label className="block text-sm font-medium text-gray-700">
                    Class (a follow-up is set to one class at a time)
                    <select className={field} value={classId} onChange={(e) => {
                      setClassId(e.target.value);
                      setChosen(data.students.filter((s) => s.confirmed && s.class_id === e.target.value).map((s) => s.student_id));
                    }}>
                      {classes.map((c) => <option key={c} value={c}>{data.students.find((st) => st.class_id === c)?.class_name || c}</option>)}
                    </select>
                  </label>
                )}
                <div>
                  <p className="text-sm font-medium text-gray-700">Students with this finding</p>
                  {findingStudents.map((s) => (
                    <label key={s.student_id} className="flex items-center gap-2 py-0.5 text-sm">
                      <input type="checkbox" checked={chosen.includes(s.student_id)} onChange={() => toggle(s.student_id)} />
                      {s.name}
                      <span className={`text-xs ${s.confirmed ? 'text-green-700' : 'text-amber-700'}`}>
                        {s.confirmed ? 'confirmed' : 'not confirmed yet'}
                      </span>
                    </label>
                  ))}
                </div>
                {others.length > 0 && (
                  <details>
                    <summary className="cursor-pointer text-sm text-blue-700">Add other students from this class</summary>
                    {others.map((s) => (
                      <label key={s.id} className="flex items-center gap-2 py-0.5 text-sm">
                        <input type="checkbox" checked={chosen.includes(s.id)} onChange={() => toggle(s.id)} /> {studentName(s)}
                      </label>
                    ))}
                  </details>
                )}
                <p className="text-xs text-gray-500">{chosen.length} chosen.</p>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-3">
                {data.suggestions_note && <p className="text-sm text-gray-600">{data.suggestions_note}</p>}
                {data.questions.length > 0 && (
                  <ul className="space-y-2" data-testid="follow-up-suggestions">
                    {data.questions.map((q) => {
                      const added = picked.some((p) => p.versionId === q.version_id);
                      return (
                        <li key={q.version_id} className="rounded-lg border border-gray-200 p-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="font-medium text-gray-900">{q.title}</p>
                              <p className="text-xs text-gray-500">{q.question_id} · {q.total_marks} marks</p>
                              <BankBadges badges={q.badges} pilotLabel={q.pilot_label} className="mt-1" />
                            </div>
                            <div className="flex gap-2">
                              <Button size="sm" variant="outline" onClick={() => setPreview(preview === q.version_id ? null : q.version_id)}>
                                {preview === q.version_id ? 'Hide' : 'Student view'}
                              </Button>
                              <Button size="sm" disabled={added || !q.assignable}
                                      onClick={() => addPick({ versionId: q.version_id, title: q.title, marks: q.total_marks })}
                                      aria-label={`Add ${q.title}`}>
                                {added ? 'Added' : 'Add'}
                              </Button>
                            </div>
                          </div>
                          {preview === q.version_id && <div className="mt-2 border-t pt-2"><BankStudentPreview versionId={q.version_id} /></div>}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <Button variant="outline" onClick={() => setBankOpen(true)}>Choose from the BlueAI bank</Button>
                <div>
                  <p className="text-sm font-medium text-gray-700">In this follow-up ({marks} marks)</p>
                  {picked.length === 0 && <p className="text-xs text-gray-500">No questions yet.</p>}
                  {picked.map((q) => (
                    <div key={q.versionId} className="flex items-center justify-between py-0.5 text-sm">
                      <span>{q.title} · {q.marks} marks</span>
                      <button type="button" className="text-xs text-red-600 hover:underline" onClick={() => removePick(q.versionId)}>Remove</button>
                    </div>
                  ))}
                </div>
                <BankQuestionPanel open={bankOpen} onClose={() => setBankOpen(false)} totalMarks={marks}
                                   addedVersionIds={picked.map((p) => p.versionId)}
                                   onAdd={(copies) => copies.forEach((c) => addPick({
                                     versionId: c.bankRef?.versionId, title: (c.questionBody || '').slice(0, 80) || c.bankRef?.questionId,
                                     marks: c.maxMarks }))} />
              </div>
            )}

            {step === 2 && (
              <div className="space-y-3">
                <label className="block text-sm font-medium text-gray-700">
                  Set as
                  <select className={field} value={settings.kind} onChange={(e) => setSettings({ ...settings, kind: e.target.value })}>
                    {['homework', 'quiz'].map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium text-gray-700">
                  Title
                  <input className={field} maxLength={500} value={settings.title} onChange={(e) => setSettings({ ...settings, title: e.target.value })} />
                  <span className="mt-1 block text-xs font-normal text-gray-500">Students see this title, so keep the finding out of it.</span>
                </label>
                <label className="block text-sm font-medium text-gray-700">
                  Time limit (minutes)
                  <input type="number" min={1} max={120} className={field} value={settings.minutes}
                         onChange={(e) => setSettings({ ...settings, minutes: e.target.value })} />
                </label>
                <label className="block text-sm font-medium text-gray-700">
                  Due (optional)
                  <input type="datetime-local" className={field} value={settings.dueLocal} onChange={(e) => setSettings({ ...settings, dueLocal: e.target.value })} />
                </label>
                <label className="block text-sm font-medium text-gray-700">
                  Instructions for students (optional)
                  <textarea className={field} rows={2} maxLength={2000} value={settings.instructions}
                            onChange={(e) => setSettings({ ...settings, instructions: e.target.value })} />
                </label>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-2 text-sm text-gray-800" data-testid="follow-up-review">
                <p><strong>{KIND_LABELS[settings.kind]}:</strong> {settings.title}</p>
                <p><strong>Students ({chosen.length}):</strong> {chosen.map(nameOf).join(', ')}</p>
                <p><strong>Questions ({picked.length}, {marks} marks):</strong> {picked.map((q) => q.title).join('; ')}</p>
                <p><strong>Time limit:</strong> {settings.minutes} minutes{settings.dueLocal ? ` · due ${formatDue(localInputToIso(settings.dueLocal))}` : ''}</p>
                <p className="text-xs text-gray-500">
                  Setting this creates the work and a join code for these students only. It does not send anything,
                  release feedback, or change any finding.
                </p>
              </div>
            )}

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => (step === 0 ? onClose() : setStep(step - 1))}>{step === 0 ? 'Cancel' : 'Back'}</Button>
              {step < 3 ? (
                <Button disabled={!canNext} onClick={() => setStep(step + 1)}>Next</Button>
              ) : (
                <Button disabled={saving} onClick={submit}>{saving ? 'Setting…' : 'Set follow-up'}</Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default SetFollowUpDialog;
