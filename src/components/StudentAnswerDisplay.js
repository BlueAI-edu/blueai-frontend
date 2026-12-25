import { BANK_RESPONSE, bankFieldLabel, bankResponseHasAnswer, describeField } from '../lib/bank-response';
import LaTeXRenderer from './LaTeXRenderer';
import GraphPlotInput from './GraphPlotInput';
import DiagramLabelInput from './DiagramLabelInput';

/**
 * StudentAnswerDisplay — renders a saved student answer for teacher review.
 *
 * Plain text/LaTeX/numeric answers are stored as-is and render through
 * LaTeXRenderer as before. Structured answer types (drawing / graph_plot /
 * diagram_labels — see GraphPlotInput.js, DiagramLabelInput.js) are stored as
 * a JSON string; without this dispatcher those show up to the teacher as a
 * raw JSON/base64 text dump instead of the actual sketch/graph/diagram,
 * which defeats the point of the manual diagram/graph review gate (see
 * "AI Marking Flow" in CLAUDE.md) — the teacher can't review what they can't see.
 *
 * For hybrid answers (graph_plot with text field), both the graph and text
 * explanation are rendered side-by-side so teachers have full context.
 *
 * Props:
 *   answer   — the raw answer value from attempt.answers (string or falsy)
 *   stimulus — the question/part's stimulusBlock (needed to render
 *              diagram_labels answers, which don't embed the image)
 */
/**
 * QB-05: a question-bank part's answer, one line per field in the order the part declares them,
 * with its unit. Fields the part does not declare (or unknown shapes) are still listed, raw.
 */
const BankResponseDisplay = ({ response, part }) => {
  const fields = response.fields || {};
  const declared = (part?.responses || []).filter((r) => r.id in fields);
  const extra = Object.keys(fields).filter((id) => !declared.some((r) => r.id === id));
  const rows = [...declared.map((r) => [r.id, r]), ...extra.map((id) => [id, null])];
  if (!rows.length || !bankResponseHasAnswer(response)) {
    return <p className="text-gray-500 italic text-sm">No answer provided</p>;
  }
  return (
    <dl className="space-y-1 text-sm" data-testid="bank-response-display">
      {rows.map(([id, r]) => {
        const { text, known } = describeField(fields[id]);
        const unit = r?.type === 'number' && r.unit && text ? ` ${r.unit}` : '';
        return (
          <div key={id} className="flex flex-wrap gap-2">
            <dt className="font-medium text-gray-600">{r ? bankFieldLabel(r, part.responses.indexOf(r), part.responses, { forTeacher: true }) : id}:</dt>
            <dd className="whitespace-pre-wrap text-gray-900">
              {text ? `${text}${unit}` : <span className="italic text-gray-500">(blank)</span>}
              {!known && <span className="ml-2 text-xs text-amber-700">(unrecognised answer format, shown as stored)</span>}
            </dd>
          </div>
        );
      })}
    </dl>
  );
};

const StudentAnswerDisplay = ({ answer, stimulus, part }) => {
  if (!answer) {
    return <p className="text-gray-500 italic text-sm">No answer provided</p>;
  }

  let parsed = null;
  if (typeof answer === 'string') {
    try {
      parsed = JSON.parse(answer);
    } catch {
      parsed = null;
    }
  } else if (typeof answer === 'object') {
    parsed = answer;
  }

  if (parsed?._type === BANK_RESPONSE) {
    return <BankResponseDisplay response={parsed} part={part} />;
  }

  if (parsed?._type === 'drawing' && parsed.imageData) {
    return (
      <img
        src={parsed.imageData}
        alt="Student's sketch"
        className="max-w-full max-h-96 rounded border border-gray-300 bg-white"
      />
    );
  }

  // FIX: Handle hybrid graph_plot answers with text explanation
  if (parsed?._type === 'graph_plot' && parsed.axes) {
    const hasText = parsed.text && parsed.text.trim();
    
    if (hasText) {
      // Render graph and text side-by-side for hybrid answers
      return (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start">
          <div>
            <p className="text-sm font-medium text-gray-600 mb-2">Plotted Graph:</p>
            <GraphPlotInput
              spec={{ axes: parsed.axes }}
              value={parsed}
              onChange={() => {}}
              readOnly
            />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-600 mb-2">Explanation:</p>
            <div className="p-3 bg-gray-50 rounded border border-gray-200 max-h-96 overflow-y-auto">
              <p className="text-sm text-gray-700 whitespace-pre-wrap">{parsed.text}</p>
            </div>
          </div>
        </div>
      );
    } else {
      // Graph-only answer (no explanation)
      return (
        <GraphPlotInput
          spec={{ axes: parsed.axes }}
          value={parsed}
          onChange={() => {}}
          readOnly
        />
      );
    }
  }

  if (parsed?._type === 'diagram_labels' && stimulus?.type === 'image') {
    return (
      <DiagramLabelInput
        image={stimulus.content}
        value={parsed}
        onChange={() => {}}
        readOnly
      />
    );
  }

  if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
    // Multi-select answer: the options the student ticked
    return (
      <ul className="flex flex-wrap gap-2" aria-label="Selected options">
        {parsed.map((option) => (
          <li key={option} className="px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-sm text-blue-900">
            <LaTeXRenderer text={option} inline />
          </li>
        ))}
      </ul>
    );
  }

  return <LaTeXRenderer text={String(answer)} />;
};

export default StudentAnswerDisplay;