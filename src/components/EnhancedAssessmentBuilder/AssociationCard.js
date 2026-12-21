import React, { useId, useState } from 'react';
import { FINDING_TYPES } from '@/lib/misconceptions';

const fieldCls = 'w-full min-w-0 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500';
const labelCls = 'block text-sm font-medium text-gray-700 mb-1';
const secondaryBtn = 'px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed';

const TYPE_STYLE = {
  conceptual_misconception: ['Misconception', 'bg-blue-50 text-blue-700'],
  procedural_error: ['Procedure', 'bg-purple-50 text-purple-700'],
  omission: ['Omission', 'bg-gray-100 text-gray-700'],
  incomplete_answer: ['Incomplete', 'bg-gray-100 text-gray-700'],
  repeated_idea: ['Repeated', 'bg-gray-100 text-gray-700'],
  unclassified: ['Unclassified', 'bg-gray-100 text-gray-600'],
};

export const TypePill = ({ type }) => {
  const [label, cls] = TYPE_STYLE[type] || TYPE_STYLE.unclassified;
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{label}</span>;
};

const StringList = ({ label, hint, items = [], onChange, placeholder, max = 10 }) => (
  <div>
    <p className={labelCls}>{label}</p>
    {hint && <p className="-mt-0.5 mb-2 text-xs text-gray-500">{hint}</p>}
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            aria-label={`${label} ${i + 1}`}
            value={item}
            maxLength={500}
            placeholder={placeholder}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
            className={fieldCls}
          />
          <button
            type="button"
            aria-label={`Delete ${label} ${i + 1}`}
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            className="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
    <button
      type="button"
      disabled={items.length >= max}
      onClick={() => onChange([...items, ''])}
      className="mt-2 text-sm font-medium text-blue-600 hover:text-blue-700 disabled:opacity-50"
    >
      + Add
    </button>
  </div>
);

/**
 * One association: a compact summary row that expands into a form. New (empty) entries open straight away.
 * `copyTargets` + `onCopy` enable "Copy to other parts"; `onSaveToLibrary(scope)` enables "Save to library";
 * the school visibility choice only exists when `canShareWithSchool` is true.
 */
