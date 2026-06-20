import { Injectable, inject } from '@angular/core';
import { Firestore, collection, query, where, getDocs } from '@angular/fire/firestore';
import { Router } from '@angular/router';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly firestore = inject(Firestore);
  private readonly router = inject(Router);

  constructor() { }

  // 1. Busca coincidencias exactas de Nombre Y Contraseña en todas las sucursales
  async getUsersByNameAndPassword(name: string, password: string): Promise<any[]> {
    const waitersRef = collection(this.firestore, 'waiters');
    // En Firestore, encadenar "where" con "==" funciona nativamente sin necesidad de crear índices manuales
    const q = query(
      waitersRef, 
      where('name', '==', name), 
      where('pass', '==', password)
    );
    const snap = await getDocs(q);
    return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }

  // 2. Establece la sesión activa en el navegador
  setSession(userData: any) {
    localStorage.setItem('currentUser', JSON.stringify(userData));
    localStorage.setItem('branchId', userData.branchId);
    localStorage.setItem('userRole', userData.role);
    localStorage.setItem('userName', userData.name);
  }

  // 3. Cierra sesión
  logout() {
    localStorage.clear();
    this.router.navigate(['/login']);
  }

  // --- GETTERS ---
  getCurrentUser() {
    const userStr = localStorage.getItem('currentUser');
    return userStr ? JSON.parse(userStr) : null;
  }

  getCurrentWaiterName(): string {
    return localStorage.getItem('userName') || 'Desconocido';
  }

  getBranchId(): string {
    return localStorage.getItem('branchId') || '';
  }

  isSupervisor(): boolean {
    const role = localStorage.getItem('userRole');
    return role === 'admin' || role === 'superadmin';
  }

  isGlobalMode(): boolean {
    return localStorage.getItem('branchId') === 'GLOBAL';
  }

  isLoggedIn(): boolean {
    return !!localStorage.getItem('currentUser');
  }
}