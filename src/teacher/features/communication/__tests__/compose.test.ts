import { canSend, toNoticeBody, validateDraft } from '../compose';

const ok = { title: 'Sports day', content: 'Wear the house colours.', targetType: 'classes' as const, targetIds: [1, 2] };

describe('compose notice', () => {
  it('accepts a complete draft', () => {
    expect(validateDraft(ok)).toEqual({});
    expect(canSend(ok)).toBe(true);
  });

  it('asks for a title and a message', () => {
    expect(validateDraft({ ...ok, title: '  ', content: '' })).toEqual({ title: 'Add a title', content: 'Write the message' });
    expect(canSend({ ...ok, title: '' })).toBe(false);
  });

  it('needs at least one recipient', () => {
    expect(validateDraft({ ...ok, targetIds: [] })).toEqual({ target: 'Select at least one recipient' });
    expect(canSend({ ...ok, targetIds: [] })).toBe(false);
  });

  it('limits length', () => {
    expect(validateDraft({ ...ok, title: 'x'.repeat(121) }).title).toContain('120');
    expect(validateDraft({ ...ok, content: 'x'.repeat(2001) }).content).toContain('2000');
  });

  it('builds the request body', () => {
    const now = new Date('2026-10-02T04:00:00.000Z');
    expect(toNoticeBody({ ...ok, title: ' Sports day ' }, now)).toEqual({
      title: 'Sports day',
      content: 'Wear the house colours.',
      target_type: 'classes',
      target_ids: [1, 2],
      audience_type: 'parents',
      status: 'published',
      send_app_notification: true,
      published_at: '2026-10-02T04:00:00.000Z',
    });
  });
});
