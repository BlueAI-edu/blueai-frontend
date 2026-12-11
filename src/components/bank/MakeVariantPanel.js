import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { bankAdminApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';

/**
 * "Make a variant" (QB-07): change a question's values, preview the result, and
 * save it as a new draft. The server does all the filling in, drawing and
 * checking; creating saves exactly what was previewed. Shown only to people who
 * may import into a bank the variant could go in.
 */
export function MakeVariantPanel({ versionId }) {
  const [options, setOptions] = useState(null);
  const [values, setValues] = useState({});
  const [preview, setPreview] = useState(null);
  const [created, setCreated] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    setOptions(null);
    setPreview(null);
    setCreated(null);
    setError(null);
    Promise.resolve()
      .then(() => bankAdminApi.getVariantOptions(versionId))
      .then((res) => {
        if (!current) return;
        setOptions(res.data);
        setValues(Object.fromEntries(Object.entries(res.data.parameters || {}).map(([name, p]) => [name, String(p.value)])));
      })
      // Not allowed to make variants: the panel simply isn't there.
      .catch(() => {});
    return () => { current = false; };
  }, [versionId]);

  if (!options || !options.targets?.length) return null;
  const target = options.targets[0];
  const names = Object.keys(options.parameters || {});

  const change = (name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setPreview(null);
    setCreated(null);
    setError(null);
  };

  const body = () => ({
    parameters: Object.fromEntries(names.map((n) => [n, Number(values[n])])),
    scope: target.scope,
    organisation_id: target.organisation_id,
  });

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(getApiErrorMessage(e, 'That did not work'));
    } finally {
      setBusy(false);
    }
  };

  const showPreview = () => run(async () => setPreview((await bankAdminApi.previewVariant(versionId, body())).data));
  const create = () => run(async () => {
    const res = await bankAdminApi.createVariant(versionId, { ...body(), expected_hash: preview.content_hash });
    setCreated(res.data);
    setPreview(null);
  });

  const blank = names.some((n) => String(values[n] ?? '').trim() === '');

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4" aria-labelledby="make-variant-title" data-testid="make-variant">
      <h3 id="make-variant-title" className="font-semibold text-gray-900">Make a variant</h3>
      {options.reason ? (
        <p className="mt-1 text-sm text-gray-600" data-testid="variant-unavailable">{options.reason}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-gray-600">
            Change the values to make a new question in {target.scope === 'shared' ? 'the shared bank' : 'your school’s bank'}.
            It is saved as a draft and needs review. This question is not changed.
          </p>
          <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); showPreview(); }}>
            {names.map((name) => {
              const p = options.parameters[name];
              return (
                <label key={name} className="text-sm font-medium text-gray-800">
                  {name}{p.unit ? ` (${p.unit})` : ''}
                  <input type="number" value={values[name] ?? ''} min={p.min} max={p.max} step={p.step}
                         onChange={(e) => change(name, e.target.value)}
                         className="mt-1 block w-28 rounded border border-gray-300 px-2 py-1 text-sm font-normal" />
                  <span className="mt-0.5 block text-xs font-normal text-gray-500">{p.min} to {p.max}, steps of {p.step}</span>
                </label>
              );
            })}
            <Button type="submit" size="sm" variant="outline" disabled={busy || blank} data-testid="variant-preview-button">Preview</Button>
          </form>
        </>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-700" data-testid="variant-error">{error}</p>}

      {preview && (
        <div className="mt-4 space-y-3 border-t border-gray-200 pt-3" data-testid="variant-preview">
          <p className="text-sm font-medium text-gray-900">{preview.question_id}, from {preview.parent.question_id}</p>
          {preview.figures.map((f) => (
            <figure key={f.id}>
              <img src={f.data_url} alt={f.alt_text} className="max-w-full" />
              {f.caption && <figcaption className="text-xs text-gray-600">{f.caption}</figcaption>}
            </figure>
          ))}
          <div>
            <p className="text-sm font-medium text-gray-800">What changes</p>
            <ul className="mt-1 space-y-1 text-sm">
              {preview.changes.map((c) => (
                <li key={c.path} className="rounded bg-gray-50 px-2 py-1">
                  <del className="block text-gray-500">{c.before}</del>
                  <ins className="block text-gray-900 no-underline">{c.after}</ins>
                </li>
              ))}
            </ul>
          </div>
          {preview.errors.length > 0 && (
            <ul className="list-disc pl-5 text-sm text-red-700" data-testid="variant-errors">
              {preview.errors.map((e, i) => <li key={i}>{e.message}</li>)}
            </ul>
          )}
          {preview.warnings.length > 0 && (
            <details className="text-sm text-amber-800">
              <summary>{preview.warnings.length} warning{preview.warnings.length === 1 ? '' : 's'}</summary>
              <ul className="list-disc pl-5">{preview.warnings.map((w, i) => <li key={i}>{w.message}</li>)}</ul>
            </details>
          )}
          <Button size="sm" disabled={busy || !preview.can_create} onClick={create} data-testid="variant-create">Create draft</Button>
        </div>
      )}

      {created && (
        <p role="status" className="mt-3 text-sm text-green-800" data-testid="variant-created">
          {created.question_id} saved as a draft. It needs review before teachers can use it.
        </p>
      )}
    </section>
  );
}

export default MakeVariantPanel;
