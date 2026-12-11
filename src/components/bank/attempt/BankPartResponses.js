import TextAnswerInput from '@/components/TextAnswerInput';
import { bankFieldLabel, parseBankResponse, serialiseBankResponse } from '@/lib/bank-response';
import { BlanksInput, BlockedResponse, ChoiceInput, NumberUnitInput } from './BankInputs';

/**
 * The answer fields of one question-bank part, in the order the bank declares them (QB-05 §8).
 *
 * part.responses[] comes from the server's adapter; each entry carries capability.status from the
 * capabilities registry. A field that is not `supported` renders as a visible BlockedResponse with
 * its reason: it is never hidden, dropped or swapped for another input.
 *
 * value / onChange: the part's stored answer, a bank_response JSON string (lib/bank-response.js).
 */
const fieldLabel = (r, i, all) => bankFieldLabel(r, i, all);

export function BankPartResponses({ part, value, onChange, fieldIdPrefix, readOnly = false }) {
  const responses = part?.responses || [];
  const fields = parseBankResponse(value)?.fields || {};
  const label = part?.partLabel;
  const partial = responses.some((r) => r.capability?.status === 'supported');
  const setField = (r, patch) => {
    onChange?.(serialiseBankResponse({ ...fields, [r.id]: { type: r.type, ...patch } }));
  };

  return (
    <div className="space-y-4" data-testid={`bank-part-responses-${label}`}>
      {responses.map((r, i) => {
        const domId = `${fieldIdPrefix || 'bank'}-${label}-${r.id}`;
        const stored = fields[r.id] || {};
        const name = `Part (${label}) ${fieldLabel(r, i, responses).toLowerCase()}`;
        if (r.capability?.status !== 'supported') {
          return <BlockedResponse key={r.id} partLabel={label} marks={part.maxMarks} reason={r.capability?.reason} partial={partial} />;
        }
        switch (r.type) {
          case 'number':
            return (
              <NumberUnitInput key={r.id} id={domId} label={fieldLabel(r, i, responses)} unit={r.unit}
                               value={stored.value ?? ''} readOnly={readOnly}
                               onChange={(v) => setField(r, { value: v })} />
            );
          case 'choice':
            return (
              <ChoiceInput key={r.id} id={domId} label={fieldLabel(r, i, responses)} options={r.options || []}
                           select={r.select} value={stored.value} readOnly={readOnly}
                           onChange={(v) => setField(r, { value: v })} />
            );
          case 'short_text':
          case 'long_text':
            return (
              <div key={r.id}>
                <label htmlFor={domId} className="mb-1 block text-sm font-medium text-gray-800">{fieldLabel(r, i, responses)}</label>
                <TextAnswerInput id={domId} ariaLabel={name} value={stored.value ?? ''}
                                 rows={r.type === 'short_text' ? 2 : 6}
                                 onChange={(v) => !readOnly && setField(r, { value: v })} />
              </div>
            );
          case 'fill_blanks':
            return (
              <BlanksInput key={r.id} id={domId} prompt={part.partPrompt} blanks={r.blanks}
                           values={stored.values || []} readOnly={readOnly}
                           onChange={(vals) => setField(r, { values: vals })} />
            );
          default:
            // Supported in the registry but no input here: still never silently dropped.
            return <BlockedResponse key={r.id} partLabel={label} marks={part.maxMarks} partial={partial}
                                    reason={`This page can't show a "${r.type}" answer yet.`} />;
        }
      })}
    </div>
  );
}

export default BankPartResponses;
