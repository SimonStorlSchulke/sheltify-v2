/**
 * Decides which animal the images of a group belong to. The name of the animal is sent as caption of an image or as
 * its own message before or after the images. Each sender is handled on their own, so several people can post at once.
 *
 * Only the order of the messages counts, not the time between them, because people send the next images right after a
 * name. Whether names come before or after their images is read from the series of messages: one that starts with
 * images has the names after them, one that starts with a name and ends with images has them before. Images that could
 * belong to different animals are not assigned but reported, so that someone can answer with the name.
 */

/** A name found in a message. */
export type SentName<TAnimal> = {
  /** Undefined if the message names several animals. */
  animal: TAnimal | undefined,
  /** Equal for names that mean the same animal. */
  id: string,
  /** False if no such animal exists yet, so the message may also be just chat. */
  known: boolean,
};

export type AssignerOptions<TImage, TAnimal> = {
  /** A series counts as complete for now when nothing was received from the sender for this long. */
  quietMs: number,
  /** How long images wait for a name. A longer pause also starts a new series. */
  maxWaitMs: number,
  onAssigned: (assignment: { image: TImage, animal: TAnimal }) => void,
  /** Called once for images that still have no name when the sender stopped sending. */
  onWaitingForName?: (images: TImage[]) => void,
  /** Called once for images that could belong to different animals. They need an answer, see `answer`. */
  onUnclear?: (images: TImage[]) => void,
  /** Called for images that got no name within `maxWaitMs`. */
  onExpired?: (images: TImage[]) => void,
  now?: () => number,
};

/** Messages that belong together can arrive out of order within this time. */
const SETTLE_MS = 5_000;
/** Without album information, images sent this close to a caption belong to it. */
const CAPTION_RANGE_MS = 10_000;

type Event<TImage, TAnimal> = {
  id: string,
  kind: 'image' | 'name' | 'text' | 'missing',
  sentAt: number,
  seq: number,
  receivedAt: number,
  image?: TImage,
  albumId?: string,
  caption?: SentName<TAnimal>,
  name?: SentName<TAnimal>,
  done?: boolean,
  /** `contested`: the captions of its album name different animals. */
  captionResult?: 'assigned' | 'contested',
  waitingReported?: boolean,
  unclearReported?: boolean,
};

type Order = 'names-after' | 'names-before';

type Series<TImage, TAnimal> = {
  events: Event<TImage, TAnimal>[],
  order?: Order,
  lastReceivedAt: number,
};

type Sender<TImage, TAnimal> = {
  series: Series<TImage, TAnimal>[],
  /** Position of the first message of each album. */
  albums: Map<string, { sentAt: number, seq: number, receivedAt: number }>,
};

/** Images and the names sent after them, up to the next images. */
type Block<TImage, TAnimal> = { images: Event<TImage, TAnimal>[], names: SentName<TAnimal>[] };

type Reading<TAnimal> = {
  /** Undefined if the names don't tell the animal. */
  animal?: TAnimal,
  /** Another known animal is named too, whose images may be among those of the next name. */
  several: boolean,
  known: boolean,
};

export class ImageAssigner<TImage, TAnimal> {
  private senders = new Map<string, Sender<TImage, TAnimal>>();
  private readonly options: AssignerOptions<TImage, TAnimal>;
  private readonly now: () => number;
  private seq = 0;

  constructor(options: AssignerOptions<TImage, TAnimal>) {
    this.options = options;
    this.now = options.now ?? Date.now;
  }

  addName(senderKey: string, id: string, name: SentName<TAnimal>, sentAt: number) {
    if (name.animal !== undefined && this.answerUnclearImages(senderKey, name.animal)) {
      this.drop(senderKey, id);
      return;
    }
    this.add(senderKey, { id, kind: 'name', name, sentAt });
  }

  /** `albumId` is the id of the album message the image belongs to. */
  addImage(senderKey: string, id: string, image: TImage, sentAt: number, options: { albumId?: string, caption?: SentName<TAnimal> } = {}) {
    if (options.albumId) {
      this.addAlbum(senderKey, options.albumId, sentAt);
    }
    this.add(senderKey, { id, kind: 'image', image, sentAt, ...options });
  }

