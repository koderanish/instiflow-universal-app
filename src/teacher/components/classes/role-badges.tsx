import { StyleSheet, View } from 'react-native';

import { Badge } from '@teacher/components/ui/badge';
import { roleBadgesFor } from '@teacher/features/classes/roles';
import { useT } from '@teacher/i18n';
import type { SchoolClass } from '@teacher/types/models';

/** "Class teacher" and/or "Subject: Maths" for one of the teacher's classes. */
export function RoleBadges({ schoolClass }: { schoolClass: SchoolClass }) {
  const t = useT();
  const badges = roleBadgesFor(schoolClass, t);
  if (badges.length === 0) return null;
  return (
    <View style={styles.row}>
      {badges.map((b) => (
        <Badge key={b.key} label={b.label} tone={b.tone} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 } });
