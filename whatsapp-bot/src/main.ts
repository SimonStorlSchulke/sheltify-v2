import makeWASocket, {
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  generateMessageIDV2,
  normalizeMessageContent,
  proto,
  useMultiFileAuthState,
  WAMessageStubType,
  type WAMessage,
  type WASocket,
} from 'baileys';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import { AnimalImages, animalRefName, type AnimalRef, type SectionResult } from './animal-images.ts';
import { findAnimal, isPossibleNewAnimalName, namesSeveralAnimals, normalizeName } from './animal-matcher.ts';
import { loadConfig } from './config.ts';
import { ImageAssigner, type SentName } from './image-assigner.ts';
import { scaleImage } from './image-scaling.ts';
import { ProcessedMessages } from './processed-messages.ts';
import { senderId, withTimeout } from './sender.ts';
import { SheltifyClient } from './sheltify-client.ts';

const listGroupsOnly = process.argv.includes('--list-groups');
const config = loadConfig(!listGroupsOnly);
const logger = pino({ level: process.env.LOG_LEVEL ?? 'warn' });

/** Messages that arrive later than this after being sent (bot was offline) are ignored. */
const MAX_MESSAGE_AGE_MS = 24 * 60 * 60_000;
/** How long after the last uploaded image of an animal the image section is added to its article. */
const ARTICLE_SECTION_DELAY_MS = 60_000;
/** A queued upload or article change that takes longer is given up, so it can't block the ones after it. */
const TASK_TIMEOUT_MS = 3 * 60_000;
const WHATSAPP_TIMEOUT_MS = 30_000;
const RETRY_DELAY_MS = 5_000;
/** Unknown names reload the animals at most this often, so normal chat messages don't flood the backend. */
const ANIMAL_RELOAD_INTERVAL_MS = 30_000;

const sheltify = new SheltifyClient(config.sheltifyUrl, config.sheltifyUser, config.sheltifyPassword);
await mkdir(config.dataDir, { recursive: true });
const processed = await ProcessedMessages.load(join(config.dataDir, 'processed-messages.json'));

let socket: WASocket | undefined;
let watchedGroups = new Set<string>();
const sentByBot = new Set<string>();
const seen = new Set<string>();
/** HD copies, which WhatsApp sends as separate messages, by the id of the image they belong to. */
const hdCopies = new Map<string, WAMessage>();
/** Image each question of the bot is about, by the id of the question. */
const questions = new Map<string, string>();
/** Messages are handled one after another, as their order decides about the animal of an image. */
let inbox: Promise<void> = Promise.resolve();
let lastAnimalReload = 0;
let queue: Promise<void> = Promise.resolve();

/** Uploads and article changes run one after another. */
function enqueue(task: () => Promise<void>) {
  queue = queue
    .then(() => withTimeout(task(), TASK_TIMEOUT_MS, 'Upload oder Artikeländerung'))
    .catch(error => log(`Fehler: ${error}`));
}

const animalImages = new AnimalImages<WAMessage>({
  sheltify,
  sectionDelayMs: ARTICLE_SECTION_DELAY_MS,
  enqueue,
  log,
  onSectionResult: reportSection,
});

function animalUrl(animalId: string): string {
  return `${config.adminUrl}/tiere/${animalId}`;
}

/** Tells each group whose images were added to an article, as answer to the last of its images. */
async function reportSection({ animal, sources, articleCreated, error }: SectionResult<WAMessage>) {
  const byGroup = Map.groupBy(sources, message => message.key.remoteJid!);
  for (const messages of byGroup.values()) {
    const count = messages.length === 1 ? '1 Bild' : `${messages.length} Bilder`;
    const name = animal?.Name ?? 'dem Tier';
    const text = error
      ? `⚠️ ${count} von ${name} sind hochgeladen, konnten aber nicht in den Artikel eingefügt werden.`
      : `📰 ${count} in den ${articleCreated ? 'neu angelegten ' : ''}Artikel von ${name} eingefügt.`;
    await reply(messages.at(-1)!, animal ? `${text}\n${animalUrl(animal.ID!)}` : text);
  }
}

const assigner = new ImageAssigner<WAMessage, AnimalRef>({
  quietMs: config.quietMs,
  maxWaitMs: config.maxWaitMs,
  onAssigned: ({ image, animal }) => {
    enqueue(() => upload(image, animal));
  },
  onWaitingForName: images => {
    images.forEach(image => void react(image, '❓'));
  },
  onUnclear: images => {
    log(`${images.length} Bild(er) ohne eindeutigen Tiernamen`);
    images.forEach(image => void react(image, '❓'));
    void ask(images.at(-1)!, 'Bei den Bildern mit ❓ ist nicht eindeutig, welches Tier sie zeigen. Bitte auf ein Bild jeder Galerie mit dem Namen antworten.');
  },
  onExpired: images => {
    log(`Kein Tiername für ${images.length} Bild(er) – nicht hochgeladen`);
    for (const image of images) {
      void react(image, '❌');
      void processed.add(image.key.id!);
      hdCopies.delete(image.key.id!);
    }
    void reply(images.at(-1)!, 'Zu den Bildern mit ❌ habe ich keinen eindeutigen Tiernamen gefunden, sie wurden nicht hochgeladen. Bitte noch einmal mit Namen schicken.');
  },
});
const assignTimer = setInterval(() => receive(async () => assigner.tick()), 2_000);

