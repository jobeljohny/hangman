import { router } from 'expo-router';
import { ChevronDown, Play } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { INSTRUCTIONS_INTRO, faqFor, instructionRules, type FaqItem } from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CONTENT_ICONS } from '@/components/content-icons';
import { RADIUS, SPACE, useAppTheme } from '@/theme';

const RULES = instructionRules('app');
const FAQ = faqFor('app');

/** "How to play": rules and FAQ (copy shared with the website's /instructions page). */
export default function InstructionsScreen() {
  const { colors } = useAppTheme();
  const card = { backgroundColor: colors.surface, borderColor: colors.border };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content}>
      <AppText color="textMuted" style={styles.intro}>
        {INSTRUCTIONS_INTRO}
      </AppText>

      {RULES.map((rule) => {
        const Icon = CONTENT_ICONS[rule.icon];
        return (
          <View key={rule.title} style={[styles.card, card]}>
            <Icon size={26} color={colors.accent} />
            <AppText variant="title" style={styles.ruleTitle}>
              {rule.title}
            </AppText>
            <AppText color="textMuted">{rule.text}</AppText>
          </View>
        );
      })}

      {/* Replace, so leaving the game returns to where "How to play" was opened from. */}
      <Button label="Start playing" icon={<Play size={20} color={colors.onAccent} fill={colors.onAccent} />} onPress={() => router.replace('/game')} />

      <AppText variant="title" style={styles.faqTitle} accessibilityRole="header">
        Frequently asked questions
      </AppText>
      {FAQ.map((item) => (
        <FaqRow key={item.q} item={item} />
      ))}
    </ScrollView>
  );
}

function FaqRow({ item }: { item: FaqItem }) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.card, styles.faq, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        android_ripple={{ color: colors.accentSoft }}
        style={styles.question}>
        <AppText variant="heading" style={styles.grow}>
          {item.q}
        </AppText>
        <ChevronDown size={20} color={colors.textMuted} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>
      {open && (
        <AppText color="textMuted" style={styles.answer}>
          {item.a}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE[4], paddingBottom: SPACE[7], gap: SPACE[3] },
  intro: { fontSize: 17, lineHeight: 26, marginBottom: SPACE[2] },
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE[4], gap: SPACE[2], overflow: 'hidden' },
  ruleTitle: { fontSize: 26, lineHeight: 30 },
  faqTitle: { fontSize: 30, lineHeight: 34, marginTop: SPACE[5] },
  faq: { padding: 0, gap: 0 },
  question: { flexDirection: 'row', alignItems: 'center', gap: SPACE[3], padding: SPACE[4], minHeight: 56 },
  grow: { flex: 1 },
  answer: { paddingHorizontal: SPACE[4], paddingBottom: SPACE[4] },
});