  /** Announces an album, whose images can arrive after messages that were sent later. */
  addAlbum(senderKey: string, albumId: string, sentAt: number) {
    const { albums } = this.sender(senderKey);
    if (!albums.has(albumId)) {
      albums.set(albumId, { sentAt, seq: this.seq++, receivedAt: this.now() });
    }
  }

  /** A message that names no animal. */
  addText(senderKey: string, id: string, sentAt: number) {
    this.add(senderKey, { id, kind: 'text', sentAt });
  }

  /** A message that can't be read yet. The message added later with the same id takes its place. */
  addMissing(senderKey: string, id: string, sentAt: number) {
    if (!this.find(id)) {
      this.add(senderKey, { id, kind: 'missing', sentAt });
    }
  }

  /** Forgets a missing message that turned out to be irrelevant. */
  drop(senderKey: string, id: string) {
    for (const series of this.senders.get(senderKey)?.series ?? []) {
      series.events = series.events.filter(e => e.id !== id || e.kind !== 'missing');
    }
  }

  /** Assigns an image, and the unassigned images sent together with it, to the animal someone answered with. */
  answer(imageId: string, animal: TAnimal): 'assigned' | 'already-assigned' | 'unknown' {
    const found = this.find(imageId);
    if (!found || found.event.kind !== 'image') {
      return 'unknown';
    }
    if (found.event.done) {
      return 'already-assigned';
    }
    const { event, sender, series } = found;
    const block = this.blocks(this.timeline(sender, series), true).find(b => b.images.includes(event));
    const together = series.events.filter(e => e === event
      || (block?.images.includes(e))
      || (event.albumId !== undefined && e.albumId === event.albumId));
    for (const image of together) {
      this.assign(image, animal);
    }
    return 'assigned';
  }

  /** Assigns all images whose animal is clear. Call regularly. `settled` skips waiting for late messages. */
  tick(settled = false) {
    const now = this.now();
    for (const [senderKey, sender] of this.senders) {
      for (const series of sender.series) {
        const quietFor = now - series.lastReceivedAt;
        const waitsForMissing = series.events.some(e => e.kind === 'missing' && now - e.receivedAt < this.options.quietMs);
        if (!settled && (quietFor < SETTLE_MS || waitsForMissing)) {
          continue;
        }
        this.resolve(sender, series, quietFor >= this.options.quietMs);
        if (quietFor >= this.options.maxWaitMs) {
          this.expire(series);
        }
      }
      sender.series = sender.series.filter(series => now - series.lastReceivedAt < this.options.maxWaitMs);
      const albumsAreOld = [...sender.albums.values()].every(album => now - album.receivedAt >= this.options.maxWaitMs);
      if (sender.series.length === 0 && albumsAreOld) {
        this.senders.delete(senderKey);
      }
    }
  }

  private resolve(sender: Sender<TImage, TAnimal>, series: Series<TImage, TAnimal>, quiet: boolean) {
    this.assignByCaption(series, quiet);

    const timeline = this.timeline(sender, series);
    series.order ??= this.readOrder(this.blocks(timeline, false), quiet);
    const blocks = this.blocks(timeline, series.order === 'names-after');
    const unclear = series.events.filter(e => e.captionResult === 'contested' && !e.done);
    const waiting: Event<TImage, TAnimal>[] = [];
    let previous: Reading<TAnimal> | undefined;

    blocks.forEach((block, index) => {
      const isLast = index === blocks.length - 1;
      const own = block.names.length > 0 ? read(block.names) : undefined;
      const reading = series.order === 'names-after' ? own : series.order === 'names-before' ? previous : undefined;
      // a name that follows the bot's question about these images is meant for them
      const answered = series.order === 'names-after' && block.images.every(e => e.waitingReported);
      const ambiguous = previous?.several && !answered;
      const open = block.images.filter(e => !e.done);

      if (!reading) {
        // with names around that fit more than one order, another name would not help
        (!series.order && blocks.some(b => b.names.length > 0) ? unclear : waiting).push(...open);
      } else if (series.order === 'names-before' && isLast && block.names.length > 0 && !isChat(block.names)) {
        // without images after it, the name may also be meant for the images before it
        unclear.push(...open);
      } else if (series.order === 'names-before' && isLast && !quiet) {
        // a name may still follow
      } else if (reading.animal === undefined || ambiguous) {
        unclear.push(...open);
      } else if (series.order === 'names-after' && !reading.known && isLast && !quiet) {
        // the corrected spelling of the name may still follow
      } else {
        open.forEach(e => this.assign(e, reading.animal!));
      }
      previous = own;
    });

    if (quiet) {
      this.report(unclear, 'unclearReported', this.options.onUnclear);
      this.report(waiting, 'waitingReported', this.options.onWaitingForName);
    }
  }

