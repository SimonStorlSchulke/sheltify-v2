/**
 * Decides which animal the images of a group belong to. The name of the animal is sent as caption of an image or as
 * its own message before or after the images. Each sender is handled on their own, so several people can post at once.
 *
 * An image without caption belongs to the name the sender sent closest in time to it: the last name before it, or a
 * name sent within `graceMs` after it. Images for which no name follows within `graceMs` and none was sent before
 * wait up to `maxWaitMs` for one.
 */

export type ImageAssignment<TImage, TAnimal> = { image: TImage, animal: TAnimal };

export type AssignerOptions<TImage, TAnimal> = {
  /** How long after an image a name sent afterwards may still be meant for it. */
  graceMs: number,
  /** How long a name stays valid for images sent after it, and how long images without name wait for one. */
  maxWaitMs: number,
  onAssigned: (assignment: ImageAssignment<TImage, TAnimal>) => void,
  /** Called once per image when no name followed within the grace period and none was sent before. */
  onWaitingForName?: (image: TImage) => void,
  /** Called when an image waited `maxWaitMs` without any name. */
  onExpired?: (image: TImage) => void,
  now?: () => number,
};

type PendingImage<TImage> = {
  image: TImage,
  sentAt: number,
  receivedAt: number,
  waitingReported: boolean,
};

type NamedAnimal<TAnimal> = { animal: TAnimal, sentAt: number };

type SenderState<TImage, TAnimal> = {
  lastName?: NamedAnimal<TAnimal>,
  pending: PendingImage<TImage>[],
};

export class ImageAssigner<TImage, TAnimal> {
  private senders = new Map<string, SenderState<TImage, TAnimal>>();
  private readonly options: AssignerOptions<TImage, TAnimal>;
  private readonly now: () => number;

  constructor(options: AssignerOptions<TImage, TAnimal>) {
    this.options = options;
    this.now = options.now ?? Date.now;
  }

  /** A message naming an animal, `sentAt` is the time the sender sent it. */
  addName(senderKey: string, animal: TAnimal, sentAt: number) {
    const state = this.state(senderKey);
    const name = { animal, sentAt };

    state.pending = state.pending.filter(p => {
      const distance = sentAt - p.sentAt;
      const previous = this.previousName(state, p.sentAt);
      const belongsToThisName = distance < 0
        || (!previous && distance <= this.options.maxWaitMs)
        || (previous && distance <= this.options.graceMs && distance < p.sentAt - previous.sentAt);
      if (belongsToThisName) {
        this.options.onAssigned({ image: p.image, animal });
        return false;
      }
      return true;
    });

    if (!state.lastName || state.lastName.sentAt <= sentAt) {
      state.lastName = name;
    }
    this.cleanup(senderKey);
  }

  /** An image whose caption names an animal: assigned right away, the caption also counts as a name. */
  addImageWithName(senderKey: string, image: TImage, animal: TAnimal, sentAt: number) {
    this.options.onAssigned({ image, animal });
    this.addName(senderKey, animal, sentAt);
  }

  addImage(senderKey: string, image: TImage, sentAt: number) {
    this.state(senderKey).pending.push({ image, sentAt, receivedAt: this.now(), waitingReported: false });
  }

  hasPendingImages(senderKey: string): boolean {
    return (this.senders.get(senderKey)?.pending.length ?? 0) > 0;
  }

  /** Assigns the images whose grace period ended. Call regularly. */
  tick() {
    const now = this.now();
    for (const [senderKey, state] of this.senders) {
      state.pending = state.pending.filter(p => {
        // the send time comes from the phone, the receive time also covers a slow upload
        if (now - Math.max(p.receivedAt, p.sentAt) < this.options.graceMs) {
          return true;
        }
        const previous = this.previousName(state, p.sentAt);
        if (previous) {
          this.options.onAssigned({ image: p.image, animal: previous.animal });
          return false;
        }
        if (now - p.receivedAt >= this.options.maxWaitMs) {
          this.options.onExpired?.(p.image);
          return false;
        }
        if (!p.waitingReported) {
          p.waitingReported = true;
          this.options.onWaitingForName?.(p.image);
        }
        return true;
      });
      this.cleanup(senderKey);
    }
  }

  /** The last name sent before an image, if it is recent enough to be meant for it. */
  private previousName(state: SenderState<TImage, TAnimal>, imageSentAt: number) {
    const name = state.lastName;
    return name && name.sentAt <= imageSentAt ? this.validName(name, imageSentAt) : undefined;
  }

  private validName(name: NamedAnimal<TAnimal> | undefined, at: number) {
    return name && at - name.sentAt <= this.options.maxWaitMs ? name : undefined;
  }

  private state(senderKey: string) {
    let state = this.senders.get(senderKey);
    if (!state) {
      state = { pending: [] };
      this.senders.set(senderKey, state);
    }
    return state;
  }

  private cleanup(senderKey: string) {
    const state = this.senders.get(senderKey);
    if (state && state.pending.length === 0 && !this.validName(state.lastName, this.now())) {
      this.senders.delete(senderKey);
    }
  }
}
