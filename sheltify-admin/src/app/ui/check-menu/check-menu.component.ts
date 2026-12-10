import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { DropdownComponent } from '@app/ui/dropdown/dropdown.component';
import { TagComponent } from '@app/ui/tag/tag.component';
import { CmsTag } from 'sheltify-lib/cms-types';

export type CheckMenuOption = {
  id: string;
  name: string;
  /** Shown instead of the plain name */
  tag?: CmsTag;
  checked: boolean;
  /** Applies to some of the edited entries, but not to all */
  partial?: boolean;
};

/** Dropdown with a searchable list of checkboxes. Further content, e.g. links, is shown below the list. */
@Component({
  selector: 'app-check-menu',
  imports: [BtIconComponent, DropdownComponent, TagComponent],
  templateUrl: './check-menu.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './check-menu.component.scss'
})
export class CheckMenuComponent {
  label = input.required<string>();
  options = input.required<CheckMenuOption[]>();
  emptyText = input<string>('Keine Einträge');
  /** Show the number of checked options on the button */
  showCount = input<boolean>(false);

  toggled = output<CheckMenuOption>();

  query = signal('');

  checkedCount = computed(() => this.options().filter(option => option.checked).length);

  visibleOptions = computed(() => {
    const query = this.query().trim().toLowerCase();
    return this.options().filter(option => !query || option.name.toLowerCase().includes(query));
  });
}
