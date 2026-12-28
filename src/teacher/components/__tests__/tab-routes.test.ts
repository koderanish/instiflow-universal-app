import { activeTabIndex } from '../tab-routes';

describe('activeTabIndex', () => {
  it('finds the four tabs', () => {
    expect(activeTabIndex('/')).toBe(0);
    expect(activeTabIndex('/index')).toBe(0);
    expect(activeTabIndex('/teacher/(app)/(tabs)')).toBe(0);
    expect(activeTabIndex('/diary')).toBe(1);
    expect(activeTabIndex('/messages')).toBe(2);
    expect(activeTabIndex('/profile')).toBe(3);
  });

  it('keeps the owning tab lit on hidden tab routes', () => {
    expect(activeTabIndex('/schedule')).toBe(0);
    expect(activeTabIndex('/assignments')).toBe(1);
    expect(activeTabIndex('/students')).toBe(0);
    expect(activeTabIndex('/classes/5')).toBe(0);
  });

  it('strips Expo Router groups from real pathnames', () => {
    expect(activeTabIndex('/teacher/(app)/(tabs)/schedule')).toBe(0);
    expect(activeTabIndex('/teacher/(app)/(tabs)/assignments')).toBe(1);
    expect(activeTabIndex('/teacher/(app)/(tabs)/students')).toBe(0);
    expect(activeTabIndex('/teacher/(app)/(tabs)/diary')).toBe(1);
    expect(activeTabIndex('/teacher/(app)/(tabs)/messages')).toBe(2);
    expect(activeTabIndex('/teacher/(app)/(tabs)/profile')).toBe(3);
    expect(activeTabIndex('/teacher/(app)/attendance')).toBe(-1);
  });

  it('returns -1 for anything else', () => {
    expect(activeTabIndex('/attendance')).toBe(-1);
  });
});
