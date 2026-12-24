import * as SecureStore from 'expo-secure-store';

import { usePrefsStore } from '../prefs-store';

const reset = () => usePrefsStore.setState({ hydrated: false, themeMode: 'system', language: null });

describe('prefs store', () => {
  beforeEach(reset);

  it('restores saved appearance and language', async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce('{"themeMode":"dark","language":"hi"}');
    await usePrefsStore.getState().restore();
    expect(usePrefsStore.getState()).toMatchObject({ hydrated: true, themeMode: 'dark', language: 'hi' });
  });

  it('starts from defaults when nothing was saved', async () => {
    await usePrefsStore.getState().restore();
    expect(usePrefsStore.getState()).toMatchObject({ hydrated: true, themeMode: 'system', language: null });
  });

  it('applies and saves a new choice', () => {
    usePrefsStore.getState().setThemeMode('light');
    usePrefsStore.getState().setLanguage('hi');
    expect(usePrefsStore.getState()).toMatchObject({ themeMode: 'light', language: 'hi' });
    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith('ift.prefs', '{"themeMode":"light","language":"hi"}');
  });
});
