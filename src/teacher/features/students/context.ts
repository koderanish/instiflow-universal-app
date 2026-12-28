import type { AssignedTarget } from '@teacher/features/classes/roles';

/**
 * "Class 1 A" context label for the Students screen, from the canonical
 * assigned targets. Fail closed: an unassigned class, or a section she is
 * not assigned to, gives null so no label (and no roster) is shown for it.
 * A class-wide target (section null) labels the class without a section.
 */
export function studentsContextLabel(
  targets: readonly AssignedTarget[],
  classId: number | null,
  sectionId: number | null,
): string | null {
  if (classId === null || !Number.isInteger(classId)) return null;
  const mine = targets.filter((target) => target.classId === classId);
  if (mine.length === 0) return null;
  if (sectionId !== null) {
    const exact = mine.find((target) => target.sectionId === sectionId);
    if (exact) return `${exact.className} ${exact.sectionName ?? ''}`.trim();
    const classWide = mine.find((target) => target.sectionId === null);
    return classWide ? classWide.className : null;
  }
  const sections = [...new Set(mine.map((target) => target.sectionName).filter(Boolean))];
  const className = mine[0]?.className ?? '';
  return sections.length === 1 ? `${className} ${sections[0]}` : className;
}
