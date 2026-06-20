import { Component, OnInit, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { Firestore, collection, getDocs, query, where, Timestamp } from '@angular/fire/firestore';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-supremo',
  standalone: true,
  imports: [CommonModule, DatePipe],
  templateUrl: './supremo.html',
  styleUrl: './supremo.scss'
})
export class SupremoComponent implements OnInit {
  private readonly firestore = inject(Firestore);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  brandIcon = environment.marca.icono || '👑';
  brandTextHighlight = environment.marca.textoHighlight || 'Supremo';

  isLoading = true;
  userName: string = '';
  
  // KPIs Globales
  globalTotal: number = 0;
  totalOrdersCount: number = 0;
  totalEfectivo: number = 0;
  totalDigital: number = 0; // Yape + Tarjeta
  
  // Rankings y Feed
  branchStats: { id: string, name: string, total: number, orderCount: number, avgTicket: number }[] = [];
  recentActivity: any[] = []; // Últimos pedidos a nivel global

  async ngOnInit() {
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
      // 1. Obtener sucursales
      const branchesSnap = await getDocs(collection(this.firestore, 'branches'));
      const branchesMap = new Map<string, string>();
      
      this.branchStats = [];
      branchesSnap.forEach(doc => {
        branchesMap.set(doc.id, doc.data()['name'] || doc.id);
        this.branchStats.push({ id: doc.id, name: doc.data()['name'] || doc.id, total: 0, orderCount: 0, avgTicket: 0 });
      });

      // 2. Definir "Hoy" (Ajustado a las 5:30 AM)
      const startOfDay = new Date();
      startOfDay.setHours(5, 30, 0, 0);
      const startOfDayTimestamp = Timestamp.fromDate(startOfDay);

      // 3. Consultar ventas pagadas de hoy
      const ordersRef = collection(this.firestore, 'orders');
      const q = query(ordersRef, where('status', '==', 'paid'), where('closedAt', '>=', startOfDayTimestamp));
      const ordersSnap = await getDocs(q);

      // Resetear contadores
      this.globalTotal = 0; this.totalOrdersCount = 0; 
      this.totalEfectivo = 0; this.totalDigital = 0;
      let allOrders: any[] = [];

      // 4. Procesar data
      ordersSnap.forEach(doc => {
        const order = doc.data();
        const branchId = order['branchId'];
        const total = Number(order['total'] || 0);
        const method = order['paymentMethod'] || 'Efectivo';

        this.globalTotal += total;
        this.totalOrdersCount++;

        // Desglose de Pagos
        if (method === 'Efectivo') this.totalEfectivo += total;
        else this.totalDigital += total;

        // Atribuir a Sucursal
        const branchStat = this.branchStats.find(b => b.id === branchId);
        if (branchStat) {
          branchStat.total += total;
          branchStat.orderCount++;
        }

        allOrders.push({
          ...order,
          id: doc.id.substring(0, 5).toUpperCase(), // 🔥 Fix: ID procesado en TypeScript
          branchName: branchesMap.get(branchId) || 'Desconocida',
          timeMillis: order['closedAt']?.toMillis() || 0
        });
      });

      // 5. Cálculos Finales y Ordenamiento
      this.branchStats.forEach(b => b.avgTicket = b.orderCount > 0 ? (b.total / b.orderCount) : 0);
      this.branchStats.sort((a, b) => b.total - a.total); // Ranking por ventas

      // Historial en vivo (Los 8 más recientes)
      this.recentActivity = allOrders.sort((a, b) => b.timeMillis - a.timeMillis).slice(0, 8);

    } catch (error) {
      console.error("Error cargando el panel Supremo:", error);
    } finally {
      this.isLoading = false;
    }
  }

  cerrarSesion() { this.authService.logout(); this.router.navigate(['/login']); }
  recargarDatos() { this.loadGlobalStats(); }
}