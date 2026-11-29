import { randomUUID } from 'expo-crypto';

/**
 * A version-4 UUID, for the client-generated ids the API treats as idempotency keys (ADR-005):
 * a report's submission id and a photo's upload key.
 *
 * The platform's own `randomUUID` is used when it answers. It does not in a Jest run and may not
 * on a platform without the native module, and an idempotency key that is `undefined` would make
 * every upload look like a retry of the one before it — so the fallback builds a version-4 UUID
 * here rather than leaving the key to chance.
 */
export function newUuid(): string {
  const platform = randomUUID();
  if (typeof platform === 'string' && platform !== '') return platform;

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}
