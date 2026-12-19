import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { DuelSession, duelSocketUrl, secondsLeft as secondsUntil, type DuelEvent } from '@hangman/shared';

import { ENV } from '@/config/env';
import { api } from '@/services/api';

const TICK_MS = 250;

function createSession(code: string, uid: string) {
  return new DuelSession({
    uid,
    getTicket: () => api.getGameTicket(),
    url: (ticket) => duelSocketUrl(ENV.apiUrl, code, ticket),
    createSocket: (url) => new WebSocket(url),
  });
}

/**
 * One duel room per mounted room screen (see `DuelSession` in @hangman/shared). Joins on mount,
 * disconnects quietly in the background and resyncs on return (the duel keeps running on the server),
 * and leaves the room when unmounted in the lobby or on the final screen.
 * `restart` opens a fresh session after the connection failed for good.
 */
export function useDuelSession(code: string, uid: string, onEvent: (event: DuelEvent) => void) {
  const [session, setSession] = useState(() => createSession(code, uid));
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const handleEvent = useEffectEvent(onEvent);

  useEffect(() => {
    const off = session.onEvent((event) => handleEvent(event));
    void session.connect();
    const sub = AppState.addEventListener('change', (state) => session.setForeground(state === 'active'));
    return () => {
      sub.remove();
      off();
      // Closing the screen in the lobby or on the final screen leaves the room (so the host role and the
      // free slot pass on at once). Mid-duel the screen asks first, and leaves through `leave()` itself.
      const { room, end } = session.getSnapshot();
      if (!end && (room?.phase === 'lobby' || room?.phase === 'final')) session.leave();
      session.dispose();
    };
  }, [session]);

  // Wall-clock countdown from the clock-corrected deadline (also right after the app was backgrounded).
  const { deadline } = snapshot;
  const [secondsLeft, setSecondsLeft] = useState(() => secondsUntil(deadline, Date.now()));
  useEffect(() => {
    const tick = () => setSecondsLeft(secondsUntil(deadline, Date.now()));
    tick();
    if (deadline === null) return;
    const id = setInterval(tick, TICK_MS);
    return () => clearInterval(id);
  }, [deadline]);

  const restart = () => setSession(createSession(code, uid));

  return { session, ...snapshot, secondsLeft, restart };
}
