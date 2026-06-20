import { Injectable, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AdminService } from './admin'; // Asegúrate de que la ruta sea correcta

@Injectable({
  providedIn: 'root'
})
export class DataStoreService {
  private readonly adminService = inject(AdminService);

  // 🧠 LAS CAJAS FUERTES EN MEMORIA RAM
  private categoriesSubject = new BehaviorSubject<any[]>([]);
  private productsSubject = new BehaviorSubject<any[]>([]);
  private extrasSubject = new BehaviorSubject<any[]>([]);

  // 📡 OBSERVABLES (Las ventanas por donde los modales miran los datos instantáneamente)
  public categories$ = this.categoriesSubject.asObservable();
  public products$ = this.productsSubject.asObservable();
  public extras$ = this.extrasSubject.asObservable();

  // 🚦 Estado de carga para no pedir dos veces
  private isLoaded = false;

  constructor() { }

  /**
   * 🚀 CARGA INICIAL EXTREMA: Se llama UNA SOLA VEZ al abrir el sistema.
   * Carga todo en paralelo y lo guarda en la memoria RAM.
   */
  async loadAllData(branchId: string, forceReload: boolean = false) {
    // Si ya está cargado y no forzamos recarga, no hacemos nada (Velocidad pura)
    if (this.isLoaded && !forceReload) return;

    try {
      // Pedimos todo a Firebase al mismo tiempo (mucho más rápido que uno por uno)
      const [cats, prods, extrs] = await Promise.all([
        this.adminService.getCategories(branchId),
        this.adminService.getProducts(branchId),
        this.adminService.getExtras(branchId)
      ]);

      // Guardamos en las cajas fuertes de la RAM
      this.categoriesSubject.next(cats.sort((a: any, b: any) => (a.order || 999) - (b.order || 999)));
      this.productsSubject.next(prods);
      this.extrasSubject.next(extrs);

      this.isLoaded = true;
      console.log('⚡ Cerebro Central Cargado en RAM');
    } catch (error) {
      console.error('Error cargando el Cerebro Central:', error);
    }
  }

  // ==========================================
  // MÉTODOS PARA OBTENER DATOS SINCRONAMENTE (Modales instantáneos)
  // ==========================================
  
  getCategoriesSync() {
    return this.categoriesSubject.getValue();
  }

  getProductsSync() {
    return this.productsSubject.getValue();
  }

  getExtrasSync() {
    return this.extrasSubject.getValue();
  }

  // ==========================================
  // MÉTODOS PARA RECARGAR (Cuando agregas, editas o borras algo)
  // ==========================================
  
  async reloadCategories(branchId: string) {
    const cats = await this.adminService.getCategories(branchId);
    this.categoriesSubject.next(cats.sort((a: any, b: any) => (a.order || 999) - (b.order || 999)));
  }

  async reloadProducts(branchId: string) {
    const prods = await this.adminService.getProducts(branchId);
    this.productsSubject.next(prods);
  }

  async reloadExtras(branchId: string) {
    const extrs = await this.adminService.getExtras(branchId);
    this.extrasSubject.next(extrs);
  }
}