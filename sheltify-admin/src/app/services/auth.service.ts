import { Service, inject, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, tap, BehaviorSubject, catchError, of } from 'rxjs';
import { CmsRequestService } from './cms-request.service';

export type CmsUser = {
  CreatedAt: string,
  Name: string,
  Email: string,
  Role: 'SUPERADMIN' | 'ADMIN' | 'EDITOR' | 'UPLOADER' | 'READONLY',
  UpdatedAt: string,
  DeletedAt: any,
  ID: string,
  HashedPassword: string,
  SessionToken: string,
  CsrfToken: string,
  TenantID: string,
  Tenant: any,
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

  login(username: string, password: string): Observable<CmsUser> {
    const formData: FormData = new FormData();
    formData.append('username', username);
    formData.append('password', password);

    return this.httpClient.post<CmsUser>(CmsRequestService.adminApiUrl + "login", formData, { withCredentials: true }).pipe(
      tap(response => {
        console.log("logged in as " + response.ID)
        this._user$.next(response);
      })
    );
  }

  reLogin() {
    if(this.isLoggedIn()) {
      return of(this._user$.value);
    }

    return this.httpClient.get<CmsUser>(CmsRequestService.adminApiUrl + "relogin", { withCredentials: true }).pipe(
      catchError(_ => of(null)),
      tap(response => {
        if (response) {
          console.log("relogged in as " + response.ID)
          this._user$.next(response);
        }
      })
    );
  }

  private isLoggedIn(): boolean {
    const cookie = decodeURIComponent(document.cookie);
    return !!this._user$.value
      && cookie.includes('csrf_token')
      && cookie.includes('user_name');
  }

  logout() {
    this._user$.next(null);
    return this.httpClient.get<CmsUser>(CmsRequestService.adminApiUrl + "logout", { withCredentials: true }).subscribe(response => {
        console.log(response)
      });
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
