import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { loadSectionTempData } from '@app/editor/article-editor/section-temp-data';
import { CmsRequestService } from '@app/services/cms-request.service';
import { catchError, concatMap, EMPTY, from, Subject, switchMap, timer } from 'rxjs';
import { Section } from 'sheltify-lib/article-types';

const TYPING_PAUSE_MS = 600;

/**
 * Loads the data shown by a dynamic section while the section is edited. Loads run one after
 * another, so the data always matches the latest settings.
 *
 * Must be created in an injection context (e.g. as a component field).
 */
export class TempDataLoader {
  private readonly requests = new Subject<number>();

  constructor(section: () => Section, onLoaded: () => void) {
    const cmsRequestService = inject(CmsRequestService);
    this.requests.pipe(
      switchMap(delay => timer(delay)),
      // CmsRequestService shows errors, later changes load again
      concatMap(() => from(loadSectionTempData(section(), cmsRequestService)).pipe(catchError(() => EMPTY))),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(onLoaded);
  }

  load() {
    this.requests.next(0);
  }

  /** Loads the data once no further changes follow. */
  loadAfterTyping() {
    this.requests.next(TYPING_PAUSE_MS);
  }
}
