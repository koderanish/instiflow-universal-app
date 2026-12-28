import * as SecureStore from 'expo-secure-store';

import { clearAttendanceDraft, loadAttendanceDraft, saveAttendanceDraft } from '../draft';

const meera = { userId: 7, institutionId: 1 };
const ravi = { userId: 8, institutionId: 1 };

describe('attendance offline draft storage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('persists and restores valid student status edits', async () => {
    const store = new Map<string, string>();
    (SecureStore.setItemAsync as jest.Mock).mockImplementation(async (k: string, v: string) => {
      store.set(k, v);
    });
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (k: string) => store.get(k) ?? null);

    await saveAttendanceDraft(meera, 10, 2, '2026-12-25', { 101: 'absent', 102: 'late' });
    const restored = await loadAttendanceDraft(meera, 10, 2, '2026-12-25');
    expect(restored).toEqual({ 101: 'absent', 102: 'late' });
  });

  it('clears the draft when saving an empty edit map or calling clearAttendanceDraft', async () => {
    await saveAttendanceDraft(meera, 10, 2, '2026-12-25', {});
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('instiflow_att_draft_1_7_10_2_2026-12-25');

    await clearAttendanceDraft(meera, 10, null, '2026-12-25');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('instiflow_att_draft_1_7_10_0_2026-12-25');
  });

  it('ignores malformed JSON or invalid status values safely', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce('{not-json');
    expect(await loadAttendanceDraft(meera, 1, 1, '2026-12-25')).toEqual({});

    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({ '5': 'absent', '-1': 'late', '9': 'invalid_status' }),
    );
    expect(await loadAttendanceDraft(meera, 1, 1, '2026-12-25')).toEqual({ 5: 'absent' });
  });

  it('does not restore one teacher’s draft under another login', async () => {
    const store = new Map<string, string>();
    (SecureStore.setItemAsync as jest.Mock).mockImplementation(async (k: string, v: string) => {
      store.set(k, v);
    });
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (k: string) => store.get(k) ?? null);

    await saveAttendanceDraft(meera, 10, 2, '2026-12-25', { 101: 'absent' });
    expect(await loadAttendanceDraft(ravi, 10, 2, '2026-12-25')).toEqual({});
    expect(await loadAttendanceDraft(meera, 10, 2, '2026-12-25')).toEqual({ 101: 'absent' });
  });
});
