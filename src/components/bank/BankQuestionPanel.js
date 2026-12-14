import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { BankBadges } from '@/components/bank/BankBadges';
import { BankEmptyState } from '@/components/bank/BankEmptyState';
import { BankStudentPreview } from '@/components/bank/BankStudentPreview';
import { WhyThisQuestion } from '@/components/bank/WhyThisQuestion';
import { bankApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';

export const TIER_LABELS = { both: 'Foundation and Higher', foundation: 'Foundation', higher: 'Higher' };
const ANSWER_LABELS = {
  number: 'Number', short_text: 'Short answer', long_text: 'Long answer', choice: 'Choice',
  matching: 'Matching', fill_blanks: 'Fill the blanks', plot_graph: 'Plot a graph',
};
const words = (v) => ANSWER_LABELS[v] || v.replace(/_/g, ' ');

// [query parameter, label, how to show a value]
const MAIN_FILTERS = [
  ['tier', 'Tier', (v) => TIER_LABELS[v] || v],
  ['topic', 'Topic', (v) => v],
  ['difficulty', 'Difficulty', (v) => v],
  ['ao', 'Assessment objective', (v) => v],
];
const MORE_FILTERS = [
  ['command_word', 'Command word', words],
  ['answer_type', 'Answer type', words],
  ['spec', 'Specification point', (v) => v],
  ['atom', 'Knowledge point', (v) => v],
  ['misconception', 'Misconception', (v) => v],
  ['status', 'Review status', words],
];

const field = 'mt-1 block w-full rounded border border-gray-300 px-2 py-1 text-sm font-normal';

function Filter({ name, label, show, facets, value, onChange }) {
  const options = Object.entries(facets?.[name] || {});
  if (!options.length) return null;
  return (
    <label className="block text-sm font-medium text-gray-700">
      {label}
      <select className={field} value={value || ''} onChange={(e) => onChange(name, e.target.value)}>
        <option value="">Any</option>
        {options.map(([v, count]) => <option key={v} value={v}>{show(v)} ({count})</option>)}
      </select>
    </label>
  );
}

function Result({ item, added, adding, onAdd }) {
  const [open, setOpen] = useState(null); // 'student' | 'why' | null
  const toggle = (which) => setOpen((o) => (o === which ? null : which));
  return (
    <li className="rounded-lg border border-gray-200 p-3" data-testid={`bank-result-${item.question_id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-gray-900">{item.title}</p>
          <p className="text-xs text-gray-500">
            {item.question_id} · {item.total_marks} marks · {TIER_LABELS[item.tier] || item.tier}
            {item.ao?.length ? ` · ${item.ao.join(', ')}` : ''}
          </p>
          <BankBadges badges={item.badges} pilotLabel={item.pilot_label} className="mt-1" />
        </div>
        <Button size="sm" disabled={added || adding} onClick={() => onAdd(item)} aria-label={`Add ${item.title}`}>
          {added ? 'Added' : adding ? 'Adding…' : 'Add'}
        </Button>
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-sm">
        <button type="button" aria-expanded={open === 'student'} onClick={() => toggle('student')} className="text-blue-700 hover:underline">
          Student view
        </button>
        <button type="button" aria-expanded={open === 'why'} onClick={() => toggle('why')} className="text-blue-700 hover:underline">
          Why this question
        </button>
        <a href={`/teacher/bank/${item.version_id}`} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline">
          Mark scheme (new tab)
        </a>
      </div>
      {open && (
        <div className="mt-3 border-t border-gray-200 pt-3">
          {open === 'student' ? <BankStudentPreview versionId={item.version_id} /> : <WhyThisQuestion versionId={item.version_id} />}
        </div>
      )}
    </li>
  );
}

/**
 * "BlueAI bank" in the assessment builder (QB-08): filter, look, add. Only
 * questions the server says this teacher may add are listed. The server builds
 * each copy, here and again when the assessment is saved.
 */
export function BankQuestionPanel({ open, onClose, onAdd, addedVersionIds = [], totalMarks = 0, target = '', onTargetChange }) {
  const [filters, setFilters] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    let current = true;
    const params = { purpose: 'add_to_assessment', ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '')) };
    // A short wait so typing in the search box doesn't send a request per letter.
    const timer = setTimeout(() => {
      bankApi.listQuestions(params)
        .then((res) => { if (current) { setResult(res.data); setError(null); } })
        .catch((e) => current && setError(getApiErrorMessage(e, 'The question bank could not be loaded')));
    }, filters.q ? 300 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [open, filters]);

  const set = (name, value) => setFilters((f) => ({ ...f, [name]: value }));

  const add = async (item) => {
    setAdding(item.version_id);
    setError(null);
    try {
      const res = await bankApi.getAssessmentCopies([item.version_id]);
      onAdd(res.data.questions);
    } catch (e) {
      setError(getApiErrorMessage(e, 'That question could not be added'));
    } finally {
      setAdding(null);
    }
  };

  const goal = Number(target) > 0 ? Number(target) : null;
  const filtering = Object.values(filters).some((v) => v !== '');

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[92vh] max-w-5xl flex-col gap-3">
        <DialogHeader>
          <DialogTitle>BlueAI bank</DialogTitle>
          <DialogDescription>Added questions are locked: you can move or remove them, but not edit them.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-blue-50 px-3 py-2">
          <p className="text-sm font-semibold text-blue-900" role="status" data-testid="bank-running-total">
            {goal ? `${totalMarks} of ${goal} marks` : `${totalMarks} marks so far`}
            {goal && totalMarks > goal ? ` (${totalMarks - goal} over)` : ''}
            {goal && totalMarks === goal ? ' (target met)' : ''}
          </p>
          <label className="flex items-center gap-2 text-sm text-blue-900">
            Target marks (optional)
            <input type="number" min="1" value={target} onChange={(e) => onTargetChange(e.target.value)}
                   className="w-20 rounded border border-blue-200 px-2 py-1 text-sm" />
          </label>
        </div>
        {error && <p role="alert" className="text-sm text-red-700" data-testid="bank-panel-error">{error}</p>}
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto md:grid-cols-[14rem_1fr] md:overflow-hidden">
          <div className="space-y-3 md:overflow-y-auto md:pr-1" role="group" aria-label="Filters">
            <label className="block text-sm font-medium text-gray-700">
              Search titles
              <input type="search" className={field} value={filters.q || ''} onChange={(e) => set('q', e.target.value)} />
            </label>
            {MAIN_FILTERS.map(([name, label, show]) => (
              <Filter key={name} name={name} label={label} show={show} facets={result?.facets} value={filters[name]} onChange={set} />
            ))}
            <div className="flex gap-2">
              {[['marks_min', 'Min marks'], ['marks_max', 'Max marks']].map(([name, label]) => (
                <label key={name} className="block text-sm font-medium text-gray-700">
                  {label}
                  <input type="number" min="0" className={field} value={filters[name] || ''} onChange={(e) => set(name, e.target.value)} />
                </label>
              ))}
            </div>
            <details>
              <summary className="cursor-pointer text-sm text-blue-700">More filters</summary>
              <div className="mt-2 space-y-3">
                {MORE_FILTERS.map(([name, label, show]) => (
                  <Filter key={name} name={name} label={label} show={show} facets={result?.facets} value={filters[name]} onChange={set} />
                ))}
              </div>
            </details>
            {filtering && (
              <button type="button" onClick={() => setFilters({})} className="text-sm text-blue-700 hover:underline">Clear filters</button>
            )}
          </div>
          <div className="md:overflow-y-auto">
            {!result ? (
              !error && <div className="py-10 text-center"><LoadingSpinner /></div>
            ) : result.explain ? (
              <BankEmptyState explain={result.explain} />
            ) : result.items.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-600" data-testid="bank-no-matches">No questions match these filters.</p>
            ) : (
              <>
                <p className="mb-2 text-xs text-gray-500">
                  {result.total} question{result.total === 1 ? '' : 's'}
                  {result.total > result.items.length ? `, showing the first ${result.items.length}. Filter to narrow them down.` : ''}
                </p>
                <ul className="space-y-2">
                  {result.items.map((item) => (
                    <Result key={item.version_id} item={item} added={addedVersionIds.includes(item.version_id)}
                            adding={adding === item.version_id} onAdd={add} />
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
        <div className="flex justify-end">
          <Button variant="outline" onClick={onClose}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default BankQuestionPanel;
