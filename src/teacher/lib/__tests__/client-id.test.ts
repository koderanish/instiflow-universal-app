import { makeClientId } from '../client-id';

describe('makeClientId', () => {
  it('is 28 characters of lowercase letters and digits (the server wants 8 to 64)', () => {
    const id = makeClientId(1_760_000_000_000);
    expect(id).toHaveLength(28);
    expect(id).toMatch(/^[a-z0-9]+$/);
  });

  it('starts with the base-36 timestamp and uses the injected random', () => {
    expect(makeClientId(36, () => 0)).toBe(`10${'a'.repeat(20)}`);
  });

  it('differs between calls', () => {
    expect(makeClientId()).not.toBe(makeClientId());
  });
});
