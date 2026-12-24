import { canDeleteRemark, canSubmitRemark, formatRemarkDate, kindTone, mapRemark, mapRemarkList, remainingChars, REMARK_MAX_LENGTH } from '../model';

describe('mapRemark', () => {
  it('maps a full row', () => {
    expect(mapRemark({ id: 3, kind: 'positive', text: ' Great ', createdAt: '2026-10-03T05:00:00Z', teacherName: 'Mrs Rao' })).toEqual({
      id: 3,
      kind: 'positive',
      text: 'Great',
      createdAt: '2026-10-03T05:00:00Z',
      teacherName: 'Mrs Rao',
      teacherId: null,
    });
  });
  it('falls back to note for unknown kinds and drops empty or id-less rows', () => {
    expect(mapRemark({ id: 1, kind: 'weird', text: 'x', teacherName: null })?.kind).toBe('note');
    expect(mapRemark({ id: 1, text: '  ' })).toBeNull();
    expect(mapRemark({ text: 'x' })).toBeNull();
    expect(mapRemarkList('nope')).toEqual([]);
  });
});

describe('kind tone and permissions', () => {
  it('maps tones', () => {
    expect(kindTone('positive')).toBe('success');
    expect(kindTone('concern')).toBe('warning');
    expect(kindTone('note')).toBe('neutral');
  });
  it('allows delete for the author only', () => {
    const user = { id: 5, full_name: 'Mrs Rao' };
    const base = { id: 1, kind: 'note' as const, text: 't', createdAt: '' };
    expect(canDeleteRemark({ ...base, teacherName: 'mrs rao', teacherId: null }, user)).toBe(true);
    expect(canDeleteRemark({ ...base, teacherName: 'Other', teacherId: null }, user)).toBe(false);
    expect(canDeleteRemark({ ...base, teacherName: 'Other', teacherId: 5 }, user)).toBe(true);
    expect(canDeleteRemark({ ...base, teacherName: null, teacherId: null }, user)).toBe(false);
    expect(canDeleteRemark({ ...base, teacherName: 'Mrs Rao', teacherId: null }, null)).toBe(false);
  });
});

describe('text rules', () => {
  it('counts and validates', () => {
    expect(remainingChars('abc')).toBe(REMARK_MAX_LENGTH - 3);
    expect(canSubmitRemark('   ')).toBe(false);
    expect(canSubmitRemark('ok')).toBe(true);
    expect(canSubmitRemark('x'.repeat(REMARK_MAX_LENGTH + 1))).toBe(false);
  });
  it('formats the date', () => {
    expect(formatRemarkDate('2026-10-03T05:00:00Z', (m) => `M${m}`)).toBe('3 M10');
    expect(formatRemarkDate('', (m) => `M${m}`)).toBe('');
  });
});
