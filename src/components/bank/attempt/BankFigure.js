import { useEffect, useRef, useState } from 'react';
import DiagramRenderer from '@/components/DiagramRenderer';

/**
 * One question-bank figure, as the adapter sends it (QB-05 design §2.1, §6, §7):
 *   { id, kind, caption, altText, decorative, hasFile, data }
 *
 * - An image file is fetched once per (sourceKey, figure) as a blob by `loadFigure(figureId)` (the attempt route for students,
 *   the bank asset route for teachers) and shown in <img> from an object URL: untrusted SVG never
 *   runs. alt = altText (never the caption); decorative images get alt="".
 * - A table is drawn from its structured data with the existing table renderer. Never flattened.
 * - Anything else (data only, no renderer yet, e.g. QB-07 circuits) shows its alt text in a box and
 *   says it can't be drawn yet. It is never silently left out.
 */
// The image is fetched once per (sourceKey, figureId). The loader is read from a ref, NOT used as an
// effect dependency: the attempt page re-renders every second (timer), and a new loader function on
// each render would revoke and re-fetch the image every second (found in QB-05 visual QA).
function useFigureUrl(figureId, enabled, loadFigure, sourceKey) {
  const [state, setState] = useState({ url: null, failed: false });
  const loaderRef = useRef(loadFigure);
  loaderRef.current = loadFigure;
  useEffect(() => {
    if (!enabled || !loaderRef.current) return undefined;
    let objectUrl = null;
    let cancelled = false;
    setState({ url: null, failed: false });
    loaderRef.current(figureId)
      .then((res) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.data);
        setState({ url: objectUrl, failed: false });
      })
      .catch(() => !cancelled && setState({ url: null, failed: true }));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [figureId, enabled, sourceKey]);
  return state;
}

export function BankFigure({ figure, figureId, loadFigure, sourceKey }) {
  const isTable = figure?.kind === 'table' && Array.isArray(figure?.data?.rows);
  const { url, failed } = useFigureUrl(figure?.id, Boolean(figure?.hasFile) && !isTable, loadFigure, sourceKey);
  if (!figure) {
    // A reference with no figure behind it is shown, not skipped (rule 1).
    return (
      <div role="note" className="my-3 rounded border border-dashed border-red-300 bg-red-50 p-3 text-sm text-red-800"
           data-testid={`bank-figure-missing-${figureId}`}>
        A figure for this question ({figureId}) is missing. Tell your teacher.
      </div>
    );
  }

  if (isTable) {
    return (
      <div className="my-3" data-testid={`bank-figure-${figure.id}`}>
        <DiagramRenderer
          diagram={{ type: 'table', headers: figure.data.headers || [], rows: figure.data.rows, caption: figure.caption }}
        />
      </div>
    );
  }

  return (
    <figure className="my-3" data-testid={`bank-figure-${figure.id}`}>
      {figure.hasFile && url ? (
        <img
          src={url}
          alt={figure.decorative ? '' : (figure.altText || '')}
          aria-hidden={figure.decorative ? 'true' : undefined}
          className="block h-auto max-h-[28rem] w-auto max-w-full rounded border border-gray-200 bg-white"
        />
      ) : figure.hasFile && !failed ? (
        <div className="h-40 w-full max-w-md animate-pulse rounded border border-gray-200 bg-gray-100" role="img"
             aria-label={figure.decorative ? undefined : figure.altText} aria-hidden={figure.decorative ? 'true' : undefined} />
      ) : (
        <div className="rounded border border-dashed border-gray-400 bg-gray-50 p-3 text-sm text-gray-700" role="note">
          <p className="font-medium">
            {failed ? 'This figure could not be loaded.' : "This figure can't be drawn yet."}
          </p>
          {figure.altText && <p className="mt-1">{figure.altText}</p>}
        </div>
      )}
      {figure.caption && <figcaption className="mt-1 text-sm text-gray-600">{figure.caption}</figcaption>}
    </figure>
  );
}

export default BankFigure;