function receive(task: () => Promise<void>) {
  inbox = inbox.then(task).catch(error => log(`Nachricht nicht verarbeitet: ${error}`));
}

/** Finishes the running uploads and adds the waiting image sections before exiting. A second signal exits at once. */
async function shutdown() {
  process.once('SIGINT', () => process.exit(1));
  log('Beende: laufende Uploads und Bildersektionen werden noch abgeschlossen …');
  clearInterval(assignTimer);
  await inbox;
  assigner.tick(true);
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

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      log('In WhatsApp unter "Verknüpfte Geräte" diesen QR-Code scannen:');
      qrcode.generate(qr, { small: true });
    }
    if (connection === 'open') {
      // in the inbox, so messages that arrived while the bot was offline wait until the watched groups are known
      receive(() => loadGroups(sock));
    }
    if (connection === 'close') {
      const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
      if (statusCode === DisconnectReason.loggedOut) {
        log(`WhatsApp hat das Gerät abgemeldet. Ordner ${join(config.dataDir, 'auth')} löschen und neu verbinden.`);
        process.exit(1);
      }
      log(`Verbindung getrennt (${statusCode ?? lastDisconnect?.error?.message}), verbinde neu …`);
      setTimeout(() => void reconnect(), statusCode === DisconnectReason.restartRequired ? 0 : RETRY_DELAY_MS);
    }
  });

  sock.ev.on('messages.upsert', ({ messages }) => {
    for (const message of messages) {
      receive(() => handleMessage(message));
    }
  });
}

async function reconnect() {
  try {
    await connect();
  } catch (error) {
    log(`Verbindung fehlgeschlagen: ${error}`);
    setTimeout(() => void reconnect(), RETRY_DELAY_MS);
  }
}

async function loadGroups(sock: WASocket) {
  let groups;
  try {
    groups = Object.values(await withTimeout(sock.groupFetchAllParticipating(), WHATSAPP_TIMEOUT_MS, 'Gruppen laden'));
  } catch (error) {
    log(`Gruppen nicht geladen: ${error}`);
    // a closed connection loads them again when it is open
    if (sock === socket) {
      setTimeout(() => sock === socket && receive(() => loadGroups(sock)), RETRY_DELAY_MS);
    }
    return;
  }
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
  const sentAt = Number(message.messageTimestamp ?? 0) * 1000;
  if (Date.now() - sentAt > MAX_MESSAGE_AGE_MS) {
    return;
  }

  const senderKey = `${remoteJid}|${senderId(message.key)}`;
  if (message.messageStubType === WAMessageStubType.CIPHERTEXT) {
    // WhatsApp sends the message again with the same id
    assigner.addMissing(senderKey, id, sentAt);
    return;
  }
  const content = normalizeMessageContent(message.message);
  if (!content) {
    return;
  }
  seen.add(id);
  if (content.albumMessage) {
    log(`Galerie ${shortId(id)} mit ${content.albumMessage.expectedImageCount ?? '?'} Bildern von ${senderId(message.key)}`);
    assigner.addAlbum(senderKey, id, sentAt);
    assigner.drop(senderKey, id);
    return;
  }
  const sender = message.pushName || senderId(message.key);
  const image = content.imageMessage
    ?? (content.documentMessage?.mimetype?.startsWith('image/') ? content.documentMessage : undefined);

  if (image) {
    const { messageAssociation } = { ...content.messageContextInfo, ...message.message?.messageContextInfo };
    const parentId = messageAssociation?.parentMessageKey?.id ?? undefined;
    const { AssociationType } = proto.MessageAssociation;
    const type = messageAssociation?.associationType;
    if (parentId && (type === AssociationType.HD_IMAGE_DUAL_UPLOAD || type === AssociationType.ORIGINAL_IMAGE_DUAL_UPLOAD)) {
      hdCopies.set(parentId, message);
      assigner.drop(senderKey, id);
      return;
    }
    const caption = image.caption ? await nameIn(image.caption) : undefined;
    log(`Bild von ${sender}${type === AssociationType.MEDIA_ALBUM && parentId ? ` aus Galerie ${shortId(parentId)}` : ''}${caption ? ` mit Bildunterschrift: ${describe(caption)}` : ''}`);
    assigner.addImage(senderKey, id, message, sentAt, {
      albumId: type === AssociationType.MEDIA_ALBUM ? parentId : undefined,
      caption,
    });
    return;
  }

  const text = content.conversation ?? content.extendedTextMessage?.text;
  if (!text) {
    assigner.drop(senderKey, id);
    return;
  }
  const name = await nameIn(text);

  const context = content.extendedTextMessage?.contextInfo;
  const askedImageId = context?.stanzaId ? questions.get(context.stanzaId) : undefined;
  const answeredImageId = askedImageId ?? (context?.quotedMessage && isImage(context.quotedMessage) ? context.stanzaId : undefined);
  if (answeredImageId) {
    assigner.drop(senderKey, id);
    if (name?.animal) {
      answerImage(message, answeredImageId, name);
    }
    return;
  }

  if (name) {
    log(`Name von ${sender}: ${describe(name)}`);
    assigner.addName(senderKey, id, name, sentAt);
  } else {
    assigner.drop(senderKey, id);
  }
}

