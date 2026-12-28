import { chipScrollOffset } from '../chip-scroll';

describe('chipScrollOffset', () => {
  it('centres a later selected chip, such as Class 1 B English', () => {
    expect(chipScrollOffset({ x: 640, width: 180 }, 360)).toBe(550);
  });

  it('never scrolls before the first chip', () => {
    expect(chipScrollOffset({ x: 0, width: 180 }, 360)).toBe(0);
  });

  it('waits until chip and row are measured', () => {
    expect(chipScrollOffset(undefined, 360)).toBeNull();
    expect(chipScrollOffset({ x: 640, width: 180 }, 0)).toBeNull();
  });
});
