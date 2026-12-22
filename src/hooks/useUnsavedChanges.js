import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Tracks whether a form has changed since it was loaded or last saved (#182).
 *
 * - `snapshot`: the values that count as the teacher's work (any JSON-safe value).
 * - `ready`: false while existing data is still loading, so the loaded data
 *   becomes the starting point rather than counting as a change.
 *
 * Returns `isDirty`, and `markClean()` to call after a successful save. While
 * dirty, the browser asks before a refresh or tab close throws the work away.
 */
export function useUnsavedChanges(snapshot, ready = true) {
  const serialised = JSON.stringify(snapshot);
  const baseline = useRef(null);
  const [, rerender] = useState(0);

  useEffect(() => {
    if (ready && baseline.current === null) {
      baseline.current = serialised;
      rerender((n) => n + 1);
    }
  }, [ready, serialised]);

  const isDirty = baseline.current !== null && baseline.current !== serialised;

  // Re-baselines on the next render, after any state set alongside the save has landed.
  const markClean = useCallback(() => {
    baseline.current = null;
    rerender((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  return { isDirty, markClean };
}

export default useUnsavedChanges;
