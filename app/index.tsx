import { Redirect } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBrandingStore } from '@parent/branding/store';
import { getAvailableRoles, homeHrefFor, ROLE_COPY, type AppRole } from '@shared/auth/roles';
import { SCHOOL } from '@shared/config/school';
import { useAuthStore } from '@shared/stores/auth-store';

/**
 * Role dispatcher. One-role accounts go straight into their experience.
 * Accounts with more than one role choose which hat to wear for this session.
 */
export default function Index() {
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const activeRole = useAuthStore((state) => state.activeRole);
  const accent = useBrandingStore((state) => state.branding.accent);
  const restoreBranding = useBrandingStore((state) => state.restore);
  const refreshBranding = useBrandingStore((state) => state.refresh);

  useEffect(() => {
    void restoreBranding().then(() => refreshBranding(true));
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refreshBranding(true);
    });
    return () => sub.remove();
  }, [restoreBranding, refreshBranding]);

  if (status === 'idle' || status === 'restoring') {
    return (
      <View style={styles.center}>
        {SCHOOL.logoDataUri ? (
          <View style={styles.loadingLogoTile}>
            <Image
              source={{ uri: SCHOOL.logoDataUri }}
              resizeMode="contain"
              style={styles.loadingLogo}
            />
          </View>
        ) : null}
        <Text style={styles.loadingSchool}>{SCHOOL.name}</Text>
        <ActivityIndicator size="large" color={accent} style={styles.loadingSpinner} />
      </View>
    );
  }

  if (status === 'unauthenticated' || !user) {
    return <Redirect href="/login" />;
  }

  const available = getAvailableRoles(user);
  if (available.length === 0) {
    return <NoRoleScreen />;
  }

  const selected =
    activeRole && available.includes(activeRole)
      ? activeRole
      : available.length === 1
        ? available[0]
        : null;
  if (selected) {
    return <Redirect href={homeHrefFor(selected)} />;
  }

  const institutionName =
    user.institution && typeof user.institution === 'object' && 'name' in user.institution
      ? String((user.institution as { name?: unknown }).name ?? '').trim()
      : '';
  return (
    <RolePicker
      roles={available}
      name={user.full_name}
      schoolName={institutionName || SCHOOL.name}
      accent={accent}
    />
  );
}

/** "vikash kumar" -> "Vikash" for the welcome line. */
function titleCaseFirst(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] ?? '';
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : '';
}

function RolePicker({
  roles,
  name,
  schoolName,
  accent,
}: {
  roles: AppRole[];
  name: string;
  schoolName: string;
  accent: string;
}) {
  const insets = useSafeAreaInsets();
  const selectRole = useAuthStore((state) => state.selectRole);
  const logout = useAuthStore((state) => state.logout);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 32 },
      ]}
    >
      <View style={[styles.brandMark, { backgroundColor: accent }, SCHOOL.logoDataUri ? styles.brandMarkLogo : null]}>
        {SCHOOL.logoDataUri ? (
          <Image
            source={{ uri: SCHOOL.logoDataUri }}
            resizeMode="contain"
            style={styles.brandLogo}
          />
        ) : (
          <Text style={styles.brandInitial}>{schoolName.slice(0, 2).toUpperCase()}</Text>
        )}
      </View>
      <Text style={styles.school}>{schoolName}</Text>
      <Text style={styles.heading}>Welcome, {titleCaseFirst(name)}</Text>
      <Text style={styles.subheading}>
        Your account has more than one role. Choose how you want to continue.
      </Text>

      <View style={styles.cards}>
        {roles.map((role) => {
          const copy = ROLE_COPY[role];
          return (
            <Pressable
              key={role}
              accessibilityRole="button"
              accessibilityLabel={`Continue as ${copy.title}`}
              onPress={() => selectRole(role)}
              style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            >
              <View style={[styles.roleMark, { backgroundColor: accent }]}>
                <Text style={styles.roleInitial}>{copy.initials}</Text>
              </View>
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>{copy.title}</Text>
                <Text style={styles.cardSubtitle}>{copy.subtitle}</Text>
              </View>
              <Text style={[styles.arrow, { color: accent }]}>›</Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable accessibilityRole="button" onPress={() => void logout()} style={styles.signOut}>
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

function NoRoleScreen() {
  const logout = useAuthStore((state) => state.logout);
  return (
    <View style={styles.center}>
      <Text style={styles.heading}>No app access</Text>
      <Text style={[styles.subheading, { textAlign: 'center', marginHorizontal: 24 }]}>
        This account does not have access to the school app. Please contact the school office.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void logout()}
        style={[styles.signOut, { marginTop: 24 }]}
      >
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FAF7F4' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FAF7F4' },
  content: { paddingHorizontal: 24, alignItems: 'center' },
  brandMark: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: SCHOOL.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandInitial: { color: '#FFFFFF', fontSize: 24, fontWeight: '700', letterSpacing: 1 },
  brandMarkLogo: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EDE6DF' },
  brandLogo: { width: 52, height: 52 },
  loadingLogoTile: {
    width: 84,
    height: 84,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EDE6DF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  loadingLogo: { width: 66, height: 66 },
  loadingSchool: {
    marginTop: 18,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: '#1F1B18',
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  loadingSpinner: { marginTop: 26 },
  school: { marginTop: 14, fontSize: 14, fontWeight: '600', color: '#6B625C' },
  heading: {
    marginTop: 26,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    color: '#1F1B18',
    textAlign: 'center',
  },
  subheading: { marginTop: 8, fontSize: 15, lineHeight: 22, color: '#6B625C', textAlign: 'center' },
  cards: { width: '100%', marginTop: 30, gap: 14 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  cardPressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  roleMark: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleInitial: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  cardText: { flex: 1 },
  cardTitle: { fontSize: 18, fontWeight: '700', color: '#1F1B18' },
  cardSubtitle: { marginTop: 3, fontSize: 13, lineHeight: 18, color: '#6B625C' },
  arrow: { fontSize: 30, lineHeight: 32, fontWeight: '300' },
  signOut: { marginTop: 28, paddingVertical: 12, paddingHorizontal: 24 },
  signOutText: { color: '#6B625C', fontSize: 15, fontWeight: '600' },
});
