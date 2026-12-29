import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { layoutTransition } from '@teacher/motion/presets';
import { IconTile, type IconName, type Tone } from '@teacher/components/icon-tile';
import { BackButton } from '@teacher/components/ui/app-header';
import { Text } from '@teacher/components/ui/text';
import { SCHOOL } from '@shared/config/school';
import { env } from '@teacher/config/env';
import { buildMailto, buildTel, resolveSupportContact } from '@teacher/features/help/contact';
import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { useAuthStore } from '@teacher/stores/auth-store';
import { radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

const FAQ_IDS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

/** Help & Support: static FAQs that expand in place, plus contact and feedback through the phone's own mail and phone apps. */
export default function HelpScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const user = useAuthStore((state) => state.user);
  const [openId, setOpenId] = useState<number | null>(null);

  const school = user?.institution ?? null;
  const contact = resolveSupportContact(env.supportEmail, school);
  const contactTarget = contact.email ?? contact.phone;

  const open = (url: string) => {
    Linking.openURL(url).catch(() => Alert.alert(t('help.openFailed')));
  };

  const contactUrl = contact.email ? buildMailto(contact.email, t('help.contactSubject', { school: SCHOOL.name })) : contact.phone ? buildTel(contact.phone) : null;
  const feedbackUrl = contact.email
    ? buildMailto(contact.email, t('help.feedbackSubject', { school: SCHOOL.name }), t('help.feedbackBody', { name: user?.full_name ?? '', school: school?.name ?? '' }))
    : null;

  return (
    <CollapsingScreen title={t('help.title')} leading={<BackButton onBack={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))} />}>
      <Reveal index={0} style={styles.hero}>
        <View accessibilityElementsHidden importantForAccessibility="no" style={styles.bubble}>
          <View style={styles.bubbleDots}>
            <View style={styles.dot} />
            <View style={styles.dot} />
            <View style={styles.dot} />
          </View>
          <View style={styles.bubbleTail} />
        </View>
        <Text variant="title" style={styles.heading}>
          {t('help.heading')}
        </Text>
      </Reveal>

      <Text variant="title" style={styles.sectionTitle}>
        {t('help.faqs')}
      </Text>
      <View style={styles.rows}>
        {FAQ_IDS.map((id, index) => (
          <FaqItem
            key={id}
            index={index + 1}
            question={t(`help.faq.${id}.q`)}
            answer={t(`help.faq.${id}.a`)}
            expanded={openId === id}
            onToggle={() => setOpenId((current) => (current === id ? null : id))}
          />
        ))}
      </View>

      <View style={[styles.rows, styles.actions]}>
        {contactUrl ? (
          <ActionRow icon="mail" tone="warn" label={t('help.contact')} subtitle={contactTarget} onPress={() => open(contactUrl)} />
        ) : null}
        {feedbackUrl ? <ActionRow icon="paper-plane" tone="good" label={t('help.feedback')} subtitle={t('help.feedbackSubtitle')} onPress={() => open(feedbackUrl)} /> : null}
        {!contactUrl ? (
          <Text variant="caption" style={styles.noContact}>
            {t('help.noContact')}
          </Text>
        ) : null}
      </View>
    </CollapsingScreen>
  );
}

interface FaqItemProps {
  index: number;
  question: string;
  answer: string;
  expanded: boolean;
  onToggle: () => void;
}

function FaqItem({ index, question, answer, expanded, onToggle }: FaqItemProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Reveal index={index}>
      <Animated.View layout={layoutTransition} style={styles.faq}>
        <PressableScale accessibilityRole="button" accessibilityState={{ expanded }} scaleTo={0.985} style={styles.faqHeader} onPress={onToggle}>
          <Text variant="label" style={styles.question}>
            {question}
          </Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.faint} />
        </PressableScale>
        {expanded ? (
          <Text variant="caption" style={styles.answer}>
            {answer}
          </Text>
        ) : null}
      </Animated.View>
    </Reveal>
  );
}

interface ActionRowProps {
  icon: IconName;
  tone: Tone;
  label: string;
  subtitle: string | null;
  onPress: () => void;
}

function ActionRow({ icon, tone, label, subtitle, onPress }: ActionRowProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityRole="button" scaleTo={0.985} style={styles.row} onPress={onPress}>
      <View style={styles.rowLeft}>
        <IconTile icon={icon} tone={tone} size={38} />
        <View style={styles.rowText}>
          <Text variant="label">{label}</Text>
          {subtitle ? (
            <Text variant="caption" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.faint} />
    </PressableScale>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    hero: { alignItems: 'center', gap: spacing.lg, paddingTop: spacing.sm, marginBottom: spacing.lg },
    bubble: {
      width: 84,
      height: 72,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 6,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadow.card,
    },
    bubbleDots: { flexDirection: 'row', gap: 6 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.onAccent },
    bubbleTail: {
      position: 'absolute',
      bottom: -2,
      right: 10,
      width: 14,
      height: 14,
      borderRadius: 4,
      backgroundColor: colors.accent,
      transform: [{ rotate: '45deg' }],
    },
    heading: { textAlign: 'center' },
    sectionTitle: { fontSize: 18, marginBottom: spacing.md },
    rows: { gap: spacing.sm + 2 },
    actions: { marginTop: spacing.xl },
    faq: { backgroundColor: colors.card, borderRadius: radius.card, ...shadow.card },
    faqHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, padding: spacing.md + 2, minHeight: 52 },
    question: { flex: 1 },
    answer: { paddingHorizontal: spacing.md + 2, paddingBottom: spacing.md + 2 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: spacing.md + 2,
      backgroundColor: colors.card,
      borderRadius: radius.card,
      ...shadow.card,
    },
    rowLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 },
    rowText: { flex: 1, gap: 2 },
    noContact: { textAlign: 'center' },
  });
