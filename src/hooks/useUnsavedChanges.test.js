import { renderHook, act } from '@testing-library/react';
import { useUnsavedChanges } from './useUnsavedChanges';

describe('useUnsavedChanges (#182)', () => {
  test('starts clean, becomes dirty on change, clean again after markClean', () => {
    const { result, rerender } = renderHook(({ data }) => useUnsavedChanges(data), {
      initialProps: { data: { title: '', questions: [] } },
    });
    expect(result.current.isDirty).toBe(false);

    rerender({ data: { title: 'Forces test', questions: [] } });
    expect(result.current.isDirty).toBe(true);

    act(() => result.current.markClean());
    rerender({ data: { title: 'Forces test', questions: [] } });
    expect(result.current.isDirty).toBe(false);
  });

  test('data loaded while not ready becomes the starting point', () => {
    const { result, rerender } = renderHook(({ data, ready }) => useUnsavedChanges(data, ready), {
      initialProps: { data: { title: '' }, ready: false },
    });
    rerender({ data: { title: 'Loaded paper' }, ready: false });
    expect(result.current.isDirty).toBe(false);
    rerender({ data: { title: 'Loaded paper' }, ready: true });
    expect(result.current.isDirty).toBe(false);
    rerender({ data: { title: 'Loaded paper (edited)' }, ready: true });
    expect(result.current.isDirty).toBe(true);
  });

  test('warns on refresh or tab close only while dirty', () => {
    const { rerender } = renderHook(({ data }) => useUnsavedChanges(data), {
      initialProps: { data: { questions: [] } },
    });
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);

    rerender({ data: { questions: [{ text: 'Q1' }] } });
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });
});