const AssociationCard = ({
  assoc, onChange, onRemove, errors = [], copyTargets = [], onCopy, onSaveToLibrary, canShareWithSchool = false,
}) => {
  const uid = useId();
  const [open, setOpen] = useState(!String(assoc.description || '').trim());
  const [advanced, setAdvanced] = useState(false);
  const [copying, setCopying] = useState(false);
  const [targets, setTargets] = useState([]);
  const [scope, setScope] = useState('private');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (field, value) => onChange({ ...assoc, [field]: value });
  const trigger = assoc.numeric_trigger;
  const setTrigger = (patch) => set('numeric_trigger', { ...trigger, ...patch });
  const description = String(assoc.description || '').trim();

  const doCopy = () => {
    const skipped = onCopy(targets) || [];
    setCopying(false);
    setTargets([]);
    setMessage(skipped.length
      ? `Not copied to ${skipped.map((l) => `(${l})`).join(', ')}: already at the limit.`
      : 'Copied. Each copy is its own misconception with its own reference.');
  };

  const doSave = async () => {
    setBusy(true);
    setMessage('');
    try {
      await onSaveToLibrary(canShareWithSchool ? scope : 'private');
      setMessage('Saved to your library.');
    } catch (err) {
      setMessage(err?.message || 'Could not save to the library.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-gray-200 bg-white" data-testid="association-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-start gap-3 rounded-lg p-3 text-left hover:bg-gray-50"
      >
        <span className="mt-0.5 inline-flex shrink-0 items-center rounded-md bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700">
          {assoc.local_ref || 'New'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block line-clamp-2 text-sm text-gray-900">
            {description || <span className="italic text-gray-400">No description yet</span>}
          </span>
          <span className="mt-1.5 flex flex-wrap items-center gap-2">
            <TypePill type={assoc.finding_type} />
            {trigger && <span className="text-xs text-gray-500">Numeric trigger</span>}
            {assoc.source === 'ai_suggested' && <span className="text-xs text-gray-500">AI suggested</span>}
            {assoc.source === 'library' && <span className="text-xs text-gray-500">From library</span>}
          </span>
        </span>
        <span className="shrink-0 pt-1 text-xs text-gray-400" aria-hidden="true">{open ? '▲' : '▼'}</span>
      </button>

      {errors.length > 0 && (
        <div className="px-3 pb-3">
          {errors.map((e, i) => <p key={i} role="alert" className="text-sm text-red-600">{e}</p>)}
        </div>
      )}

      {open && (
        <div className="space-y-5 border-t border-gray-100 p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor={`${uid}-ref`} className={labelCls}>Reference</label>
              <input id={`${uid}-ref`} aria-label="Reference" value={assoc.local_ref || ''} maxLength={20}
                onChange={(e) => set('local_ref', e.target.value)} className={fieldCls} />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor={`${uid}-type`} className={labelCls}>Type</label>
              <select id={`${uid}-type`} aria-label="Type" value={assoc.finding_type || 'unclassified'}
                onChange={(e) => set('finding_type', e.target.value)} className={fieldCls}>
                {FINDING_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor={`${uid}-desc`} className={labelCls}>What students may get wrong</label>
            <textarea id={`${uid}-desc`} aria-label="Description" value={assoc.description || ''} maxLength={1000} rows={2}
              placeholder="Describe the misconception or mistake…"
              onChange={(e) => set('description', e.target.value)} className={fieldCls} />
          </div>

          <div>
            <label htmlFor={`${uid}-fb`} className={labelCls}>Feedback for the student</label>
            <p className="-mt-0.5 mb-2 text-xs text-gray-500">Students only see this after you approve the wording.</p>
            <textarea id={`${uid}-fb`} value={assoc.student_feedback || ''} maxLength={2000} rows={3}
              onChange={(e) => set('student_feedback', e.target.value)} className={fieldCls} />
          </div>

          <div>
            <button type="button" onClick={() => setAdvanced((v) => !v)} aria-expanded={advanced}
              className="text-sm font-medium text-blue-600 hover:text-blue-700">
              {advanced ? 'Hide detection and other options' : 'Show detection and other options'}
            </button>
            {advanced && (
              <div className="mt-3 space-y-5 rounded-lg bg-gray-50 p-4">
                <StringList label="Detection conditions" hint="What the answer would show or state"
                  items={assoc.detection_conditions || []} onChange={(v) => set('detection_conditions', v)} />
                <StringList label="Counterexamples" hint="Answers that look similar but are correct"
                  items={assoc.counterexamples || []} onChange={(v) => set('counterexamples', v)} />

                <div>
                  <label className="flex items-start gap-2 text-sm font-medium text-gray-700">
                    <input type="checkbox" className="mt-0.5 rounded" checked={!!trigger}
                      onChange={(e) => set('numeric_trigger', e.target.checked
                        ? { expected: '', unit: '', tolerance: 0.01, mode: 'relative', rounding: null } : null)} />
                    <span>
                      Numeric trigger
                      <span className="block text-xs font-normal text-gray-500">
                        A specific wrong value makes this a possible cause. It is never a verdict.
                      </span>
                    </span>
                  </label>
                  {trigger && (
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input aria-label="Expected value" type="number" step="any" placeholder="Expected value"
                        value={trigger.expected ?? ''} onChange={(e) => setTrigger({ expected: e.target.value })} className={fieldCls} />
                      <input aria-label="Unit" placeholder="Unit (optional)" maxLength={20}
                        value={trigger.unit ?? ''} onChange={(e) => setTrigger({ unit: e.target.value })} className={fieldCls} />
                      <input aria-label="Tolerance" type="number" step="any" min="0" placeholder="Tolerance"
                        value={trigger.tolerance ?? ''} onChange={(e) => setTrigger({ tolerance: e.target.value })} className={fieldCls} />
                      <select aria-label="Tolerance mode" value={trigger.mode || 'relative'}
                        onChange={(e) => setTrigger({ mode: e.target.value })} className={fieldCls}>
                        <option value="relative">Relative (fraction of expected)</option>
                        <option value="absolute">Absolute</option>
                      </select>
                    </div>
                  )}
                </div>

                <StringList label="Follow-up resources" items={assoc.followup_resources || []}
                  onChange={(v) => set('followup_resources', v)} />

                <div>
                  <label htmlFor={`${uid}-cur`} className={labelCls}>Curriculum reference</label>
                  <input id={`${uid}-cur`} value={assoc.curriculum || ''} maxLength={200}
                    onChange={(e) => set('curriculum', e.target.value)} className={fieldCls} />
                </div>
              </div>
            )}
          </div>

          {copying && (
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="text-sm font-medium text-gray-700">Copy to</p>
              <div className="mt-2 flex flex-wrap gap-4">
                {copyTargets.map((label) => (
                  <label key={label} className="flex items-center gap-2 text-sm text-gray-700">
                    <input type="checkbox" className="rounded" checked={targets.includes(label)}
                      onChange={(e) => setTargets(e.target.checked ? [...targets, label] : targets.filter((l) => l !== label))} />
                    Part ({label})
                  </label>
                ))}
              </div>
              <button type="button" disabled={!targets.length} onClick={doCopy}
                className="mt-3 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
                Copy
              </button>
            </div>
          )}
          {message && <p role="status" className="text-sm text-gray-600">{message}</p>}

          <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" onClick={onRemove} className="self-start text-sm font-medium text-red-600 hover:text-red-700">
              Delete
            </button>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              {onSaveToLibrary && (
                <>
                  {canShareWithSchool && (
                    <select aria-label="Library visibility" value={scope} onChange={(e) => setScope(e.target.value)}
                      className={`${fieldCls} sm:w-auto`}>
                      <option value="private">Only me</option>
                      <option value="school">My school</option>
                    </select>
                  )}
                  <button type="button" onClick={doSave} disabled={busy || !description} className={secondaryBtn}>
                    {busy ? 'Saving…' : 'Save to library'}
                  </button>
                </>
              )}
              {onCopy && copyTargets.length > 0 && (
                <button type="button" onClick={() => setCopying((v) => !v)} className={secondaryBtn}>
                  Copy to other parts
                </button>
              )}
              <button type="button" onClick={() => setOpen(false)} className={secondaryBtn}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AssociationCard;