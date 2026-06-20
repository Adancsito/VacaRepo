import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms'; 
import { AuthService } from '../../../services/auth';
import { environment } from '../../../environments/environment'; // 🔥 IMPORTAMOS LA MARCA BLANCA

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrls: ['./login.scss']
})
export class LoginComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  // 🔥 VARIABLES DINÁMICAS DE LA MARCA
  brandIcon = environment.marca.icono;
  brandTextNormal = environment.marca.textoNormal;
  brandTextHighlight = environment.marca.textoHighlight;

  // Variables del nuevo formulario
  nameInput: string = '';
  passInput: string = '';
  
  isLoading: boolean = false;
  errorMessage: string = '';

  // Variables para la Bifurcación Multi-Sucursal
  multiBranchUsers: any[] = [];
  hasAdminRole: boolean = false;
  globalUserName: string = '';

  // Volver al formulario inicial
  cancelSelection() {
    this.multiBranchUsers = [];
    this.hasAdminRole = false;
    this.globalUserName = '';
    this.passInput = ''; // Limpiamos la clave por seguridad
  }

  async login() {
    if (!this.nameInput || !this.passInput) {
      this.errorMessage = 'Por favor, completa ambos campos.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    
    try {
      const nameClean = this.nameInput.trim();
      const passClean = this.passInput.trim();
      
      const users = await this.authService.getUsersByNameAndPassword(nameClean, passClean);
      
      // 🔥 FILTRO ANTIDUPLICADOS: Por si hay dos perfiles iguales en la misma sucursal
      const uniqueUsers: any[] = [];
      const seenBranches = new Set();
      
      for (const u of users) {
        if (!seenBranches.has(u.branchId)) {
          seenBranches.add(u.branchId);
          uniqueUsers.push(u);
        }
      }

      if (uniqueUsers.length === 0) {
        this.errorMessage = 'Usuario o contraseña incorrectos.';
        this.passInput = '';
      } 
      else if (uniqueUsers.length === 1) {
        // Modo Normal: Existe en una sola sucursal
        this.authService.setSession(uniqueUsers[0]);
        this.router.navigate(['/']); 
      } 
      else {
        // Modo Multi-Sucursal
        this.multiBranchUsers = uniqueUsers;
        this.hasAdminRole = uniqueUsers.some(u => u.role === 'admin' || u.role === 'superadmin');
        this.globalUserName = uniqueUsers[0].name;
      }
    } catch (error) {
      console.error('Error en login:', error);
      this.errorMessage = 'Error de conexión. Revisa tu internet.';
    } finally {
      this.isLoading = false;
    }
  }

  selectBranch(user: any) {
    this.authService.setSession(user);
    this.router.navigate(['/']); 
  }

  selectGlobalMode() {
    const globalProfile = {
      name: this.globalUserName,
      role: 'superadmin', // Le damos máximo poder
      branchId: 'GLOBAL',
      pass: this.passInput
    };
    this.authService.setSession(globalProfile);
    this.router.navigate(['/supremo']); // 🔥 REDIRIGE AL NUEVO PANEL SUPREMO
  }
}