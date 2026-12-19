import type { ChannelEnd } from '../game/realtime-channel';

/** What to tell the player when a duel command or join is refused (shared by web and mobile). */
export function duelErrorMessage(code: string | undefined): string {
  switch (code) {
    case 'ROOM_NOT_FOUND':
      return "This room doesn't exist or has expired.";
    case 'ROOM_FULL':
      return 'This room is full (5 players max).';
    case 'ROOM_LOCKED':
      return 'This duel has already started.';
    case 'NOT_HOST':
      return 'Only the host can do that.';
    case 'NOT_ENOUGH_PLAYERS':
      return 'You need at least 2 players to start.';
    case 'INVALID_ROUNDS':
      return 'Pick 3 or 5 rounds.';
    case 'PROFILE_REQUIRED':
      return 'Choose a username before you duel.';
    case 'NO_MOVIES':
      return 'No movies are available right now. Please try again later.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

/** Why a duel screen closed, for the "room closed" state. Null when the player chose to leave. */
export function duelEndMessage(reason: ChannelEnd, error?: string): string | null {
  switch (reason) {
    case 'left':
      return null;
    case 'replaced':
      return 'You opened this duel in another tab or device.';
    case 'deleted':
      return 'Your account was deleted.';
    case 'unsupported':
      return 'Please update the app to play duels.';
    case 'room-closed':
      return error ? duelErrorMessage(error) : 'This room has closed.';
    default:
      return 'Lost the connection to the room.';
  }
}
