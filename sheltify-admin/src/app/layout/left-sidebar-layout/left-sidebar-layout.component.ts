import { Component, signal, ChangeDetectionStrategy, inject, ElementRef, Injector, afterNextRender, DestroyRef, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter, Subject } from 'rxjs';
import { BtIconComponent } from '@app/ui/bt-icon/bt-icon.component';

@Injectable({providedIn: 'root'})
export class LeftSidebarLayoutService {

  openArea: string | null = null;

  readonly listRequested = new Subject<void>();

  showList() {
    this.openArea = null;
    this.listRequested.next();
  }
}

@Component({
  selector: 'app-left-sidebar-layout',
  imports: [BtIconComponent],
  templateUrl: './left-sidebar-layout.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './left-sidebar-layout.component.scss',
})
export class LeftSidebarLayoutComponent {
  private elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);
  private router = inject(Router);
  private state = inject(LeftSidebarLayoutService);
  private route = inject(ActivatedRoute).snapshot;
  private area = this.route.routeConfig?.path?.split('/')[0] ?? '';

  // A link that opens the app directly on an entry shows that entry, not the list.
  private navigation = this.router.currentNavigation() ?? this.router.lastSuccessfulNavigation();
  mobileOpen = signal(
    (this.state.openArea === this.area && this.navigation?.trigger !== 'popstate')
    || (!!this.navigation && !this.navigation.previousNavigation && this.route.paramMap.keys.length > 0)
  );

  constructor() {
    this.state.openArea = null;
    inject(DestroyRef).onDestroy(() => this.state.openArea = this.mobileOpen() ? this.area : null);
    this.state.listRequested.pipe(takeUntilDestroyed()).subscribe(() => this.mobileOpen.set(false));

    // switching the entry (page, blog, animal, ...) is a navigation: start the new one at the top
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      takeUntilDestroyed(),
    ).subscribe(() => afterNextRender(() => this.scrollContentToTop(), {injector: this.injector}));
  }

  private scrollContentToTop() {
    this.elementRef.nativeElement
      .querySelectorAll<HTMLElement>('.content, .content .editor-layout')
      .forEach(element => element.scrollTop = 0);
  }
}
