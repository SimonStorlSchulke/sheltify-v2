import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { AlertService } from '@app/services/alert.service';
import { AuthService } from '../../services/auth.service';
import { Router } from '@angular/router';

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

  onLogin(username: string, password: string) {
    this.authService.login(username, password).subscribe({
      next: (response) => {
        this.alertService.openToast("Eingeloggt als " + response.Name);
        this.router.navigate([""]);
      },
      error: () => {
        this.alertService.openToast("Login fehlgeschlagen", "Fehler", 'error');
      },
    });
  }
}
