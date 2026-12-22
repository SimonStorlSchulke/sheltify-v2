import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { SectionSpecial, SectionType } from 'sheltify-lib/article-types';
import { SpecialArticleSections } from 'sheltify-lib/cms-types';
import { newSpecialSection } from '@app/editor/article-editor/article-section.factory';
import { sectionLabels } from '@app/services/article-renderer';
import { FinishableDialog } from '@app/services/modal.service';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';
import { BtIconComponent, IconName } from '@app/ui/bt-icon/bt-icon.component';

interface SectionGroup {
  label: string;
  types: Exclude<SectionType, 'animal-chapter'>[];
}

@Component({
  selector: 'app-pick-new-section',
  imports: [BtIconComponent],
  templateUrl: './pick-new-section.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './pick-new-section.component.scss'
})
export class PickNewSectionComponent extends FinishableDialog<SectionType | SectionSpecial> {
  readonly sectionGroups: SectionGroup[] = [
    { label: 'Text & Layout', types: ['title', 'text', 'columns', 'separator-x', 'spacer', 'html'] },
    { label: 'Medien', types: ['image', 'video', 'hero', 'file'] },
    { label: 'Tiere', types: ['animal-list', 'animal-list-dynamic', 'home-found', 'home-found-feedback', 'animal-updates', 'animal-patrons'] },
    { label: 'Sonstiges', types: ['form', 'blogs', 'team-member', 'tile-link', 'social-links'] },
  ];

  readonly sectionIcons: Record<Exclude<SectionType, 'special' | 'animal-chapter'>, IconName> = {
    'title': 'TypeH1',
    'text': 'TextParagraph',
    'columns': 'LayoutThreeColumns',
    'separator-x': 'DashLg',
    'spacer': 'ArrowsVertical',
    'html': 'CodeSlash',
    'image': 'Images',
    'video': 'CameraVideo',
    'hero': 'Images',
    'file': 'FileEarmarkArrowDown',
    'animal-list': 'Grid',
    'animal-list-dynamic': 'Funnel',
    'home-found': 'HouseHeart',
    'home-found-feedback': 'ChatQuote',
    'animal-updates': 'Megaphone',
    'animal-patrons': 'PersonHeart',
    'form': 'UiChecks',
    'blogs': 'Newspaper',
    'team-member': 'PersonBadge',
    'tile-link': 'CardImage',
    'social-links': 'Share',
  };

  sectionLabels = sectionLabels;

  /** Set via ModalService inputs, e.g. to hide types that are not supported inside columns. */
  excludedTypes: SectionType[] = [];

  visibleGroups(): SectionGroup[] {
    return this.sectionGroups
      .map(group => ({ ...group, types: group.types.filter(type => this.isAvailable(type)) }))
      .filter(group => group.types.length > 0);
  }

  private isAvailable(type: SectionType): boolean {
    if (type === 'animal-patrons' && !this.tenantConfigurationService.config()?.AnimalFeaturePatrons) return false;
    return !this.excludedTypes.includes(type);
  }

  private tenantConfigurationService = inject(TenantConfigurationService);
  tenantsSpecialSections = signal<SpecialArticleSections | undefined>(undefined);
  specialSectionNames = computed(() => Object.keys(this.tenantsSpecialSections() ?? {}));

  constructor() {
    super();
    this.tenantConfigurationService.providedSpecialSections().then(v => this.tenantsSpecialSections.set(v));
  }

  tenantName = computed(() => this.tenantConfigurationService.config()?.Name)

  iconFor(sectionType: Exclude<SectionType, 'animal-chapter'>): IconName {
    return sectionType === 'special' ? 'Stars' : this.sectionIcons[sectionType];
  }

  async pickSpecialSection(sectionName: string) {
    const section = newSpecialSection(sectionName, this.tenantsSpecialSections()!)
    this.finishWith(section)
  }
}