  /** Undefined while the messages so far fit both orders. */
  private readOrder(blocks: Block<TImage, TAnimal>[], quiet: boolean): Order | undefined {
    const first = blocks[0];
    const last = blocks.at(-1);
    if (!first || !last) {
      return undefined;
    }
    if (first.images.length > 0) {
      return 'names-after';
    }
    if (!quiet || blocks.length < 2) {
      return undefined;
    }
    const startsWithKnown = read(first.names).known;
    const onlyNewNames = blocks.every(b => b.names.every(n => !n.known));
    const endsWithImages = last.names.length === 0;
    return endsWithImages && (startsWithKnown || onlyNewNames) || startsWithKnown && isChat(last.names) ? 'names-before' : undefined;
  }

  private assignByCaption(series: Series<TImage, TAnimal>, quiet: boolean) {
    const hasNames = series.events.some(e => e.kind === 'name' || e.kind === 'missing');
    const captioned = series.events.filter(e => e.caption);
    for (const event of series.events) {
      if (event.kind !== 'image' || event.done) {
        continue;
      }
      if (event.caption) {
        if (event.caption.animal !== undefined) {
          event.captionResult = 'assigned';
          this.assign(event, event.caption.animal);
        }
        continue;
      }
      const related = event.albumId
        ? captioned.filter(e => e.albumId === event.albumId)
        : quiet && !hasNames ? captioned.filter(e => Math.abs(e.sentAt - event.sentAt) <= CAPTION_RANGE_MS) : [];
      if (related.length === 0) {
        continue;
      }
      const animal = related[0]!.caption!.animal;
      if (animal !== undefined && related.every(e => e.caption!.id === related[0]!.caption!.id)) {
        event.captionResult = 'assigned';
        this.assign(event, animal);
      } else {
        event.captionResult = 'contested';
      }
    }
  }

  /** The events in the order they were sent, without images whose animal depends on a caption. */
  private timeline(sender: Sender<TImage, TAnimal>, series: Series<TImage, TAnimal>): Event<TImage, TAnimal>[] {
    const position = (event: Event<TImage, TAnimal>) => (event.albumId && sender.albums.get(event.albumId)) || event;
    return series.events
      .filter(e => !e.captionResult)
      .sort((a, b) => position(a).sentAt - position(b).sentAt || position(a).seq - position(b).seq || a.seq - b.seq);
  }

  /** With `splitAtText`, a message between images that names no animal separates them, as it may be about a new one. */
  private blocks(timeline: Event<TImage, TAnimal>[], splitAtText: boolean): Block<TImage, TAnimal>[] {
    const blocks: Block<TImage, TAnimal>[] = [];
    let afterText = false;
    for (const event of timeline) {
      if (event.kind === 'text') {
        afterText = true;
        continue;
      }
      let block = blocks.at(-1);
      if (event.kind === 'image') {
        const separated = afterText && splitAtText && block !== undefined && block.names.length === 0;
        if (separated) {
          block!.names.push({ animal: undefined, id: '', known: false });
        }
        if (!block || block.names.length > 0) {
          block = { images: [], names: [] };
          blocks.push(block);
        }
        block.images.push(event);
      } else {
        if (!block) {
          block = { images: [], names: [] };
          blocks.push(block);
        }
        block.names.push(event.name ?? { animal: undefined, id: '', known: false });
      }
      afterText = false;
    }
    return blocks;
  }

