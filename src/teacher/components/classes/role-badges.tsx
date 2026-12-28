import { StyleSheet, View } from 'react-native';

import { Badge } from '@teacher/components/ui/badge';
import { roleBadgesFor, sectionRoleBadgeFor, type AssignedClassGroup } from '@teacher/features/classes/roles';
import { useT } from '@teacher/i18n';
import type { SchoolClass } from '@teacher/types/models';

/** Role badge(s) for a class, or for the tapped section when a group is given. */
export function RoleBadges({ schoolClass, group }: { schoolClass: SchoolClass; group?: AssignedClassGroup | null }) {
  const t = useT();
  const badges = group ? [sectionRoleBadgeFor(group, t)] : roleBadgesFor(schoolClass, t);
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
