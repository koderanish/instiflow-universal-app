import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

/**
 * SVG avatars copied from the reference React UI (Avatars.tsx), ported to
 * react-native-svg. Includes the blinking TeacherHomeIllustration animation.
 */

const GRADIENT_DEFS = (
  <Defs>
    <LinearGradient id="skin-grad" x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#FFDFC7" />
      <Stop offset="1" stopColor="#F5B895" />
    </LinearGradient>
    <LinearGradient id="hair-grad" x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#6C3E2E" />
      <Stop offset="0.5" stopColor="#552C1E" />
      <Stop offset="1" stopColor="#3E1D13" />
    </LinearGradient>
    <LinearGradient id="cloth-grad" x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#7B61FF" />
      <Stop offset="1" stopColor="#5B3EFA" />
    </LinearGradient>
    <LinearGradient id="bg-grad-teacher" x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#EDE9FE" />
      <Stop offset="1" stopColor="#DDD6FE" />
    </LinearGradient>
    <LinearGradient id="banner-skin" x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#FFE1CB" />
      <Stop offset="1" stopColor="#F5B996" />
    </LinearGradient>
    <LinearGradient id="banner-hair" x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#6E3D2D" />
      <Stop offset="1" stopColor="#3E1F16" />
    </LinearGradient>
    <LinearGradient id="banner-jacket" x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#7B61FF" />
      <Stop offset="1" stopColor="#4F35E8" />
    </LinearGradient>
    <LinearGradient id="tablet-grad" x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#4B3A8B" />
      <Stop offset="1" stopColor="#251752" />
    </LinearGradient>
  </Defs>
);

/**
 * Soft lavender glow placed behind a hero avatar. The reference uses a blurred
 * translucent circle (`blur-xl`); RN has no blur, and a flat translucent circle
 * renders as a hard-edged disc (the `shadow*` props that would soften it are
 * Android no-ops). A radial gradient fading to transparent reproduces the glow
 * identically on iOS and Android.
 */
export function AvatarHalo({ size }: { size: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.haloWrap]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="avatar-halo" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#DDD6FE" stopOpacity="0.7" />
            <Stop offset="0.55" stopColor="#DDD6FE" stopOpacity="0.35" />
            <Stop offset="1" stopColor="#DDD6FE" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="50" r="50" fill="url(#avatar-halo)" />
      </Svg>
    </View>
  );
}

/** TeacherAvatar — circular gradient avatar with SVG teacher face. */
export function TeacherAvatar({ size = 44 }: { size?: number }) {
  return (
    <Svg viewBox="0 0 120 120" width={size} height={size}>
      {GRADIENT_DEFS}
      <Circle cx="60" cy="60" r="60" fill="url(#bg-grad-teacher)" />
      {/* Back hair */}
      <Ellipse cx="60" cy="58" rx="38" ry="38" fill="url(#hair-grad)" />
      <Path d="M22 65 C 20 85, 30 105, 42 110 C 35 90, 32 75, 34 65 Z" fill="#4A251A" />
      <Path d="M98 65 C 100 85, 90 105, 78 110 C 85 90, 88 75, 86 65 Z" fill="#4A251A" />
      {/* Shoulders */}
      <Path d="M24 120 C 24 95, 40 90, 60 90 C 80 90, 96 95, 96 120 Z" fill="url(#cloth-grad)" />
      <Path d="M50 90 L 60 102 L 70 90 Z" fill="#FFFFFF" opacity="0.9" />
      <Rect x="52" y="75" width="16" height="18" rx="7" fill="#E8A985" />
      {/* Face */}
      <Ellipse cx="60" cy="56" rx="26" ry="28" fill="url(#skin-grad)" />
      <Circle cx="34" cy="57" r="6" fill="#F5B895" />
      <Circle cx="86" cy="57" r="6" fill="#F5B895" />
      <Circle cx="44" cy="62" r="5" fill="#FF8A8A" opacity="0.45" />
      <Circle cx="76" cy="62" r="5" fill="#FF8A8A" opacity="0.45" />
      {/* Eyes */}
      <Ellipse cx="48" cy="54" rx="4" ry="5" fill="#2E1B10" />
      <Circle cx="46.5" cy="52" r="1.5" fill="#FFFFFF" />
      <Ellipse cx="72" cy="54" rx="4" ry="5" fill="#2E1B10" />
      <Circle cx="70.5" cy="52" r="1.5" fill="#FFFFFF" />
      {/* Brows, nose, smile */}
      <Path d="M43 47 Q 48 44 53 47" stroke="#4A251A" strokeWidth="2" strokeLinecap="round" fill="none" />
      <Path d="M67 47 Q 72 44 77 47" stroke="#4A251A" strokeWidth="2" strokeLinecap="round" fill="none" />
      <Path d="M59 58 Q 60 60 61 58" stroke="#D98A66" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <Path d="M54 64 Q 60 70 66 64" stroke="#A84333" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      {/* Front hair */}
      <Path
        d="M34 50 C 33 35, 48 24, 60 24 C 75 24, 88 35, 86 50 C 82 40, 75 36, 68 36 C 60 36, 52 42, 46 39 C 40 37, 36 44, 34 50 Z"
        fill="url(#hair-grad)"
      />
      <Path d="M52 28 C 58 26, 66 26, 72 29" stroke="#8B533E" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.6" />
    </Svg>
  );
}

