import { assignedTargets, type AssignedTarget } from '@teacher/features/classes/roles';
import type { SchoolClass } from '@teacher/types/models';

/** A marks card that is actually displayed: one assigned subject with an exam schedule and students. */
export interface CoveredMarksTarget {
  classId: number;
  sectionId: number | null;
  subjectId: number;
  subjectName?: string | null;
}

/** A class/section whose sheet could not be read, so "no exam" cannot be claimed for it. */
export interface UnresolvedMarksCombo {
  classId: number;
  sectionId: number | null;
}

export type MarksTab = 'pending' | 'submitted' | 'all';

/** Normalized subject name key ("Maths"/"Math" -> "mathematics") for duplicate-row tolerant matching. */
export const subjectNameKey = (value: string | null | undefined): string =>
  String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/^maths$/, 'mathematics')
    .replace(/^math$/, 'mathematics');

/**
 * Coverage for the no-exam derivation, from the cards the teacher can
 * actually see — never from raw sheet subjects. A subject scheduled for the
 * class but producing no card in her section (no students allocated there,
 * not hers to grade, duplicate subject row) must surface as a visible
 * no-exam card instead of silently vanishing from Marks.
 */
export function coveredFromCards(
  cards: readonly { classId: number; sectionId: number | null; subjectId: number; subject?: string | null }[],
): CoveredMarksTarget[] {
  return cards.map((card) => ({
    classId: card.classId,
    sectionId: card.sectionId,
    subjectId: card.subjectId,
    subjectName: card.subject ?? null,
  }));
}

const sectionMatches = (cardSectionId: number | null, targetSectionId: number | null): boolean =>
  cardSectionId === null || targetSectionId === null || cardSectionId === targetSectionId;

/**
 * Assigned targets with no displayed marks card, e.g. Class 9 B Social
 * Science when the school has not created an exam for it, or when the exam
 * exists but her section has no students in the sheet yet. Derived from the
 * canonical assigned targets minus the displayed cards, so a target is
 * never silently missing from Marks.
 *
 * Subject matching is by id OR by normalized name, so a duplicate subject
 * row (same name, different id) still counts as covered, while a target
 * whose subject id is unknown (name only) is covered only by a card for
 * that same subject name — never by any other subject in the section.
 * A class-teacher-only section (no subject grant in the payload) still
 * appears once, labelled by class/section, unless a card already exists
 * for that section. An unresolved (errored) sheet suppresses the claim
 * for its class/section instead of guessing.
 */
export function noExamTargets(
  classes: readonly SchoolClass[],
  covered: readonly CoveredMarksTarget[],
  unresolved: readonly UnresolvedMarksCombo[] = [],
): AssignedTarget[] {
  const isCovered = (target: AssignedTarget): boolean =>
    covered.some((card) => {
      if (card.classId !== target.classId || !sectionMatches(card.sectionId, target.sectionId)) return false;
      if (target.subjectId !== null && card.subjectId === target.subjectId) return true;
      const targetName = subjectNameKey(target.subjectName);
      if (targetName !== '') return subjectNameKey(card.subjectName) === targetName;
      // Class-teacher-only target with no subject named: any displayed card
      // for her section means Marks already has something for her there.
      return !target.teaches;
    });
  const isUnresolved = (target: AssignedTarget): boolean =>
    unresolved.some(
      (combo) => combo.classId === target.classId && sectionMatches(combo.sectionId, target.sectionId),
    );
  return assignedTargets(classes)
    .filter((target) => target.teaches || target.isClassTeacher)
    .filter((target) => !isCovered(target) && !isUnresolved(target));
}

/**
 * No-exam cards show in Pending (where the teacher looks for missing work)
 * and All, never Submitted. They are not actionable, so they count only
 * toward All, not the Pending count.
 */
export const noExamVisibleInTab = (tab: MarksTab): boolean => tab !== 'submitted';
