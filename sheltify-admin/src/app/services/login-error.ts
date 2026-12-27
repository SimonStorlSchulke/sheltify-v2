import { HttpErrorResponse } from '@angular/common/http';

export function loginErrorMessage(error: unknown, wrongCredentialsMessage: string): string {
  switch (error instanceof HttpErrorResponse ? error.status : undefined) {
    case 403: return wrongCredentialsMessage;
    case 429: return 'Zu viele Anmeldeversuche. Bitte eine Minute warten.';
    default: return 'Der Server ist nicht erreichbar oder hat einen Fehler gemeldet. Bitte später erneut versuchen.';
  }
}
