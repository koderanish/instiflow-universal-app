import { teachingTargets, type AssignedTarget } from '@teacher/features/classes/roles';
import type { SchoolClass } from '@teacher/types/models';

/** A marks card that exists: one assigned subject with an exam schedule. */
export interface CoveredMarksTarget {
  classId: number;
  sectionId: number | null;
  subjectId: number;
}

/** A class/section whose sheet could not be read, so "no exam" cannot be claimed for it. */
export interface UnresolvedMarksCombo {
  classId: number;
  sectionId: number | null;
}

export type MarksTab = 'pending' | 'submitted' | 'all';

/**
 * Assigned teaching targets with no exam card, e.g. Class 9 B Social Science
 * when the school has not created an exam for it. Derived from the canonical
 * assigned targets minus the subjects that produced a card, so a target is
 * never silently missing from Marks. A whole-class card (section null)
 * covers every section of that class; an unresolved (errored) sheet
 * suppresses the claim for its class/section instead of guessing.
 */
export function noExamTargets(
  classes: readonly SchoolClass[],
  covered: readonly CoveredMarksTarget[],
  unresolved: readonly UnresolvedMarksCombo[] = [],
): AssignedTarget[] {
  const isCovered = (target: AssignedTarget): boolean =>
    covered.some(
      (card) =>
        card.classId === target.classId &&
        (card.sectionId === null || target.sectionId === null || card.sectionId === target.sectionId) &&
        (target.subjectId === null || card.subjectId === target.subjectId),
    );
  const isUnresolved = (target: AssignedTarget): boolean =>
    unresolved.some(
      (combo) =>
        combo.classId === target.classId &&
        (combo.sectionId === null || target.sectionId === null || combo.sectionId === target.sectionId),
    );
  return teachingTargets(classes).filter((target) => !isCovered(target) && !isUnresolved(target));
}

/**
 * No-exam cards show in Pending (where the teacher looks for missing work)
 * and All, never Submitted. They are not actionable, so they count only
 * toward All, not the Pending count.
 */
export const noExamVisibleInTab = (tab: MarksTab): boolean => tab !== 'submitted';
