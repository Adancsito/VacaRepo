import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Firestore, collection, getDocs, query, where, Timestamp } from '@angular/fire/firestore';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-supremo',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './supremo.html',
  styleUrl: './supremo.scss'
})
export class SupremoComponent implements OnInit {
  private firestore = inject(Firestore);
  private authService = inject(AuthService);
  private router = inject(Router);

  brandIcon = environment.marca.icono;
  brandTextHighlight = environment.marca.textoHighlight;

  isLoading = true;
  globalTotal: number = 0;
  totalOrdersCount: number = 0;
  userName: string = '';
  
  // Array para mostrar el rendimiento de cada sucursal
  branchStats: { id: string, name: string, total: number, orderCount: number }[] = [];

  async ngOnInit() {
    // Seguridad: Solo superadmins en modo GLOBAL pueden entrar aquí
    // 🔥 FIX: Usamos tu método getCurrentUser() en lugar del inventado getSession()
    const session = this.authService.getCurrentUser(); 
    
    if (!session || session.branchId !== 'GLOBAL' || session.role !== 'superadmin') {
      this.router.navigate(['/login']);
      return;
    }

    this.userName = session.name;
    await this.loadGlobalStats();
  }

  async loadGlobalStats() {
    this.isLoading = true;
    try {
      // 1. Obtener todas las sucursales
      const branchesSnap = await getDocs(collection(this.firestore, 'branches'));
      const branchesMap = new Map<string, string>();
      
      this.branchStats = [];
      branchesSnap.forEach(doc => {
        branchesMap.set(doc.id, doc.data()['name'] || doc.id);
        this.branchStats.push({
          id: doc.id,
          name: doc.data()['name'] || doc.id,
          total: 0,
          orderCount: 0
        });
      });

      // 2. Definir "Hoy" a nivel global (desde la medianoche hasta ahora)
      const startOfDay = new Date();
      startOfDay.setHours(5, 30, 0, 0);
      const startOfDayTimestamp = Timestamp.fromDate(startOfDay);

      // 3. Consultar TODAS las ventas pagadas de hoy
      const ordersRef = collection(this.firestore, 'orders');
      const q = query(ordersRef, 
        where('status', '==', 'paid'),
        where('closedAt', '>=', startOfDayTimestamp)
      );
      
      const ordersSnap = await getDocs(q);

      this.globalTotal = 0;
      this.totalOrdersCount = 0;

      // 4. Procesar y sumar
      ordersSnap.forEach(doc => {
        const order = doc.data();
        const branchId = order['branchId'];
        const total = Number(order['total'] || 0);

        this.globalTotal += total;
        this.totalOrdersCount++;

        const branchStat = this.branchStats.find(b => b.id === branchId);
        if (branchStat) {
          branchStat.total += total;
          branchStat.orderCount++;
        }
      });

      // 5. Ordenar las sucursales por la que más ha vendido (Ranking)
      this.branchStats.sort((a, b) => b.total - a.total);

    } catch (error) {
      console.error("Error cargando el panel Supremo:", error);
    } finally {
      this.isLoading = false;
    }
  }

  cerrarSesion() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  recargarDatos() {
    this.loadGlobalStats();
  }
}