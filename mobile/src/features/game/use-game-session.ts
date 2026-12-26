import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import {
  GameSession,
  ROUND_SECONDS,
  gameSocketUrl,
  guestSocketUrl,
  type GameEvent,
  type GuestRealtimeDeps,
  type RealtimeDeps,
} from '@hangman/shared';

import { ENV } from '@/config/env';
import { api } from '@/services/api';
import { canPlay, useAuth } from '@/stores/auth';

const TICK_MS = 250;

/** Resolves once the auth session is restored (so a launch doesn't start a signed-in player as a guest). */
function waitUntilReady(): Promise<void> {
  return new Promise((resolve) => {
    if (canPlay(useAuth.getState().status)) return resolve();
    const unsubscribe = useAuth.subscribe((s) => {
      if (canPlay(s.status)) {
        unsubscribe();
        resolve();
      }
    });
  });
}

/** Signed-in runs play over the game WebSocket (the session falls back to HTTP by itself). */
const realtime: RealtimeDeps = {
  enabled: () => useAuth.getState().status === 'signedIn',
  getTicket: () => api.getGameTicket(),
  url: (ticket) => gameSocketUrl(ENV.apiUrl, ticket),
  createSocket: (url) => new WebSocket(url),
};

/** Guests play over their own socket too: a guess is a socket frame, not an HTTP request. */
const guestRealtime: GuestRealtimeDeps = {
  url: () => guestSocketUrl(ENV.apiUrl),
  createSocket: (url) => new WebSocket(url),
};

/**
 * One game session per mounted game screen (see `GameSession` in @hangman/shared for the rules).
 * Returns the session's state plus a wall-clock countdown; when it runs out the session reports the
 * timeout. Because the countdown is derived from a deadline, it is also correct after the app was
 * backgrounded (JS timers pause there): the first tick after resuming expires the round if needed.
 */
export function useGameSession(onEvent: (event: GameEvent) => void) {
  const [session] = useState(() => new GameSession({ api, realtime, guestRealtime, waitUntilReady }));
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const handleEvent = useEffectEvent(onEvent);

  useEffect(() => {
    const off = session.onEvent((event) => handleEvent(event));
    void session.start();
    return () => {
      off();
      session.dispose();
    };
  }, [session]);

  // Sockets die in the background: disconnect quietly there, reconnect and resync on return.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => session.setForeground(state === 'active'));
    return () => sub.remove();
  }, [session]);

  const total = snapshot.view?.roundSeconds ?? ROUND_SECONDS;
  const [secondsLeft, setSecondsLeft] = useState(total);
  const { deadline } = snapshot;

  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      const msLeft = deadline - Date.now();
      setSecondsLeft(Math.max(0, Math.ceil(msLeft / 1000)));
      if (msLeft <= 0) void session.expire();
    };
    tick();
    const id = setInterval(tick, TICK_MS);
    return () => clearInterval(id);
  }, [deadline, session]);

  return { session, ...snapshot, secondsLeft, totalSeconds: total };
}
