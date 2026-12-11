import { useCallback, useRef } from 'react';
import { setActiveInput, spliceAtSelection } from '@/lib/active-input';

/**
 * TextAnswerInput
 * Plain textarea for free-text answers (no math rendering).
 * Used for TEXT, SHORT_ANSWER, LONG_ANSWER, SHORT_RESPONSE, LONG_RESPONSE question types.
 *
 * Props:
 *   value        : string
 *   onChange     : (text: string) => void
 *   placeholder  : string
 *   className    : string
 *   inputRef     : ref (optional, for parent control)
 *   rows         : number (default: 6)
 *   ariaLabel    : accessible name (e.g. "Part (b) answer")
 *   id           : element id, for an external <label htmlFor>
 *
 * On focus it becomes the maths & science keyboard's target (plain characters such as Ω).
 */
const TextAnswerInput = ({
  value = '',
  onChange,
  placeholder = 'Type your answer here…',
  className = '',
  inputRef,
  rows = 6,
  ariaLabel,
  id,
}) => {
  const ownRef = useRef(null);
  const ref = inputRef ?? ownRef;
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const register = useCallback(() => {
    setActiveInput({
      insertText: (text) => {
        const el = ref.current;
        const { value: next, caret } = spliceAtSelection(el, valueRef.current || '', text);
        onChangeRef.current?.(next);
        setTimeout(() => {
          el?.focus();
          el?.setSelectionRange(caret, caret);
        }, 0);
      },
    });
  }, [ref]);

  const handleChange = useCallback(
    (e) => {
      onChange?.(e.target.value);
    },
    [onChange]
  );

  return (
    <textarea
      ref={ref}
      id={id}
      value={value}
      onChange={handleChange}
      onFocus={register}
      aria-label={ariaLabel}
      placeholder={placeholder}
      rows={rows}
      className={`w-full px-4 py-3 border-2 border-gray-300 rounded-lg resize-none focus:outline-none focus:border-blue-500 font-sans ${className}`}
      style={{
        fontSize: '1rem',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
      data-testid="text-answer-input"
    />
  );
};

export default TextAnswerInput;