/**
 * TeacherHomeIllustration — the dashboard banner character with the
 * reference's blinking animation: periodic single blinks plus a chance of a
 * rapid double-blink, brows dipping slightly, tap to blink on demand.
 * The whole figure also floats gently up and down.
 */
export function TeacherHomeIllustration({ size = 96 }: { size?: number }) {
  const [isBlinking, setIsBlinking] = useState(false);
  const mounted = useRef(true);
  const floatY = useSharedValue(0);

  useEffect(() => {
    mounted.current = true;

    floatY.value = withRepeat(
      withSequence(
        withTiming(-4, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
    );

    let timeouts: ReturnType<typeof setTimeout>[] = [];
    const blink = (delay: number, duration = 140, thenDouble = false) => {
      timeouts.push(
        setTimeout(() => {
          if (!mounted.current) return;
          setIsBlinking(true);
          timeouts.push(
            setTimeout(() => {
              if (!mounted.current) return;
              setIsBlinking(false);
              if (thenDouble && Math.random() > 0.4) {
                blink(150, 120);
              }
            }, duration),
          );
        }, delay),
      );
    };
    blink(800);
    const interval = setInterval(() => blink(0, 140, true), 3200);

    return () => {
      mounted.current = false;
      clearInterval(interval);
      timeouts.forEach(clearTimeout);
    };
  }, [floatY]);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }],
  }));

  return (
    <Pressable onPress={() => setIsBlinking(true)} accessibilityLabel="Teacher avatar">
      <Animated.View style={[{ width: size, height: size }, floatStyle]}>
        <Svg viewBox="0 0 140 140" width={size} height={size}>
          {GRADIENT_DEFS}
          {/* Floating background cloud */}
          <Ellipse cx="70" cy="70" rx="60" ry="60" fill="#EAE5FC" opacity="0.6" />
          {/* Jacket */}
          <Path d="M30 135 C 30 100, 48 95, 70 95 C 92 95, 110 100, 110 135 Z" fill="url(#banner-jacket)" />
          <Path d="M58 95 L 70 110 L 82 95 Z" fill="#FFFFFF" />
          {/* Tablet */}
          <Rect x="44" y="100" width="52" height="35" rx="6" fill="url(#tablet-grad)" stroke="#7B61FF" strokeWidth="2" />
          <Rect x="50" y="106" width="40" height="23" rx="3" fill="#A5B4FC" opacity="0.3" />
          <Circle cx="70" cy="117" r="4" fill="#C7D2FE" />
          {/* Hands */}
          <Ellipse cx="44" cy="112" rx="5" ry="6" fill="#F5B996" />
          <Ellipse cx="96" cy="112" rx="5" ry="6" fill="#F5B996" />
          {/* Hair back */}
          <Circle cx="70" cy="62" r="38" fill="url(#banner-hair)" />
          <Rect x="62" y="80" width="16" height="18" rx="6" fill="#E8A985" />
          {/* Head */}
          <Ellipse cx="70" cy="60" rx="27" ry="29" fill="url(#banner-skin)" />
          <Circle cx="43" cy="62" r="5" fill="#F5B996" />
          <Circle cx="97" cy="62" r="5" fill="#F5B996" />
          <Circle cx="53" cy="68" r="5.5" fill="#FF8484" opacity="0.5" />
          <Circle cx="87" cy="68" r="5.5" fill="#FF8484" opacity="0.5" />
          {/* Eyes: open vs blinking curved lids + lashes */}
          {!isBlinking ? (
            <G>
              <Ellipse cx="57" cy="58" rx="4.5" ry="5.5" fill="#2E1B10" />
              <Circle cx="55.5" cy="56" r="2" fill="#FFFFFF" />
              <Ellipse cx="83" cy="58" rx="4.5" ry="5.5" fill="#2E1B10" />
              <Circle cx="81.5" cy="56" r="2" fill="#FFFFFF" />
            </G>
          ) : (
            <G>
              <Path d="M 52.5 58 Q 57 62.5 61.5 58" stroke="#2E1B10" strokeWidth="2.4" strokeLinecap="round" fill="none" />
              <Path d="M 61 58.5 L 63 56.5" stroke="#2E1B10" strokeWidth="1.6" strokeLinecap="round" />
              <Path d="M 78.5 58 Q 83 62.5 87.5 58" stroke="#2E1B10" strokeWidth="2.4" strokeLinecap="round" fill="none" />
              <Path d="M 87 58.5 L 89 56.5" stroke="#2E1B10" strokeWidth="1.6" strokeLinecap="round" />
            </G>
          )}
          {/* Brows dip on blink */}
          <Path
            d={isBlinking ? 'M52 50.8 Q 57 48 62 50.8' : 'M52 50 Q 57 47 62 50'}
            stroke="#4A251A"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d={isBlinking ? 'M78 50.8 Q 83 48 88 50.8' : 'M78 50 Q 83 47 88 50'}
            stroke="#4A251A"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
          {/* Smile */}
          <Path d="M63 69 Q 70 76 77 69" stroke="#A83E2D" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          {/* Front hair with 3D waves */}
          <Path
            d="M43 54 C 42 38, 56 26, 70 26 C 85 26, 98 38, 97 54 C 92 43, 85 38, 77 38 C 69 38, 62 44, 55 41 C 49 39, 45 47, 43 54 Z"
            fill="url(#banner-hair)"
          />
          <Path d="M60 30 C 66 28, 75 28, 82 31" stroke="#8A513D" strokeWidth="3.5" strokeLinecap="round" fill="none" opacity="0.5" />
        </Svg>
      </Animated.View>
    </Pressable>
  );
}

