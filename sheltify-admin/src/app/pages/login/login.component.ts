import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { AlertService } from '@app/services/alert.service';
import { AuthService } from '@app/services/auth.service';
import { loginErrorMessage } from '@app/services/login-error';
import { ActivatedRoute, Router } from '@angular/router';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
})
export class LoginComponent {
  private authService = inject(AuthService);
  private alertService = inject(AlertService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  onLogin(username: string, password: string, stayLoggedIn: boolean) {
    this.authService.login(username, password, stayLoggedIn).subscribe({
      next: (response) => {
        this.alertService.openToast("Eingeloggt als " + response.Name);
        this.router.navigateByUrl(this.returnUrl());
      },
      error: (error) => {
        this.alertService.openToast(loginErrorMessage(error, 'Benutzername oder Passwort ist falsch.'), 'Login fehlgeschlagen', 'error');
      },
    });
  }

  /** Page the auth guard sent the user away from; only paths inside the admin */
  private returnUrl(): string {
    const returnUrl = this.route.snapshot.queryParamMap.get("returnUrl") ?? "";
    return returnUrl.startsWith("/") && !returnUrl.startsWith("//") && !returnUrl.startsWith("/\\") ? returnUrl : "/";
  }
}
