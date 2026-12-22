import { Service, inject, computed, signal, Signal } from '@angular/core';
import { HttpClient, HttpContext, HttpContextToken } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, GuardsCheckEnd, NavigationCancel, NavigationEnd, NavigationError, Router } from '@angular/router';
import { hasPermission, Permission, PERMISSIONS } from '@app/services/permissions';
import { Observable, tap, BehaviorSubject, catchError, of, Subject } from 'rxjs';

export type CmsUser = {
  CreatedAt: string,
  Name: string,
  Email: string,
  Role: 'SUPERADMIN' | 'USER',
  Permissions: Permission[] | null,
  UpdatedAt: string,
  DeletedAt: any,
  ID: string,
  TenantID: string,
  Tenant: any,
  /** Seconds of inactivity after which the session ends, 0 if it stays logged in */
  SessionTimeout: number,
}

export type AuthEvent = { type: 'login', user: CmsUser } | { type: 'logout' };

/** Requests with this flag are not retried after a relogin when the session has expired. */
export const SKIP_SESSION_CHECK = new HttpContextToken<boolean>(() => false);

const adminApiUrl = '/admin/api/';

/** The permission needed to edit the content of a page, from the `editPermission` in the data of its route. */
function editPermissionOf(route: ActivatedRouteSnapshot): Permission | undefined {
  while (route.firstChild) route = route.firstChild;
  return route.data['editPermission'];
}

@Service()
export class AuthService {
  private httpClient = inject(HttpClient);
  private _bearer = "";
  get bearer(): string {
    return this._bearer;
  }

  private _user$ = new BehaviorSubject<CmsUser | null>(null);

  user$ = this._user$.asObservable();
  userSignal = toSignal(this._user$);

  /** Logins and logouts done in this tab */
  readonly events$ = new Subject<AuthEvent>();

  private readonly authRequestOptions = {
    withCredentials: true,
    context: new HttpContext().set(SKIP_SESSION_CHECK, true),
  };

  login(username: string, password: string, stayLoggedIn = false): Observable<CmsUser> {
    const formData: FormData = new FormData();
    formData.append('username', username);
    formData.append('password', password);
    formData.append('stayLoggedIn', String(stayLoggedIn));

    return this.httpClient.post<CmsUser>(adminApiUrl + "login", formData, this.authRequestOptions).pipe(
      tap(response => {
        console.log("logged in as " + response.ID)
        this._user$.next(response);
        this.events$.next({ type: 'login', user: response });
      })
    );
  }

  reLogin() {
    if(this.isLoggedIn()) {
      return of(this._user$.value);
    }

    return this.keepAlive().pipe(
      catchError(_ => of(null)),
      tap(response => {
        if (response) {
          console.log("relogged in as " + response.ID)
          this._user$.next(response);
        }
      })
    );
  }

  /** Any request to the backend extends a session that ends after inactivity. */
  keepAlive() {
    return this.httpClient.get<CmsUser>(adminApiUrl + "relogin", this.authRequestOptions);
  }

  private isLoggedIn(): boolean {
    const cookie = decodeURIComponent(document.cookie);
    return !!this._user$.value
      && cookie.includes('csrf_token')
      && cookie.includes('user_name');
  }

  logout() {
    this._user$.next(null);
    this.events$.next({ type: 'logout' });
    this.endSession();
  }

  /** Ends the session in the backend but keeps the user, so a relogin can continue where the user left off. */
  endSession() {
    this.httpClient.get(adminApiUrl + "logout", this.authRequestOptions).subscribe({
      error: () => {},
    });
  }

  /** For a login done in another tab, which shares the session cookies */
  setUser(user: CmsUser | null) {
    this._user$.next(user);
  }

  getLoggedInUser() {
    return this._user$.value;
  }

  isSuperAdmin = computed(() => this.userSignal()?.Role == 'SUPERADMIN');

  private readonly pagePermission = signal<Permission | undefined>(undefined);

  constructor() {
    const router = inject(Router);
    router.events.subscribe(event => {
      // the components of the new page are created before NavigationEnd and need its permission already
      if (event instanceof GuardsCheckEnd && event.shouldActivate) {
        this.pagePermission.set(editPermissionOf(event.state.root));
      } else if (event instanceof NavigationEnd || event instanceof NavigationCancel || event instanceof NavigationError) {
        this.pagePermission.set(editPermissionOf(router.routerState.snapshot.root));
      }
    });
  }

  hasPermission(permission: Permission): boolean {
    const user = this.userSignal();
    return !!user && hasPermission(user, permission);
  }

  hasAnyPermission = computed(() => PERMISSIONS.some(permission => this.hasPermission(permission)));

  /** The user may look at the current page but not edit it. The backend rejects such changes as well. */
  isReadonly = computed(() => {
    if (!this.userSignal()) return false;
    const permission = this.pagePermission();
    return permission ? !this.hasPermission(permission) : !this.hasAnyPermission();
  });

  isReadonlyWithout(permission: Permission): Signal<boolean> {
    return computed(() => !this.hasPermission(permission));
  }

  getTenantID() {
    return this.getLoggedInUser()?.TenantID ?? "";
  }
}
