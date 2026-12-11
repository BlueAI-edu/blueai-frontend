import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { StatementNote } from '@/components/bank/Originality';

/**
 * Capture an originality declaration for one question version (QB-04 §3).
 * A declaration is evidence, not proof: it records who says what, with their
 * evidence. The server checks completeness and the contradiction rules again;
 * the hints here only help the declarer finish the form.
 */

export const ELEMENTS = [
  { id: 'scenario', label: 'Scenario', help: 'The situation or context of the question.' },
  { id: 'data', label: 'Data', help: 'The numbers, tables and values given.' },
  { id: 'wording', label: 'Wording', help: 'The text of the stem and parts.' },
  { id: 'diagrams', label: 'Diagrams', help: 'Figures, graphs and circuit drawings.' },
  { id: 'mark_scheme', label: 'Mark scheme', help: 'Mark points, notes and accepted answers.' },
];
const STATUSES = [
  { id: 'original', label: 'Original' },
  { id: 'adapted', label: 'Adapted from a source' },
  { id: 'copied', label: 'Copied from a source' },
  { id: 'licensed', label: 'Licensed material' },
];
export const SOURCE_KINDS = [
  { id: 'own_material', label: 'BlueAI’s own material' },
  { id: 'teacher_material', label: 'A teacher’s own material' },
  { id: 'licensed_material', label: 'Licensed material' },
  { id: 'past_paper', label: 'A past paper' },
  { id: 'third_party_bank', label: 'Another question bank' },
  { id: 'other', label: 'Something else' },
];
const RIGHTS = [
  { id: 'owned', label: 'BlueAI owns it' },
  { id: 'permitted', label: 'We have permission' },
  { id: 'licensed', label: 'Under a licence' },
  { id: 'unknown', label: 'Not known' },
];
const NEEDS_SOURCE = ['adapted', 'copied', 'licensed'];
export const RIGHTS_CONFIRMATION =
  'I have the right to make this declaration, and it is accurate to the best of my knowledge.';

const blank = () => ({
  author: { name: '', kind: 'person', organisation: '' },
  ai_use: { level: 'none', description: '' },
  sources: [],
  elements: Object.fromEntries(ELEMENTS.map((e) => [e.id, { status: 'original', source_ids: [], evidence: '' }])),
  rights_confirmed: false,
  notes: '',
});

/** Start from the current declaration (for a correction), else blank. */
function initial(previous) {
  if (!previous) return blank();
  const real = (previous.sources || []).filter((s) => s.kind !== 'none');
  return {
    author: { name: previous.author?.name || '', kind: previous.author?.kind || 'person', organisation: previous.author?.organisation || '' },
    ai_use: { level: previous.ai_use?.level || 'none', description: previous.ai_use?.description || '' },
    sources: real.map((s) => ({ id: s.id, kind: s.kind, description: s.description || '', rights: s.rights || 'unknown' })),
    elements: Object.fromEntries(ELEMENTS.map((e) => {
      const p = previous.elements?.[e.id] || {};
      return [e.id, { status: p.status || 'original', source_ids: p.source_ids || [], evidence: p.evidence || '' }];
    })),
    rights_confirmed: false,
    notes: '',
  };
}

/** What the form still needs; the server applies the same rules and more. */
export function missingFields(form, hasFigures) {
  const out = [];
  if (!form.author.name.trim()) out.push('the author’s name');
  if (form.ai_use.level !== 'none' && !form.ai_use.description.trim()) out.push('how AI was used');
  form.sources.forEach((s, i) => { if (!s.description.trim()) out.push(`a description of source ${i + 1}`); });
  ELEMENTS.forEach((e) => {
    const el = form.elements[e.id];
    if (!el.evidence.trim()) out.push(`evidence for the ${e.label.toLowerCase()}`);
    if (NEEDS_SOURCE.includes(el.status) && el.source_ids.length === 0) out.push(`the source of the ${e.label.toLowerCase()}`);
  });
  if (hasFigures && form.elements.diagrams.status === 'none') out.push('the diagrams (the question has figures)');
  if (!form.rights_confirmed) out.push('your confirmation');
  return out;
}

