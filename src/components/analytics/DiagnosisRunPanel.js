import { useCallback, useEffect, useRef, useState } from 'react';
import { teacherApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';

const POLL_MS = 3000;

const FAILURE_TEXT = {
  llm_error: 'The AI check failed for some questions.',
  work_limit: 'Some questions are still waiting and will continue automatically.',
  busy_timeout: 'Another check was still running on this submission. Retry in a moment.',
  internal_error: 'Something went wrong while checking this submission.',
  answers_not_persisted: 'This script was marked before its answers were stored. Re-mark it to diagnose it.',
  not_marked: 'This submission is not marked yet.',
  submission_not_found: 'This submission no longer exists.',
  assessment_not_found: 'The assessment no longer exists.',
  no_answers: 'This attempt has no per-question answers.',
};

const STATUS_LABEL = {
  queued: 'Queued', running: 'Running', complete: 'Complete', partial: 'Partly done', failed: 'Failed',
};

const describe = (item) => {
  const who = item.submission_ref?.kind === 'ocr_submission' ? 'Paper script' : 'Online attempt';
  return `${who} ${String(item.submission_ref?.id || '').slice(0, 8)}`;
};

const DiagnosisRunPanel = ({ assessmentId }) => {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [retrying, setRetrying] = useState({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const timer = useRef(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await teacherApi.getDiagnosisStatus(assessmentId);
      if (!alive.current) return;
      setStatus(res.data);
      setError('');
    } catch (err) {
      if (alive.current) setError(getApiErrorMessage(err, 'Unable to load the diagnosis status.'));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [assessmentId]);

  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
    };
  }, [load]);

  const busy = Boolean(status && (status.in_flight > 0 || status.backfill_running));

  useEffect(() => {
    clearTimeout(timer.current);
    if (!busy) return undefined;
    timer.current = setTimeout(load, POLL_MS);
    return () => clearTimeout(timer.current);
  }, [busy, status, load]);

  const startBackfill = async () => {
    setStarting(true);
    setError('');
    setMessage('');
    try {
      const res = await teacherApi.startDiagnosisBackfill(assessmentId);
      const { queued, already_in_flight: inFlight, submissions } = res.data;
      setMessage(`Checking ${queued} of ${submissions} marked submission${submissions === 1 ? '' : 's'}`
        + (inFlight ? ` (${inFlight} already in progress).` : '.'));
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Diagnosis could not be started.'));
    } finally {
      setStarting(false);
    }
  };

  const retry = async (runId) => {
    setRetrying((r) => ({ ...r, [runId]: true }));
    setError('');
    try {
      await teacherApi.retryDiagnosisRun(runId);
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err, 'The retry could not be started.'));
    } finally {
      setRetrying((r) => ({ ...r, [runId]: false }));
    }
  };

  if (loading) return null;

  const byStatus = status?.by_status || {};
  const attention = status?.needs_attention || [];

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5" data-testid="diagnosis-run-panel">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="max-w-2xl">
          <h3 className="text-base font-semibold text-gray-900">Diagnosis</h3>
          <p className="text-sm text-gray-500 mt-1 leading-relaxed">
            Checks marked work against the misconceptions you attached to questions. It runs automatically after
            marking and never changes marks. Findings are suggestions until you review them.
          </p>
        </div>
        <button
          onClick={startBackfill}
          disabled={starting || busy}
          className="shrink-0 px-4 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {starting ? 'Starting…' : busy ? 'Diagnosis running…' : 'Run diagnosis for all marked submissions'}
        </button>
      </div>

      {busy && (
        <div className="mt-4 pt-3 border-t border-gray-100 flex items-center gap-2 text-sm text-indigo-700">
          <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
          {status.in_flight} submission{status.in_flight === 1 ? '' : 's'} in progress.
        </div>
      )}

      {status?.deferred_keys > 0 && (
        <p className="mt-3 text-xs text-amber-700">
          {status.deferred_keys} question{status.deferred_keys === 1 ? ' is' : 's are'} still waiting behind the
          per-run limit. They continue automatically; retry a run below if it stops.
        </p>
      )}

      {Object.keys(byStatus).length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {Object.entries(byStatus).map(([s, n]) => (
            <span key={s} className="text-xs font-medium rounded-full px-2.5 py-1 bg-gray-100 text-gray-700">
              {STATUS_LABEL[s] || s}: {n}
            </span>
          ))}
        </div>
      )}

      {message && <p className="mt-3 text-xs text-green-700">{message}</p>}
      {error && (
        <div className="mt-3 flex items-start justify-between gap-3 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          <p className="text-sm text-red-700">{error}</p>
          <button onClick={() => setError('')} className="text-red-500 hover:text-red-700 text-sm" aria-label="Dismiss error">✕</button>
        </div>
      )}

      {attention.length > 0 && (
        <ul className="mt-4 space-y-2">
          {attention.map((item) => (
            <li key={item.run_id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border border-gray-200 px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-800">{describe(item)}</p>
                <p className="text-xs text-gray-500">
                  {FAILURE_TEXT[item.failure_code] || item.failure_message || 'This run needs attention.'}
                  {item.deferred_keys > 0 ? ` ${item.deferred_keys} question(s) still deferred.` : ''}
                </p>
              </div>
              {item.retryable && (
                <button
                  onClick={() => retry(item.run_id)}
                  disabled={Boolean(retrying[item.run_id]) || busy}
                  className="shrink-0 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 rounded-lg px-3 py-2"
                >
                  {retrying[item.run_id] ? 'Retrying…' : 'Retry'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default DiagnosisRunPanel;