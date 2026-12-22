import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { AuthService } from '@app/services/auth.service';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';
import { Section } from 'sheltify-lib/article-types';

/** Frame of the section editor dialog: titlebar with the section actions, the editor goes into the body. */
@Component({
  selector: 'app-section-editor-panel',
  imports: [BtIconComponent, TextInputComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './section-editor-panel.component.html',
  styleUrl: './section-editor-panel.component.scss',
})
export class SectionEditorPanelComponent {
  label = input.required<string>();
  /** The edited section, for the settings all section types share. */
  section = input<Section>();
  /** Show "Kopieren" and "Ausschneiden". */
  clipboard = input(false);
  deletable = input(true);

  deletedSection = output();
  done = output();
  move = output();
  copySection = output();
  cutSection = output();

  isSuperAdmin = inject(AuthService).isSuperAdmin;
  /** Evaluated per section only, so clearing the field while typing doesn't collapse it. */
  advancedInitiallyOpen = computed(() => !!this.section()?.CssClass);
}
