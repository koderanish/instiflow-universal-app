import { generalMarksRoute, shouldShowScheduleTimeout, TODAY_SCHEDULE_TIMEOUT_MS } from '../today-actions';

describe('Today quick actions', () => {
  it('opens Marks unfiltered from Today, with no class filter', () => {
    expect(generalMarksRoute()).toBe('/teacher/(app)/marks');
    expect(generalMarksRoute()).not.toContain('classId');
  });

  it('keeps the skeleton only for a short schedule wait', () => {
    expect(shouldShowScheduleTimeout(true, 0)).toBe(false);
    expect(shouldShowScheduleTimeout(true, TODAY_SCHEDULE_TIMEOUT_MS - 1)).toBe(false);
    expect(shouldShowScheduleTimeout(true, TODAY_SCHEDULE_TIMEOUT_MS)).toBe(true);
    expect(shouldShowScheduleTimeout(false, TODAY_SCHEDULE_TIMEOUT_MS + 1)).toBe(false);
  });
});
