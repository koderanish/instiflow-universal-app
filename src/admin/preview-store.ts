import { create } from 'zustand';

import { postRecord } from './api';
import type { PreviewTarget } from './preview';

interface PreviewState {
  preview: PreviewTarget | null;
  /** Account that started the preview; a different sign-in never inherits it. */
  ownerId: string | null;
  /** True when the backend audit endpoint accepted the preview event. */
  auditRecorded: boolean | null;
  startPreview: (target: PreviewTarget, ownerId?: string | number | null) => void;
  exitPreview: () => void;
}

/**
 * Role preview session. Starting a preview best-effort posts an audit event
 * (POST /audit/role-preview); when that endpoint is not live yet the preview
 * still works locally and the banner says so honestly.
 */
export const usePreviewStore = create<PreviewState>((set) => ({
  preview: null,
  ownerId: null,
  auditRecorded: null,

  startPreview: (target, ownerId) => {
    set({
      preview: target,
      ownerId: ownerId == null ? null : String(ownerId),
      auditRecorded: null,
    });
    void postRecord('/audit/role-preview', {
      role: target.roleCode ?? target.kind,
      kind: target.kind,
      label: target.label,
    })
      .then(() => set({ auditRecorded: true }))
      .catch(() => set({ auditRecorded: false }));
  },

  exitPreview: () => set({ preview: null, ownerId: null, auditRecorded: null }),
}));
