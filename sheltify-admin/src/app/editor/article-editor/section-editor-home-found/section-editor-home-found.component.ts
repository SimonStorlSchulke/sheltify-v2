import { Component, input, ChangeDetectionStrategy, output, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CmsRequestService } from '@app/services/cms-request.service';
import { debounceTime, Subject, Subscription } from 'rxjs';
import { SectionHomeFound } from 'sheltify-lib/article-types';
import { DatePickerComponent } from '@app/forms/date-picker/date-picker.component';
import { loadSectionTempData } from '@app/editor/article-editor/section-temp-data';

@Component({
  selector: 'app-section-editor-home-found',
  imports: [
    FormsModule,
    DatePickerComponent,
  ],
  templateUrl: './section-editor-home-found.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './section-editor-home-found.component.scss',
})
export class SectionEditorHomeFoundComponent implements OnInit, OnDestroy {
  private cmsRequestService = inject(CmsRequestService);

  section = input.required<SectionHomeFound>();

  triggerRerender = output<void>();

  onInput = new Subject<void>();
  updateSubscription?: Subscription;

  ngOnInit() {
    this.updateSubscription = this.onInput.pipe(debounceTime(600)).subscribe(() => this.updateTempData());
    // usually already loaded together with the article (and reloaded when the editor closes)
    if (!this.section().TempData?.length) this.updateTempData();
  }

  ngOnDestroy() {
    this.updateSubscription?.unsubscribe();
  }

  async updateTempData() {
    await loadSectionTempData(this.section(), this.cmsRequestService);
    this.triggerRerender.emit();
  }
}
