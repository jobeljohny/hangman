import { router } from 'expo-router';
import { ChevronDown, Clapperboard, Play } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import {
  DEMO_CLUE,
  DEMO_FRAMES,
  DEMO_FRAME_MS,
  DEMO_HOLD_MS,
  DEMO_STATIC_FRAME,
  HOW_TO_TAGLINE,
  MAX_LIVES,
  PERKS,
  PERKS_TITLE,
  faqFor,
  instructionSteps,
  type FaqItem,
  type InstructionStep,
} from '@hangman/shared';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CONTENT_ICONS } from '@/components/content-icons';
import { HangmanFigure } from '@/features/game/components/hangman-figure';
import { WordDisplay } from '@/features/game/components/word-display';
import { FONT, RADIUS, SPACE, useAppTheme } from '@/theme';

const STEPS = instructionSteps('app');
const FAQ = faqFor('app');

/** "How to play": a looping demo round, four short steps, perks and the FAQ (copy shared with the website). */
export default function InstructionsScreen() {
  const { colors } = useAppTheme();

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content}>
      <AppText color="textMuted" style={styles.tagline}>
        {HOW_TO_TAGLINE}
      </AppText>

      <Demo />

      <View style={styles.steps}>
        {STEPS.map((step, i) => (
          <Step key={step.title} step={step} n={i + 1} />
        ))}
      </View>

      <View style={styles.perks}>
        <AppText variant="title" style={styles.perksTitle} accessibilityRole="header">
          {PERKS_TITLE}
        </AppText>
        <View style={styles.chips}>
          {PERKS.map((perk) => {
            const Icon = CONTENT_ICONS[perk.icon];
            return (
              <View key={perk.label} style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Icon size={15} color={colors.accent} />
                <AppText variant="label" style={styles.chipText}>
                  {perk.label}
                </AppText>
              </View>
            );
          })}
        </View>
      </View>

      {/* Replace, so leaving the game returns to where "How to play" was opened from. */}
      <Button label="Start playing" icon={<Play size={20} color={colors.onAccent} fill={colors.onAccent} />} onPress={() => router.replace('/game')} />

      <AppText variant="title" style={styles.faqTitle} accessibilityRole="header">
        Still curious?
      </AppText>
      <View>
        {FAQ.map((item, i) => (
          <FaqRow key={item.q} item={item} last={i === FAQ.length - 1} />
        ))}
      </View>
    </ScrollView>
  );
}

/** A scripted round of "Titanic", looping. Decorative: the steps say the same thing in words. */
function Demo() {
  const { colors } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(DEMO_STATIC_FRAME);

  useEffect(() => {
    if (reduceMotion) return;
    let timer: ReturnType<typeof setTimeout>;
    const next = (i: number) => {
      setIndex(i);
      const last = i === DEMO_FRAMES.length - 1;
      timer = setTimeout(() => next(last ? 0 : i + 1), last ? DEMO_HOLD_MS : DEMO_FRAME_MS);
    };
    next(0);
    return () => clearTimeout(timer);
  }, [reduceMotion]);

  const frame = DEMO_FRAMES[index]!;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.demo, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <HangmanFigure wrong={frame.wrong} max={MAX_LIVES} size={84} />
      <WordDisplay template={frame.template} flash={null} />
      <View style={[styles.clue, { backgroundColor: colors.surfaceSunken }]}>
        <Clapperboard size={13} color={colors.accent} />
        <AppText color="textMuted" style={styles.clueText}>
          {DEMO_CLUE}
        </AppText>
      </View>
      <Animated.View key={index} entering={reduceMotion ? undefined : FadeInDown.duration(250)} style={styles.caption}>
        {frame.guess && (
          <View style={[styles.kbd, { backgroundColor: frame.hit ? colors.successSoft : colors.dangerSoft }]}>
            <AppText style={[styles.kbdText, { color: frame.hit ? colors.success : colors.danger }]}>
              {frame.guess.toUpperCase()}
            </AppText>
          </View>
        )}
        <AppText variant="label" style={styles.captionText}>
          {frame.caption}
        </AppText>
      </Animated.View>
    </View>
  );
}

function Step({ step, n }: { step: InstructionStep; n: number }) {
  const { colors } = useAppTheme();
  return (
    <View accessible style={[styles.step, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.num, { backgroundColor: colors.accent }]}>
        <AppText color="onAccent" style={styles.numText}>
          {n}
        </AppText>
      </View>
      <View style={styles.grow}>
        <AppText variant="title" style={styles.stepTitle}>
          {step.title}
        </AppText>
        <AppText color="textMuted" variant="label" style={styles.stepText}>
          {step.text}
        </AppText>
        <AppText color="accent" variant="caption" style={styles.quip}>
          {step.quip}
        </AppText>
      </View>
    </View>
  );
}

function FaqRow({ item, last }: { item: FaqItem; last: boolean }) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.faq, { borderTopColor: colors.border }, last && { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.question}>
        <AppText variant="heading" style={styles.grow}>
          {item.q}
        </AppText>
        <ChevronDown size={20} color={colors.accent} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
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
  content: { padding: SPACE[4], paddingBottom: SPACE[7], gap: SPACE[4] },
  tagline: { fontSize: 16, lineHeight: 23 },
  grow: { flex: 1, minWidth: 0 },

  demo: { alignItems: 'center', gap: SPACE[3], padding: SPACE[4], borderWidth: 1, borderRadius: RADIUS.lg },
  clue: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 4, borderRadius: RADIUS.pill },
  clueText: { fontSize: 12, fontWeight: '600' },
  caption: { flexDirection: 'row', alignItems: 'center', gap: SPACE[2], minHeight: 32 },
  captionText: { flexShrink: 1, fontWeight: '600', textAlign: 'center' },
  kbd: { width: 30, height: 30, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center' },
  kbdText: { fontFamily: FONT.display, fontSize: 18, lineHeight: 22 },

  steps: { gap: SPACE[3] },
  step: { flexDirection: 'row', gap: SPACE[3], padding: SPACE[3], paddingRight: SPACE[4], borderWidth: 1, borderRadius: RADIUS.lg },
  num: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  numText: { fontFamily: FONT.display, fontSize: 18, lineHeight: 22 },
  stepTitle: { fontSize: 22, lineHeight: 26 },
  stepText: { marginTop: 2 },
  quip: { marginTop: SPACE[1], fontStyle: 'italic' },

  perks: { alignItems: 'center', gap: SPACE[3], marginTop: SPACE[2] },
  perksTitle: { fontSize: 24, lineHeight: 28, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE[2] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderRadius: RADIUS.pill },
  chipText: { fontWeight: '600', fontSize: 13 },

  faqTitle: { fontSize: 28, lineHeight: 32, marginTop: SPACE[4] },
  faq: { borderTopWidth: StyleSheet.hairlineWidth },
  question: { flexDirection: 'row', alignItems: 'center', gap: SPACE[3], paddingVertical: SPACE[4], minHeight: 56 },
  answer: { paddingBottom: SPACE[4] },
});