export function toPayload(form, contentHash) {
  const sources = form.sources.length
    ? form.sources.map((s) => ({ id: s.id, kind: s.kind, description: s.description.trim(), rights: s.rights }))
    : [{ id: 's0', kind: 'none' }];
  const ids = new Set(form.sources.map((s) => s.id));
  return {
    author: { name: form.author.name.trim(), kind: form.author.kind, organisation: form.author.organisation.trim() || null },
    ai_use: { level: form.ai_use.level, tools: [], description: form.ai_use.level === 'none' ? null : form.ai_use.description.trim() },
    sources,
    elements: Object.fromEntries(ELEMENTS.map((e) => {
      const el = form.elements[e.id];
      const keep = NEEDS_SOURCE.includes(el.status) ? el.source_ids.filter((id) => ids.has(id)) : [];
      return [e.id, { status: el.status, source_ids: keep, evidence: el.evidence.trim() }];
    })),
    rights_confirmed: form.rights_confirmed,
    notes: form.notes.trim() || null,
    expected_content_hash: contentHash,
  };
}

const input = 'rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900';

export function DeclarationForm({ contentHash, previous, hasFigures = false, onSubmit, busy = false }) {
  const [form, setForm] = useState(() => initial(previous));
  const set = (path, value) => setForm((f) => {
    const next = structuredCloneSafe(f);
    let cur = next;
    path.slice(0, -1).forEach((k) => { cur = cur[k]; });
    cur[path[path.length - 1]] = value;
    return next;
  });
  const addSource = () => setForm((f) => {
    const n = f.sources.reduce((m, s) => Math.max(m, Number(String(s.id).replace(/\D/g, '')) || 0), 0) + 1;
    return { ...f, sources: [...f.sources, { id: `s${n}`, kind: 'teacher_material', description: '', rights: 'permitted' }] };
  });
  const removeSource = (id) => setForm((f) => ({
    ...f,
    sources: f.sources.filter((s) => s.id !== id),
    elements: Object.fromEntries(Object.entries(f.elements).map(([k, el]) => [k, { ...el, source_ids: el.source_ids.filter((x) => x !== id) }])),
  }));
  const toggleSource = (el, id, on) => set(['elements', el, 'source_ids'],
    on ? [...form.elements[el].source_ids, id] : form.elements[el].source_ids.filter((x) => x !== id));
  const missing = missingFields(form, hasFigures);

  return (
    <form data-testid="declaration-form" onSubmit={(e) => { e.preventDefault(); onSubmit(toPayload(form, contentHash)); }} className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-gray-800">Who wrote it</legend>
        <div className="flex flex-wrap gap-2">
          <input aria-label="Author name" className={`${input} min-w-[12rem] flex-1`} value={form.author.name} placeholder="Author’s name"
                 onChange={(e) => set(['author', 'name'], e.target.value)} />
          <select aria-label="Author kind" className={input} value={form.author.kind} onChange={(e) => set(['author', 'kind'], e.target.value)}>
            <option value="person">A person</option>
            <option value="organisation">An organisation</option>
          </select>
          <input aria-label="Author organisation" className={`${input} min-w-[10rem]`} value={form.author.organisation} placeholder="Organisation (optional)"
                 onChange={(e) => set(['author', 'organisation'], e.target.value)} />
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-gray-800">Was AI used?</legend>
        <select aria-label="AI use" className={input} value={form.ai_use.level} onChange={(e) => set(['ai_use', 'level'], e.target.value)}>
          <option value="none">No</option>
          <option value="assisted">Yes, to help (for example, ideas or checking)</option>
          <option value="drafted">Yes, AI drafted it and a person reviewed it</option>
        </select>
        {form.ai_use.level !== 'none' && (
          <input aria-label="How AI was used" className={`${input} w-full`} value={form.ai_use.description} placeholder="How was AI used?"
                 onChange={(e) => set(['ai_use', 'description'], e.target.value)} />
        )}
      </fieldset>

      <fieldset className="space-y-2" data-testid="declaration-sources">
        <legend className="text-sm font-medium text-gray-800">What it was based on</legend>
        {form.sources.length === 0 && <p className="text-sm text-gray-600">Nothing: written from scratch. Add a source if any part was based on something.</p>}
        {form.sources.map((s, i) => (
          <div key={s.id} className="flex flex-wrap items-center gap-2" data-testid={`source-${s.id}`}>
            <span className="text-xs text-gray-500">Source {i + 1}</span>
            <select aria-label={`Source ${i + 1} kind`} className={input} value={s.kind}
                    onChange={(e) => set(['sources', i, 'kind'], e.target.value)}>
              {SOURCE_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
            <input aria-label={`Source ${i + 1} description`} className={`${input} min-w-[12rem] flex-1`} value={s.description}
                   placeholder="What is it?" onChange={(e) => set(['sources', i, 'description'], e.target.value)} />
            <select aria-label={`Source ${i + 1} rights`} className={input} value={s.rights}
                    onChange={(e) => set(['sources', i, 'rights'], e.target.value)}>
              {RIGHTS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <button type="button" className="text-xs text-red-700 hover:underline" onClick={() => removeSource(s.id)}>Remove</button>
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={addSource} data-testid="add-source">Add a source</Button>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-gray-800">Each part of the question, with your evidence</legend>
        {ELEMENTS.map((e) => {
          const el = form.elements[e.id];
          const options = e.id === 'diagrams' ? [...STATUSES, { id: 'none', label: 'No diagrams' }] : STATUSES;
          return (
            <div key={e.id} className="rounded border border-gray-200 p-2" data-testid={`element-${e.id}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-28 text-sm font-medium text-gray-900">{e.label}</span>
                <select aria-label={`${e.label} status`} className={input} value={el.status}
                        onChange={(ev) => set(['elements', e.id, 'status'], ev.target.value)}>
                  {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
                <span className="text-xs text-gray-500">{e.help}</span>
              </div>
              {NEEDS_SOURCE.includes(el.status) && (
                <div className="mt-1 flex flex-wrap gap-3 text-xs">
                  {form.sources.length === 0 ? <span className="text-amber-800">Add the source above first.</span> : form.sources.map((s, i) => (
                    <label key={s.id} className="flex items-center gap-1">
                      <input type="checkbox" checked={el.source_ids.includes(s.id)} onChange={(ev) => toggleSource(e.id, s.id, ev.target.checked)} />
                      Source {i + 1}{s.description ? `: ${s.description}` : ''}
                    </label>
                  ))}
                </div>
              )}
              <input aria-label={`${e.label} evidence`} className={`${input} mt-1 w-full`} value={el.evidence}
                     placeholder="Your evidence (for example, “numbers chosen for this question”)"
                     onChange={(ev) => set(['elements', e.id, 'evidence'], ev.target.value)} />
            </div>
          );
        })}
      </fieldset>

      <Textarea rows={2} value={form.notes} onChange={(e) => set(['notes'], e.target.value)} aria-label="Declaration notes" placeholder="Notes (optional)" />
      <label className="flex items-start gap-2 text-sm text-gray-800">
        <input type="checkbox" className="mt-1" checked={form.rights_confirmed} data-testid="rights-confirmed"
               onChange={(e) => set(['rights_confirmed'], e.target.checked)} />
        {RIGHTS_CONFIRMATION}
      </label>
      {missing.length > 0 && (
        <p className="text-xs text-amber-800" data-testid="declaration-missing">Still needed: {missing.join(', ')}.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy || missing.length > 0} data-testid="declaration-submit">Record declaration</Button>
        <StatementNote />
      </div>
    </form>
  );
}

function structuredCloneSafe(value) {
  return JSON.parse(JSON.stringify(value));
}

export default DeclarationForm;
