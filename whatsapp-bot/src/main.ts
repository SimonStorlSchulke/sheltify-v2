import makeWASocket, {
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  normalizeMessageContent,
  useMultiFileAuthState,
  type WAMessage,
  type WASocket,
} from 'baileys';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import { AnimalImages, animalRefName, type AnimalRef } from './animal-images.ts';
import { findAnimal, isPossibleNewAnimalName } from './animal-matcher.ts';
import { loadConfig } from './config.ts';
import { ImageAssigner } from './image-assigner.ts';
import { scaleImage } from './image-scaling.ts';
import { ProcessedMessages } from './processed-messages.ts';
import { SheltifyClient } from './sheltify-client.ts';

const listGroupsOnly = process.argv.includes('--list-groups');
const config = loadConfig(!listGroupsOnly);
const logger = pino({ level: process.env.LOG_LEVEL ?? 'warn' });

/** Messages that arrive later than this after being sent (bot was offline) are ignored. */
const MAX_MESSAGE_AGE_MS = 24 * 60 * 60_000;
/** How long after the last uploaded image of an animal the image section is added to its article. */
const ARTICLE_SECTION_DELAY_MS = 60_000;
/** Unknown names reload the animals at most this often, so normal chat messages don't flood the backend. */
const ANIMAL_RELOAD_INTERVAL_MS = 30_000;

const sheltify = new SheltifyClient(config.sheltifyUrl, config.sheltifyUser, config.sheltifyPassword);
await mkdir(config.dataDir, { recursive: true });
const processed = await ProcessedMessages.load(join(config.dataDir, 'processed-messages.json'));

let socket: WASocket | undefined;
let watchedGroups = new Set<string>();
const sentByBot = new Set<string>();
const seen = new Set<string>();
let lastAnimalReload = 0;
let queue: Promise<void> = Promise.resolve();

/** Uploads and article changes run one after another. */
function enqueue(task: () => Promise<void>) {
  queue = queue.then(task).catch(error => log(`Fehler: ${error}`));
}

const animalImages = new AnimalImages({ sheltify, sectionDelayMs: ARTICLE_SECTION_DELAY_MS, enqueue, log });

const assigner = new ImageAssigner<WAMessage, AnimalRef>({
  graceMs: config.graceMs,
  maxWaitMs: config.maxWaitMs,
  onAssigned: ({ image, animal }) => {
    enqueue(() => upload(image, animal));
  },
  onWaitingForName: image => {
    void react(image, '❓');
  },
  onExpired: image => {
    log(`Kein Tiername für Bild ${image.key.id} – nicht hochgeladen`);
    void react(image, '❌');
    void reply(image, 'Zu diesem Bild habe ich keinen Tiernamen gefunden, es wurde nicht hochgeladen.');
    void processed.add(image.key.id!);
  },
});
const assignTimer = setInterval(() => assigner.tick(), 5_000);

/** Finishes the running uploads and adds the waiting image sections before exiting. A second signal exits at once. */
async function shutdown() {
  process.once('SIGINT', () => process.exit(1));
  log('Beende: laufende Uploads und Bildersektionen werden noch abgeschlossen …');
  clearInterval(assignTimer);
  // uploads that finish meanwhile start new sections, so this repeats until nothing is left
  while (true) {
    animalImages.flushAll();
    const current = queue;
    await current;
    if (current === queue && !animalImages.hasWaitingSections()) {
      break;
    }
  }
  log('Beendet.');
  process.exit(0);
}
process.once('SIGINT', () => void shutdown());
process.once('SIGTERM', () => void shutdown());

if (!listGroupsOnly) {
  const user = await sheltify.login();
  const animals = await sheltify.getAnimals(true);
  log(`Bei sheltify angemeldet als ${user.Name} (${user.TenantID}), ${animals.length} Tiere geladen`);
}
await connect();

async function connect() {
  const { state, saveCreds } = await useMultiFileAuthState(join(config.dataDir, 'auth'));
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({ version, auth: state, logger, markOnlineOnConnect: false, syncFullHistory: false });
  socket = sock;

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      log('In WhatsApp unter "Verknüpfte Geräte" diesen QR-Code scannen:');
      qrcode.generate(qr, { small: true });
    }
    if (connection === 'open') {
      await onConnected(sock);
    }
    if (connection === 'close') {
      const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
      if (statusCode === DisconnectReason.loggedOut) {
        log(`WhatsApp hat das Gerät abgemeldet. Ordner ${join(config.dataDir, 'auth')} löschen und neu verbinden.`);
        process.exit(1);
      }
      log(`Verbindung getrennt (${statusCode ?? lastDisconnect?.error?.message}), verbinde neu …`);
      setTimeout(() => void connect(), statusCode === DisconnectReason.restartRequired ? 0 : 5_000);
    }
  });

  sock.ev.on('messages.upsert', ({ messages }) => {
    for (const message of messages) {
      handleMessage(message).catch(error => log(`Nachricht ${message.key.id} nicht verarbeitet: ${error}`));
    }
  });
}

