import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, tap, throwError } from 'rxjs';
import { SKIP_SESSION_CHECK } from './auth.service';
import { SessionService } from './session.service';

/** Asks for the password when a request fails because the session has ended, then sends the request again. */
export const sessionInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/admin/api/') || req.context.get(SKIP_SESSION_CHECK)) {
    return next(req);
  }

  const sessionService = inject(SessionService);
  return next(req).pipe(
    tap(event => {
      if (event instanceof HttpResponse) sessionService.noteServerContact();
    }),
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || !sessionService.canRelogin()) {
        return throwError(() => error);
      }
      return from(sessionService.requestRelogin('expired')).pipe(
        switchMap(loggedIn => loggedIn ? next(req) : throwError(() => error)),
      );
    }),
  );
};
