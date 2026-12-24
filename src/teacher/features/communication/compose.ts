/** Pure rules for composing a notice from the teacher app (POST /api/notices). */

export type TargetType = 'classes' | 'groups' | 'parents';

export const TARGET_TYPES: { value: TargetType; labelKey: string; icon: string }[] = [
  { value: 'classes', labelKey: 'classes', icon: 'school-outline' },
  { value: 'groups', labelKey: 'groups', icon: 'people-outline' },
  { value: 'parents', labelKey: 'selectParents', icon: 'person-outline' },
];

export interface TargetItem {
  id: number;
  label: string;
  /** Optional detail (e.g. student names for a parent row) */
  detail?: string;
}

export interface NoticeDraft {
  title: string;
  content: string;
  targetType: TargetType;
  /** IDs of selected classes, groups, or parent user_ids */
  targetIds: number[];
}

export const TITLE_MAX = 120;
export const CONTENT_MAX = 2000;

export interface DraftErrors {
  title?: string;
  content?: string;
  target?: string;
}

export const validateDraft = (draft: NoticeDraft): DraftErrors => {
  const errors: DraftErrors = {};
  const title = draft.title.trim();
  const content = draft.content.trim();
  if (title.length === 0) errors.title = 'Add a title';
  else if (title.length > TITLE_MAX) errors.title = `Keep the title under ${TITLE_MAX} characters`;
  if (content.length === 0) errors.content = 'Write the message';
  else if (content.length > CONTENT_MAX) errors.content = `Keep the message under ${CONTENT_MAX} characters`;
  if (draft.targetIds.length === 0) errors.target = 'Select at least one recipient';
  return errors;
};

export const canSend = (draft: NoticeDraft): boolean => Object.keys(validateDraft(draft)).length === 0;

/** Body for POST /api/notices. The notice is published immediately and pushed to the app. */
export const toNoticeBody = (draft: NoticeDraft, now: Date = new Date()) => ({
  title: draft.title.trim(),
  content: draft.content.trim(),
  target_type: draft.targetType,
  target_ids: draft.targetIds,
  audience_type: 'parents', // backward-compat field
  status: 'published',
  send_app_notification: true,
  published_at: now.toISOString(),
});
