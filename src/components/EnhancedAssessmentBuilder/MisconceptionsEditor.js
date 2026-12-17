import React, { useState } from 'react';
import { teacherApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';
import {
  MAX_ASSOCIATIONS, associationsOf, legacyEntryCount, newAssociation, nextLocalRef, cleanAssociation,
} from '@/lib/misconceptions';
import AssociationCard, { TypePill } from './AssociationCard';
import MisconceptionLibraryPicker from './MisconceptionLibraryPicker';

const secondaryBtn = 'w-full sm:w-auto px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed';

/**
 * Common misconceptions and mistakes for ONE attachment point: a non-structured question, or one part.
 *
 * value            association objects (pre-migration strings are warned about, never silently kept)
 * onChange         receives the next list
 * suggestContext   what the AI sees: the question, or {questionBody: partPrompt, ...} for a part
 * usedRefs         every local_ref in the whole assessment (new refs continue that numbering)
 * copyTargets      other part labels; with onCopyToParts(assocIndex, labels) -> skipped labels, enables "Copy to other parts"
 * canShareWithSchool  show the "My school" choice when saving to the library
 */
export const MisconceptionsEditor = ({
  value = [],
  onChange,
  suggestContext = {},
  assessmentContext = {},
  usedRefs = [],
  scopeLabel = '',
  copyTargets = [],
  onCopyToParts,
  canShareWithSchool = false,
  errors = [],
}) => {
  const [suggestions, setSuggestions] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [showLibrary, setShowLibrary] = useState(false);
  const [noResults, setNoResults] = useState(false);

  const list = associationsOf(value);
  const legacy = legacyEntryCount(value);
  const remaining = Math.max(0, MAX_ASSOCIATIONS - list.length);
  const atCap = remaining === 0;
  const refsNow = () => [...usedRefs, ...list.map((a) => a.local_ref).filter(Boolean)];

  const update = (i, next) => onChange(list.map((a, j) => (j === i ? next : a)));
  const remove = (i) => onChange(list.filter((_, j) => j !== i));
  const add = () => { if (!atCap) onChange([...list, newAssociation(refsNow())]); };

  const generate = async () => {
    if (atCap) return;
    setGenerating(true);
    setError('');
    setNoResults(false);
    setSuggestions([]);
    try {
      const response = await teacherApi.suggestMisconceptions({
        assessmentContext,
        question: suggestContext,
        existingMistakes: list.map((a) => a.description).filter(Boolean),
      });
      const items = Array.isArray(response.data?.suggestions) ? response.data.suggestions : [];
      const usable = items.filter((s) => s && typeof s === 'object');
      setSuggestions(usable);
      setNoResults(usable.length === 0);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to generate suggestions. Please try again.'));
    } finally {
      setGenerating(false);
    }
  };

  const fromSuggestion = (s, taken) => {
    const ref = nextLocalRef(taken);
    return { ...newAssociation([ref]), ...s, local_ref: ref, source: 'ai_suggested' };
  };

  const accept = (i) => {
    if (atCap) return;
    onChange([...list, fromSuggestion(suggestions[i], refsNow())]);
    setSuggestions(suggestions.filter((_, j) => j !== i));
  };

  const acceptAll = () => {
    const taken = refsNow();
    const added = [];
    suggestions.slice(0, remaining).forEach((s) => {
      const a = fromSuggestion(s, taken);
      taken.push(a.local_ref);
      added.push(a);
    });
    if (added.length) onChange([...list, ...added]);
    setSuggestions([]);
  };

  const editSuggestion = (i, description) =>
    setSuggestions(suggestions.map((s, j) => (j === i ? { ...s, description } : s)));

  const addFromLibrary = (association) => {
    if (!atCap) onChange([...list, association]);
    setShowLibrary(false);
  };

  return (
    <section className="mt-6 border-t border-gray-200 pt-5" aria-label="Common misconceptions and mistakes">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="text-base font-semibold text-gray-900">Common misconceptions and mistakes (optional)</h4>
          {scopeLabel && <p className="mt-0.5 text-xs font-medium text-gray-500">{scopeLabel}</p>}
          <p className="mt-1 text-sm text-gray-500">
            Record what students may get wrong here. It guides marking feedback and diagnosis. Students only ever
            see wording you have approved.
          </p>
        </div>
        <span aria-label="Count" className="shrink-0 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
          {list.length}/{MAX_ASSOCIATIONS}
        </span>
      </div>

      {legacy > 0 && (
        <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {legacy} older text-only entr{legacy === 1 ? 'y' : 'ies'} could not be loaded and will be removed when you
          save. Re-add {legacy === 1 ? 'it' : 'them'} below if needed (ask your administrator to run the conversion).
        </p>
      )}
      {errors.map((e, i) => <p key={i} role="alert" className="mt-3 text-sm text-red-600">{e}</p>)}

      <div className="mt-4 space-y-2">
        {list.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 px-4 py-5 text-center text-sm text-gray-500">
            No misconceptions added yet.
          </div>
        ) : (
          list.map((assoc, i) => (
            <AssociationCard
              key={assoc.association_id || assoc.local_ref || i}
              assoc={assoc}
              onChange={(next) => update(i, next)}
              onRemove={() => remove(i)}
              copyTargets={copyTargets}
              canShareWithSchool={canShareWithSchool}
              onCopy={onCopyToParts ? (labels) => onCopyToParts(i, labels) : undefined}
              onSaveToLibrary={async (scope) => {
                try {
                  await teacherApi.saveMisconceptionToLibrary({ association: cleanAssociation(assoc), scope });
                } catch (err) {
                  throw new Error(getApiErrorMessage(err, 'Could not save to the library.'));
                }
              }}
            />
          ))
        )}
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button type="button" onClick={add} disabled={atCap} className={secondaryBtn}>Add manually</button>
        <button type="button" onClick={() => setShowLibrary(true)} disabled={atCap} className={secondaryBtn}>From library</button>
        <button type="button" onClick={generate} disabled={generating || atCap}
          className="w-full rounded-lg bg-purple-600 px-3 py-2 text-sm font-medium text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">
          {generating ? 'Generating…' : 'Suggest with AI'}
        </button>
      </div>

      {atCap && (
        <p className="mt-3 text-sm text-gray-500">
          You have reached the maximum of {MAX_ASSOCIATIONS} for this {scopeLabel.startsWith('Part') ? 'part' : 'question'}.
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      {noResults && !error && (
        <p role="status" className="mt-3 text-sm text-gray-500">
          No suggestions came back for this question. Adding detail to the question text or mark scheme can help, or add one manually.
        </p>
      )}

      {suggestions.length > 0 && (
        <div className="mt-5 rounded-lg border border-l-4 border-gray-200 border-l-purple-500 bg-white p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h5 className="text-sm font-semibold text-gray-900">AI suggestions</h5>
              <p className="text-xs text-gray-500">Nothing is saved until you accept it. Edit the wording first if you like.</p>
            </div>
            <button type="button" onClick={acceptAll} disabled={atCap}
              className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
              Accept all
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {suggestions.map((s, i) => (
              <div key={i} className="rounded-lg border border-gray-200 p-3" data-testid="suggestion">
                <div className="flex flex-wrap items-center gap-2">
                  <TypePill type={s.finding_type} />
                  {s.numeric_trigger && <span className="text-xs text-gray-500">Numeric trigger</span>}
                </div>
                <textarea
                  aria-label={`Suggestion ${i + 1}`}
                  value={s.description || ''}
                  rows={2}
                  onChange={(e) => editSuggestion(i, e.target.value)}
                  className="mt-2 w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                />
                <div className="mt-2 flex justify-end gap-2">
                  <button type="button" onClick={() => setSuggestions(suggestions.filter((_, j) => j !== i))}
                    className="rounded-lg px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100">Dismiss</button>
                  <button type="button" onClick={() => accept(i)} disabled={!String(s.description || '').trim() || atCap}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">Accept</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showLibrary && (
        <MisconceptionLibraryPicker usedRefs={refsNow()} onAdd={addFromLibrary} onClose={() => setShowLibrary(false)} />
      )}
    </section>
  );
};

export default MisconceptionsEditor;