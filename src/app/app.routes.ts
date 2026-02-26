import { Routes, CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from './services/auth';

// Importamos los componentes
import { LoginComponent } from './views/auth/login/login';
import { MainLayoutComponent } from './layout/main-layout/main-layout';
import { MonitorCajaComponent } from './views/pos/monitor-caja/monitor-caja';
import { NuevaVentaComponent } from './views/pos/nueva-venta/nueva-venta';
import { DashboardComponent } from './views/admin/dashboard/dashboard';

// --- GUARDIA DE AUTENTICACIÓN ---
// Evita que entren a las rutas si no están logueados
export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  if (authService.isLoggedIn()) {
    return true;
  } else {
    router.navigate(['/login']);
    return false;
  }
};

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard], // <-- PROTEGEMOS TODO EL LAYOUT
    children: [
      {
        path: 'caja-rapida',
        component: MonitorCajaComponent,
        children: [
          { path: 'nueva-venta', component: NuevaVentaComponent },
          { path: '', redirectTo: 'nueva-venta', pathMatch: 'full' }
        ]
      },
      {
        path: 'admin',
        component: DashboardComponent
        // Aquí podríamos agregar un supervisorGuard más adelante
      },
      { path: '', redirectTo: 'caja-rapida', pathMatch: 'full' }
    ]
  },
  { path: '**', redirectTo: 'login' } // Cualquier ruta rara, va al login
];