/** School crest logo — exact port of the reference SchoolLogo.tsx SVG. */
export function SchoolCrestLogo({ size = 36 }: { size?: number }) {
  return (
    <Svg viewBox="0 0 36 36" width={size} height={size}>
      <Defs>
        <LinearGradient id="crestBg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#6366F1" />
          <Stop offset="0.5" stopColor="#7C3AED" />
          <Stop offset="1" stopColor="#4338CA" />
        </LinearGradient>
        <LinearGradient id="crestShine" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#8B5CF6" />
          <Stop offset="0.6" stopColor="#6D28D9" />
          <Stop offset="1" stopColor="#4338CA" />
        </LinearGradient>
        <LinearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FEF08A" />
          <Stop offset="1" stopColor="#F59E0B" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="36" height="36" rx="10" fill="url(#crestBg)" />
      <Path
        d="M18 2.5L5 7.5V17C5 25 10.8 32 18 34C25.2 32 31 25 31 17V7.5L18 2.5Z"
        fill="url(#crestShine)"
        stroke="#EDE9FE"
        strokeWidth="1.2"
      />
      {/* Mortarboard cap */}
      <Path d="M18 9L9.5 13.2L18 17.5L26.5 13.2L18 9Z" fill="url(#goldGrad)" />
      <Path
        d="M13 15.2V19.2C13 20.8 15.2 22 18 22C20.8 22 23 20.8 23 19.2V15.2L18 17.7L13 15.2Z"
        fill="#FDE047"
        opacity="0.95"
      />
      {/* Tassel */}
      <Path d="M25 14V18.5" stroke="#FEF08A" strokeWidth="1" strokeLinecap="round" />
      <Circle cx="25" cy="19" r="0.9" fill="#FDE047" />
      {/* Open book */}
      <Path
        d="M11 25C13.5 24 16 24.5 18 25.8C20 24.5 22.5 24 25 25V27.5C22.5 26.5 20 27 18 28.2C16 27 13.5 26.5 11 27.5V25Z"
        fill="#FFFFFF"
        opacity="0.9"
      />
      <Circle cx="18" cy="23.5" r="0.9" fill="#FEF08A" />
    </Svg>
  );
}

