import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { createNewAnimal } from '@app/cms-types/cms-type.factory';
import { AlertService } from '@app/services/alert.service';
import { AnimalService } from '@app/services/animal.service';
import { AskSaveService, SaveHandler } from '@app/services/ask-save.service';
import { AuthService } from '@app/services/auth.service';
import { CmsAnimal } from 'sheltify-lib/cms-types';
import { PatronsComponent } from './patrons.component';

describe('PatronsComponent', () => {
  let component: PatronsComponent;
  let animals: WritableSignal<CmsAnimal[]>;
  let saveHandler: SaveHandler;
  let save: ReturnType<typeof vi.fn>;

  const animal = (name: string, partial: Partial<CmsAnimal> = {}): CmsAnimal => ({
    ...createNewAnimal(name), ID: name, Birthday: { Valid: true, Time: '2015-01-01T00:00:00Z' }, ...partial,
  });
  const names = () => component.visibleGroups().map(group => group.animals.map(a => a.Name));

  beforeEach(() => {
    animals = signal<CmsAnimal[]>([
      animal('Minka'),
      animal('Bello'),
      animal('Rex', { Patrons: 'Familie Muster' }),
      animal('Vermittelt', { HomeFoundStatus: 'yes' }),
      animal('Vermittelt mit Paten', { HomeFoundStatus: 'yes', Patrons: 'Kim' }),
    ]);
    save = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [PatronsComponent],
      providers: [
        { provide: AnimalService, useValue: { animals, reloadAnimals: vi.fn(), save } },
        { provide: AskSaveService, useValue: { registerSaveHandler: (handler: SaveHandler) => saveHandler = handler, cleanId: vi.fn() } },
        { provide: AuthService, useValue: { isReadonly: signal(false) } },
        { provide: AlertService, useValue: { openToast: vi.fn() } },
      ],
    });
    // no change detection: only the component logic is tested, not the template
    component = TestBed.createComponent(PatronsComponent).componentInstance;
  });

  it('lists animals that look for patrons or have some', () => {
    expect(names()).toEqual([['Bello', 'Minka'], ['Rex', 'Vermittelt mit Paten']]);
  });

  it('shows the animals of the active tab', () => {
    expect(component.activeGroup().animals.map(a => a.Name)).toEqual(['Bello', 'Minka']);
    component.activeKey.set('found');
    expect(component.activeGroup().animals.map(a => a.Name)).toEqual(['Rex', 'Vermittelt mit Paten']);
  });

  it('searches by animal and patron', () => {
    component.search.set('muster');
    expect(names()).toEqual([[], ['Rex']]);
    component.search.set('bel');
    expect(names()).toEqual([['Bello'], []]);
  });

  it('moves edited animals to the other group only after saving', async () => {
    expect(names()[0]).toContain('Bello');
    const bello = animals()[1];
    bello.Patrons = ' Alex ';
    component.search.set('bello');
    expect(names()).toEqual([['Bello'], []]);

    expect(await saveHandler(['Bello'])).toBe(true);
    expect(save).toHaveBeenCalledExactlyOnceWith(bello, false);
    expect(bello.Patrons).toBe('Alex');
    expect(names()).toEqual([[], ['Bello']]);
  });

  it('reports failed saves', async () => {
    save.mockRejectedValue(new Error('failed'));
    expect(await saveHandler(['Bello'])).toBe(false);
  });
});
