import React, { useMemo, useState } from 'react';
import DiagramRenderer from '@/components/DiagramRenderer';
import { teacherApi } from '@/services/api';
import { getApiErrorMessage } from '@/lib/handle-error';

/**
 * Upload a file as a question source, in any assessment type (#360).
 *
 * 1. The teacher picks a Word file (questions and mark scheme in one file) or a
 *    PDF (plus an optional mark-scheme PDF).
 * 2. The backend reads it (POST /api/teacher/imports/extract) and returns
 *    questions in the shared format (#378) with flags and a fit verdict per type.
 * 3. The teacher checks each question against its figures, flags and mark
 *    scheme, and approves it. Only approved questions are added.
 *
 * Nothing is saved until the teacher saves the assessment as usual.
 */

const MODE_NAMES = {
  FORMATIVE_SINGLE_LONG_RESPONSE: 'Formative',
  SUMMATIVE_MULTI_QUESTION: 'Summative',
  EXAM_STRUCTURED_GCSE_STYLE: 'GCSE Structured',
};

const figuresOf = (q) => (q.stimuli && q.stimuli.length ? q.stimuli : q.stimulusBlock ? [q.stimulusBlock] : []);
const partFiguresOf = (p) => (p.partStimuli && p.partStimuli.length ? p.partStimuli : p.partStimulus ? [p.partStimulus] : []);
const marksOf = (q) => (q.parts && q.parts.length ? q.parts.reduce((a, p) => a + (Number(p.maxMarks) || 0), 0) : Number(q.maxMarks) || 0);
const label = (q, i) => q.printedNumber || q.questionNumber || i + 1;

/** Fit reasons that still apply once the teacher approves (approval is handled on this screen). */
export function remainingFitProblems(fit) {
  if (!fit) return [];
  return (fit.reasons || []).filter((r) => r.blocking && r.code !== 'needs_approval' && r.code !== 'structured_needs_split');
}

