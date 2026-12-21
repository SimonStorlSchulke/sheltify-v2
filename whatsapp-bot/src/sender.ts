import { isPnUser, jidNormalizedUser, type WAMessageKey } from 'baileys';

/**
 * The same id for all group messages of one person. WhatsApp addresses group members by phone number or by an
 * anonymous LID, with or without device suffix, and not always the same way for every message of a person.
 * Own messages are recognized by WhatsApp itself and all get "me".
 */
export function senderId(key: WAMessageKey): string {
  if (key.fromMe) {
    return 'me';
  }
  const jids = [key.participant, key.participantAlt]
    .filter((jid): jid is string => !!jid)
    .map(jid => jidNormalizedUser(jid));
  return jids.find(jid => isPnUser(jid)) ?? jids[0] ?? 'unknown';
}

/** Rejects if the promise takes longer, so a request without answer can't block the bot. */
export function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what}: keine Antwort nach ${ms / 1000} s`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
