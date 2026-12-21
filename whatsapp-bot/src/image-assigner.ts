/**
 * Decides which animal the images of a group belong to: all images above a name belong to it, up to the name before.
 * A caption counts for its image and album. Each sender is handled on their own, so several people can post at once.
 *
 * When galleries are forwarded together with their names, WhatsApp delivers the names before the images. A name without
 * images above it is therefore a sign that its images are still to come. From there on, nothing is assigned until the
 * sender stopped sending. Then the first gallery gets the first name, the second gallery the second name and so on, if
 * there are as many galleries as names. Otherwise the images are reported, so that someone can answer with the name.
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
/** Without album information, images sent this close to a caption or to each other belong together. */
const SAME_GALLERY_MS = 10_000;
/** Names sent within this time were probably forwarded together. */
const FORWARDED_TOGETHER_MS = 5_000;

type ImageEvent<TImage, TAnimal> = {
  kind: 'image',
  id: string,
  sentAt: number,
  seq: number,
  image: TImage,
  albumId?: string,
  caption?: SentName<TAnimal>,
  done?: boolean,
  /** `contested`: the captions of its album name different animals. */
  captionResult?: 'assigned' | 'contested',
  waitingReported?: boolean,
  unclearReported?: boolean,
};

type NameEvent<TAnimal> = {
  kind: 'name',
  id: string,
  sentAt: number,
  seq: number,
  name: SentName<TAnimal>,
  /** Set while the message can't be read. */
  missingSince?: number,
  /** Set when its images are assigned. */
  done?: boolean,
};

type Series<TImage, TAnimal> = {
  images: ImageEvent<TImage, TAnimal>[],
  names: NameEvent<TAnimal>[],
  lastReceivedAt: number,
};

type Album<TAnimal> = {
  sentAt: number,
  seq: number,
  receivedAt: number,
  /** Set when the album is assigned. Images that arrive later go there as well. */
  animal?: TAnimal,
};

type Sender<TImage, TAnimal> = {
  series: Series<TImage, TAnimal>[],
  albums: Map<string, Album<TAnimal>>,
};

/** An album, or other images directly after each other. Without images if they have not arrived yet. */
type Gallery<TImage, TAnimal> = { albumId?: string, images: ImageEvent<TImage, TAnimal>[] };

/** Galleries and the names below them, up to the next gallery. */
type Block<TImage, TAnimal> = { galleries: Gallery<TImage, TAnimal>[], names: NameEvent<TAnimal>[] };

