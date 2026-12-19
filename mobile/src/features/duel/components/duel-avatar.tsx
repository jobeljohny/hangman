import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { FONT } from '@/theme';

/** Same hue as the web avatar for a uid, so a player looks the same on every screen and platform. */
function hueOf(uid: string): number {
  let h = 0;
  for (const ch of uid) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

/** A round badge with the player's initial in a colour derived from their uid. Decorative. */
export function DuelAvatar({ uid, name, size = 40 }: { uid: string; name: string; size?: number }) {
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.root, { width: size, height: size, borderRadius: size / 2, backgroundColor: `hsl(${hueOf(uid)}, 55%, 42%)` }]}>
      <AppText maxFontSizeMultiplier={1} style={[styles.initial, { fontSize: size * 0.5, lineHeight: size * 0.56 }]}>
        {(name[0] ?? '?').toUpperCase()}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'rgba(0,0,0,0.18)' },
  initial: { fontFamily: FONT.display, color: '#fff', paddingTop: 2, includeFontPadding: false },
});
