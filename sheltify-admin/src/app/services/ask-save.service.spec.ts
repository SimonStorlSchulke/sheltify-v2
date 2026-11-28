import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AlertService } from './alert.service';
import { AskSaveService } from './ask-save.service';

describe('AskSaveService', () => {
  let service: AskSaveService;
  let openAlert: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    openAlert = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: AlertService, useValue: { openAlert } }],
    });
    service = TestBed.inject(AskSaveService);
  });

  it('tracks dirty ids', () => {
    service.markDirty('a');
    service.markDirty('b');
    expect(service.dirty()).toBe(true);
    expect(service.isIdDirty('a')).toBe(true);
    expect([...service.getDirtyIds()]).toEqual(['a', 'b']);
  });

  it('stays dirty until the last id is cleaned', () => {
    service.markDirty('a');
    service.markDirty('b');
    service.cleanId('a');
    expect(service.dirty()).toBe(true);
    service.cleanId('b');
    expect(service.dirty()).toBe(false);
  });

  it('can be dirty without an id', () => {
    service.markDirty();
    expect(service.dirty()).toBe(true);
    expect(service.getDirtyIds().size).toBe(0);
    service.clean();
    expect(service.dirty()).toBe(false);
  });

  describe('askSave', () => {
    const destroyRef = { onDestroy: () => () => {} } as unknown as DestroyRef;

    it('allows leaving without asking when nothing is dirty', async () => {
      expect(await service.askSave()).toBe(true);
      expect(openAlert).not.toHaveBeenCalled();
    });

    it('waits for the save of the dirty ids on "ja"', async () => {
      openAlert.mockResolvedValue('ja');
      const saved: string[][] = [];
      service.registerSaveHandler(async ids => { saved.push(ids); return true; }, destroyRef);
      service.markDirty('a');

      expect(await service.askSave()).toBe(true);
      expect(saved).toEqual([['a']]);
      expect(service.dirty()).toBe(false);
    });

    it('prevents leaving and stays dirty when saving fails', async () => {
      openAlert.mockResolvedValue('ja');
      service.registerSaveHandler(async () => false, destroyRef);
      service.markDirty('a');

      expect(await service.askSave()).toBe(false);
      expect(service.dirty()).toBe(true);
    });

    it('discards changes on "nein"', async () => {
      openAlert.mockResolvedValue('nein');
      const save = vi.fn();
      service.registerSaveHandler(save, destroyRef);
      service.markDirty('a');

      expect(await service.askSave()).toBe(true);
      expect(save).not.toHaveBeenCalled();
      expect(service.dirty()).toBe(false);
    });

    it('prevents leaving and keeps the changes on "abbrechen"', async () => {
      openAlert.mockResolvedValue('abbrechen');
      service.markDirty('a');
      expect(await service.askSave()).toBe(false);
      expect(service.dirty()).toBe(true);
    });
  });
});
