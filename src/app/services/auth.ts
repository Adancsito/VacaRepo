import { Injectable, inject } from '@angular/core';
import { Firestore, collection, query, where, getDocs } from '@angular/fire/firestore';
import { Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private firestore = inject(Firestore);
  private router = inject(Router);

  private currentUserSource = new BehaviorSubject<any>(null);
  currentUser$ = this.currentUserSource.asObservable();

  constructor() {
    const savedUser = localStorage.getItem('activeWaiter'); 
    if (savedUser) {
      this.currentUserSource.next(JSON.parse(savedUser));
    }
  }

  async login(name: string, pass: string): Promise<boolean> {
    const waitersRef = collection(this.firestore, 'waiters'); 
    const q = query(waitersRef, where('name', '==', name), where('pass', '==', pass));
    
    try {
      const querySnapshot = await getDocs(q);
      if (!querySnapshot.empty) {
        const userDoc = querySnapshot.docs[0];
        const userData = { id: userDoc.id, ...userDoc.data() };
        this.currentUserSource.next(userData);
        localStorage.setItem('activeWaiter', JSON.stringify(userData));
        return true;
      }
      return false;
    } catch (error) {
      console.error("Error al iniciar sesión:", error);
      return false;
    }
  }

  logout() {
    this.currentUserSource.next(null);
    localStorage.removeItem('activeWaiter');
    this.router.navigate(['/login']);
  }

  isLoggedIn(): boolean { return this.currentUserSource.value !== null; }
  isSupervisor(): boolean {
    const user = this.currentUserSource.value;
    return user && (user.role?.toLowerCase() === 'supervisor' || user.role?.toLowerCase() === 'admin');
  }
  getCurrentBranchId(): string { return this.currentUserSource.value?.branchId || ''; }
  getCurrentWaiterName(): string { return this.currentUserSource.value?.name || 'Desconocido'; }
}