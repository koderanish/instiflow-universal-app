/** The exam and class the teacher picked last, kept for this session so the next visit starts there. */
export type MarksChoice = { examId: number | null; classId: number | null };

let last: MarksChoice = { examId: null, classId: null };

export const recallMarksChoice = (): MarksChoice => last;

export const rememberMarksChoice = (patch: Partial<MarksChoice>): void => {
  last = { ...last, ...patch };
};

/** Test helper. */
export const clearMarksChoice = (): void => {
  last = { examId: null, classId: null };
};

/**
 * The chosen id: the preferred one when it is still on offer, the only one when there is exactly one,
 * otherwise null. With several options nothing is picked for the teacher, so a tap can never change another choice.
 */
export const pickChoice = (preferred: number | null, available: readonly number[]): number | null => {
  if (preferred !== null && available.includes(preferred)) return preferred;
  return available.length === 1 ? (available[0] ?? null) : null;
};

/** A route param such as "12" as a positive whole number, or null. */
export const parseIdParam = (value: string | string[] | undefined): number | null => {
  const raw = Array.isArray(value) ? value[0] : value;
  const n = Number(raw);
  return raw !== undefined && Number.isInteger(n) && n > 0 ? n : null;
};
