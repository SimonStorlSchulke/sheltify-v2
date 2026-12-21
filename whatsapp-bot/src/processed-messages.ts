import { readFile, rename, writeFile } from 'node:fs/promises';

const MAX_ENTRIES = 5000;

/** Ids of handled messages, stored so that messages WhatsApp delivers again after a reconnect are not uploaded twice. */
export class ProcessedMessages {
  private writing: Promise<void> = Promise.resolve();

  private readonly path: string;
  private readonly ids: Set<string>;

  private constructor(path: string, ids: Set<string>) {
    this.path = path;
    this.ids = ids;
  }

  static async load(path: string): Promise<ProcessedMessages> {
    try {
      const ids = JSON.parse(await readFile(path, 'utf8')) as string[];
      return new ProcessedMessages(path, new Set(ids));
    } catch {
      return new ProcessedMessages(path, new Set());
    }
  }

  has(id: string): boolean {
    return this.ids.has(id);
  }

  add(id: string): Promise<void> {
    this.ids.add(id);
    for (const oldest of this.ids) {
      if (this.ids.size <= MAX_ENTRIES) {
        break;
      }
      this.ids.delete(oldest);
    }
    const content = JSON.stringify([...this.ids]);
    this.writing = this.writing.then(async () => {
      await writeFile(`${this.path}.tmp`, content);
      await rename(`${this.path}.tmp`, this.path);
    });
    return this.writing;
  }
}
