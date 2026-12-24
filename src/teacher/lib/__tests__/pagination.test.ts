import { getNextOffset, mergePages } from '../pagination';

const row = (id: number) => ({ id });
const rows = (from: number, count: number) => Array.from({ length: count }, (_, i) => row(from + i));
const key = (r: { id: number }) => r.id;

describe('mergePages', () => {
  it('concatenates pages in order', () => {
    expect(mergePages([[row(1), row(2)], [row(3)]], key)).toEqual([row(1), row(2), row(3)]);
  });
  it('drops repeated keys', () => {
    expect(mergePages([[row(1), row(2)], [row(2), row(3)]], key).map(key)).toEqual([1, 2, 3]);
  });
  it('handles no pages', () => {
    expect(mergePages([], key)).toEqual([]);
  });
});

describe('getNextOffset', () => {
  it('asks for the next offset after a full page', () => {
    const first = rows(0, 5);
    expect(getNextOffset(first, [first], key, 5)).toBe(5);
    const second = rows(5, 5);
    expect(getNextOffset(second, [first, second], key, 5)).toBe(10);
  });
  it('stops on a short or empty page', () => {
    const first = rows(0, 5);
    expect(getNextOffset(rows(5, 2), [first, rows(5, 2)], key, 5)).toBeUndefined();
    expect(getNextOffset([], [first, []], key, 5)).toBeUndefined();
  });
  it('treats a backend that ignored limit (returned everything) as the last page', () => {
    const all = rows(0, 12);
    expect(getNextOffset(all, [all], key, 5)).toBeUndefined();
  });
  it('stops when the backend ignores offset and repeats the same full page', () => {
    const first = rows(0, 5);
    expect(getNextOffset(first, [first, first], key, 5)).toBeUndefined();
  });
});
