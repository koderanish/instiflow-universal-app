import { z } from 'zod';

export type RemarkKind = 'positive' | 'concern' | 'note';

export const REMARK_KINDS: readonly RemarkKind[] = ['positive', 'concern', 'note'];
export const REMARK_MAX_LENGTH = 500;

export interface Remark {
  id: number;
  kind: RemarkKind;
  text: string;
  createdAt: string;
  teacherName: string | null;
  teacherId: number | null;
}

const idLike = z.union([z.number(), z.string()]);

const rawRemarkSchema = z.object({
  id: idLike,
  kind: z.string().nullable().optional(),
  text: z.string().nullable().optional(),
  createdAt: z.string().nullable().optional(),
  created_at: z.string().nullable().optional(),
  teacherName: z.string().nullable().optional(),
  teacherId: idLike.nullable().optional(),
});

export const toRemarkKind = (value: string | null | undefined): RemarkKind => (value === 'positive' || value === 'concern' ? value : 'note');

const toNumber = (value: string | number | null | undefined): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

export const mapRemark = (raw: unknown): Remark | null => {
  const parsed = rawRemarkSchema.safeParse(raw);
  if (!parsed.success) return null;
  const r = parsed.data;
  const id = toNumber(r.id);
  const text = r.text?.trim() ?? '';
  if (id === null || text === '') return null;
  return {
    id,
    kind: toRemarkKind(r.kind),
    text,
    createdAt: r.createdAt ?? r.created_at ?? '',
    teacherName: r.teacherName?.trim() || null,
    teacherId: toNumber(r.teacherId),
  };
};

export const mapRemarkList = (raw: unknown): Remark[] => (Array.isArray(raw) ? raw.map(mapRemark).filter((x): x is Remark => x !== null) : []);

export const kindTone = (kind: RemarkKind): 'success' | 'warning' | 'neutral' => (kind === 'positive' ? 'success' : kind === 'concern' ? 'warning' : 'neutral');

/** The server only lets the author delete; the app mirrors that by id when sent, otherwise by name. */
export const canDeleteRemark = (remark: Remark, user: { id: number; full_name: string } | null): boolean => {
  if (!user) return false;
  if (remark.teacherId !== null) return remark.teacherId === user.id;
  return remark.teacherName !== null && remark.teacherName.toLowerCase() === user.full_name.trim().toLowerCase();
};

export const remainingChars = (text: string): number => REMARK_MAX_LENGTH - text.length;

export const canSubmitRemark = (text: string): boolean => {
  const length = text.trim().length;
  return length > 0 && text.length <= REMARK_MAX_LENGTH;
};

/** "3 Oct" from an ISO timestamp or YYYY-MM-DD; empty when unreadable. */
export const formatRemarkDate = (iso: string, monthLabel: (month1to12: number) => string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? `${Number(match[3])} ${monthLabel(Number(match[2]))}` : '';
};
