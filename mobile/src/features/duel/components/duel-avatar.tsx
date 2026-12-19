import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { FONT } from '@/theme';

/** Same hue as the web avatar for a uid, so a player looks the same on every screen and platform. */
function hueOf(uid: string): number {
  let h = 0;
  for (const ch of uid) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

/** A round badge with the player's initial on a shaded disc in a colour derived from their uid. Decorative. */
export function DuelAvatar({ uid, name, size = 40 }: { uid: string; name: string; size?: number }) {
  const hue = hueOf(uid);
  const id = useId().replace(/:/g, '');
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.root, { width: size, height: size, borderRadius: size / 2, backgroundColor: `hsl(${hue}, 58%, 42%)` }]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0.2" y1="0" x2="0.8" y2="1">
            <Stop offset="0" stopColor={`hsl(${hue}, 62%, 56%)`} />
            <Stop offset="1" stopColor={`hsl(${hue}, 58%, 34%)`} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
      <AppText maxFontSizeMultiplier={1} style={[styles.initial, { fontSize: size * 0.5, lineHeight: size * 0.56 }]}>
        {(name[0] ?? '?').toUpperCase()}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initial: {
    fontFamily: FONT.display,
    color: '#fff',
    paddingTop: 2,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
