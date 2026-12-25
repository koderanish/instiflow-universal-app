import { act, renderHook } from '@testing-library/react-native';

import { useSubmitLock } from '../hooks/use-submit-lock';
import { encodeSegment } from '../utils/api-path';

describe('encodeSegment', () => {
  it('preserves simple numeric and string IDs', () => {
    expect(encodeSegment(42)).toBe('42');
    expect(encodeSegment('topic-99')).toBe('topic-99');
  });

  it('escapes path traversal, query, and fragment characters', () => {
    expect(encodeSegment('../admin/all')).toBe('..%2Fadmin%2Fall');
    expect(encodeSegment('12?role=admin#top')).toBe('12%3Frole%3Dadmin%23top');
    expect(encodeSegment('a/b c')).toBe('a%2Fb%20c');
  });
});

describe('useSubmitLock', () => {
  it('blocks synchronous double-acquire until released', async () => {
    const { result } = await renderHook(() => useSubmitLock());

    expect(result.current.isLocked()).toBe(false);
    expect(result.current.acquire()).toBe(true);
    expect(result.current.isLocked()).toBe(true);
    expect(result.current.acquire()).toBe(false);

    result.current.release();
    expect(result.current.isLocked()).toBe(false);
    expect(result.current.acquire()).toBe(true);
  });

  it('prevents concurrent async executions and always releases on resolve or reject', async () => {
    const { result } = await renderHook(() => useSubmitLock());

    let resolveFirst!: (value: string) => void;
    const firstFn = jest.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveFirst = resolve;
        }),
    );
    const secondFn = jest.fn(() => 'should-not-run');

    let firstPromise!: Promise<string | undefined>;
    let secondPromise!: Promise<string | undefined>;

    await act(async () => {
      firstPromise = result.current.run(firstFn);
      secondPromise = result.current.run(secondFn);
    });

    expect(firstFn).toHaveBeenCalledTimes(1);
    expect(secondFn).not.toHaveBeenCalled();
    expect(await secondPromise).toBeUndefined();
    expect(result.current.isLocked()).toBe(true);

    await act(async () => {
      resolveFirst('done');
    });
    expect(await firstPromise).toBe('done');
    expect(result.current.isLocked()).toBe(false);

    // Rejecting must also release the lock.
    await expect(
      result.current.run(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(result.current.isLocked()).toBe(false);
  });
});
