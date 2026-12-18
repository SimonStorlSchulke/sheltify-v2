import { afterEveryRender, DestroyRef, effect, Service, signal, inject, untracked } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { AlertService } from '@app/services/alert.service';
import { AuthService } from '@app/services/auth.service';

/** Saves the pending changes. Resolves to false if nothing was saved (cancelled or failed). */
export type SaveHandler = (dirtyIds: string[]) => Promise<boolean>;

@Service()
export class AskSaveService {
  private alertService = inject(AlertService);
  private isReadonly = inject(AuthService).isReadonly;

  readonly dirty = signal(false);
  readonly saving = signal(false);
  private readonly dirtyIds = new Set<string>();
  /** Maps each save handler to whether its editor saves automatically. */
  private readonly saveHandlers = new Map<SaveHandler, boolean>();
  private readonly invalidFields = new Map<symbol, string>();

  constructor() {
    // Changes left behind by a navigation were either saved or discarded by the guard - or the page had
    // nothing to save. Either way they must not show up as unsaved changes on the next page.
    inject(Router).events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(() => this.clean());

    window.addEventListener('beforeunload', event => {
      if (this.dirty()) event.preventDefault();
    });

    // Capture phase, so that editors handling the key themselves can't swallow it. On document, not window:
    // zone.js merges listeners per target and event into one native listener, and the session service's
    // passive keydown listener on window would make preventDefault() ineffective.
    document.addEventListener('keydown', event => this.onKeydown(event), { capture: true });
  }

  private onKeydown(event: KeyboardEvent) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 's') return;
    event.preventDefault();
    if (event.repeat || this.saveHandlers.size === 0 || !this.dirty()) return;
    this.save();
  }

  /**
   * Registers the save logic of an editor for as long as the editor lives.
   * Pending changes of auto-saving editors are saved without asking when leaving them.
   */
  registerSaveHandler(handler: SaveHandler, destroyRef: DestroyRef, autoSave = false) {
    this.saveHandlers.set(handler, autoSave);
    destroyRef.onDestroy(() => this.saveHandlers.delete(handler));
  }

  getDirtyIds(): ReadonlySet<string> {
    return this.dirtyIds;
  }

  markDirty(editedId?: string) {
    if (this.isReadonly()) return;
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

  /** Marks a form field as holding a value that can't be saved. Pass no label once it is valid again. */
  setInvalid(field: symbol, label: string | undefined) {
    if (label === undefined) {
      this.invalidFields.delete(field);
    } else {
      this.invalidFields.set(field, label);
    }
  }

  /** Runs all registered save handlers. Stays dirty unless all of them succeed. */
  async save(): Promise<boolean> {
    if (this.saving() || this.isReadonly()) return false;
    if (this.invalidFields.size > 0) {
      const labels = [...new Set(this.invalidFields.values())].join(', ');
      await this.alertService.openAlert('Speichern nicht möglich', `Bitte zuerst die ungültigen Eingaben korrigieren: ${labels}`);
      return false;
    }
    const ids = Array.from(this.dirtyIds);
    this.saving.set(true);
    try {
      for (const handler of this.saveHandlers.keys()) {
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
    const onlyAutoSave = this.saveHandlers.size > 0 && [...this.saveHandlers.values()].every(autoSave => autoSave);
    if (onlyAutoSave && await this.save()) return true;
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

/** Fields named Temp* hold data loaded for display only and are not saved. */
function ignoreTempFields(key: string, value: unknown) {
  return key.startsWith('Temp') ? undefined : value;
}

/**
 * Marks the AskSaveService dirty as soon as the edited object differs from its state when it was loaded
 * or last saved, however it was changed. The object is compared as JSON after every render.
 * Must be called in an injection context.
 */
export function markDirtyOnChange(edited: () => object | null | undefined) {
  const askSaveService = inject(AskSaveService);
  let cleanState: string | undefined;

  effect(() => {
    edited();
    if (!askSaveService.dirty()) cleanState = undefined;
  });

  afterEveryRender(() => {
    if (askSaveService.dirty()) return;
    const value = untracked(edited);
    if (!value) return;
    const state = JSON.stringify(value, ignoreTempFields);
    if (cleanState === undefined) {
      cleanState = state;
    } else if (state !== cleanState) {
      askSaveService.markDirty();
    }
  });
}
