/**
 * Small in-memory memory for the attendance screen: the last class picked and whether the tip was
 * seen. What was saved for a class and day comes from the server (`useAttendanceDay`), not from here.
 */
let lastClassId: number | null = null;
let lastSectionId: number | null = null;
let legendSeen = false;

export const rememberClass = (classId: number, sectionId: number | null = null): void => {
  lastClassId = classId;
  lastSectionId = sectionId;
};

export const recallClass = (): number | null => lastClassId;

export const recallSection = (): number | null => lastSectionId;

/** The one-line tip is shown until the teacher has used it or closed it. */
export const hasSeenLegend = (): boolean => legendSeen;

export const markLegendSeen = (): void => {
  legendSeen = true;
};

/** Forget everything, on sign-out and in tests. */
export const clearSavedAttendance = (): void => {
  lastClassId = null;
  lastSectionId = null;
  legendSeen = false;
};
