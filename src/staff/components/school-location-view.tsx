import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { staffApi } from '@staff/api/services';
import { loadSchoolLocationMap } from '@staff/components/load-school-location-map';
import { Screen } from '@staff/components/screen';
import {
  AppText,
  Button,
  Card,
  Chip,
  ErrorBanner,
  IconTile,
  Loading,
  Row,
  TextField,
} from '@staff/components/ui';
import {
  canDisplayAttendanceQr,
  SCHOOL_LOCATION_WARNING,
  SCHOOL_RADIUS_DEFAULT_METERS,
  SCHOOL_RADIUS_MAX_METERS,
  SCHOOL_RADIUS_MIN_METERS,
  stepSchoolRadius,
  validateSchoolLocationInput,
  type SchoolLocation,
} from '@staff/lib/attendance-qr';
import { friendlyError } from '@staff/lib/errors';
import { PressableScale } from '@staff/motion/pressable-scale';
import { useAuthStore } from '@staff/stores/auth-store';
import { fonts, useTheme } from '@staff/theme';

/** Map opens over India until a school point is known. */
const DEFAULT_CENTER = { latitude: 20.5937, longitude: 78.9629 };
const LOCATION_TIMEOUT_MS = 10_000;

function formatCoordinate(value: number): string {
  return value.toFixed(6);
}

/**
 * School Location setup (Admin / Principal / permission holders only).
 * Hard geofence: staff can mark attendance only within the saved radius
 * of this point. Tap the map to pin, use current location, or type
 * latitude/longitude. Map is react-native-maps, already in the app; when
 * it cannot run (web, Android without a Maps key) the form still works.
 */
