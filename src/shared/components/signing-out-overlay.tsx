import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, StyleSheet, Text, View } from 'react-native';

import { SCHOOL } from '@shared/config/school';
import { useAuthStore } from '@shared/stores/auth-store';

/**
 * Full-screen signing-out loading, shown for every role (Admin, Teacher,
 * Driver, Parent, staff, custom) from the moment logout starts until the
 * login screen is underneath. Rendered once at the root, driven by the
 * auth store, so no screen can forget it or double-tap past it: the
 * overlay covers the whole screen and takes every touch.
 */
export function SigningOutOverlay() {
  const signingOut = useAuthStore((state) => state.signingOut);
  const brand = useAuthStore((state) => state.signingOutBrand);
  const [logoFailed, setLogoFailed] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (signingOut) {
      setLogoFailed(false);
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    } else {
      opacity.setValue(0);
    }
  }, [signingOut, opacity]);

  if (!signingOut || !brand) return null;

  const showLogo = Boolean(brand.logoUrl) && !logoFailed;

  return (
    <Animated.View
      accessibilityViewIsModal
      accessibilityLabel={`Signing out of ${brand.name}`}
      style={[styles.overlay, { opacity }]}
    >
      <View style={[styles.tile, showLogo ? styles.tileLogo : null]}>
        {showLogo ? (
          <Image
            source={{ uri: brand.logoUrl ?? undefined }}
            resizeMode="contain"
            style={styles.logo}
            onError={() => setLogoFailed(true)}
          />
        ) : (
          <Text style={styles.initials}>{brand.initials}</Text>
        )}
      </View>
      <Text style={styles.school} numberOfLines={2}>
        {brand.name}
      </Text>
      <ActivityIndicator size="large" color={SCHOOL.accent} style={styles.spinner} />
      <Text style={styles.label}>Signing out…</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    elevation: 1000,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    // Same warm background as the login and role-picker screens.
    backgroundColor: '#FAF7F4',
  },
  tile: {
    width: 84,
    height: 84,
    borderRadius: 26,
    backgroundColor: SCHOOL.accent,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tileLogo: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EDE6DF',
  },
  logo: { width: 66, height: 66 },
  initials: { color: '#FFFFFF', fontSize: 30, fontWeight: '700', letterSpacing: 1 },
  school: {
    marginTop: 18,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: '#1F1B18',
    textAlign: 'center',
  },
  spinner: { marginTop: 26 },
  label: { marginTop: 14, fontSize: 15, fontWeight: '600', color: '#6B625C' },
});
