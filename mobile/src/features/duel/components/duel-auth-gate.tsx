import { RefreshCw, ServerCrash, Swords } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { GoogleIcon } from '@/components/google-icon';
import { StateMessage } from '@/components/state-message';
import { useAuth } from '@/stores/auth';
import { SPACE, useAppTheme } from '@/theme';

/**
 * Duels are for signed-in players. Shown in place of the duel screens until then, so an invite link
 * opened by a guest still lands in the room after signing in. (Choosing a username is enforced by the
 * root layout's guard.)
 */
export function DuelAuthGate({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  const status = useAuth((s) => s.status);
  const signIn = useAuth((s) => s.signIn);
  const retryProfile = useAuth((s) => s.retryProfile);

  if (status === 'signedIn') return children;
  if (status === 'guest') {
    return (
      <StateMessage icon={Swords} message="Duels are for signed-in players: your wins are saved to your stats.">
        <Button label="Sign in with Google" variant="secondary" icon={<GoogleIcon size={20} />} onPress={() => void signIn()} />
      </StateMessage>
    );
  }
  if (status === 'profileError') {
    return (
      <StateMessage icon={ServerCrash} message="We couldn't load your profile.">
        <Button label="Try again" variant="secondary" icon={<RefreshCw size={18} color={colors.text} />} onPress={() => void retryProfile()} />
      </StateMessage>
    );
  }
  return <ActivityIndicator style={styles.loading} color={colors.accent} size="large" />;
}

const styles = StyleSheet.create({
  loading: { marginTop: SPACE[7] },
});