export function SchoolLocationView({
  onBack,
  hideTitle,
  embedded,
  onSaved,
}: {
  onBack?: () => void;
  hideTitle?: boolean;
  /** Inline inside Display QR setup: no own page frame or duplicate warning. */
  embedded?: boolean;
  onSaved?: (location: SchoolLocation) => void;
} = {}) {
  const user = useAuthStore((state) => state.user);
  const allowed = canDisplayAttendanceQr(user);
  const { colors } = useTheme();
  const mapModule = useMemo(() => loadSchoolLocationMap(), []);

  const [saved, setSaved] = useState<SchoolLocation | null>(null);
  const [latitudeText, setLatitudeText] = useState('');
  const [longitudeText, setLongitudeText] = useState('');
  const [radiusMeters, setRadiusMeters] = useState(SCHOOL_RADIUS_DEFAULT_METERS);
  const [center, setCenter] = useState(DEFAULT_CENTER);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const loadedRef = useRef(false);

  const applyLocation = useCallback((location: SchoolLocation) => {
    setSaved(location);
    setRadiusMeters(location.radiusMeters);
    if (location.latitude !== null && location.longitude !== null) {
      setLatitudeText(formatCoordinate(location.latitude));
      setLongitudeText(formatCoordinate(location.longitude));
      setCenter({ latitude: location.latitude, longitude: location.longitude });
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const location = await staffApi.schoolLocation();
      // Do not wipe edits the admin is making on a later focus refresh.
      if (!loadedRef.current) applyLocation(location);
      else setSaved(location);
      loadedRef.current = true;
      setError(null);
    } catch (loadError) {
      setError(
        friendlyError(loadError, 'School location did not load. Check internet and try again.'),
      );
    } finally {
      setLoading(false);
    }
  }, [applyLocation]);

  useFocusEffect(
    useCallback(() => {
      if (allowed) void load();
    }, [allowed, load]),
  );

  const setPoint = useCallback((latitude: number, longitude: number, recenter: boolean) => {
    setLatitudeText(formatCoordinate(latitude));
    setLongitudeText(formatCoordinate(longitude));
    if (recenter) setCenter({ latitude, longitude });
    setNotice(null);
  }, []);

  const useCurrentLocation = useCallback(async () => {
    setLocating(true);
    setError(null);
    setNotice(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setError(
          'Location permission denied. Allow location for InstiFlow in phone settings, or tap the map / enter latitude and longitude.',
        );
        return;
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      const current = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('location timeout')), LOCATION_TIMEOUT_MS);
        }),
      ]).finally(() => {
        if (timer) clearTimeout(timer);
      });
      setPoint(current.coords.latitude, current.coords.longitude, true);
      setNotice('Current location set. Check the pin is on the school, then save.');
    } catch {
      setError(
        'Your location could not be read. Turn on phone location (GPS) and try again, or tap the map / enter latitude and longitude.',
      );
    } finally {
      setLocating(false);
    }
  }, [setPoint]);

  const save = useCallback(async () => {
    const checked = validateSchoolLocationInput({
      latitude: latitudeText,
      longitude: longitudeText,
      radiusMeters,
    });
    if (!checked.ok) {
      setError(checked.error);
      setNotice(null);
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const next = await staffApi.saveSchoolLocation(checked);
      applyLocation(next);
      onSaved?.(next);
      setNotice(
        `School location saved. Staff must be within ${next.radiusMeters} m of school to mark attendance.`,
      );
    } catch (saveError) {
      setError(friendlyError(saveError, 'School location did not save. Please try again.'));
    } finally {
      setSaving(false);
    }
  }, [applyLocation, latitudeText, longitudeText, onSaved, radiusMeters]);

  if (!allowed) {
    return (
      <Screen>
        {onBack ? <Button label="Back" tone="outline" onPress={onBack} /> : null}
        {hideTitle ? null : (
          <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
            School Location
          </AppText>
        )}
        <Card>
          <Row>
            <IconTile name="lock-closed" tone="warn" />
            <View style={{ flex: 1 }}>
              <AppText variant="heading">No access</AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                Only Admin or Principal can set school location.
              </AppText>
            </View>
          </Row>
        </Card>
      </Screen>
    );
  }

  const pinLatitude = Number(latitudeText);
  const pinLongitude = Number(longitudeText);
  const hasPin =
    latitudeText.trim() !== '' &&
    longitudeText.trim() !== '' &&
    Number.isFinite(pinLatitude) &&
    Number.isFinite(pinLongitude) &&
    pinLatitude >= -90 &&
    pinLatitude <= 90 &&
    pinLongitude >= -180 &&
    pinLongitude <= 180;
  const configured = saved?.configured === true;
  const dirty =
    !configured ||
    !hasPin ||
    Math.abs(pinLatitude - (saved?.latitude ?? 0)) > 0.000001 ||
    Math.abs(pinLongitude - (saved?.longitude ?? 0)) > 0.000001 ||
    radiusMeters !== saved?.radiusMeters;
  const MapComponent = mapModule?.SchoolLocationMap;

  const stepperButton = (label: string, steps: number, disabled: boolean) => (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        setRadiusMeters((current) => stepSchoolRadius(current, steps));
        setNotice(null);
      }}
      style={{
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: colors.bg,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.35 : 1,
      }}
    >
      <AppText style={{ fontSize: 22, fontFamily: fonts.semibold }}>
        {steps < 0 ? '−' : '+'}
      </AppText>
    </PressableScale>
  );

  const content = (
    <>
      {onBack ? <Button label="Back" tone="outline" onPress={onBack} /> : null}
      {hideTitle ? null : (
        <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
          School Location
        </AppText>
      )}
      {embedded ? null : (
        <AppText muted style={{ fontSize: 14, lineHeight: 20 }}>
          Staff can mark attendance only inside this area. Set the pin on the school and choose how
          far from it attendance is allowed.
        </AppText>
      )}

      {loading && !saved ? (
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
          <Loading />
          <AppText variant="caption">Loading school location…</AppText>
        </Card>
      ) : (
        <View style={{ gap: 14 }}>
          {configured && saved ? (
            <Card style={{ gap: 8 }}>
              <Row>
                <IconTile name="checkmark" tone="good" />
                <View style={{ flex: 1 }}>
                  <AppText variant="heading">School location saved</AppText>
                  <AppText variant="caption" style={{ marginTop: 2, lineHeight: 18 }}>
                    {saved.latitude !== null && saved.longitude !== null
                      ? `${formatCoordinate(saved.latitude)}, ${formatCoordinate(saved.longitude)} · within ${saved.radiusMeters} m`
                      : `Within ${saved.radiusMeters} m`}
                  </AppText>
                </View>
                <Chip
                  label={dirty ? 'Unsaved changes' : 'Saved'}
                  tone={dirty ? 'warn' : 'good'}
                  dot
                />
              </Row>
            </Card>
          ) : embedded ? null : (
            <View
              accessibilityRole="alert"
              style={{ backgroundColor: colors.warnBg, borderRadius: 18, padding: 14, gap: 6 }}
            >
              <Row style={{ gap: 8 }}>
                <Ionicons name="location-outline" size={20} color={colors.warnFg} />
                <AppText
                  variant="heading"
                  style={{ flex: 1, color: colors.warnFg, fontSize: 15, lineHeight: 20 }}
                >
                  {SCHOOL_LOCATION_WARNING}
                </AppText>
              </Row>
            </View>
          )}

          {MapComponent ? (
            <View style={{ gap: 8 }}>
              <MapComponent
                key={`${center.latitude.toFixed(5)},${center.longitude.toFixed(5)}`}
                centerLatitude={center.latitude}
                centerLongitude={center.longitude}
                latitude={hasPin ? pinLatitude : null}
                longitude={hasPin ? pinLongitude : null}
                radiusMeters={radiusMeters}
                onPick={(latitude, longitude) => setPoint(latitude, longitude, false)}
              />
              <AppText variant="caption">
                Tap the map to place the pin. Drag the pin to adjust.
              </AppText>
            </View>
          ) : (
            <Card style={{ gap: 4 }}>
              <AppText variant="heading">Map is not available on this device</AppText>
              <AppText variant="caption" style={{ lineHeight: 18 }}>
                Use current location while standing at school, or enter latitude and longitude
                below.
              </AppText>
            </Card>
          )}

          <Button
            label="Use current location"
            icon="locate-outline"
            tone="outline"
            loading={locating}
            onPress={() => void useCurrentLocation()}
          />

          <Row style={{ gap: 12, alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <TextField
                label="Latitude"
                value={latitudeText}
                onChangeText={(value) => {
                  setLatitudeText(value);
                  setNotice(null);
                }}
                keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'decimal-pad'}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="e.g. 25.594100"
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextField
                label="Longitude"
                value={longitudeText}
                onChangeText={(value) => {
                  setLongitudeText(value);
                  setNotice(null);
                }}
                keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'decimal-pad'}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="e.g. 85.137600"
              />
            </View>
          </Row>

          <Card style={{ gap: 10 }}>
            <AppText variant="heading">Allowed distance from school</AppText>
            <Row style={{ justifyContent: 'space-between' }}>
              {stepperButton('Decrease radius', -1, radiusMeters <= SCHOOL_RADIUS_MIN_METERS)}
              <View style={{ alignItems: 'center' }}>
                <AppText style={{ fontSize: 28, lineHeight: 34, fontFamily: fonts.bold }}>
                  {radiusMeters} m
                </AppText>
                <AppText variant="caption">
                  {SCHOOL_RADIUS_MIN_METERS}–{SCHOOL_RADIUS_MAX_METERS} m
                </AppText>
              </View>
              {stepperButton('Increase radius', 1, radiusMeters >= SCHOOL_RADIUS_MAX_METERS)}
            </Row>
            <AppText variant="caption" style={{ lineHeight: 18 }}>
              Keep it small enough to cover the school campus. 200 m suits most schools.
            </AppText>
          </Card>

          {error ? <ErrorBanner message={error} /> : null}
          {notice ? (
            <View
              accessibilityRole="alert"
              style={{ backgroundColor: colors.goodBg, borderRadius: 18, padding: 14 }}
            >
              <AppText style={{ color: colors.goodFg, fontSize: 14, lineHeight: 20 }}>
                {notice}
              </AppText>
            </View>
          ) : null}
          <Button
            label={
              configured
                ? 'Save school location'
                : embedded
                  ? 'Save location and show QR'
                  : 'Save and allow attendance'
            }
            loading={saving}
            onPress={() => void save()}
          />
        </View>
      )}
    </>
  );

  if (embedded) return <View style={{ gap: 14 }}>{content}</View>;
  return (
    <Screen refreshing={loading && saved !== null} onRefresh={() => void load()}>
      {content}
    </Screen>
  );
}
