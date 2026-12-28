import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

/**
 * Renders an opaque token as a QR code. The token itself is never shown as
 * text — it is a credential, the picture is the whole point.
 */
export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const cells = useMemo(() => {
    try {
      const qr = qrcode(0, 'M');
      qr.addData(value);
      qr.make();
      const count = qr.getModuleCount();
      const dark: { x: number; y: number }[] = [];
      for (let row = 0; row < count; row += 1) {
        for (let col = 0; col < count; col += 1) {
          if (qr.isDark(row, col)) dark.push({ x: col, y: row });
        }
      }
      return { count, dark };
    } catch {
      return null;
    }
  }, [value]);

  if (!cells) return null;
  const quiet = 2;
  const total = cells.count + quiet * 2;
  const cell = size / total;

  return (
    <View
      accessibilityLabel="Your staff QR code"
      style={{
        width: size,
        height: size,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${total} ${total}`}>
        <Rect x={0} y={0} width={total} height={total} fill="#FFFFFF" />
        {cells.dark.map(({ x, y }) => (
          <Rect
            key={`${x}-${y}`}
            x={x + quiet}
            y={y + quiet}
            width={1.02}
            height={1.02}
            fill="#1F1B18"
          />
        ))}
      </Svg>
      <View style={{ position: 'absolute', width: cell, height: cell }} />
    </View>
  );
}
