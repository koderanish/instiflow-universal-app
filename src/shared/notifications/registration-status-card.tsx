import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';

import { getAvailableRoles } from '@shared/auth/roles';
import { useAuthStore } from '@shared/stores/auth-store';

import { useSharedPushStore } from './push-store';
import { registrationStatusLine, type PushRole } from './rules';
import { retryRegistration } from './service';

/**
 * "App connected · Push on/off/unavailable" + short reason + Retry, for
 * every role (Admin/Teacher/Driver/Attendant/Support/Parent). Retry
 * re-runs presence registration first, then the push token attempt.
 * Self-contained colours so it can sit in the inbox and profile screens
 * of every role without theme wiring.
 */
export function RegistrationStatusCard() {
  const dark = useColorScheme() === 'dark';
  const colors = dark
    ? { card: '#201B18', text: '#F5EFE9', muted: '#B8AEA5', border: '#332B26' }
    : { card: '#FFFFFF', text: '#211A15', muted: '#6F665F', border: '#EAE2D9' };
  const user = useAuthStore((state) => state.user);
  const activeRole = useAuthStore((state) => state.activeRole);
  const presenceRegistered = useSharedPushStore((state) => state.presenceRegistered);
  const presenceError = useSharedPushStore((state) => state.presenceError);
  const inboxError = useSharedPushStore((state) => state.inboxError);
  const registered = useSharedPushStore((state) => state.registered);
  const pushStatus = useSharedPushStore((state) => state.pushStatus);
  const pushError = useSharedPushStore((state) => state.pushError);
  const busy = useSharedPushStore((state) => state.busy);

  const line = registrationStatusLine({
    presenceRegistered,
    registered,
    pushStatus,
    pushError,
    presenceError,
    inboxError,
  });

  const onRetry = () => {
    if (!user) return;
    const role = (activeRole ?? getAvailableRoles(user)[0] ?? null) as PushRole | null;
    if (!role) return;
    void retryRegistration({
      userId: String(user.id),
      schoolId:
        user.institution_id !== null && user.institution_id !== undefined
          ? String(user.institution_id)
          : user.institution
            ? String(user.institution.id)
            : null,
      role,
    });
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Ionicons
        name={registered ? 'notifications' : 'notifications-off-outline'}
        size={20}
        color={colors.muted}
      />
      <View style={styles.texts}>
        <Text style={[styles.title, { color: colors.text }]}>{line.title}</Text>
        <Text style={[styles.detail, { color: colors.muted }]}>{line.detail}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Retry app and push registration"
        disabled={busy}
        onPress={onRetry}
        style={[styles.retry, { borderColor: colors.border }]}
      >
        <Text style={[styles.retryText, { color: colors.text }]}>
          {busy ? 'Retrying…' : 'Retry'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  texts: { flex: 1, gap: 2 },
  title: { fontSize: 13, fontWeight: '700' },
  detail: { fontSize: 13, lineHeight: 18 },
  retry: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  retryText: { fontSize: 13, fontWeight: '600' },
});
