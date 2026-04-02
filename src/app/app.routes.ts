import { Routes, CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from './services/auth';

// Importamos los componentes
import { LoginComponent } from './views/auth/login/login';
import { MainLayoutComponent } from './layout/main-layout/main-layout';
import { NuevaVentaComponent } from './views/pos/nueva-venta/nueva-venta';
import { DashboardComponent } from './views/admin/dashboard/dashboard';
import { TurnosComponent } from './views/turnos/turnos';
import { DevMaestroComponent } from './views/dev-maestro/dev-maestro';
import { DevMaestroPrintersComponent } from './views/dev-maestro/dev-maestro-printers/dev-maestro-printers';
import { SupremoComponent } from './views/supremo/supremo';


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
    path: '3c3b9a4a3a5c0d7e60f2f3a5f0a1c5e4f6f5b6d3c8e4e6a5f2c3b4a5d6e7f8', // Pon el nombre extraño que quieras
    component: DevMaestroComponent
  },
    {
    path: 'devimpresioncomponent', // Pon el nombre extraño que quieras
    component: DevMaestroPrintersComponent
  },
  { path: 'supremo', component: SupremoComponent },
  
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard], // <-- PROTEGEMOS TODO EL LAYOUT
    children: [
      {
        path: 'caja-rapida',
        children: [
          { path: 'nueva-venta', component: NuevaVentaComponent },
          { path: '', redirectTo: 'nueva-venta', pathMatch: 'full' }
        ]
      },
      {
        path: 'turnos',
        component: TurnosComponent 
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