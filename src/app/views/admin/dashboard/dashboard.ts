import { Component, OnInit, inject, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../../services/admin';
import { AuthService } from '../../../services/auth';
import { DataStoreService } from '../../../services/data-store.service'; // 🔥 IMPORTAMOS EL CEREBRO CENTRAL
import { Firestore, collection, query, where, getDocs, writeBatch, doc } from '@angular/fire/firestore';

declare var Chart: any;
declare var XLSX: any;

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class DashboardComponent implements OnInit, AfterViewInit {
  private adminService = inject(AdminService);
  private authService = inject(AuthService);
  private dataStore = inject(DataStoreService); // 🔥 INYECTAMOS EL CEREBRO
  private firestore = inject(Firestore);

  branchId = this.authService.getBranchId();
  userName = this.authService.getCurrentWaiterName();

  activeTab: 'dashboard' | 'history' | 'categories' | 'products' | 'extras' | 'staff' | 'settings' = 'dashboard';
  isLoading = false;
  isSyncing = false; 

  isSidebarOpen = false;

  // --- DASHBOARD Y REPORTES ---
  startDate: string = this.getTodayString();
  endDate: string = this.getTodayString();
  orders: any[] = [];
  totalSales = 0; totalEfectivo = 0; totalYape = 0; totalTarjeta = 0; totalOrders = 0;

  @ViewChild('paymentChart') paymentChartRef!: ElementRef;
  @ViewChild('typeChart') typeChartRef!: ElementRef;
  chartPaymentInst: any; chartTypeInst: any;

  // --- CATEGORÍAS ---
  categories: any[] = [];
  showCategoryModal = false;
  editingCategory: any = { name: '', branchId: this.branchId, order: 999 }; 
  isSavingOrder = false; 

  // --- PRODUCTOS Y FILTROS ---
  products: any[] = [];
  showProductModal = false;
  editingProduct: any = this.getEmptyProduct();
  searchQuery: string = '';
  filterCategory: string = '';

  get filteredProducts() {
    return this.products.filter(prod => {
      const matchesName = prod.name.toLowerCase().includes(this.searchQuery.toLowerCase());
      const matchesCategory = this.filterCategory ? prod.category === this.filterCategory : true;
      return matchesName && matchesCategory;
    });
  }

  // --- PERSONAL ---
  staff: any[] = [];
  showStaffModal = false;
  editingStaff: any = { name: '', pass: '', role: 'waiter', branchId: this.branchId };

  // --- EXTRAS ---
  extras: any[] = [];
  showExtraModal = false;
  editingExtra: any = { active: true, name: '', type: 'crema', price: 0, branchId: this.branchId, targetCategories: [] };

  // --- CONFIGURACIÓN E IMPRESORAS ---
  branchSettings: any = { tableCount: 15, printers: [], deliFlashEnabled: false }; 
  showPrinterModal = false;
  editingPrinter: any = { id: '', name: '', ip: '', isMain: false, categories: [] };
  isLocalPrintServer = localStorage.getItem('isPrintServer') === 'true';

  ngOnInit() { 
    this.loadData(); 

    // 🔥 1. DISPARAMOS LA CARGA EN SEGUNDO PLANO
    this.dataStore.loadAllData(this.branchId);

    // 🔥 2. CONECTAMOS LAS VARIABLES A LA MEMORIA RAM (Suscripción Reactiva)
    this.dataStore.categories$.subscribe(data => this.categories = data);
    this.dataStore.products$.subscribe(data => this.products = data);
    this.dataStore.extras$.subscribe(data => this.extras = data);
  }

  ngAfterViewInit() { if (this.activeTab === 'dashboard') this.initCharts(); }

  toggleSidebar() {
    this.isSidebarOpen = !this.isSidebarOpen;
  }

  // 🔥 SET TAB OPTIMIZADO (Cambio de pestañas instantáneo)
  setTab(tab: any) {
    this.activeTab = tab;
    this.isSidebarOpen = false;
    
    if (tab === 'dashboard') setTimeout(() => this.initCharts(), 100);
    else if (tab === 'staff') this.loadStaff(); // Personal sigue igual
    else if (tab === 'settings') this.loadSettings(); // Ajustes sigue igual
    // Categorías, Productos y Extras ya NO se cargan aquí. La RAM los inyecta al instante.
  }

  getTodayString() { return new Date().toISOString().split('T')[0]; }

  // ==========================================
  // CARGA DE DATOS (DASHBOARD)
  // ==========================================
  async loadData() {
    this.isLoading = true;
    const start = new Date(this.startDate + 'T05:00:00');
    const end = new Date(this.endDate + 'T05:00:00');
    end.setDate(end.getDate() + 1);

    this.orders = await this.adminService.getOrdersByDateRange(this.branchId, start, end);

    this.calculateKPIs();
    if (this.activeTab === 'dashboard') this.updateCharts();
    this.isLoading = false;
  }

  calculateKPIs() {
    this.totalSales = 0; this.totalEfectivo = 0; this.totalYape = 0; this.totalTarjeta = 0;
    this.totalOrders = this.orders.length;
    const paidOrders = this.orders.filter(o => o.status === 'paid');
    paidOrders.forEach(o => {
      const total = Number(o.total) || 0;
      this.totalSales += total;
      if (o.paymentMethod === 'Efectivo') this.totalEfectivo += total;
      else if (o.paymentMethod === 'Yape/Plin') this.totalYape += total;
      else if (o.paymentMethod === 'Tarjeta') this.totalTarjeta += total;
    });
  }

  initCharts() {
    if (!this.paymentChartRef || !this.typeChartRef) return;
    if (this.chartPaymentInst) this.chartPaymentInst.destroy();
    if (this.chartTypeInst) this.chartTypeInst.destroy();

    const ctxPay = this.paymentChartRef.nativeElement.getContext('2d');
    this.chartPaymentInst = new Chart(ctxPay, { type: 'doughnut', data: { labels: ['Efectivo', 'Yape/Plin', 'Tarjeta'], datasets: [{ data: [0, 0, 0], backgroundColor: ['#4CAF50', '#00bcd4', '#2196F3'] }] }, options: { responsive: true, maintainAspectRatio: false } });

    const ctxType = this.typeChartRef.nativeElement.getContext('2d');
    this.chartTypeInst = new Chart(ctxType, { type: 'pie', data: { labels: ['Mesa', 'Llevar', 'Delivery'], datasets: [{ data: [0, 0, 0], backgroundColor: ['#FF9800', '#9C27B0', '#F44336'] }] }, options: { responsive: true, maintainAspectRatio: false } });
    this.updateCharts();
  }

  updateCharts() {
    if (!this.chartPaymentInst || !this.chartTypeInst) return;
    this.chartPaymentInst.data.datasets[0].data = [this.totalEfectivo, this.totalYape, this.totalTarjeta];
    this.chartPaymentInst.update();
    let countMesa = 0, countLlevar = 0, countDelivery = 0;
    this.orders.forEach(o => {
      if (o.type === 'local') countMesa++; else if (o.type === 'llevar') countLlevar++; else if (o.type === 'delivery') countDelivery++;
    });
    this.chartTypeInst.data.datasets[0].data = [countMesa, countLlevar, countDelivery];
    this.chartTypeInst.update();
  }

  exportToExcel() {
    if (this.orders.length === 0) return alert("No hay datos");
    const exportData = this.orders.map(o => ({ Fecha: o.createdAt?.toDate ? o.createdAt.toDate().toLocaleString() : '', Estado: o.status, Tipo: o.type, Mesa: o.table || '-', Cliente: o.clientName, Mesero: o.waiter, Pago: o.paymentMethod || '-', Total: o.total }));
    const ws = XLSX.utils.json_to_sheet(exportData); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Ventas"); XLSX.writeFile(wb, `Reporte_Ventas_${this.startDate}.xlsx`);
  }

  // ==========================================
  // CATEGORÍAS (AHORA SINCRONIZADAS CON RAM)
  // ==========================================
  openCategoryModal(cat?: any) {
    const nextOrder = this.categories.length > 0 ? this.categories.length + 1 : 1;
    this.editingCategory = cat ? { ...cat } : { name: '', branchId: this.branchId, order: nextOrder };
    this.showCategoryModal = true;
  }

  async saveCategory() {
    if (!this.editingCategory.name) return alert("El nombre es requerido");
    await this.adminService.saveCategory(this.editingCategory);
    this.showCategoryModal = false;
    await this.dataStore.reloadCategories(this.branchId); // 🔥 Actualizamos RAM
  }

  async deleteCategory(id: string) {
    if (confirm("¿Eliminar categoría?")) {
      await this.adminService.deleteCategory(id);
      await this.dataStore.reloadCategories(this.branchId); // 🔥 Actualizamos RAM
    }
  }

  moveCategoryUp(index: number) {
    if (index === 0) return; 
    const temp = this.categories[index];
    this.categories[index] = this.categories[index - 1];
    this.categories[index - 1] = temp;
    this.recalculateCategoryOrders();
  }

  moveCategoryDown(index: number) {
    if (index === this.categories.length - 1) return; 
    const temp = this.categories[index];
    this.categories[index] = this.categories[index + 1];
    this.categories[index + 1] = temp;
    this.recalculateCategoryOrders();
  }

  recalculateCategoryOrders() {
    this.categories.forEach((cat, idx) => {
      cat.order = idx + 1;
    });
  }

  async saveNewCategoryOrder() {
    this.isSavingOrder = true;
    try {
      const batch = writeBatch(this.firestore);
      
      this.categories.forEach(cat => {
        const docRef = doc(this.firestore, `categories/${cat.id}`);
        batch.update(docRef, { order: cat.order });
      });

      await batch.commit();
      await this.dataStore.reloadCategories(this.branchId); // 🔥 Actualizamos RAM
      alert('✅ Nuevo orden guardado. Los cajeros ya verán el menú actualizado.');
    } catch (error) {
      console.error('Error guardando el orden:', error);
      alert('❌ Error al guardar el orden. Intenta de nuevo.');
    } finally {
      this.isSavingOrder = false;
    }
  }

  // ==========================================
  // PRODUCTOS (AHORA SINCRONIZADOS CON RAM)
  // ==========================================
  getEmptyProduct() { return { name: '', price: 0, category: '', stock: -1, branchId: this.branchId, variations: [], flavorCount: 0 }; }

  openProductModal(prod?: any) {
    this.editingProduct = prod ? JSON.parse(JSON.stringify(prod)) : this.getEmptyProduct();
    if (!this.editingProduct.variations) this.editingProduct.variations = [];
    if (this.editingProduct.flavorCount === undefined) this.editingProduct.flavorCount = 0;
    this.showProductModal = true;
  }

  async saveProduct() {
    if (!this.editingProduct.name || !this.editingProduct.category) return alert("Nombre y Categoría requeridos");
    await this.adminService.saveProduct(this.editingProduct);
    this.showProductModal = false;
    await this.dataStore.reloadProducts(this.branchId); // 🔥 Actualizamos RAM
  }

  async deleteProduct(id: string) {
    if (confirm("¿Eliminar producto?")) {
      await this.adminService.deleteProduct(id);
      await this.dataStore.reloadProducts(this.branchId); // 🔥 Actualizamos RAM
    }
  }

  addVariationGroup() { this.editingProduct.variations.push({ name: '', options: [] }); }
  removeVariationGroup(index: number) { this.editingProduct.variations.splice(index, 1); }
  addVariationOption(groupIndex: number) { this.editingProduct.variations[groupIndex].options.push({ name: '', price: 0 }); }
  removeVariationOption(groupIndex: number, optionIndex: number) { this.editingProduct.variations[groupIndex].options.splice(optionIndex, 1); }

  // ==========================================
  // PERSONAL
  // ==========================================
  async loadStaff() { this.staff = await this.adminService.getStaff(this.branchId); }

  openStaffModal(person?: any) {
    this.editingStaff = person ? { ...person } : { name: '', pass: '', role: 'waiter', branchId: this.branchId };
    this.showStaffModal = true;
  }

  async saveStaff() {
    if (!this.editingStaff.name || !this.editingStaff.pass) return alert("Nombre y contraseña son obligatorios.");
    await this.adminService.saveStaff(this.editingStaff);
    this.showStaffModal = false;
    this.loadStaff();
  }

  async deleteStaff(id: string) {
    if (confirm("¿Eliminar usuario? Ya no podrá acceder al sistema.")) {
      await this.adminService.deleteStaff(id);
      this.loadStaff();
    }
  }

  // ==========================================
  // EXTRAS (AHORA SINCRONIZADOS CON RAM)
  // ==========================================
  openExtraModal(extra?: any) {
    if (extra) {
      this.editingExtra = { ...extra };
      if (!this.editingExtra.targetCategories) this.editingExtra.targetCategories = [];

      if (extra._collection === 'extras_creams') this.editingExtra.type = 'crema';
      if (extra._collection === 'extras_addons') this.editingExtra.type = 'adicional';
      if (extra._collection === 'extras_toppings') this.editingExtra.type = 'topping';
    } else {
      this.editingExtra = { active: true, name: '', type: 'crema', price: 0, branchId: this.branchId, targetCategories: [] };
    }
    this.showExtraModal = true;
  }

  toggleExtraCategory(catName: string) {
    const idx = this.editingExtra.targetCategories.indexOf(catName);
    if (idx > -1) {
      this.editingExtra.targetCategories.splice(idx, 1);
    } else {
      this.editingExtra.targetCategories.push(catName);
    }
  }

  async saveExtra() {
    if (!this.editingExtra.name) return alert("El nombre es obligatorio.");
    await this.adminService.saveExtra(this.editingExtra);
    this.showExtraModal = false;
    await this.dataStore.reloadExtras(this.branchId); // 🔥 Actualizamos RAM
  }

  async deleteExtra(extra: any) {
    if (confirm("¿Eliminar este extra?")) {
      await this.adminService.deleteExtra(extra.id, extra._collection);
      await this.dataStore.reloadExtras(this.branchId); // 🔥 Actualizamos RAM
    }
  }

  // ==========================================
  // CONFIGURACIÓN E IMPRESORAS
  // ==========================================
  async loadSettings() {
    const settings = await this.adminService.getBranchSettings(this.branchId);
    if (settings) {
      this.branchSettings = settings;
      if (!this.branchSettings.printers) this.branchSettings.printers = [];
      if (this.branchSettings.deliFlashEnabled === undefined) this.branchSettings.deliFlashEnabled = false;
    }
  }

  async saveSettings() {
    await this.adminService.saveBranchSettings(this.branchId, this.branchSettings);
    alert("Configuración general guardada correctamente.");
  }

  openPrinterModal(printer?: any) {
    if (printer) {
      this.editingPrinter = { ...printer };
      if (!this.editingPrinter.categories) this.editingPrinter.categories = [];
    } else {
      this.editingPrinter = { id: Date.now().toString(), name: '', ip: '', isMain: false, categories: [] };
    }
    this.showPrinterModal = true;
  }

  togglePrinterCategory(catName: string) {
    const idx = this.editingPrinter.categories.indexOf(catName);
    if (idx > -1) {
      this.editingPrinter.categories.splice(idx, 1);
    } else {
      this.editingPrinter.categories.push(catName);
    }
  }

  savePrinter() {
    if (!this.editingPrinter.name || !this.editingPrinter.ip) {
      return alert("El nombre y la IP son obligatorios.");
    }

    if (!this.branchSettings.printers) this.branchSettings.printers = [];

    const idx = this.branchSettings.printers.findIndex((p: any) => p.id === this.editingPrinter.id);
    if (idx > -1) {
      this.branchSettings.printers[idx] = { ...this.editingPrinter };
    } else {
      this.branchSettings.printers.push({ ...this.editingPrinter });
    }

    this.adminService.saveBranchSettings(this.branchId, this.branchSettings);
    this.showPrinterModal = false;
  }

  deletePrinter(id: string) {
    if (confirm("¿Estás seguro de eliminar esta impresora?")) {
      this.branchSettings.printers = this.branchSettings.printers.filter((p: any) => p.id !== id);
      this.adminService.saveBranchSettings(this.branchId, this.branchSettings);
    }
  }

  togglePrintServer() {
    localStorage.setItem('isPrintServer', this.isLocalPrintServer.toString());
    if (this.isLocalPrintServer) {
      alert("⚠️ Has activado esta PC como el Servidor Maestro. Por favor, reinicia el sistema para aplicar.");
    } else {
      alert("Servidor desactivado en este equipo.");
    }
  }

  // ==========================================
  // 🛵 INTEGRACIÓN DELIFLASH (ESPEJO)
  // ==========================================
  async sincronizarMenuConWeb() {
    if (!confirm("¿CONFIRMAR SINCRONIZACIÓN TOTAL?\nSe subirán productos, categorías y extras a la Web para que los clientes puedan pedir.")) return;

    this.isSyncing = true;
    const MI_BRAND_ID = "pizza_family";

    try {
      const batch = writeBatch(this.firestore);
      let totalOps = 0;

      const colecciones = [
        'menu',
        'categories',
        'extras_creams',
        'extras_addons',
        'extras_toppings',
        'extras_flavors'
      ];

      for (const colName of colecciones) {
        const qLocal = query(collection(this.firestore, colName), where("branchId", "==", this.branchId));
        const snapshot = await getDocs(qLocal);

        snapshot.forEach(docLocal => {
          const data = docLocal.data();
          const docRefCentral = doc(this.firestore, `marketplace_${colName}`, docLocal.id);

          const dataEspejo = {
            ...data,
            branchId: this.branchId,
            brandId: MI_BRAND_ID,
            lastUpdate: new Date()
          };
          batch.set(docRefCentral, dataEspejo);
          totalOps++;
        });
      }

      if (totalOps > 0) {
        await batch.commit();
        alert(`✅ ¡Sincronización Exitosa! ${totalOps} elementos listos en DeliFlash.`);
      } else {
        alert("⚠️ No se encontraron datos en esta sede para subir.");
      }

    } catch (error: any) {
      console.error("Error al sincronizar con DeliFlash:", error);
      alert("❌ Error: " + error.message);
    } finally {
      this.isSyncing = false;
    }
  }
}