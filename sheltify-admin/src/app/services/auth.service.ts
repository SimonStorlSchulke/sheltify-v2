import { Service, inject, computed } from '@angular/core';
import { HttpClient, HttpContext, HttpContextToken } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, tap, BehaviorSubject, catchError, of, Subject } from 'rxjs';

export type CmsUser = {
  CreatedAt: string,
  Name: string,
  Email: string,
  Role: 'SUPERADMIN' | 'ADMIN' | 'EDITOR' | 'UPLOADER' | 'READONLY',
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

  /** May look at everything but change nothing. The backend rejects its writes as well. */
  isReadonly = computed(() => this.userSignal()?.Role == 'READONLY');

  isAdmin = computed(() => {
    const role = this.userSignal()?.Role;
    return role == 'SUPERADMIN' || role == 'ADMIN';
  })

  getTenantID() {
    return this.getLoggedInUser()?.TenantID ?? "";
  }
}
