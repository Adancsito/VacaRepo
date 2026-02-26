import { Component, inject } from '@angular/core';
import { RouterModule } from '@angular/router'; // <-- 1. Importar RouterModule
import { CommonModule } from '@angular/common'; // <-- Necesario para ngIf
import { AuthService } from '../../services/auth';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterModule,CommonModule], // <-- 2. Agregarlo al arreglo de imports
  templateUrl: './main-layout.html',
  styleUrls: ['./main-layout.scss']
})
export class MainLayoutComponent {
authService = inject(AuthService);
  
  logout() {
    this.authService.logout();
  }
}