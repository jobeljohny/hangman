import { EncryptJWT, jwtDecrypt } from 'jose';
import { deriveKey } from './game-logic';

/**
 * WebSocket tickets. Browsers cannot set an Authorization header on a WebSocket, and the Worker must
 * know the uid *before* the upgrade to route it to the player's Durable Object. So the client trades
 * its Firebase ID token for a short-lived ticket over normal HTTP, then connects with `?ticket=`.
 * Encrypted (not just signed) with a key domain-separated from guest state tokens, so neither can be
 * used as the other.
 */
export const TICKET_TTL_S = 60;
const AUDIENCE = 'hangman-ws';

export async function issueTicket(uid: string, secret: string): Promise<string> {
  return new EncryptJWT({ uid })
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${TICKET_TTL_S}s`)
    .encrypt(await deriveKey(secret, 'ticket'));
}

/** Returns the uid, or throws when the ticket is invalid or expired. */
export async function verifyTicket(ticket: string, secret: string): Promise<string> {
  const { payload } = await jwtDecrypt(ticket, await deriveKey(secret, 'ticket'), {
    keyManagementAlgorithms: ['dir'],
    contentEncryptionAlgorithms: ['A256GCM'],
    audience: AUDIENCE,
  });
  const uid = payload['uid'];
  if (typeof uid !== 'string' || !uid || uid.length > 128) throw new Error('Malformed ticket');
  return uid;
}