async function onConnected(sock: WASocket) {
  const groups = Object.values(await sock.groupFetchAllParticipating());
  if (listGroupsOnly) {
    log('Gruppen dieses Kontos (Name oder ID in WHATSAPP_GROUPS eintragen):');
    for (const group of groups) {
      console.log(`  ${group.id}  ${group.subject}`);
    }
    process.exit(0);
  }

  watchedGroups = new Set(groups.filter(g => config.groups.includes(g.id) || config.groups.includes(g.subject)).map(g => g.id));
  const missing = config.groups.filter(name => !groups.some(g => g.id === name || g.subject === name));
  if (missing.length > 0) {
    log(`Gruppen nicht gefunden: ${missing.join(', ')}`);
  }
  log(`Verbunden, beobachte ${watchedGroups.size} Gruppe(n): ${groups.filter(g => watchedGroups.has(g.id)).map(g => g.subject).join(', ')}`);
}

async function handleMessage(message: WAMessage) {
  const { remoteJid, id } = message.key;
  if (!remoteJid || !id || !watchedGroups.has(remoteJid) || sentByBot.has(id) || processed.has(id) || seen.has(id)) {
    return;
  }
  seen.add(id);
  const sentAt = Number(message.messageTimestamp ?? 0) * 1000;
  if (Date.now() - sentAt > MAX_MESSAGE_AGE_MS) {
    return;
  }

  const content = normalizeMessageContent(message.message);
  if (!content) {
    return;
  }
  const senderKey = `${remoteJid}|${message.key.participant ?? (message.key.fromMe ? 'me' : 'unknown')}`;
  const image = content.imageMessage
    ?? (content.documentMessage?.mimetype?.startsWith('image/') ? content.documentMessage : undefined);

  if (image) {
    const animal = image.caption ? await animalRefIn(image.caption) : undefined;
    if (animal) {
      assigner.addImageWithName(senderKey, message, animal, sentAt);
    } else {
      assigner.addImage(senderKey, message, sentAt);
    }
    return;
  }

  const text = content.conversation ?? content.extendedTextMessage?.text;
  if (!text) {
    return;
  }
  const animal = await animalRefIn(text);
  if (animal) {
    assigner.addName(senderKey, animal, sentAt);
  }
}

/** The known animal the text names, or a new animal if the text looks like a name. */
async function animalRefIn(text: string): Promise<AnimalRef | undefined> {
  const animal = await animalNamedIn(text);
  if (animal) {
    return { animal };
  }
  return isPossibleNewAnimalName(text) ? { newName: text.trim() } : undefined;
}

async function animalNamedIn(text: string) {
  const animal = findAnimal(text, await sheltify.getAnimals());
  if (animal || Date.now() - lastAnimalReload < ANIMAL_RELOAD_INTERVAL_MS) {
    return animal;
  }
  lastAnimalReload = Date.now();
  return findAnimal(text, await sheltify.getAnimals(true));
}

async function upload(message: WAMessage, ref: AnimalRef) {
  const id = message.key.id!;
  try {
    const { animal, created } = await animalImages.resolve(ref);
    if (created) {
      await reply(message, `Neues Tier „${animal.Name}“ in sheltify angelegt (nicht veröffentlicht).`);
    }
    const original = await downloadMediaMessage(message, 'buffer', {}, {
      logger,
      reuploadRequest: msg => socket!.updateMediaMessage(msg),
    });
    const sentAt = new Date(Number(message.messageTimestamp ?? 0) * 1000);
    const date = sentAt.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' });
    const fileName = `whatsapp-${animal.Name}-${sentAt.toISOString().slice(0, 19).replace(/[:T]/g, '-')}-${id.slice(-6)}.jpg`;

    const media = await sheltify.uploadImage(await scaleImage(original), fileName, `${animal.Name} (WhatsApp ${date})`, animal.ID!, config.tags);
    await processed.add(id);
    animalImages.addUploadedImage(animal, media);
    log(`Bild ${id} bei ${animal.Name} hochgeladen (${media.ID})`);
    await react(message, '✅');
  } catch (error) {
    log(`Bild ${id} für ${animalRefName(ref)} konnte nicht hochgeladen werden: ${error}`);
    await react(message, '⚠️');
  }
}

async function react(message: WAMessage, emoji: string) {
  if (!config.reactions || !socket) {
    return;
  }
  try {
    await socket.sendMessage(message.key.remoteJid!, { react: { text: emoji, key: message.key } });
  } catch (error) {
    log(`Reaktion nicht gesendet: ${error}`);
  }
}

async function reply(message: WAMessage, text: string) {
  if (!config.replies || !socket) {
    return;
  }
  try {
    const sent = await socket.sendMessage(message.key.remoteJid!, { text }, { quoted: message });
    if (sent?.key.id) {
      sentByBot.add(sent.key.id);
    }
  } catch (error) {
    log(`Antwort nicht gesendet: ${error}`);
  }
}

function log(text: string) {
  console.log(`[${new Date().toLocaleTimeString('de-DE')}] ${text}`);
}
