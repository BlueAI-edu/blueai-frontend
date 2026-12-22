import {
  LONG_RESPONSE_DEFAULT_MARKS, isLongResponseMarksValid, longResponseMarkOptions,
} from './long-response';

describe('long-response marks', () => {
  test('1 to 15 marks are allowed', () => {
    [1, 2, 4, 6, 15].forEach((m) => expect(isLongResponseMarksValid(m)).toBe(true));
    [0, 16, 2.5].forEach((m) => expect(isLongResponseMarksValid(m)).toBe(false));
  });
  test('the marks list runs 1 to 15 and a new question starts at 6', () => {
    expect(longResponseMarkOptions()).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    expect(LONG_RESPONSE_DEFAULT_MARKS).toBe(6);
  });
});
