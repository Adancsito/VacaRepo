import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../services/auth';
import { ThemeService } from '../../services/theme';
import { ToastComponent } from '../../components/toast/toast.component';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [CommonModule, RouterModule, ToastComponent],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.scss'
})
export class MainLayoutComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  public themeService = inject(ThemeService);

  waiterName = this.authService.getCurrentWaiterName();
  isSupervisor = this.authService.isSupervisor();
  branchId = this.authService.getBranchId();

  // Variables para la barra intermitente
  isHeaderHidden = false;
  lastScrollTop = 0;

  // 🔥 NUEVA LÓGICA MARCA BLANCA: Lee directo desde el environment
  brandIcon = environment.marca.icono;
  brandTextNormal = environment.marca.textoNormal;
  brandTextHighlight = environment.marca.textoHighlight;

  // 🔥 Control del modal de cierre de sesión
  showLogoutConfirm = false;
  abrirConfirmacion() {
    this.showLogoutConfirm = true;
  }

  cancelarLogout() {
    this.showLogoutConfirm = false;
  }

  confirmarLogout() {
    this.authService.logout();
    this.showLogoutConfirm = false;
    this.router.navigate(['/login']);
  }
  get isDarkMode() {
    return this.themeService.isDarkMode();
  }

  ngOnInit() {
    this.despertarServidorImpresion();
  }

  despertarServidorImpresion() {
    // 1. Verificamos si esta máquina específica tiene el permiso
    const isPrintServer = localStorage.getItem('isPrintServer') === 'true';

    if (!isPrintServer) {
      console.log('Esta máquina NO es el servidor de impresión. Ignorando.');
      return;
    }

    // 2. Si tiene permiso, verificamos que sea Electron y lo despertamos
    if ((window as any).require) {
      try {
        const { ipcRenderer } = (window as any).require('electron');
        ipcRenderer.send('iniciar-servidor-impresion', this.branchId);
        console.log('📡 Servidor de impresión INICIADO en esta máquina.');
      } catch (error) {
        console.warn('Ejecutando en navegador, no se puede iniciar servidor TCP.');
      }
    }
  }

  toggleTheme() {
    this.themeService.toggleTheme();
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  // Detecta el scroll dentro del contenedor principal
  onScroll(event: Event) {
    const target = event.target as HTMLElement;
    const currentScroll = target.scrollTop;

    // Si scrolleamos hacia abajo más de 60px, ocultamos el header
    if (currentScroll > this.lastScrollTop && currentScroll > 60) {
      this.isHeaderHidden = true;
    } else if (currentScroll < this.lastScrollTop) {
      // Si scrolleamos hacia arriba, lo mostramos
      this.isHeaderHidden = false;
    }
    this.lastScrollTop = currentScroll;
  }
}