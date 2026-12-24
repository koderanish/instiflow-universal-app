import { buildMailto, buildTel, resolveSupportContact } from '../contact';

const school = { name: 'Green Valley School', email: 'office@gvs.edu', phone: '+91 98765 43210' };

describe('resolveSupportContact', () => {
  it('prefers the configured support mailbox and skips the school phone', () => {
    expect(resolveSupportContact('help@instiflow.com', school)).toEqual({ email: 'help@instiflow.com', phone: null, schoolName: null });
  });

  it('falls back to the school contact', () => {
    expect(resolveSupportContact(undefined, school)).toEqual({ email: 'office@gvs.edu', phone: '+91 98765 43210', schoolName: 'Green Valley School' });
    expect(resolveSupportContact('   ', school).email).toBe('office@gvs.edu');
  });

  it('ignores values that are not an email or a phone number', () => {
    expect(resolveSupportContact('not-an-email', { name: 'S', email: 'nope', phone: '12' })).toEqual({ email: null, phone: null, schoolName: null });
  });

  it('works with phone only and with no school at all', () => {
    expect(resolveSupportContact(null, { name: 'S', email: null, phone: '0120 4567890' })).toEqual({ email: null, phone: '0120 4567890', schoolName: 'S' });
    expect(resolveSupportContact(null, null)).toEqual({ email: null, phone: null, schoolName: null });
  });
});

describe('links', () => {
  it('encodes the subject and body', () => {
    expect(buildMailto('a@b.co', 'Feedback & ideas', 'Hi there\n')).toBe('mailto:a@b.co?subject=Feedback%20%26%20ideas&body=Hi%20there%0A');
    expect(buildMailto('a@b.co', 'Hello')).toBe('mailto:a@b.co?subject=Hello');
  });

  it('keeps digits and a leading plus in tel links', () => {
    expect(buildTel('+91 98765-43210')).toBe('tel:+919876543210');
    expect(buildTel('(0120) 456 7890')).toBe('tel:01204567890');
  });
});