/** Student avatar variants — exact ports of the reference StudentAvatar SVGs. */
export function StudentAvatar({ variant = 0, size = 52 }: { variant?: number; size?: number }) {
  const gradientBg = ['#FEF3C7', '#F3E8FF', '#FCE7F3', '#DCFCE7'][variant % 4] ?? '#FEF3C7';

  if (variant % 4 === 1) {
    // Kameron: curly brown hair boy (orange shirt)
    return (
      <View style={[styles.avatarCircle, { width: size, height: size, backgroundColor: gradientBg }]}>
        <Svg viewBox="0 0 100 100" width={size} height={size}>
          {GRADIENT_DEFS}
          <Circle cx="50" cy="50" r="50" fill="#EFE8FC" />
          <Circle cx="34" cy="36" r="14" fill="#58311B" />
          <Circle cx="50" cy="30" r="15" fill="#58311B" />
          <Circle cx="66" cy="36" r="14" fill="#58311B" />
          <Path d="M20 100 C 20 78, 35 74, 50 74 C 65 74, 80 78, 80 100 Z" fill="#F97316" />
          <Rect x="43" y="62" width="14" height="15" rx="5" fill="#E5A480" />
          <Ellipse cx="50" cy="50" rx="22" ry="23" fill="#FDD7B8" />
          <Circle cx="28" cy="51" r="5" fill="#F5BF9B" />
          <Circle cx="72" cy="51" r="5" fill="#F5BF9B" />
          <Circle cx="37" cy="56" r="4" fill="#FFA5A5" opacity="0.5" />
          <Circle cx="63" cy="56" r="4" fill="#FFA5A5" opacity="0.5" />
          <Circle cx="41" cy="48" r="3.5" fill="#24140D" />
          <Circle cx="40" cy="46.5" r="1.2" fill="#FFF" />
          <Circle cx="59" cy="48" r="3.5" fill="#24140D" />
          <Circle cx="58" cy="46.5" r="1.2" fill="#FFF" />
          <Path d="M37 43 Q 41 40 45 43" stroke="#402313" strokeWidth="1.8" strokeLinecap="round" />
          <Path d="M55 43 Q 59 40 63 43" stroke="#402313" strokeWidth="1.8" strokeLinecap="round" />
          <Path d="M45 57 Q 50 62 55 57" stroke="#A83E2D" strokeWidth="2" strokeLinecap="round" />
          <Circle cx="42" cy="34" r="8" fill="#693B21" />
          <Circle cx="56" cy="34" r="8" fill="#693B21" />
          <Circle cx="50" cy="32" r="7" fill="#754226" />
        </Svg>
      </View>
    );
  }

  if (variant % 4 === 2) {
    // Alice: girl with dark bob (violet shirt)
    return (
      <View style={[styles.avatarCircle, { width: size, height: size, backgroundColor: gradientBg }]}>
        <Svg viewBox="0 0 100 100" width={size} height={size}>
          {GRADIENT_DEFS}
          <Circle cx="50" cy="50" r="50" fill="#FDF2F8" />
          <Ellipse cx="50" cy="52" rx="30" ry="32" fill="#3D2319" />
          <Path d="M22 100 C 22 80, 36 76, 50 76 C 64 76, 78 80, 78 100 Z" fill="#8B5CF6" />
          <Rect x="44" y="64" width="12" height="14" rx="4" fill="#E8AA87" />
          <Ellipse cx="50" cy="51" rx="20" ry="22" fill="#FED8BF" />
          <Circle cx="29" cy="52" r="4.5" fill="#F6BE9E" />
          <Circle cx="71" cy="52" r="4.5" fill="#F6BE9E" />
          <Circle cx="38" cy="57" r="4" fill="#FF8C8C" opacity="0.5" />
          <Circle cx="62" cy="57" r="4" fill="#FF8C8C" opacity="0.5" />
          <Ellipse cx="42" cy="49" rx="3" ry="4" fill="#20130D" />
          <Circle cx="41" cy="47" r="1.2" fill="#FFF" />
          <Ellipse cx="58" cy="49" rx="3" ry="4" fill="#20130D" />
          <Circle cx="57" cy="47" r="1.2" fill="#FFF" />
          <Path d="M45 58 Q 50 63 55 58" stroke="#B04030" strokeWidth="1.8" strokeLinecap="round" />
          <Path
            d="M30 46 C 30 33, 40 26, 50 26 C 60 26, 70 33, 70 46 C 66 38, 58 35, 50 35 C 42 35, 34 38, 30 46 Z"
            fill="#4F2D20"
          />
        </Svg>
      </View>
    );
  }

  if (variant % 4 === 3) {
    // Michael: spiky brown hair boy (blue shirt)
    return (
      <View style={[styles.avatarCircle, { width: size, height: size, backgroundColor: gradientBg }]}>
        <Svg viewBox="0 0 100 100" width={size} height={size}>
          {GRADIENT_DEFS}
          <Circle cx="50" cy="50" r="50" fill="#F0FDF4" />
          <Ellipse cx="50" cy="48" rx="28" ry="28" fill="#5A341E" />
          <Path d="M22 100 C 22 80, 36 75, 50 75 C 64 75, 78 80, 78 100 Z" fill="#3B82F6" />
          <Rect x="43" y="63" width="14" height="14" rx="5" fill="#E5A683" />
          <Ellipse cx="50" cy="50" rx="21" ry="22" fill="#FDD7B9" />
          <Circle cx="28" cy="51" r="4.5" fill="#F5BE9D" />
          <Circle cx="72" cy="51" r="4.5" fill="#F5BE9D" />
          <Circle cx="38" cy="56" r="4" fill="#FFA6A6" opacity="0.45" />
          <Circle cx="62" cy="56" r="4" fill="#FFA6A6" opacity="0.45" />
          <Circle cx="42" cy="48" r="3.2" fill="#20140D" />
          <Circle cx="41" cy="46.5" r="1.1" fill="#FFF" />
          <Circle cx="58" cy="48" r="3.2" fill="#20140D" />
          <Circle cx="57" cy="46.5" r="1.1" fill="#FFF" />
          <Path d="M46 58 Q 50 62 54 58" stroke="#B04030" strokeWidth="2" strokeLinecap="round" />
          <Path
            d="M31 43 C 33 30, 42 25, 50 25 C 58 25, 67 30, 69 43 C 63 36, 56 34, 50 34 C 44 34, 37 36, 31 43 Z"
            fill="#6B3E25"
          />
        </Svg>
      </View>
    );
  }

  // Default: brown hair, green shirt
  return (
    <View style={[styles.avatarCircle, { width: size, height: size, backgroundColor: gradientBg }]}>
      <Svg viewBox="0 0 100 100" width={size} height={size}>
        {GRADIENT_DEFS}
        <Circle cx="50" cy="50" r="50" fill="#FFFBEB" />
        <Ellipse cx="50" cy="48" rx="28" ry="29" fill="#4B2A18" />
        <Path d="M22 100 C 22 80, 36 75, 50 75 C 64 75, 78 80, 78 100 Z" fill="#10B981" />
        <Rect x="43" y="63" width="14" height="14" rx="5" fill="#E5A683" />
        <Ellipse cx="50" cy="50" rx="21" ry="22" fill="#FDD7B9" />
        <Circle cx="28" cy="51" r="4.5" fill="#F5BE9D" />
        <Circle cx="72" cy="51" r="4.5" fill="#F5BE9D" />
        <Circle cx="38" cy="56" r="4" fill="#FFA6A6" opacity="0.45" />
        <Circle cx="62" cy="56" r="4" fill="#FFA6A6" opacity="0.45" />
        <Circle cx="42" cy="48" r="3.2" fill="#20140D" />
        <Circle cx="41" cy="46.5" r="1.1" fill="#FFF" />
        <Circle cx="58" cy="48" r="3.2" fill="#20140D" />
        <Circle cx="57" cy="46.5" r="1.1" fill="#FFF" />
        <Path d="M46 58 Q 50 62 54 58" stroke="#B04030" strokeWidth="2" strokeLinecap="round" />
        <Path
          d="M31 43 C 33 30, 42 25, 50 25 C 58 25, 67 30, 69 43 C 63 36, 56 34, 50 34 C 44 34, 37 36, 31 43 Z"
          fill="#5C341F"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  haloWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircle: {
    borderRadius: 999,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
