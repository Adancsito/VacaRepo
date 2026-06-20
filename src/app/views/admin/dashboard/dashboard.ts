import { Component, OnInit, inject, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../../services/admin';
import { AuthService } from '../../../services/auth';
import { DataStoreService } from '../../../services/data-store.service';
import { DeliflashService } from '../../../services/deliflash.service';
import { InventoryService } from '../../../services/inventory.service';
import { ToastService } from '../../../services/toast.service';
import { IngredientWithStatus, MermaReason, StockMode } from '../../../models/inventory.models';
import { Firestore, writeBatch, doc } from '@angular/fire/firestore';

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
  private readonly adminService   = inject(AdminService);
  private readonly authService    = inject(AuthService);
  private readonly dataStore      = inject(DataStoreService);
  private readonly deliflashService = inject(DeliflashService);
  private readonly inventoryService = inject(InventoryService);
  private readonly toast            = inject(ToastService);
  private readonly firestore        = inject(Firestore);

  branchId = this.authService.getBranchId();
  userName = this.authService.getCurrentWaiterName();

  activeTab: 'dashboard' | 'history' | 'categories' | 'products' | 'extras' | 'staff' | 'settings' | 'inventario' = 'dashboard';
  isLoading = false;
  isSyncing = false; 

  isSidebarOpen = false;

  // --- DASHBOARD Y REPORTES ---
  startDate: string = this.getTodayString();
  endDate: string = this.getTodayString();
  orders: any[] = [];
  totalSales = 0; totalEfectivo = 0; totalYape = 0; totalTarjeta = 0; totalOrders = 0;
  topProducts: { name: string; qty: number; revenue: number }[] = [];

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
  showStaffSuccessModal = false;
  isSavingStaff = false;
  isDeletingStaff = false;
  editingStaff: any = { name: '', lastName: '', dni: '', pass: '', role: 'waiter', branchId: this.branchId };
  staffErrors: { name: string; lastName: string; dni: string; pass: string } =
    { name: '', lastName: '', dni: '', pass: '' };

  // --- INVENTARIO ---
  ingredients: IngredientWithStatus[] = [];
  isLoadingIngredients = false;
  semaphoreFilter: 'all' | 'green' | 'yellow' | 'red' = 'all';
  ingredientSearchQuery = '';

  get semaphore() {
    return {
      green:  this.ingredients.filter(i => i.status === 'green'),
      yellow: this.ingredients.filter(i => i.status === 'yellow'),
      red:    this.ingredients.filter(i => i.status === 'red'),
    };
  }

  get filteredIngredients(): IngredientWithStatus[] {
    const q = this.ingredientSearchQuery.toLowerCase().trim();
    return this.ingredients.filter(i => {
      const matchFilter = this.semaphoreFilter === 'all' || i.status === this.semaphoreFilter;
      const matchSearch = !q || i.name.toLowerCase().includes(q);
      return matchFilter && matchSearch;
    });
  }

  // Modal: crear/editar ingrediente
  showIngredientModal = false;
  isSavingIngredient  = false;
  editingIngredient: any = {
    name: '', baseUnit: 'g', purchaseUnit: 'kg', conversionFactor: 1000,
    stock: 0, alertThreshold: 0, criticalThreshold: 0, costPerBaseUnit: 0, supplier: ''
  };

  // Modal: reponer stock
  showRestockModal = false;
  isRestocking     = false;
  restockTarget: IngredientWithStatus | null = null;
  restockQty       = 0;

  // Modal: registrar merma
  showMermaModal       = false;
  isRegisteringMerma   = false;
  mermaTarget: IngredientWithStatus | null = null;
  mermaQty             = 0;
  mermaReason: MermaReason = 'quemado';
  mermaNote            = '';

  // Recipe builder (para el modal de producto)
  recipeIngredientId   = '';
  recipeIngredientQty  = 0;

  get selectedIngredientForRecipe(): IngredientWithStatus | null {
    return this.ingredients.find(i => i.id === this.recipeIngredientId) ?? null;
  }

  // --- EXTRAS ---
  extras: any[] = [];
  showExtraModal = false;
  filterExtraType = '';
  filterExtraCategory = '';
  searchExtraQuery = '';
  editingExtra: any = { active: true, name: '', type: 'crema', price: 0, branchId: this.branchId, targetCategories: [] };

  get filteredExtras() {
    const q = this.searchExtraQuery.toLowerCase().trim();
    return this.extras.filter(e => {
      const matchType = !this.filterExtraType || e._collection === this.filterExtraType;
      const matchCat  = !this.filterExtraCategory
        || !e.targetCategories || e.targetCategories.length === 0
        || e.targetCategories.includes(this.filterExtraCategory);
      const matchSearch = !q || e.name.toLowerCase().includes(q);
      return matchType && matchCat && matchSearch;
    });
  }

  get extraCategories(): string[] {
    const cats = new Set<string>();
    this.extras.forEach(e => (e.targetCategories || []).forEach((c: string) => cats.add(c)));
    return Array.from(cats).sort();
  }

  countExtras(type: string) {
    return this.extras.filter(e => e._collection === type).length;
  }

  // --- CONFIGURACIÓN E IMPRESORAS ---
  branchSettings: any = { tableCount: 15, printers: [], deliFlashEnabled: false }; 
  showPrinterModal = false;
  editingPrinter: any = { id: '', name: '', ip: '', isMain: false, categories: [] };
  isLocalPrintServer = localStorage.getItem('isPrintServer') === 'true';

  ngOnInit() { 
    this.loadData(); 

    // 🔥 1. DISPARAMOS LA CARGA EN SEGUNDO PLANO
    this.dataStore.loadAllData(this.branchId);

    // 🔥 2. CONECTAMOS LAS VARIABLES A LA MEMORIA RAM
    this.dataStore.categories$.subscribe(data => this.categories = data);
    this.dataStore.products$.subscribe(data => this.products = data);
    this.dataStore.extras$.subscribe(data => this.extras = data);
  }

  ngAfterViewInit() { if (this.activeTab === 'dashboard') this.initCharts(); }

  toggleSidebar() {
    this.isSidebarOpen = !this.isSidebarOpen;
  }

  setTab(tab: any) {
    this.activeTab = tab;
    this.isSidebarOpen = false;

    if      (tab === 'dashboard')   setTimeout(() => this.initCharts(), 100);
    else if (tab === 'staff')       this.loadStaff();
    else if (tab === 'settings')    this.loadSettings();
    else if (tab === 'inventario')  this.loadIngredients();
    else if (tab === 'products')    this.loadIngredients(); // para el recipe builder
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
    this.isLoading = false;
    if (this.activeTab === 'dashboard') setTimeout(() => this.initCharts(), 80);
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
    this.computeTopProducts(paidOrders);
  }

  computeTopProducts(paidOrders: any[]) {
    const map = new Map<string, { qty: number; revenue: number }>();
    paidOrders.forEach(o => {
      (o.items || []).forEach((item: any) => {
        const name = item.name || 'Sin nombre';
        const qty = Number(item.qty) || 1;
        const price = Number(item.price) || 0;
        const prev = map.get(name) || { qty: 0, revenue: 0 };
        map.set(name, { qty: prev.qty + qty, revenue: prev.revenue + price * qty });
      });
    });
    this.topProducts = Array.from(map.entries())
      .map(([name, d]) => ({ name, ...d }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8);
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
    if (this.orders.length === 0) { this.toast.warning('No hay datos para exportar'); return; }
    const exportData = this.orders.map(o => ({ Fecha: o.createdAt?.toDate ? o.createdAt.toDate().toLocaleString() : '', Estado: o.status, Tipo: o.type, Mesa: o.table || '-', Cliente: o.clientName, Mesero: o.waiter, Pago: o.paymentMethod || '-', Total: o.total }));
    const ws = XLSX.utils.json_to_sheet(exportData); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Ventas"); XLSX.writeFile(wb, `Reporte_Ventas_${this.startDate}.xlsx`);
  }

  // ==========================================
  // CATEGORÍAS
  // ==========================================
  openCategoryModal(cat?: any) {
    const nextOrder = this.categories.length > 0 ? this.categories.length + 1 : 1;
    this.editingCategory = cat ? { ...cat } : { name: '', branchId: this.branchId, order: nextOrder };
    this.showCategoryModal = true;
  }

  async saveCategory() {
    if (!this.editingCategory.name) { this.toast.warning('El nombre es requerido'); return; }
    await this.adminService.saveCategory(this.editingCategory);
    this.showCategoryModal = false;
    await this.dataStore.reloadCategories(this.branchId);
    this.toast.success('Categoría guardada correctamente');
  }

  async deleteCategory(id: string) {
    if (confirm("¿Eliminar categoría?")) {
      await this.adminService.deleteCategory(id);
      await this.dataStore.reloadCategories(this.branchId);
      this.toast.success('Categoría eliminada');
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
      await this.dataStore.reloadCategories(this.branchId); 
      this.toast.success('Orden guardado — el menú ya está actualizado');
    } catch (error) {
      console.error('Error guardando el orden:', error);
      this.toast.error('Error al guardar el orden. Intenta de nuevo.');
    } finally {
      this.isSavingOrder = false;
    }
  }

  // ==========================================
  // PRODUCTOS
  // ==========================================
  getEmptyProduct() {
    return {
      name: '', price: 0, category: '', stock: -1, branchId: this.branchId,
      variations: [], flavorCount: 0,
      stockMode: 'unlimited' as StockMode, recipe: [], fixedStock: 0
    };
  }

  openProductModal(prod?: any) {
    this.editingProduct = prod ? JSON.parse(JSON.stringify(prod)) : this.getEmptyProduct();
    if (!this.editingProduct.variations)  this.editingProduct.variations  = [];
    if (this.editingProduct.flavorCount === undefined) this.editingProduct.flavorCount = 0;
    if (!this.editingProduct.stockMode)   this.editingProduct.stockMode   = 'unlimited';
    if (!this.editingProduct.recipe)      this.editingProduct.recipe      = [];
    if (this.editingProduct.fixedStock === undefined) this.editingProduct.fixedStock = 0;
    this.recipeIngredientId  = '';
    this.recipeIngredientQty = 0;
    this.showProductModal = true;
  }

  async saveProduct() {
    if (!this.editingProduct.name || !this.editingProduct.category) { this.toast.warning('Nombre y Categoría son requeridos'); return; }
    await this.adminService.saveProduct(this.editingProduct);
    this.showProductModal = false;
    await this.dataStore.reloadProducts(this.branchId);
    this.toast.success('Producto guardado correctamente');
  }

  async deleteProduct(id: string) {
    if (confirm("¿Eliminar producto?")) {
      await this.adminService.deleteProduct(id);
      await this.dataStore.reloadProducts(this.branchId);
      this.toast.success('Producto eliminado');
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
    this.editingStaff = person ? { ...person } : { name: '', lastName: '', dni: '', pass: '', role: '', branchId: this.branchId };
    this.staffErrors = { name: '', lastName: '', dni: '', pass: '' };
    this.showStaffModal = true;
  }

  validateStaffField(field: 'name' | 'lastName' | 'dni' | 'pass') {
    const onlyLetters = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/;
    const onlyDigits = /^\d+$/;
    const val = (this.editingStaff[field] || '').toString();

    if (field === 'name' || field === 'lastName') {
      if (!val) { this.staffErrors[field] = ''; return; }
      this.staffErrors[field] = !onlyLetters.test(val)
        ? '❌ Solo se permiten letras, sin números ni símbolos'
        : '';
      return;
    }

    if (field === 'dni') {
      if (!val) { this.staffErrors.dni = ''; return; }
      if (!onlyDigits.test(val)) {
        this.staffErrors.dni = '❌ El DNI solo permite números';
      } else if (val.length > 8) {
        this.staffErrors.dni = '❌ Debes ingresar DNI de exactamente 8 dígitos';
      } else {
        this.staffErrors.dni = '';
      }
      return;
    }

    if (field === 'pass') {
      if (!val) { this.staffErrors.pass = ''; return; }
      if (!onlyDigits.test(val)) {
        this.staffErrors.pass = '❌ El PIN solo permite números';
      } else if (val.length > 8) {
        this.staffErrors.pass = '❌ Máximo 8 dígitos para el PIN';
      } else {
        this.staffErrors.pass = '';
      }
    }
  }

  async saveStaff() {
    const onlyLettersRegex = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/;

    const name = (this.editingStaff.name || '').trim();
    const lastName = (this.editingStaff.lastName || '').trim();
    const dni = (this.editingStaff.dni || '').trim();
    const pass = (this.editingStaff.pass || '').toString().trim();
    const role = (this.editingStaff.role || '').trim();

    // --- Nombre ---
    if (!name) { this.toast.warning('Debes ingresar un Nombre'); return; }
    if (/\d/.test(name) || !onlyLettersRegex.test(name)) { this.toast.warning('El campo Nombre solo permite letras'); return; }
    if (name.length < 2) { this.toast.warning('El Nombre debe tener al menos 2 caracteres'); return; }
    if (name.length > 50) { this.toast.warning('El Nombre no puede superar 50 caracteres'); return; }

    // --- Apellido ---
    if (!lastName) { this.toast.warning('Debes ingresar un Apellido'); return; }
    if (/\d/.test(lastName) || !onlyLettersRegex.test(lastName)) { this.toast.warning('El campo Apellido solo permite letras'); return; }
    if (lastName.length < 2) { this.toast.warning('El Apellido debe tener al menos 2 caracteres'); return; }
    if (lastName.length > 50) { this.toast.warning('El Apellido no puede superar 50 caracteres'); return; }

    // --- DNI ---
    if (!dni) { this.toast.warning('Debes ingresar un DNI'); return; }
    if (/[^0-9]/.test(dni)) { this.toast.warning('El DNI solo permite números'); return; }
    if (dni.length !== 8) { this.toast.warning('El DNI debe tener exactamente 8 dígitos'); return; }

    // --- PIN ---
    if (!pass) { this.toast.warning('Debes ingresar un PIN'); return; }
    if (/[^0-9]/.test(pass)) { this.toast.warning('El PIN solo permite números'); return; }
    if (pass.length < 4) { this.toast.warning('El PIN debe tener al menos 4 dígitos'); return; }
    if (pass.length > 8) { this.toast.warning('El PIN no puede superar 8 dígitos'); return; }

    // --- Rol ---
    if (!role) { this.toast.warning('Debes seleccionar un rol'); return; }

    const dniDuplicado = this.staff.some(p => p.dni === dni && p.id !== this.editingStaff.id);
    if (dniDuplicado) { this.toast.error('Ya existe un usuario registrado con ese DNI'); return; }

    this.editingStaff.name = name;
    this.editingStaff.lastName = lastName;
    this.editingStaff.dni = dni;
    this.editingStaff.pass = pass;

    this.isSavingStaff = true;
    await this.adminService.saveStaff(this.editingStaff);
    this.isSavingStaff = false;
    this.showStaffModal = false;
    this.showStaffSuccessModal = true;
    this.loadStaff();
  }

  async deleteStaff(id: string) {
    if (confirm("¿Eliminar usuario? Ya no podrá acceder al sistema.")) {
      this.isDeletingStaff = true;
      await this.adminService.deleteStaff(id);
      this.isDeletingStaff = false;
      this.loadStaff();
      this.toast.success('Usuario eliminado del sistema');
    }
  }

  // ==========================================
  // INVENTARIO
  // ==========================================
  getEmptyIngredient() {
    return {
      name: '', baseUnit: 'g' as const, purchaseUnit: 'kg' as const,
      conversionFactor: 1000, stock: 0,
      alertThreshold: 0, criticalThreshold: 0, costPerBaseUnit: 0, supplier: '',
      branchId: this.branchId
    };
  }

  async loadIngredients() {
    this.isLoadingIngredients = true;
    this.ingredients = await this.inventoryService.getIngredients(this.branchId);
    this.isLoadingIngredients = false;
  }

  openIngredientModal(ing?: IngredientWithStatus) {
    this.editingIngredient = ing
      ? { ...ing }
      : this.getEmptyIngredient();
    this.showIngredientModal = true;
  }

  async saveIngredient() {
    const ing = this.editingIngredient;
    if (!ing.name?.trim())         { this.toast.warning('El nombre es obligatorio'); return; }
    if (ing.conversionFactor <= 0) { this.toast.warning('El factor de conversión debe ser mayor a 0'); return; }
    if (ing.alertThreshold < 0)    { this.toast.warning('El umbral de alerta no puede ser negativo'); return; }
    if (ing.criticalThreshold < 0) { this.toast.warning('El umbral crítico no puede ser negativo'); return; }
    if (ing.criticalThreshold >= ing.alertThreshold && ing.alertThreshold > 0)
      { this.toast.warning('El umbral crítico debe ser menor que el de alerta'); return; }

    this.isSavingIngredient = true;
    ing.branchId = this.branchId;
    await this.inventoryService.saveIngredient(ing);
    this.isSavingIngredient = false;
    this.showIngredientModal = false;
    await this.loadIngredients();
    this.toast.success('Ingrediente guardado correctamente');
  }

  async deleteIngredient(ing: IngredientWithStatus) {
    if (!confirm(`¿Eliminar el ingrediente "${ing.name}"? Esta acción no se puede deshacer.`)) return;
    await this.inventoryService.deleteIngredient(ing.id);
    await this.loadIngredients();
    this.toast.success(`"${ing.name}" eliminado del inventario`);
  }

  // ── REPOSICIÓN
  openRestockModal(ing: IngredientWithStatus) {
    this.restockTarget = ing;
    this.restockQty    = 0;
    this.showRestockModal = true;
  }

  get restockPreview(): number {
    if (!this.restockTarget) return 0;
    return this.restockQty * this.restockTarget.conversionFactor;
  }

  async confirmRestock() {
    if (!this.restockTarget || this.restockQty <= 0) { this.toast.warning('Ingresa una cantidad válida'); return; }
    this.isRestocking = true;
    await this.inventoryService.restockIngredient(
      this.branchId, this.restockTarget.id, this.restockQty,
      this.userName || 'Admin'
    );
    this.isRestocking = false;
    this.showRestockModal = false;
    await this.loadIngredients();
    this.toast.success('Stock repuesto exitosamente');
  }

  // ── MERMA
  openMermaModal(ing: IngredientWithStatus) {
    this.mermaTarget  = ing;
    this.mermaQty     = 0;
    this.mermaReason  = 'quemado';
    this.mermaNote    = '';
    this.showMermaModal = true;
  }

  async confirmMerma() {
    if (!this.mermaTarget || this.mermaQty <= 0) { this.toast.warning('Ingresa una cantidad válida'); return; }
    if (this.mermaQty > this.mermaTarget.stock) {
      if (!confirm('La cantidad supera el stock disponible. ¿Continuar de todas formas?')) return;
    }
    this.isRegisteringMerma = true;
    await this.inventoryService.registerMerma(
      this.branchId, this.mermaTarget.id, this.mermaQty,
      this.mermaReason, this.userName || 'Admin', this.mermaNote
    );
    this.isRegisteringMerma = false;
    this.showMermaModal = false;
    await this.loadIngredients();
    this.toast.success('Pérdida registrada en el inventario');
  }

  // ── RECIPE BUILDER (usado dentro del modal de producto)
  addRecipeItem() {
    const ing = this.selectedIngredientForRecipe;
    if (!ing || this.recipeIngredientQty <= 0) { this.toast.warning('Selecciona un ingrediente y una cantidad válida'); return; }
    if (!this.editingProduct.recipe) this.editingProduct.recipe = [];
    const already = this.editingProduct.recipe.find((r: any) => r.ingredientId === ing.id);
    if (already) { this.toast.warning('Este ingrediente ya está en la receta — elimínalo primero para modificarlo'); return; }
    this.editingProduct.recipe.push({
      ingredientId:   ing.id,
      ingredientName: ing.name,
      quantity:       this.recipeIngredientQty,
      unit:           ing.baseUnit
    });
    this.recipeIngredientId  = '';
    this.recipeIngredientQty = 0;
  }

  removeRecipeItem(index: number) {
    this.editingProduct.recipe.splice(index, 1);
  }

  formatStock(ing: IngredientWithStatus): string {
    return `${ing.stockInPurchaseUnits} ${ing.purchaseUnit} (${ing.stock} ${ing.baseUnit})`;
  }

  // ==========================================
  // EXTRAS (AHORA MAPEA "SABOR" CORRECTAMENTE)
  // ==========================================
  openExtraModal(extra?: any) {
    if (extra) {
      this.editingExtra = { ...extra };
      if (!this.editingExtra.targetCategories) this.editingExtra.targetCategories = [];

      // 🔥 CORRECCIÓN: Ahora el sistema sabe leer de qué colección vino el extra
      if (extra._collection === 'extras_creams') this.editingExtra.type = 'crema';
      if (extra._collection === 'extras_addons') this.editingExtra.type = 'adicional';
      if (extra._collection === 'extras_toppings') this.editingExtra.type = 'topping';
      if (extra._collection === 'extras_flavors') this.editingExtra.type = 'sabor';
      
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
    if (!this.editingExtra.name) { this.toast.warning('El nombre es obligatorio'); return; }
    await this.adminService.saveExtra(this.editingExtra);
    this.showExtraModal = false;
    await this.dataStore.reloadExtras(this.branchId);
    this.toast.success('Extra guardado correctamente');
  }

  async deleteExtra(extra: any) {
    if (confirm("¿Eliminar este extra?")) {
      await this.adminService.deleteExtra(extra.id, extra._collection);
      await this.dataStore.reloadExtras(this.branchId);
      this.toast.success('Extra eliminado');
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
    this.toast.success('Configuración guardada correctamente');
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
      this.toast.warning('El nombre y la IP son obligatorios'); return;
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
    this.toast.success('Impresora guardada correctamente');
  }

  deletePrinter(id: string) {
    if (confirm("¿Estás seguro de eliminar esta impresora?")) {
      this.branchSettings.printers = this.branchSettings.printers.filter((p: any) => p.id !== id);
      this.adminService.saveBranchSettings(this.branchId, this.branchSettings);
      this.toast.success('Impresora eliminada');
    }
  }

  togglePrintServer() {
    localStorage.setItem('isPrintServer', this.isLocalPrintServer.toString());
    if (this.isLocalPrintServer) {
      this.toast.warning('PC activada como Servidor Maestro — reinicia el sistema para aplicar');
    } else {
      this.toast.info('Servidor de impresión desactivado en este equipo');
    }
  }

  async sincronizarMenuConWeb() {
    if (!confirm("¿CONFIRMAR SINCRONIZACIÓN TOTAL?\nSe subirán productos, categorías y extras a la Web para que los clientes puedan pedir.")) return;

    this.isSyncing = true;

    try {
      const totalOps = await this.deliflashService.sincronizarMenuConWeb(this.branchId);

      if (totalOps > 0) {
        this.toast.success(`Sincronización exitosa — ${totalOps} elementos listos en DeliFlash`);
      } else {
        this.toast.warning('No se encontraron datos en esta sede para sincronizar');
      }

    } catch (error: any) {
      console.error("Error al sincronizar con DeliFlash:", error);
      this.toast.error('Error al sincronizar: ' + error.message);
    } finally {
      this.isSyncing = false;
    }
  }
}