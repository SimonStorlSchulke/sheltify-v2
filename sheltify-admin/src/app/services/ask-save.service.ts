import { DestroyRef, Service, signal, inject } from '@angular/core';
import { AlertService } from '@app/services/alert.service';

/** Saves the pending changes. Resolves to false if nothing was saved (cancelled or failed). */
export type SaveHandler = (dirtyIds: string[]) => Promise<boolean>;

@Service()
export class AskSaveService {
  private alertService = inject(AlertService);

  readonly dirty = signal(false);
  readonly saving = signal(false);
  private readonly dirtyIds = new Set<string>();
  private readonly saveHandlers = new Set<SaveHandler>();

  /** Registers the save logic of an editor for as long as the editor lives. */
  registerSaveHandler(handler: SaveHandler, destroyRef: DestroyRef) {
    this.saveHandlers.add(handler);
    destroyRef.onDestroy(() => this.saveHandlers.delete(handler));
  }

  getDirtyIds(): ReadonlySet<string> {
    return this.dirtyIds;
  }

  markDirty(editedId?: string) {
    if (!this.dirty()) {
      this.dirty.set(true);
    }
    if (editedId) {
      this.dirtyIds.add(editedId);
    }
  }

  isIdDirty(id: string): boolean {
    return this.dirtyIds.has(id);
  }

  clean() {
    this.dirty.set(false);
    this.dirtyIds.clear();
  }

  cleanId(editedId: string) {
    this.dirtyIds.delete(editedId);
    this.dirty.set(this.dirtyIds.size > 0);
  }

  /** Runs all registered save handlers. Stays dirty unless all of them succeed. */
  async save(): Promise<boolean> {
    if (this.saving()) return false;
    const ids = Array.from(this.dirtyIds);
    this.saving.set(true);
    try {
      for (const handler of this.saveHandlers) {
        if (!await handler(ids)) return false;
      }
    } catch (error) {
      console.error(error);
      return false;
    } finally {
      this.saving.set(false);
    }
    this.clean();
    return true;
  }

  async askSave(): Promise<boolean> {
    if (!this.dirty()) return true;
    const answer = await this.alertService.openAlert('Änderungen speichern?', '', ['ja', 'nein', 'abbrechen']);

    if (answer == 'ja') {
      return this.save();
    }
    if (answer == 'nein') {
      this.clean();
      return true;
    }
    return false;
  }
}
