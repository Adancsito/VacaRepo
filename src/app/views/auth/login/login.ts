import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss'
})
export class LoginComponent {
  waiterName = ''; // Cambiamos username por waiterName
  pass = '';       // Cambiamos pin por pass
  errorMessage = '';
  isLoading = false;

  private authService = inject(AuthService);
  private router = inject(Router);

  async onLogin() {
    if (!this.waiterName || !this.pass) {
      this.errorMessage = 'Por favor ingresa tu nombre y contraseña.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    // Llamamos al servicio con los datos que coinciden con tu DB
    const success = await this.authService.login(this.waiterName, this.pass);

    if (success) {
      this.router.navigate(['/caja-rapida']);
    } else {
      this.errorMessage = 'Nombre o contraseña incorrectos.';
    }
    this.isLoading = false;
  }
}