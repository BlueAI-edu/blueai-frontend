import React, { useEffect, useState } from 'react';
import { teacherApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';
import { TypePill } from './AssociationCard';

/** Pick a library definition; the server returns an independent snapshot (new id, next free reference). Nothing is saved here. */
const MisconceptionLibraryPicker = ({ usedRefs = [], onAdd, onClose }) => {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addingId, setAddingId] = useState(null);

  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await teacherApi.listMisconceptionLibrary(query.trim() ? { q: query.trim() } : {});
        if (live) setItems(res.data?.definitions || []);
      } catch (err) {
        if (live) setError(getApiErrorMessage(err, 'Could not load the library.'));
      } finally {
        if (live) setLoading(false);
      }
    }, query ? 300 : 0);
    return () => { live = false; clearTimeout(timer); };
  }, [query]);

  const add = async (id) => {
    setAddingId(id);
    setError('');
    try {
      const res = await teacherApi.addMisconceptionFromLibrary(id, { existing_local_refs: usedRefs });
      onAdd(res.data.association);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not add this misconception.'));
      setAddingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-3" role="dialog" aria-label="Misconception library">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <h3 className="text-lg font-semibold text-gray-900">Misconception library</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg px-2 py-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600">✕</button>
        </div>
        <div className="p-5">
          <input
            aria-label="Search the library"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
          />
          {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
          {loading ? (
            <p className="mt-4 text-sm text-gray-500">Loading…</p>
          ) : items.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-gray-300 px-4 py-5 text-center text-sm text-gray-500">
              Nothing in your library yet. Open a misconception, then choose "Save to library".
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {items.map((d) => (
                <li key={d.id} className="rounded-lg border border-gray-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <TypePill type={d.finding_type} />
                    <span className="text-xs text-gray-500">{d.scope === 'school' ? 'School' : 'Only me'}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-gray-900">{d.description}</p>
                  <button type="button" onClick={() => add(d.id)} disabled={addingId === d.id}
                    className="mt-3 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
                    {addingId === d.id ? 'Adding…' : 'Add to this question'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default MisconceptionLibraryPicker;