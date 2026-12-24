import { StyleSheet, View } from 'react-native';

import { Skeleton } from '@teacher/components/ui/skeleton';
import { radius, spacing, useStyles, type Theme } from '@teacher/theme';

/** Shape of the hero card and the timeline while the timetable loads. Shows no made-up content. */
export function TodaySkeleton() {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.wrap} accessibilityRole="progressbar">
      <View style={styles.hero}>
        <Skeleton width={80} height={12} />
        <Skeleton width="60%" height={30} />
        <Skeleton width="40%" height={16} />
        <Skeleton height={60} />
      </View>
      <View style={styles.rows}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.row}>
            <Skeleton width={44} height={14} />
            <View style={styles.lines}>
              <Skeleton width="55%" height={14} />
              <Skeleton width="35%" height={12} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    wrap: { gap: spacing.xl },
    hero: { gap: spacing.md, padding: spacing.xl, borderRadius: radius.hero, backgroundColor: colors.card },
    rows: { gap: spacing.lg, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.card },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
    lines: { flex: 1, gap: spacing.sm },
  });