const UNREADABLE = { animal: undefined, id: '', known: false };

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
    const missing = this.missing(senderKey, id);
    if (missing) {
      missing.event.name = name;
      missing.event.missingSince = undefined;
      missing.series.lastReceivedAt = this.now();
    } else {
      this.seriesFor(senderKey, sentAt).names.push({ kind: 'name', id, name, sentAt, seq: this.seq++ });
    }
  }

  /** `albumId` is the id of the album message the image belongs to. */
  addImage(senderKey: string, id: string, image: TImage, sentAt: number, options: { albumId?: string, caption?: SentName<TAnimal> } = {}) {
    const missing = this.missing(senderKey, id)?.event;
    const position = missing ? { sentAt: missing.sentAt, seq: missing.seq } : { sentAt, seq: this.seq++ };
    this.drop(senderKey, id);
    if (options.albumId) {
      this.addAlbum(senderKey, options.albumId, position.sentAt, position.seq);
    }
    this.seriesFor(senderKey, position.sentAt).images.push({ kind: 'image', id, image, ...position, ...options });
  }

  /** Announces an album, whose images can arrive after messages that were sent later. */
  addAlbum(senderKey: string, albumId: string, sentAt: number, seq = this.seq++) {
    const { albums } = this.sender(senderKey);
    if (!albums.has(albumId)) {
      albums.set(albumId, { sentAt, seq, receivedAt: this.now() });
      this.seriesFor(senderKey, sentAt);
    }
  }

  /** A message that can't be read yet. The message added later with the same id takes its place. */
  addMissing(senderKey: string, id: string, sentAt: number) {
    if (!this.missing(senderKey, id)) {
      const event = { kind: 'name' as const, id, name: UNREADABLE, sentAt, seq: this.seq++, missingSince: this.now() };
      this.seriesFor(senderKey, sentAt).names.push(event);
    }
  }

  /** Forgets a missing message that turned out to be irrelevant. */
  drop(senderKey: string, id: string) {
    for (const series of this.senders.get(senderKey)?.series ?? []) {
      series.names = series.names.filter(e => e.id !== id || e.missingSince === undefined);
    }
  }

  /** Assigns an image, and the unassigned images sent together with it, to the animal someone answered with. */
  answer(imageId: string, name: SentName<TAnimal>): 'assigned' | 'already-assigned' | 'unknown' {
    for (const sender of this.senders.values()) {
      for (const series of sender.series) {
        const event = series.images.find(e => e.id === imageId);
        if (!event || name.animal === undefined) {
          continue;
        }
        if (event.done) {
          return 'already-assigned';
        }
        const gallery = this.blocks(sender, series).flatMap(b => b.galleries).find(g => g.images.includes(event));
        const images = event.albumId
          ? series.images.filter(e => e.albumId === event.albumId)
          : sentTogether(event, gallery?.images ?? [event]);
        this.assignGallery(sender, { albumId: event.albumId, images }, name.animal);

        // galleries come in the order of their names, so the names before have no images left
        const names = this.blocks(sender, series).flatMap(b => b.names);
        names.slice(0, names.findIndex(e => e.name.id === name.id) + 1).forEach(e => { e.done = true; });
        return 'assigned';
      }
    }
    return 'unknown';
  }

  /** Assigns all images whose animal is clear. Call regularly. `settled` skips waiting for late messages. */
  tick(settled = false) {
    const now = this.now();
    const { quietMs, maxWaitMs } = this.options;
    for (const [senderKey, sender] of this.senders) {
      for (const series of sender.series) {
        const quietFor = now - series.lastReceivedAt;
        const waitsForMissing = series.names.some(e => e.missingSince !== undefined && now - e.missingSince < quietMs);
        if (!settled && (quietFor < SETTLE_MS || waitsForMissing)) {
          continue;
        }
        this.resolve(sender, series, quietFor >= quietMs);
        if (quietFor >= maxWaitMs) {
          this.expire(series);
        }
      }
      sender.series = sender.series.filter(series => now - series.lastReceivedAt < maxWaitMs);
      const albumsAreOld = [...sender.albums.values()].every(album => now - album.receivedAt >= maxWaitMs);
      if (sender.series.length === 0 && albumsAreOld) {
        this.senders.delete(senderKey);
      }
    }
  }

  private resolve(sender: Sender<TImage, TAnimal>, series: Series<TImage, TAnimal>, quiet: boolean) {
    this.assignByCaption(series, quiet);
    for (const event of series.images) {
      const animal = event.albumId ? sender.albums.get(event.albumId)?.animal : undefined;
      if (animal !== undefined && !event.captionResult) {
        this.assign(event, animal);
      }
    }

    const unclear = series.images.filter(e => e.captionResult === 'contested');
    const rest = this.assignClearBlocks(sender, series, quiet, unclear);
    if (!quiet) {
      return;
    }
    const images = rest.flatMap(b => b.galleries).flatMap(g => g.images);
    if (!rest.some(b => b.names.length > 0)) {
      this.report(images, 'waitingReported', this.options.onWaitingForName);
    } else if (!this.assignInTurn(sender, rest)) {
      unclear.push(...images);
    }
    this.report(unclear, 'unclearReported', this.options.onUnclear);
  }

  /** Assigns images to the name below them. Returns the blocks from the first one on whose images may be late. */
  private assignClearBlocks(
    sender: Sender<TImage, TAnimal>,
    series: Series<TImage, TAnimal>,
    quiet: boolean,
    unclear: ImageEvent<TImage, TAnimal>[],
  ): Block<TImage, TAnimal>[] {
    let skipped = 0;
    while (true) {
      const blocks = this.blocks(sender, series).slice(skipped);
      const [block, next] = blocks;
      if (!block || block.names.length === 0) {
        return blocks;
      }
      const { galleries, names } = block;
      const known = names.filter(e => e.name.known);

      if (galleries.length === 0) {
        const isChat = known.length === 0 && names.every(e => e.name.animal !== undefined)
          && next !== undefined && next.names.length > 0 && !isForwardedWithNext(blocks);
        if (!isChat) {
          return blocks;
        }
        names.forEach(e => { e.done = true; });
        continue;
      }

      // Known animals win over unknown names, which are often chat or a misspelled name that is corrected next
      const [name] = known.length > 0 ? known : names;
      const several = known.length > 0 ? differentKnown(names) > 1 : new Set(names.map(e => e.name.id)).size > 1;
      if (known.length === 0 && names.some(e => e.name.animal === undefined)) {
        unclear.push(...galleries.flatMap(g => g.images));
        skipped++;
        continue;
      }
      if (several && (known.length === 0 || galleries.length > 1)) {
        return blocks;
      }
      // the galleries of the names below may have arrived above this one
      if (galleries.length > 1 && isForwardedWithNext(blocks) && blocks.some(b => b.galleries.length === 0 || differentKnown(b.names) !== 1)) {
        return blocks;
      }
      if (known.length === 0 && !next && !quiet) {
        // the corrected spelling may still follow
        return blocks;
      }
      galleries.forEach(g => this.assignGallery(sender, g, name!.name.animal!));
      const nextAnimal = names.findIndex(e => e.name.known && e.name.id !== name!.name.id);
      names.slice(0, nextAnimal < 0 ? undefined : nextAnimal).forEach(e => { e.done = true; });
    }
  }

  /** Assigns the first gallery to the first name and so on. Returns false if the numbers don't match. */
  private assignInTurn(sender: Sender<TImage, TAnimal>, blocks: Block<TImage, TAnimal>[]): boolean {
    const galleries = blocks.flatMap(b => b.galleries);
    const allNames = blocks.flatMap(b => b.names);
    if (allNames.some(e => e.name.animal === undefined)) {
      return false;
    }
    const known = allNames.filter(e => e.name.known);
    // between images, an unknown name may also be chat
    const namesFirst = blocks.slice(1).every(b => b.names.length === 0) && blocks[0]?.galleries.length === 0;
    const sentAtOnce = allNames.every((e, i) => i === 0 || e.sentAt - allNames[i - 1]!.sentAt <= FORWARDED_TOGETHER_MS);
    const names = (namesFirst || sentAtOnce) && allNames.length === galleries.length ? allNames : known;

    if (names.length === galleries.length) {
      galleries.forEach((gallery, i) => this.assignGallery(sender, gallery, names[i]!.name.animal!));
    } else if (allNames.length === 1 && namesFirst) {
      galleries.forEach(gallery => this.assignGallery(sender, gallery, allNames[0]!.name.animal!));
    } else {
      return false;
    }
    allNames.forEach(e => { e.done = true; });
    return true;
  }

  private assignByCaption(series: Series<TImage, TAnimal>, quiet: boolean) {
    const captioned = series.images.filter(e => e.caption);
    for (const event of series.images) {
      if (event.done) {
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
        : quiet && series.names.length === 0 ? captioned.filter(e => Math.abs(e.sentAt - event.sentAt) <= SAME_GALLERY_MS) : [];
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

  /** The unassigned galleries and names in the order they were sent, including albums whose images have not arrived. */
  private blocks(sender: Sender<TImage, TAnimal>, series: Series<TImage, TAnimal>): Block<TImage, TAnimal>[] {
    const { maxWaitMs } = this.options;
    const times = [...series.images, ...series.names].map(e => e.sentAt);
    const albumsWithImages = new Set(sender.series.flatMap(s => s.images.map(e => e.albumId)));
    const emptyAlbums = [...sender.albums].filter(([id, album]) => !albumsWithImages.has(id) && album.animal === undefined
      && album.sentAt >= Math.min(...times) - maxWaitMs && album.sentAt <= Math.max(...times) + maxWaitMs);

    const entries = [
      ...series.names.filter(e => !e.done).map(e => ({ sentAt: e.sentAt, seq: e.seq, name: e, image: undefined, albumId: undefined })),
      ...series.images.filter(e => !e.done && !e.captionResult).map(image => {
        const { albumId } = image;
        const { sentAt, seq } = (albumId && sender.albums.get(albumId)) || image;
        return { sentAt, seq, name: undefined, image, albumId };
      }),
      ...emptyAlbums.map(([albumId, { sentAt, seq }]) => ({ sentAt, seq, name: undefined, image: undefined, albumId })),
    ].sort((a, b) => a.sentAt - b.sentAt || a.seq - b.seq);

    const blocks: Block<TImage, TAnimal>[] = [];
    for (const { name, image, albumId } of entries) {
      let block = blocks.at(-1);
      if (!block || (!name && block.names.length > 0)) {
        block = { galleries: [], names: [] };
        blocks.push(block);
      }
      if (name) {
        block.names.push(name);
        continue;
      }
      let gallery = block.galleries.at(-1);
      if (!gallery || gallery.albumId !== albumId) {
        gallery = { albumId, images: [] };
        block.galleries.push(gallery);
      }
      if (image) {
        gallery.images.push(image);
      }
    }
    return blocks;
  }

  private assignGallery(sender: Sender<TImage, TAnimal>, gallery: Gallery<TImage, TAnimal>, animal: TAnimal) {
    const album = gallery.albumId ? sender.albums.get(gallery.albumId) : undefined;
    if (album) {
      album.animal = animal;
    }
    gallery.images.forEach(e => this.assign(e, animal));
  }

  private assign(event: ImageEvent<TImage, TAnimal>, animal: TAnimal) {
    if (!event.done) {
      event.done = true;
      this.options.onAssigned({ image: event.image, animal });
    }
  }

  private report(
    events: ImageEvent<TImage, TAnimal>[],
    flag: 'waitingReported' | 'unclearReported',
    callback: ((images: TImage[]) => void) | undefined,
  ) {
    const unreported = events.filter(e => !e.done && !e[flag]);
    unreported.forEach(e => { e[flag] = true; });
    if (unreported.length > 0) {
      callback?.(unreported.map(e => e.image));
    }
  }

  private expire(series: Series<TImage, TAnimal>) {
    const open = series.images.filter(e => !e.done);
    open.forEach(e => { e.done = true; });
    if (open.length > 0) {
      this.options.onExpired?.(open.map(e => e.image));
    }
  }

  /** The series a message received now belongs to by its send time. */
  private seriesFor(senderKey: string, sentAt: number): Series<TImage, TAnimal> {
    const sender = this.sender(senderKey);
    const { maxWaitMs } = this.options;
    const times = (series: Series<TImage, TAnimal>) => [...series.images, ...series.names].map(e => e.sentAt);
    let series = sender.series.findLast(s => times(s).length === 0
      || (sentAt >= Math.min(...times(s)) - maxWaitMs && sentAt <= Math.max(...times(s)) + maxWaitMs));
    if (!series) {
      series = { images: [], names: [], lastReceivedAt: 0 };
      sender.series.push(series);
    }
    series.lastReceivedAt = this.now();
    return series;
  }

  private missing(senderKey: string, id: string) {
    for (const series of this.senders.get(senderKey)?.series ?? []) {
      const event = series.names.find(e => e.id === id && e.missingSince !== undefined);
      if (event) {
        return { series, event };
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

function differentKnown<TAnimal>(names: NameEvent<TAnimal>[]): number {
  return new Set(names.filter(e => e.name.known).map(e => e.name.id)).size;
}

function isForwardedWithNext<TImage, TAnimal>([block, next]: Block<TImage, TAnimal>[]): boolean {
  const last = block?.names.at(-1);
  const following = next?.names[0];
  return last !== undefined && following !== undefined && following.sentAt - last.sentAt <= FORWARDED_TOGETHER_MS;
}

/** The image and those sent before and after it without a longer pause. */
function sentTogether<TImage, TAnimal>(image: ImageEvent<TImage, TAnimal>, images: ImageEvent<TImage, TAnimal>[]): ImageEvent<TImage, TAnimal>[] {
  let first = images.indexOf(image);
  let last = first;
  while (first > 0 && images[first]!.sentAt - images[first - 1]!.sentAt <= SAME_GALLERY_MS) {
    first--;
  }
  while (last < images.length - 1 && images[last + 1]!.sentAt - images[last]!.sentAt <= SAME_GALLERY_MS) {
    last++;
  }
  return images.slice(first, last + 1);
}
