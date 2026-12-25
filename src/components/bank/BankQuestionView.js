import { useEffect, useState } from 'react';
import LaTeXRenderer from '@/components/LaTeXRenderer';
import { bankApi } from '@/services/api';

/**
 * A bank question version as students see it (stem, figures, parts), optionally
 * with its mark scheme and diagnostics for teachers and reviewers. Renders the
 * server's contract view (QB-01 §8). QB-05 builds the proper student renderer;
 * this is the interim preview.
 *
 * Text goes through LaTeXRenderer (KaTeX, trust off). Figure files are
 * untrusted pack SVGs: they are fetched as blobs through the authenticated API
 * client and shown in <img>, where scripts cannot run. Tables are drawn from
 * the figure's structured data.
 */

function useAssetUrl(versionId, figureId, enabled, getAsset = bankApi.getAsset) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled || !versionId || !figureId) return undefined;
    let objectUrl = null;
    let cancelled = false;
    getAsset(versionId, figureId)
      .then((res) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.data);
        setUrl(objectUrl);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [versionId, figureId, enabled, getAsset]);
  return { url, failed };
}

function FigureTable({ data }) {
  const columns = data?.columns || [];
  const rows = data?.rows || [];
  return (
    <table className="mt-2 border-collapse text-sm">
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c} className="border border-gray-300 bg-gray-50 px-3 py-1 text-left font-medium">{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((cell, j) => (
              <td key={j} className="border border-gray-300 px-3 py-1">{String(cell)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Figure({ figure, versionId, hasFile, getAsset, showValidation }) {
  const isTable = figure.kind === 'table' && figure.data?.columns;
  const { url, failed } = useAssetUrl(versionId, figure.id, hasFile && !isTable, getAsset);
  return (
    <figure className="my-3" data-testid={`bank-figure-${figure.id}`}>
      {isTable ? (
        <FigureTable data={figure.data} />
      ) : hasFile && url ? (
        <img src={url} alt={figure.alt_text || ''} className="max-h-80 max-w-full rounded border border-gray-200 bg-white" />
      ) : (
        <div className="rounded border border-dashed border-gray-300 bg-gray-50 p-3 text-sm text-gray-600">
          {failed ? 'The figure could not be loaded. ' : ''}
          {figure.alt_text}
        </div>
      )}
      {figure.caption && <figcaption className="mt-1 text-xs text-gray-500">{figure.caption}</figcaption>}
      {showValidation && figure.validation && (
        <p className={`text-xs ${figure.validation === 'validated' ? 'text-green-700' : 'text-amber-700'}`}>
          {figure.validation === 'validated'
            ? 'Figure checked: drawn from its data.'
            : 'Figure not validated: nothing has checked this image against the question.'}
        </p>
      )}
    </figure>
  );
}

function SchemePoint({ point }) {
  return (
    <li className="text-sm">
      <span className="font-medium">{point.answer}</span>
      <span className="text-gray-500"> ({point.marks} mark{point.marks === 1 ? '' : 's'}{point.rule?.type ? `, ${point.rule.type}` : ''})</span>
      {point.allow?.length > 0 && <div className="text-xs text-gray-600">Allow: {point.allow.join('; ')}</div>}
      {point.do_not_accept?.length > 0 && <div className="text-xs text-gray-600">Do not accept: {point.do_not_accept.join('; ')}</div>}
    </li>
  );
}

function PartScheme({ part }) {
  const s = part.scheme || {};
  return (
    <div className="mt-2 rounded bg-gray-50 p-3" data-testid={`bank-scheme-${part.label}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Mark scheme</p>
      {s.points?.length > 0 && <ul className="mt-1 list-disc space-y-1 pl-5">{s.points.map((p) => <SchemePoint key={p.id} point={p} />)}</ul>}
      {s.levels && (
        <div className="mt-1 text-sm">
          <p>Levels of response ({s.levels.total} marks)</p>
          <ul className="list-disc pl-5">
            {(s.levels.bands || []).map((b) => (
              <li key={b.level}>Level {b.level} ({(b.marks || []).join('–')}): {b.descriptor}</li>
            ))}
          </ul>
        </div>
      )}
      {s.partial_credit?.length > 0 && (
        <div className="mt-1 text-sm">
          <p className="text-gray-600">Partial credit:</p>
          <ul className="list-disc pl-5">
            {s.partial_credit.map((pc, i) => (
              <li key={i}><code className="text-xs">{pc.expr}</code>: {pc.marks} mark{pc.marks === 1 ? '' : 's'}{pc.feedback ? `. Feedback: ${pc.feedback}` : ''}</li>
            ))}
          </ul>
        </div>
      )}
      {s.notes && <p className="mt-1 text-sm text-gray-600">Notes: {s.notes}</p>}
      {part.diagnostics?.length > 0 && (
        <div className="mt-2 text-sm">
          <p className="text-gray-600">Misconceptions:</p>
          <ul className="list-disc pl-5">
            {part.diagnostics.map((d, i) => (
              <li key={i}>
                <span className="font-mono text-xs">{d.library_id || d.local_label}</span>
                {d.library_id ? '' : ' (local label)'}
                {d.feedback ? `: ${d.feedback}` : ''}
                {!d.trigger && <span className="text-amber-700"> (no trigger)</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function BankQuestionView({ question, versionId, showScheme = false, getAsset }) {
  if (!question) return null;
  const figures = Object.fromEntries((question.figures || []).map((f) => [f.id, f]));
  const files = new Set((question.assets || []).filter((a) => a.field === 'file').map((a) => a.figure_id));
  const stemFigures = (question.stimulus?.figure_ids || []).map((id) => figures[id]).filter(Boolean);
  return (
    <div className="space-y-4" data-testid="bank-question-view">
      <div>
        <h3 className="text-lg font-semibold text-gray-900">{question.title}</h3>
        <p className="text-xs text-gray-500">
          {question.question_id} · {question.total_marks} marks · {question.tier} tier · {question.topic}
        </p>
      </div>
      {question.stem && <div className="text-gray-800"><LaTeXRenderer text={question.stem} /></div>}
      {stemFigures.map((f) => <Figure key={f.id} figure={f} versionId={versionId} hasFile={files.has(f.id)} getAsset={getAsset} showValidation={showScheme} />)}
      <ol className="space-y-4">
        {(question.parts || []).map((part) => (
          <li key={part.label} className="rounded border border-gray-200 p-3" data-testid={`bank-part-${part.label}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="text-gray-800">
                <span className="font-semibold">({part.label}) </span>
                <LaTeXRenderer text={part.text || ''} />
              </div>
              <span className="shrink-0 text-xs text-gray-500">[{part.marks} mark{part.marks === 1 ? '' : 's'}]</span>
            </div>
            {/* part.figure and the undeclared part.table (PHY-0002(c) Table 1) are both shown (QB-05) */}
            {[...new Set([part.figure, part.table].filter(Boolean))]
              .filter((id) => figures[id] && !stemFigures.some((f) => f.id === id))
              .map((id) => (
                <Figure key={id} figure={figures[id]} versionId={versionId} hasFile={files.has(id)} getAsset={getAsset} showValidation={showScheme} />
              ))}
            {(part.responses || []).some((r) => !r.supported_by_builder) && (
              <p className="mt-1 text-xs text-blue-700">
                Response type {part.responses.filter((r) => !r.supported_by_builder).map((r) => r.type).join(', ')} cannot be assigned yet.
              </p>
            )}
            {showScheme && <PartScheme part={part} />}
          </li>
        ))}
      </ol>
      {showScheme && question.spec_tags?.length > 0 && (
        <p className="text-xs text-gray-600" data-testid="bank-spec-tags">
          Specification: {question.spec_tags.map((t) => `${t.framework} ${t.ref}`).join(', ')}
        </p>
      )}
    </div>
  );
}

export default BankQuestionView;
