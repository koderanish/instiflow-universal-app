import { clearMarksChoice, parseIdParam, pickChoice, recallMarksChoice, rememberMarksChoice } from '../choice';

describe('marks choice', () => {
  afterEach(clearMarksChoice);

  it('remembers exam and class independently', () => {
    expect(recallMarksChoice()).toEqual({ examId: null, classId: null });
    rememberMarksChoice({ examId: 3 });
    rememberMarksChoice({ classId: 8 });
    expect(recallMarksChoice()).toEqual({ examId: 3, classId: 8 });
  });

  it('keeps a remembered id only while it is still on offer', () => {
    expect(pickChoice(2, [1, 2, 3])).toBe(2);
    expect(pickChoice(9, [1, 2, 3])).toBeNull();
    expect(pickChoice(1, [])).toBeNull();
  });

  it('never picks for the teacher when there is more than one choice', () => {
    expect(pickChoice(null, [4, 5])).toBeNull();
    expect(pickChoice(null, [1, 2, 3])).toBeNull();
  });

  it('preselects when there is exactly one choice', () => {
    expect(pickChoice(null, [4])).toBe(4);
    expect(pickChoice(9, [4])).toBe(4);
  });

  it('parses route params', () => {
    expect(parseIdParam('12')).toBe(12);
    expect(parseIdParam(['7', '8'])).toBe(7);
    expect(parseIdParam(undefined)).toBeNull();
    expect(parseIdParam('abc')).toBeNull();
    expect(parseIdParam('0')).toBeNull();
    expect(parseIdParam('1.5')).toBeNull();
  });
});
