import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { TextArea } from '@teacher/components/form/text-area';
import { Badge, BottomSheet, Button, Text } from '@teacher/components/ui';
import { useLocale, useT } from '@teacher/i18n';
import { monthShort } from '@teacher/i18n/names';
import { spacing, useStyles } from '@teacher/theme';
import { daysInRange, formatDateRange, statusTone, type LeaveRequest } from './model';

export interface LeaveSheetProps {
  item: LeaveRequest | null;
  onClose: () => void;
  onReview: (id: number, status: 'approved' | 'rejected', remark: string | null) => void;
  /** True while a review mutation is in flight — locks both buttons. */
  busy?: boolean;
}

const REMARK_LIMIT = 300;

/** Details of one leave request, with Approve / Reject (and an optional remark) while it is pending. */
export function LeaveSheet({ item, onClose, onReview, busy = false }: LeaveSheetProps) {
  return (
    <BottomSheet visible={item !== null} onClose={onClose}>
      {item ? <LeaveSheetBody key={item.id} item={item} onReview={onReview} busy={busy} /> : null}
    </BottomSheet>
  );
}

function LeaveSheetBody({ item, onReview, busy }: Pick<LeaveSheetProps, 'onReview'> & { item: LeaveRequest; busy: boolean }) {
  const t = useT();
  const locale = useLocale();
  const styles = useStyles(createStyles);
  const [remark, setRemark] = useState('');
  const pending = item.status === 'pending';
  const days = daysInRange(item.fromDate, item.toDate);
  const range = formatDateRange(item.fromDate, item.toDate, (m) => monthShort(locale, m));

  const submit = (status: 'approved' | 'rejected') => onReview(item.id, status, remark.trim() || null);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.body}>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text variant="title" numberOfLines={2}>
            {item.studentName || t('leave.studentFallback')}
          </Text>
          {item.className ? <Text variant="caption">{item.className}</Text> : null}
        </View>
        <Badge label={t(`leave.status.${item.status}`)} tone={statusTone(item.status)} />
      </View>

      <View style={styles.fact}>
        <Text variant="caption">{t('leave.dates')}</Text>
        <Text variant="label">{`${range} · ${t('leave.days', { count: days })}`}</Text>
      </View>
      <View style={styles.fact}>
        <Text variant="caption">{t('leave.reason')}</Text>
        <Text>{item.reason ?? t('leave.noReason')}</Text>
      </View>

      {pending ? (
        <>
          <TextArea label={t('leave.remarkLabel')} placeholder={t('leave.remarkPlaceholder')} value={remark} onChangeText={setRemark} maxLength={REMARK_LIMIT} />
          <View style={styles.actions}>
            <Button label={t('leave.approve')} icon="checkmark" fullWidth onPress={() => submit('approved')} loading={busy} disabled={busy} />
            <Button label={t('leave.reject')} icon="close" variant="danger" fullWidth onPress={() => submit('rejected')} loading={busy} disabled={busy} />
          </View>
        </>
      ) : item.remark ? (
        <View style={styles.fact}>
          <Text variant="caption">{t('leave.remark')}</Text>
          <Text>{item.remark}</Text>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const createStyles = () =>
  StyleSheet.create({
    body: { gap: spacing.lg },
    headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
    headerText: { flex: 1, gap: 2 },
    fact: { gap: spacing.xs },
    actions: { gap: spacing.md },
  });
