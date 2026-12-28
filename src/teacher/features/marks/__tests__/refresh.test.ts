import { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '@teacher/constants/query-keys';

/**
 * Regression: saving marks invalidated sheet(exam, class) = section 0 only,
 * so the section sheet and its Marks cards stayed stale on immediate reopen.
 * The invalidation key must be a prefix of every section/cards key.
 */
describe('marks refresh keys', () => {
  it('forExamClass prefixes section sheets and cards, nothing else', () => {
    const prefix = queryKeys.marks.forExamClass(3, 7);
    const isPrefix = (key: readonly unknown[]) =>
      prefix.every((part, i) => key[i] === part);
    expect(isPrefix(queryKeys.marks.sheet(3, 7, 5))).toBe(true);
    expect(isPrefix(queryKeys.marks.sheet(3, 7, 0))).toBe(true);
    expect(isPrefix([...queryKeys.marks.sheet(3, 7, 5), 'cards'])).toBe(true);
    expect(isPrefix(queryKeys.marks.sheet(3, 8, 5))).toBe(false);
    expect(isPrefix(queryKeys.marks.sheet(4, 7, 5))).toBe(false);
  });

  it('invalidating forExamClass marks the saved section sheet stale', async () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.marks.sheet(3, 7, 5), { entered: 2 });
    client.setQueryData([...queryKeys.marks.sheet(3, 7, 5), 'cards'], { entered: 2 });
    client.setQueryData(queryKeys.marks.sheet(3, 8, 5), { entered: 9 });

    await client.invalidateQueries({ queryKey: queryKeys.marks.forExamClass(3, 7) });

    expect(client.getQueryState(queryKeys.marks.sheet(3, 7, 5))?.isInvalidated).toBe(true);
    expect(
      client.getQueryState([...queryKeys.marks.sheet(3, 7, 5), 'cards'])?.isInvalidated,
    ).toBe(true);
    expect(client.getQueryState(queryKeys.marks.sheet(3, 8, 5))?.isInvalidated).toBe(false);
  });
});