const Figures = ({ items }) =>
  items.length ? (
    <div className="flex flex-wrap gap-3 my-2">
      {items.map((f, i) => (
        <div key={i} className="max-w-full">
          <DiagramRenderer diagram={f} />
          {f.type === 'image' && f.caption && <p className="text-xs text-gray-500 mt-1">{f.caption}</p>}
          {f.missing && <p className="text-xs text-red-600">This picture couldn't be read. Check the original file.</p>}
        </div>
      ))}
    </div>
  ) : null;

const ImportFromFile = ({ assessmentMode, subject, examBoard, onImport, onCancel }) => {
  const [file, setFile] = useState(null);
  const [markScheme, setMarkScheme] = useState(null);
  const [splitParts, setSplitParts] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [approved, setApproved] = useState({});

  const isPdf = file && /\.pdf$/i.test(file.name);
  const modeName = MODE_NAMES[assessmentMode] || 'this assessment';

  const read = async (split = splitParts) => {
    if (!file) {
      setError('Choose a Word or PDF file first.');
      return;
    }
    setLoading(true);
    setError('');
    setApproved({});
    const form = new FormData();
    form.append('file', file);
    if (isPdf && markScheme) form.append('mark_scheme', markScheme);
    form.append('subject', subject || 'Physics');
    form.append('exam_board', examBoard || 'AQA');
    if (assessmentMode) form.append('assessment_mode', assessmentMode);
    if (split) form.append('split_parts', 'true');
    try {
      const res = await teacherApi.importExtract(form);
      setResult(res.data);
      setSplitParts(split);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(typeof detail === 'object' && detail?.message ? detail.message : getApiErrorMessage(err, "BlueAI couldn't read that file."));
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const questions = result?.questions || [];
  const fit = result?.fit?.[assessmentMode];
  const offer = fit?.offers?.find((o) => o.code === 'split_parts');
  const fitProblems = remainingFitProblems(fit);
  const hasBlockingFlag = (q) => (q.extractionFlags || []).some((f) => /no mark total|no parts found/i.test(f));
  const approvedCount = questions.filter((_, i) => approved[i]).length;
  const figureCount = useMemo(
    () => questions.reduce((a, q) => a + figuresOf(q).length + (q.parts || []).reduce((b, p) => b + partFiguresOf(p).length, 0), 0),
    [questions]
  );

  const approveAllClean = () => {
    const next = {};
    questions.forEach((q, i) => {
      if (!(q.extractionFlags || []).length) next[i] = true;
      else if (approved[i]) next[i] = true;
    });
    setApproved(next);
  };

  const addApproved = () => {
    const now = new Date().toISOString();
    const picked = questions
      .filter((_, i) => approved[i])
      .map((q) => ({ ...q, review: { ...(q.review || {}), status: 'approved', approvedAt: now } }));
    onImport(picked);
  };

  // ---------------------------------------------------------------- upload
  if (!result) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-gray-600">
          Upload a <b>Word file</b> with questions numbered 01, 01.1 … and the mark scheme after them, or a <b>PDF</b>.
          You'll check every question before it's added.
        </p>
        <label className="block">
          <span className="text-sm font-medium text-gray-800">Questions file</span>
          <input
            type="file"
            accept=".docx,.pdf"
            onChange={(e) => { setFile(e.target.files?.[0] || null); setMarkScheme(null); setError(''); }}
            className="mt-1 block w-full text-sm"
          />
        </label>
        {isPdf && (
          <label className="block">
            <span className="text-sm font-medium text-gray-800">Mark scheme PDF (optional)</span>
            <input type="file" accept=".pdf" onChange={(e) => setMarkScheme(e.target.files?.[0] || null)} className="mt-1 block w-full text-sm" />
            <span className="text-xs text-gray-500">BlueAI checks it's the same paper before matching.</span>
          </label>
        )}
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onCancel} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
          <button type="button" onClick={() => read(false)} disabled={loading}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
            {loading ? 'Reading…' : 'Read file'}
          </button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- review
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 text-sm">
        <span className="px-3 py-1 rounded-full bg-gray-100">{questions.length} questions</span>
        <span className="px-3 py-1 rounded-full bg-gray-100">{result.total_marks ?? questions.reduce((a, q) => a + marksOf(q), 0)} marks</span>
        <span className="px-3 py-1 rounded-full bg-gray-100">{figureCount} figures</span>
        {result.pairing?.status === 'same_paper' && <span className="px-3 py-1 rounded-full bg-green-100 text-green-800">Mark scheme matches the paper</span>}
      </div>

      {(result.flags || []).length > 0 && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
          {result.flags.map((f, i) => <p key={i}>{f}</p>)}
        </div>
      )}

      {offer && !splitParts && (
        <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-sm text-blue-900 flex flex-wrap items-center gap-3">
          <span className="flex-1">{offer.message}</span>
          <button type="button" onClick={() => read(true)} disabled={loading}
            className="px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
            {loading ? 'Splitting…' : 'Split into single questions'}
          </button>
        </div>
      )}

      {fitProblems.length > 0 && !offer && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-900" role="alert">
          <p className="font-medium">These questions don't fit {modeName} yet:</p>
          <ul className="list-disc pl-5">{fitProblems.map((r, i) => <li key={i}>{r.message}</li>)}</ul>
          <p className="mt-1">Go back and choose another type, or add them and edit them to fit.</p>
        </div>
      )}

      {questions.map((q, i) => (
        <article key={i} className={`rounded-lg border-2 ${approved[i] ? 'border-green-400' : 'border-gray-200'} bg-white`}>
          <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b">
            <h4 className="font-semibold">Question {label(q, i)}{q.topic ? ` · ${q.topic}` : ''}</h4>
            <span className="text-sm text-gray-600">{marksOf(q)} marks{q.parts?.length ? ` · ${q.parts.length} parts` : ''}</span>
          </header>
          <div className="p-4 space-y-2 text-sm">
            {q.questionBody && <p className="whitespace-pre-line">{q.questionBody}</p>}
            <Figures items={figuresOf(q)} />
            {(q.parts || []).map((p, k) => (
              <div key={k} className="border-t border-dashed pt-2">
                <Figures items={partFiguresOf(p)} />
                <p className="whitespace-pre-line"><b>{p.partLabel}</b> {p.partPrompt} <span className="text-blue-700 font-medium">[{p.maxMarks}]</span></p>
                {p.markScheme ? (
                  <details className="text-gray-700"><summary className="cursor-pointer text-gray-500">Mark scheme</summary>
                    <p className="whitespace-pre-line">{p.markScheme}</p>
                    {p.examinerNotes && <p className="whitespace-pre-line text-gray-500">{p.examinerNotes}</p>}
                  </details>
                ) : <p className="text-red-600">No mark scheme</p>}
              </div>
            ))}
            {!(q.parts || []).length && q.markScheme && (
              <details><summary className="cursor-pointer text-gray-500">Mark scheme</summary><p className="whitespace-pre-line">{q.markScheme}</p></details>
            )}
            {(q.extractionFlags || []).map((f, k) => (
              <p key={k} className="rounded bg-amber-50 text-amber-900 px-2 py-1">{f}</p>
            ))}
          </div>
          <footer className="px-4 py-3 border-t">
            <label className="inline-flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={!!approved[i]} disabled={hasBlockingFlag(q)}
                onChange={(e) => setApproved((a) => ({ ...a, [i]: e.target.checked }))} />
              {hasBlockingFlag(q) ? 'Fix this in the file and upload again' : "I've checked this question"}
            </label>
          </footer>
        </article>
      ))}

      <div className="sticky bottom-0 bg-white border-t pt-3 flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-gray-700">{approvedCount} of {questions.length} approved</span>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => { setResult(null); setApproved({}); setSplitParts(false); }} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Choose another file</button>
          <button type="button" onClick={approveAllClean} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Approve all without warnings</button>
          <button type="button" onClick={addApproved} disabled={approvedCount === 0}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
            Add {approvedCount} question{approvedCount === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ImportFromFile;
