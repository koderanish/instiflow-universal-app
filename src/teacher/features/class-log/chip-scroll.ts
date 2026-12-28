export interface ChipLayout {
  x: number;
  width: number;
}

/**
 * Horizontal scroll offset that centres a selected chip in its row.
 * Returns null until both the chip and the row have been measured.
 */
export function chipScrollOffset(
  layout: ChipLayout | undefined,
  viewportWidth: number,
): number | null {
  if (!layout || viewportWidth <= 0) return null;
  const centred = layout.x + layout.width / 2 - viewportWidth / 2;
  return Math.max(0, centred);
}
