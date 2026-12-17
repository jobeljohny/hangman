import * as InAppUpdates from 'expo-in-app-updates';
import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { confirmDialog } from '@/components/dialog';
import { IS_DEV_VARIANT } from '@/config/env';

/**
 * Google Play in-app updates. The release's update priority (set by scripts/play-upload.mjs, 0-5)
 * decides how the user is asked:
 *   priority 4-5 → immediate: Play's full-screen flow that blocks the app until it is installed
 *   priority 0-3 → flexible:  downloads in the background; we offer "Restart" once it is ready
 *
 * Checked at launch and whenever the app returns to the foreground. Only works for builds installed
 * from Play, so the dev variant skips it. Failures are ignored: an update check must never break the app.
 */
export function useAppUpdate() {
  const pathname = usePathname();
  // Read from listeners that must not re-subscribe when the route changes.
  const inGame = useRef(false);
  useEffect(() => {
    inGame.current = pathname === '/game';
  }, [pathname]);
  const flexibleOffered = useRef(false);
  const restartPrompted = useRef(false);
  const busy = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'android' || IS_DEV_VARIANT || __DEV__) return;

    const offerRestart = () => {
      // Never interrupt a round; the next foreground check offers it again.
      if (inGame.current || restartPrompted.current) return;
      restartPrompted.current = true;
      confirmDialog({
        title: 'Update ready',
        message: 'A new version of Hangman Online has been downloaded. Restart to finish updating.',
        confirmLabel: 'Restart',
        cancelLabel: 'Later',
        onConfirm: () => void InAppUpdates.completeUpdate().catch(() => {}),
      });
      // Allow a reminder later if they pick "Later".
      setTimeout(() => (restartPrompted.current = false), 60_000);
    };

    const check = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const info = await InAppUpdates.checkForUpdate();
        if (info.readyToInstall) return offerRestart();
        if (!info.updateAvailable && !info.updateInProgress) return;

        if (info.updateInProgress || (info.serverUpdateType === 'IMMEDIATE' && info.immediateAllowed)) {
          // Mandatory: Play's blocking screen. Shown again on every foreground until the user installs.
          await InAppUpdates.startUpdate(true);
        } else if (info.flexibleAllowed && !flexibleOffered.current) {
          // Optional: ask once per app session so it never nags.
          flexibleOffered.current = true;
          await InAppUpdates.startUpdate(false, { autoComplete: false });
        }
      } catch {
        // Not installed from Play, Play Services missing, offline: nothing to do.
      } finally {
        busy.current = false;
      }
    };

    const downloaded = InAppUpdates.addUpdateListener('updateDownloaded', offerRestart);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    void check();

    return () => {
      downloaded();
      appState.remove();
    };
  }, []);
}
