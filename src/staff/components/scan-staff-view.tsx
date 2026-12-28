import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { ApiError } from '@staff/api/client';
import { roleDashboardsApi } from '@staff/api/services';
import type { ScanResult } from '@staff/api/services/role-dashboards.service';
import { Screen } from '@staff/components/screen';
import { AppText, Button, Card, ErrorBanner, IconTile, Row, TextField } from '@staff/components/ui';
import { friendlyError } from '@staff/lib/errors';
import { hasPermission } from '@shared/auth/permissions';
import { useAuthStore } from '@staff/stores/auth-store';

type Outcome =
  | { kind: 'marked'; result: ScanResult }
  | { kind: 'duplicate'; result: ScanResult }
  | { kind: 'error'; message: string };

/**
 * Scan staff QR (staff_attendance.scan only): marks another employee's
 * attendance by scanning their My QR. Duplicates — same person scanned
 * twice, or a 409 from the backend — show "Already marked", not an error.
 */
export function ScanStaffView({ onBack }: { onBack?: () => void } = {}) {
  const user = useAuthStore((state) => state.user);
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const handled = useRef<string | null>(null);

  if (!hasPermission(user, 'staff_attendance.scan')) {
    return (
      <Screen>
        {onBack ? <Button label="Back" tone="outline" onPress={onBack} /> : null}
        <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
          Scan staff QR
        </AppText>
        <Card>
          <Row>
            <IconTile name="lock-closed" tone="warn" />
            <View style={{ flex: 1 }}>
              <AppText variant="heading">No access</AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                Your role cannot mark staff attendance. Ask the school admin for access.
              </AppText>
            </View>
          </Row>
        </Card>
      </Screen>
    );
  }

  const submit = async (token: string) => {
    const clean = token.trim();
    if (!clean || busy || handled.current === clean) return;
    handled.current = clean;
    setBusy(true);
    setOutcome(null);
    try {
      const result = await roleDashboardsApi.scanStaffQr(clean);
      setOutcome({ kind: result.duplicate ? 'duplicate' : 'marked', result });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setOutcome({
          kind: 'duplicate',
          result: { name: null, action: null, duplicate: true, message: error.message },
        });
      } else {
        setOutcome({ kind: 'error', message: friendlyError(error) });
      }
    } finally {
      setBusy(false);
    }
  };

  const scanNext = () => {
    handled.current = null;
    setOutcome(null);
    setCode('');
  };

  return (
    <Screen>
      {onBack ? <Button label="Back" tone="outline" onPress={onBack} /> : null}
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        Scan staff QR
      </AppText>
      <AppText muted style={{ fontSize: 14 }}>
        Point the camera at the staff member&apos;s QR code.
      </AppText>

      {outcome?.kind === 'marked' ? (
        <Card>
          <Row>
            <IconTile name="checkmark" tone="good" />
            <View style={{ flex: 1 }}>
              <AppText variant="heading" numberOfLines={2}>
                {outcome.result.name ? `${outcome.result.name} marked` : 'Attendance marked'}
              </AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                {outcome.result.message ?? 'Attendance is saved.'}
              </AppText>
            </View>
          </Row>
        </Card>
      ) : null}
      {outcome?.kind === 'duplicate' ? (
        <Card>
          <Row>
            <IconTile name="time" tone="warn" />
            <View style={{ flex: 1 }}>
              <AppText variant="heading" numberOfLines={2}>
                {outcome.result.name ? `${outcome.result.name} already marked` : 'Already marked'}
              </AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                This QR was already scanned. No change made.
              </AppText>
            </View>
          </Row>
        </Card>
      ) : null}
      {outcome?.kind === 'error' ? <ErrorBanner message={outcome.message} /> : null}
      {outcome ? <Button label="Scan next" onPress={scanNext} /> : null}

      {!outcome ? (
        manual ? (
          <View style={{ gap: 14 }}>
            <TextField
              label="Staff code"
              value={code}
              onChangeText={setCode}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Paste the staff QR code"
            />
            <Button
              label="Mark attendance"
              loading={busy}
              disabled={code.trim().length === 0}
              onPress={() => void submit(code)}
            />
          </View>
        ) : permission?.granted ? (
          <View
            style={{
              height: 300,
              borderRadius: 28,
              overflow: 'hidden',
              backgroundColor: '#1F1B18',
            }}
          >
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={busy ? undefined : ({ data }) => void submit(data)}
            />
          </View>
        ) : (
          <Card style={{ gap: 12 }}>
            <AppText variant="heading">Camera access needed</AppText>
            <AppText muted>The camera is only used to read staff QR codes.</AppText>
            <Button label="Allow camera" onPress={() => void requestPermission()} />
          </Card>
        )
      ) : null}

      {!outcome ? (
        <Button
          label={manual ? 'Use camera instead' : 'Enter code instead'}
          tone="outline"
          onPress={() => setManual((value) => !value)}
        />
      ) : null}
    </Screen>
  );
}
