import { ApiError } from '../client';
import { withNotFoundFallback } from '../fallback';

describe('withNotFoundFallback', () => {
  it('returns the primary result without calling the fallback', async () => {
    const fallback = jest.fn(async () => 'old');
    await expect(withNotFoundFallback(async () => 'new', fallback)).resolves.toBe('new');
    expect(fallback).not.toHaveBeenCalled();
  });

  it('uses the fallback on 404', async () => {
    const primary = async (): Promise<string> => {
      throw new ApiError(404, 'Not found');
    };
    await expect(withNotFoundFallback(primary, async () => 'old')).resolves.toBe('old');
  });

  it.each([401, 403, 500])('rethrows %s', async (status) => {
    const fallback = jest.fn(async () => 'old');
    const primary = async (): Promise<string> => {
      throw new ApiError(status, 'nope');
    };
    await expect(withNotFoundFallback(primary, fallback)).rejects.toMatchObject({ status });
    expect(fallback).not.toHaveBeenCalled();
  });

  it('rethrows non-API errors', async () => {
    const primary = async (): Promise<string> => {
      throw new TypeError('boom');
    };
    await expect(withNotFoundFallback(primary, async () => 'old')).rejects.toThrow('boom');
  });
});
