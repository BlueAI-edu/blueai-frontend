import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Navbar } from '@/components/Navbar';
import { BankBackLink } from '@/components/bank/BankBackLink';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { TrialItem } from '@/components/bank/Trials';
import { bankTrialApi } from '@/services/api';
import { handleApiError } from '@/lib/handle-error';

/**
 * Blind trial marking (QB-11, design §5): one collected answer at a time, with the question part and its mark
 * scheme. BlueAI's mark is never sent to this page, and saving never says whether you agreed with it.
 *
 * Keyboard: a digit chooses the mark, Enter saves it, N skips to the next answer (typing in the note box is left alone).
 * mode="adjudicate" shows the answers where the marker and BlueAI disagreed, with both marks, and needs a reason.
 */

function Marks({ max, value, onPick }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Mark">
      {Array.from({ length: (max || 0) + 1 }, (_, m) => (
        <button key={m} role="radio" aria-checked={value === m} onClick={() => onPick(m)} data-testid={`mark-${m}`}
                className={`h-10 w-10 rounded border text-sm font-semibold ${value === m ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50'}`}>
          {m}
        </button>
      ))}
    </div>
  );
}

export function TrialMarkingPage({ user, mode = 'mark' }) {
  const navigate = useNavigate();
  const adjudicating = mode === 'adjudicate';
  const [queue, setQueue] = useState(null);
  const [index, setIndex] = useState(0);
  const [mark, setMark] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const noteRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = adjudicating ? await bankTrialApi.getAdjudicationQueue() : await bankTrialApi.getMarkingQueue();
      setQueue(res.data);
      setIndex(0);
    } catch (e) {
      setQueue({ items: [], remaining: 0 });
      handleApiError(e, 'The queue could not be loaded');
    }
  }, [adjudicating]);
  useEffect(() => { load(); }, [load]);

  const items = queue?.items || [];
  const item = items[index];
  const reset = () => { setMark(null); setNote(''); };
  const next = useCallback(() => { setIndex((i) => (items.length ? (i + 1) % items.length : 0)); setMark(null); setNote(''); }, [items.length]);

  const save = useCallback(async () => {
    if (!item || mark === null || busy || (adjudicating && !note.trim())) return;
    setBusy(true);
    try {
      if (adjudicating) await bankTrialApi.adjudicate(item.response_id, { mark, reason: note.trim() });
      else await bankTrialApi.mark(item.response_id, { mark, note: note.trim() || null });
      setDone((d) => d + 1);
      const rest = items.filter((x) => x.response_id !== item.response_id);
      reset();
      if (rest.length === 0) await load();
      else {
        setQueue((q) => ({ ...q, items: rest, remaining: Math.max(0, (q?.remaining || 1) - 1) }));
        setIndex((i) => (i >= rest.length ? 0 : i));
      }
    } catch (e) {
      handleApiError(e, 'The mark could not be saved');
    } finally {
      setBusy(false);
    }
  }, [item, mark, busy, adjudicating, note, items, load]);

  useEffect(() => {
    const onKey = (e) => {
      if (!item || e.target === noteRef.current || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key) && Number(e.key) <= item.max_marks) { setMark(Number(e.key)); e.preventDefault(); }
      else if (e.key === 'Enter' && e.target?.tagName !== 'BUTTON') { save(); e.preventDefault(); }   // a focused button handles its own Enter
      else if (e.key.toLowerCase() === 'n') { next(); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, save, next]);

  const title = adjudicating ? 'Trial adjudication' : 'Trial marking';
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar user={user} />
      <div className="mx-auto max-w-3xl px-6 py-8">
        <BankBackLink fallback={user?.role === 'admin' ? '/admin/bank/trials' : '/teacher/dashboard'} />
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">{title}</h2>
            <p className="text-sm text-gray-600">
              {adjudicating
                ? 'The marker and BlueAI disagreed. Give the mark the scheme supports, with a reason.'
                : 'Mark against the scheme. BlueAI’s mark is hidden.'}
            </p>
          </div>
          <button className="text-sm text-blue-700 hover:underline" onClick={() => navigate(adjudicating ? '/bank/trials/marking' : '/bank/trials/adjudication')}>
            {adjudicating ? 'Go to marking' : 'Go to adjudication'}
          </button>
        </div>
        {queue === null ? <div className="py-10 text-center"><LoadingSpinner /></div> : !item ? (
          <p className="rounded-lg bg-white p-6 text-gray-700 shadow" data-testid="queue-empty">
            {done ? `Thank you: ${done} saved. ` : ''}Nothing is waiting for you{adjudicating ? ' to adjudicate' : ' to mark'}.
          </p>
        ) : (
          <div className="space-y-4 rounded-lg bg-white p-6 shadow">
            <div className="text-xs text-gray-500" data-testid="queue-position">Answer {index + 1} of {items.length} shown · {queue.remaining} waiting in all · {done} saved</div>
            <TrialItem item={item} />
            {adjudicating && (
              <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm" data-testid="adjudication-marks">
                <p>Teacher’s mark: <strong>{item.teacher_mark}</strong>{item.teacher_note ? ` (“${item.teacher_note}”)` : ''}</p>
                <p>BlueAI’s mark: <strong>{item.ai_mark}</strong></p>
                {(item.ai_points || []).length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-xs text-gray-700">
                    {item.ai_points.map((p, i) => <li key={p.id || i}>{p.id}: {p.awarded ? 'awarded' : 'not awarded'}{p.evidence ? `: ${p.evidence}` : ''}</li>)}
                  </ul>
                )}
              </div>
            )}
            <div>
              <div className="mb-1 text-sm font-medium text-gray-700">{adjudicating ? 'Reference mark' : 'Your mark'} (0 to {item.max_marks})</div>
              <Marks max={item.max_marks} value={mark} onPick={setMark} />
            </div>
            <Textarea ref={noteRef} rows={2} value={note} onChange={(e) => setNote(e.target.value)}
                      aria-label={adjudicating ? 'Reason' : 'Note'} placeholder={adjudicating ? 'Reason (required)' : 'Note (optional)'} />
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={save} disabled={busy || mark === null || (adjudicating && !note.trim())} data-testid="save-mark">Save and next</Button>
              <Button variant="outline" onClick={next} disabled={items.length < 2}>Skip for now</Button>
              <span className="text-xs text-gray-500">Keys: 0–{item.max_marks} choose, Enter saves, N skips.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function TrialAdjudicationPage({ user }) {
  return <TrialMarkingPage user={user} mode="adjudicate" />;
}

export default TrialMarkingPage;