function shortId(id: string): string {
  return id.slice(-6);
}

function isImage(quoted: proto.IMessage): boolean {
  const content = normalizeMessageContent(quoted);
  return !!content?.imageMessage || !!content?.documentMessage?.mimetype?.startsWith('image/');
}

function answerImage(message: WAMessage, imageId: string, name: SentName<AnimalRef>) {
  const result = assigner.answer(imageId, name);
  log(`Antwort auf Bild ${imageId}: ${describe(name)} (${result})`);
  if (result !== 'assigned' && name.known) {
    void reply(message, 'Dieses Bild ist schon verarbeitet. Bitte die Zuordnung in sheltify ändern oder das Bild noch einmal schicken.');
  }
}

function describe({ animal }: SentName<AnimalRef>): string {
  if (!animal) {
    return 'nicht eindeutig';
  }
  return 'animal' in animal ? animal.animal.Name : `„${animal.newName}“ (neues Tier)`;
}

/** The known animal the text names, or a new animal if the text looks like a name. */
async function nameIn(text: string): Promise<SentName<AnimalRef> | undefined> {
  try {
    const animal = await animalNamedIn(text);
    if (animal) {
      return { animal: { animal }, id: animal.ID!, known: true };
    }
    if (namesSeveralAnimals(text, await sheltify.getAnimals())) {
      return { animal: undefined, id: '', known: false };
    }
  } catch (error) {
    log(`Tiere nicht geladen: ${error}`);
    return { animal: undefined, id: '', known: false };
  }
  return isPossibleNewAnimalName(text) ? { animal: { newName: text.trim() }, id: normalizeName(text), known: false } : undefined;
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
      void reply(message, `Neues Tier „${animal.Name}“ in sheltify angelegt (nicht veröffentlicht).\n${animalUrl(animal.ID!)}`);
    }
    const original = await withTimeout(downloadMediaMessage(hdCopies.get(id) ?? message, 'buffer', {}, {
      logger,
      reuploadRequest: msg => socket!.updateMediaMessage(msg),
    }), 2 * 60_000, 'Bild von WhatsApp laden');
    const sentAt = new Date(Number(message.messageTimestamp ?? 0) * 1000);
    const date = sentAt.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' });
    const fileName = `whatsapp-${animal.Name}-${sentAt.toISOString().slice(0, 19).replace(/[:T]/g, '-')}-${id.slice(-6)}.jpg`;

    const media = await sheltify.uploadImage(await scaleImage(original), fileName, `${animal.Name} (WhatsApp ${date})`, animal.ID!, config.tags);
    await processed.add(id);
    hdCopies.delete(id);
    animalImages.addUploadedImage(animal, media, message);
    log(`Bild ${id} bei ${animal.Name} hochgeladen (${media.ID})`);
    void react(message, '✅');
  } catch (error) {
    log(`Bild ${id} für ${animalRefName(ref)} konnte nicht hochgeladen werden: ${error}`);
    void react(message, '⚠️');
  }
}

async function react(message: WAMessage, emoji: string) {
  if (!config.reactions || !socket) {
    return;
  }
  try {
    await withTimeout(socket.sendMessage(message.key.remoteJid!, { react: { text: emoji, key: message.key } }), WHATSAPP_TIMEOUT_MS, 'Reaktion senden');
  } catch (error) {
    log(`Reaktion nicht gesendet: ${error}`);
  }
}

/** Asks about an image. Answers to the question count as answers to the image. */
async function ask(image: WAMessage, text: string) {
  const messageId = generateMessageIDV2(socket?.user?.id);
  questions.set(messageId, image.key.id!);
  await reply(image, text, messageId);
}

async function reply(message: WAMessage, text: string, messageId = generateMessageIDV2(socket?.user?.id)) {
  if (!config.replies || !socket) {
    return;
  }
  // known before sending, so the bot never reads names from its own messages
  sentByBot.add(messageId);
  try {
    await withTimeout(socket.sendMessage(message.key.remoteJid!, { text, linkPreview: null }, { quoted: message, messageId }), WHATSAPP_TIMEOUT_MS, 'Antwort senden');
  } catch (error) {
    log(`Antwort nicht gesendet: ${error}`);
  }
}

function log(text: string) {
  console.log(`[${new Date().toLocaleTimeString('de-DE')}] ${text}`);
}
