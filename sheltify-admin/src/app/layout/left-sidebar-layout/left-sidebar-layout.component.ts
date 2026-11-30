import { Component, signal, ChangeDetectionStrategy, inject, ElementRef, Injector, afterNextRender, DestroyRef, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter, Subject } from 'rxjs';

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
  imports: [],
  templateUrl: './left-sidebar-layout.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './left-sidebar-layout.component.scss',
})
export class LeftSidebarLayoutComponent {
  private elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);
  private router = inject(Router);
  private state = inject(LeftSidebarLayoutService);
  private area = inject(ActivatedRoute).snapshot.routeConfig?.path?.split('/')[0] ?? '';

  mobileOpen = signal(
    this.state.openArea === this.area && this.router.currentNavigation()?.trigger !== 'popstate'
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