  /** A name sent on its own after the bot asked about images is the answer, if it can only mean one group of them. */
  private answerUnclearImages(senderKey: string, animal: TAnimal): boolean {
    const sender = this.senders.get(senderKey);
    const series = sender?.series.at(-1);
    if (!sender || !series || series.order !== 'names-after') {
      return false;
    }
    const blocks = this.blocks(this.timeline(sender, series), true);
    const open = blocks.filter(b => b.images.some(e => !e.done));
    if (open.length !== 1 || blocks.at(-1)!.names.length === 0 || !open[0]!.images.some(e => e.unclearReported && !e.done)) {
      return false;
    }
    open[0]!.images.forEach(e => this.assign(e, animal));
    return true;
  }

  private assign(event: Event<TImage, TAnimal>, animal: TAnimal) {
    if (!event.done) {
      event.done = true;
      this.options.onAssigned({ image: event.image!, animal });
    }
  }

  private report(
    events: Event<TImage, TAnimal>[],
    flag: 'waitingReported' | 'unclearReported',
    callback: ((images: TImage[]) => void) | undefined,
  ) {
    const unreported = events.filter(e => !e[flag]);
    unreported.forEach(e => { e[flag] = true; });
    if (unreported.length > 0) {
      callback?.(unreported.map(e => e.image!));
    }
  }

  private expire(series: Series<TImage, TAnimal>) {
    const open = series.events.filter(e => e.kind === 'image' && !e.done);
    open.forEach(e => { e.done = true; });
    if (open.length > 0) {
      this.options.onExpired?.(open.map(e => e.image!));
    }
  }

  private add(senderKey: string, event: Omit<Event<TImage, TAnimal>, 'seq' | 'receivedAt'>) {
    const receivedAt = this.now();
    const replaced = this.find(event.id);
    if (replaced) {
      if (replaced.event.kind === 'missing') {
        Object.assign(replaced.event, event, { sentAt: replaced.event.sentAt, receivedAt });
        replaced.series.lastReceivedAt = receivedAt;
      }
      return;
    }

    const sender = this.sender(senderKey);
    const { maxWaitMs } = this.options;
    let series = sender.series.findLast(({ events }) => {
      const times = events.map(e => e.sentAt);
      return event.sentAt >= Math.min(...times) - maxWaitMs && event.sentAt <= Math.max(...times) + maxWaitMs;
    });
    if (!series) {
      series = { events: [], lastReceivedAt: receivedAt };
      sender.series.push(series);
      sender.series.sort((a, b) => (a.events[0]?.sentAt ?? event.sentAt) - (b.events[0]?.sentAt ?? event.sentAt));
    }
    series.events.push({ ...event, seq: this.seq++, receivedAt });
    series.lastReceivedAt = receivedAt;
  }

  private find(id: string) {
    for (const sender of this.senders.values()) {
      for (const series of sender.series) {
        const event = series.events.find(e => e.id === id);
        if (event) {
          return { sender, series, event };
        }
      }
    }
    return undefined;
  }

  private sender(senderKey: string): Sender<TImage, TAnimal> {
    let sender = this.senders.get(senderKey);
    if (!sender) {
      sender = { series: [], albums: new Map() };
      this.senders.set(senderKey, sender);
    }
    return sender;
  }
}

/** Whether the messages after images are probably just chat that looks like a name. */
function isChat<TAnimal>(names: SentName<TAnimal>[]): boolean {
  return names.length > 0 && names.every(n => n.animal !== undefined && !n.known);
}

/**
 * The animal that names sent directly after each other mean. Known animals win over unknown names, which are often
 * chat or a misspelled name that is corrected in the next message.
 */
function read<TAnimal>(names: SentName<TAnimal>[]): Reading<TAnimal> {
  const named = names.filter(n => n.animal !== undefined);
  const known = named.filter(n => n.known);
  if (known.length > 0) {
    return { animal: known[0]!.animal, known: true, several: new Set(known.map(n => n.id)).size > 1 };
  }
  const isSingle = named.length === names.length && new Set(named.map(n => n.id)).size === 1;
  return { animal: isSingle ? named[0]!.animal : undefined, known: false, several: false };
}
