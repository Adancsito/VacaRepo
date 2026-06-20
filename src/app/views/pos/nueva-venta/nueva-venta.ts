import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule, AsyncPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MenuService } from '../../../services/menu';
import { AuthService } from '../../../services/auth';
import { OrderService } from '../../../services/order';
import { PrintService } from '../../../services/print';
import { CashRegisterService } from '../../../services/cash-register';
import { AdminService } from '../../../services/admin';
import { DataStoreService } from '../../../services/data-store.service';
import { DeliflashService } from '../../../services/deliflash.service';
import { InventoryService } from '../../../services/inventory.service';
import { ToastService } from '../../../services/toast.service';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Firestore, collection, query, where, getDocs, doc, updateDoc } from '@angular/fire/firestore';
import { App } from '@capacitor/app';

@Component({
  selector: 'app-nueva-venta',
  standalone: true,
  imports: [CommonModule, AsyncPipe, FormsModule],
  templateUrl: './nueva-venta.html',
  styleUrl: './nueva-venta.scss'
})
export class NuevaVentaComponent implements OnInit, OnDestroy {
  private readonly firestore = inject(Firestore);
  private readonly menuService = inject(MenuService);
  private readonly authService = inject(AuthService);
  private readonly orderService = inject(OrderService);
  private readonly printService = inject(PrintService);
  private readonly cashRegisterService = inject(CashRegisterService);
  private readonly adminService      = inject(AdminService);
  private readonly dataStore         = inject(DataStoreService);
  private readonly deliflashService  = inject(DeliflashService);
  private readonly inventoryService  = inject(InventoryService);
  private readonly toast             = inject(ToastService);

  branchId = this.authService.getBranchId();
  activeShift: any = null;
  isLoadingShift = true;

  isAdmin: boolean = this.authService.isSupervisor();
  
  currentTab: 'active' | 'deliflash' | 'history' = 'active'; 
  
  activeOrders$!: Observable<any[]>;
  deliFlashOrders$!: Observable<any[]>;
  completedOrders$!: Observable<any[]>;

  tables: number[] = [];
  occupiedTables: number[] = [];

  isBottomSheetOpen = false;
  
  categories$ = this.dataStore.categories$; 
  products$!: Observable<any[]>;
  
  selectedCategory: any = null;
  focusedOrder: any = null;

  selectedProduct: any = null;
  modalSelectedVariationOption: any = null;
  modalSelectedVariationGroup: any = null;
  modalSelectedGroupIndex: number = 0;

  dbFlavors: any[] = [];
  dbCreams: any[] = [];
  dbAddons: any[] = [];
  dbToppings: any[] = [];

  availableFlavors: any[] = [];
  availableAddons: any[] = [];
  availableCreams: any[] = [];

  modalSelectedFlavors: any[] = [];
  modalSelectedAddons: any[] = [];
  modalSelectedCreams: string[] = [];
  modalComment: string = '';

  cart: any[] = [];
  orderType: 'Mesa' | 'Llevar' | 'Delivery' = 'Mesa';
  tableNumber: number | null = null;
  clientName: string = '';
  selectedOrderToPay: any = null;
  paymentClientName: string = '';
  editingOrderId: string | null = null;
  isProcessing = false;

  editingCartItemIndex: number | null = null;

  // Mapa de stock de ingredientes para el bloqueo suave en tarjetas de producto
  private ingredientStockMap = new Map<string, number>();

  getProductStockStatus(product: any): 'ok' | 'warning' | 'out' {
    return this.inventoryService.getProductStockStatus(product, this.ingredientStockMap);
  }

  deliFlashEnabled = false;
  isDeliFlashPayment = false;
  deliFlashComment = '';

  async ngOnInit() {
    this.dataStore.loadAllData(this.branchId);

    await this.cargarExtrasDirectamente();
    await this.verificarTurnoDeEmergencia();
    this.inventoryService.getStockMap(this.branchId)
      .then(m => this.ingredientStockMap = m)
      .catch(() => {});

    const settings: any = await this.adminService.getBranchSettings(this.branchId);
    if (settings) {
      this.tables = Array.from({ length: settings.tableCount || 15 }, (_, i) => i + 1);
      this.deliFlashEnabled = settings.deliFlashEnabled || false;
    } else {
      this.tables = Array.from({ length: 15 }, (_, i) => i + 1);
    }

    if (this.deliFlashEnabled) {
      // 🔥 DELEGAMOS EL INICIO DEL PUENTE AL SERVICIO
      this.deliflashService.iniciarPuente(this.branchId);
    }

    const allActive$ = this.orderService.getActiveOrders(this.branchId);
    
    this.activeOrders$ = allActive$.pipe(
      map(orders => orders.filter(o => !o.id_externo))
    );

    this.deliFlashOrders$ = allActive$.pipe(
      map(orders => orders.filter(o => !!o.id_externo))
    );

    this.cashRegisterService.activeShift$.subscribe(shift => {
      if (shift) {
        this.activeShift = shift;
        this.isLoadingShift = false;
        if (shift.openedAt) {
          this.completedOrders$ = this.orderService.getCompletedOrders(this.branchId).pipe(
            map(orders => orders.filter(o => {
              if (!o.closedAt) return false;
              return o.closedAt.toMillis() >= shift.openedAt.toMillis();
            }))
          );
        }
      }
    });

    this.activeOrders$.subscribe(orders => {
      if (orders) {
        this.occupiedTables = orders
          .filter(o => o.type === 'local' && o.table)
          .map(o => {
            const match = o.table.match(/\d+/);
            return match ? parseInt(match[0], 10) : null;
          })
          .filter(n => n !== null) as number[];
      }
    });

    App.addListener('backButton', (data :any) => {
      if (this.selectedProduct) {
        this.closeModal();
      } else if (this.selectedOrderToPay) {
        this.closePaymentModal();
      } else if (this.focusedOrder) {
        this.closeOrderFocus();
      } else if (this.isBottomSheetOpen) {
        this.closeNewOrder();
      } else {
        if (data.canGoBack) {
          window.history.back();
        } else {
          App.exitApp();
        }
      }
    });
  }

  ngOnDestroy() {
    App.removeAllListeners();
    // 🔥 DELEGAMOS LA DESTRUCCIÓN AL SERVICIO
    this.deliflashService.detenerPuente();
  }

  // ==========================================
  // 🛵 LÓGICA DELIFLASH (PUENTE REFACTORIZADO)
  // ==========================================

  async confirmarPedidoWeb(order: any) {
    if (this.isProcessing) return;
    if (!confirm("¿Aceptar pedido y enviarlo a cocina?")) return;
    
    this.isProcessing = true;
    try {
      await this.deliflashService.confirmarPedidoWeb(order.id, order.id_externo);
      await this.printService.printKitchen(order);
      this.toast.success('Pedido DeliFlash aceptado y enviado a cocina');
      this.closeOrderFocus();
    } catch (e) {
      console.error(e);
      this.toast.error('Error al confirmar pedido DeliFlash');
    } finally {
      this.isProcessing = false;
    }
  }

  async agregarComentarioDeliFlash(order: any) {
    if (this.isProcessing || !this.deliFlashComment.trim()) return;
    this.isProcessing = true;
    try {
      const orderRef = doc(this.firestore, `orders/${order.id}`);
      await updateDoc(orderRef, { kitchenNote: this.deliFlashComment.trim() });
      this.toast.success('Nota de cocina guardada');
      this.closeOrderFocus();
    } catch (e) {
      this.toast.error('Error al guardar el comentario');
    } finally {
      this.isProcessing = false;
    }
  }

  async marcarListoParaMotorizado(order: any) {
    if (this.isProcessing || !order.id_externo) return;
    if (!confirm("¿Marcar como listo? El motorizado será notificado para recoger.")) return;
    this.isProcessing = true;
    try {
      await this.deliflashService.marcarListoParaMotorizado(order.id_externo);
      this.toast.success('Motorizado notificado — pedido listo');
      this.closeOrderFocus();
    } catch (e) {
      console.error(e);
      this.toast.error('Error al notificar al motorizado');
    } finally {
      this.isProcessing = false;
    }
  }

  async rechazarPedidoWeb(order: any) {
    if (this.isProcessing) return;
    const motivo = prompt("Motivo del rechazo (obligatorio — se mostrará al cliente):");
    if (motivo === null || !motivo.trim()) {
      this.toast.warning('Debes escribir un motivo para rechazar el pedido');
      return;
    }
    
    this.isProcessing = true;
    try {
      await this.deliflashService.rechazarPedidoWeb(order.id, order.id_externo, motivo);
      this.toast.info('Pedido rechazado — cliente notificado');
      this.closeOrderFocus();
    } catch (e) {
      console.error(e);
      this.toast.error('Error al rechazar el pedido');
    } finally {
      this.isProcessing = false;
    }
  }

  // ==========================================
  // LÓGICA NORMAL DEL POS
  // ==========================================

  async cargarExtrasDirectamente() {
    this.dataStore.extras$.subscribe(extras => {
      if (!extras) return;
      
      this.dbFlavors = extras.filter(e => (e._collection === 'extras_flavors' || e.type === 'sabor') && e.active !== false);
      this.dbCreams = extras.filter(e => (e._collection === 'extras_creams' || e.type === 'crema') && e.active !== false);
      this.dbAddons = extras.filter(e => (e._collection === 'extras_addons' || e.type === 'adicional') && e.active !== false);
      this.dbToppings = extras.filter(e => (e._collection === 'extras_toppings' || e.type === 'topping') && e.active !== false);
    });
  }

  async verificarTurnoDeEmergencia() {
    try {
      const q = query(collection(this.firestore, 'shifts'), where('branchId', '==', this.branchId), where('status', '==', 'open'));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const shiftData: any = snap.docs[0].data();
        this.activeShift = shiftData;

        if (shiftData.openedAt) {
          this.completedOrders$ = this.orderService.getCompletedOrders(this.branchId).pipe(
            map(orders => orders.filter(o => {
              if (!o.closedAt) return false;
              return o.closedAt.toMillis() >= shiftData.openedAt.toMillis();
            }))
          );
        }
      }
    } catch (error) {
      console.error("Error verificando turno:", error);
    } finally {
      this.isLoadingShift = false;
    }
  }

  setTab(tab: 'active' | 'deliflash' | 'history') { this.currentTab = tab; }
  openOrderFocus(order: any) { this.focusedOrder = order; this.deliFlashComment = order.kitchenNote || ''; }
  closeOrderFocus() { this.focusedOrder = null; this.deliFlashComment = ''; }
  openNewOrder() { this.isBottomSheetOpen = true; }
  closeNewOrder() { this.isBottomSheetOpen = false; this.selectedCategory = null; this.cart = []; this.editingOrderId = null; }
  
  selectCategory(category: any) { 
    this.selectedCategory = category; 
    this.products$ = this.dataStore.products$.pipe(
      map(allProducts => allProducts.filter(p => p.category === category.name))
    );
  }
  
  backToCategories() { this.selectedCategory = null; }

  verificarCategoria(extraTargetCategories: string[]): boolean {
    if (!extraTargetCategories || extraTargetCategories.length === 0) return true;
    const prodCat = this.selectedProduct.category || "";
    return extraTargetCategories.some(tc => tc.includes(prodCat) || prodCat.includes(tc));
  }

  onProductClick(product: any) {
    this.selectedProduct = JSON.parse(JSON.stringify(product));
    this.editingCartItemIndex = null;
    this.modalSelectedVariationOption = null; this.modalSelectedVariationGroup = null; this.modalSelectedGroupIndex = 0;
    this.modalSelectedFlavors = []; this.modalSelectedAddons = []; this.modalSelectedCreams = []; this.modalComment = '';

    let flavorLimit = this.selectedProduct.flavorCount || 0;
    const nameLower = this.selectedProduct.name.toLowerCase();
    
    if (nameLower.includes("2 sabores") || nameLower.includes("dos sabores") || nameLower.includes("doble sabor")) flavorLimit = 2;
    else if (nameLower.includes("3 sabores") || nameLower.includes("tres sabores") || nameLower.includes("triple sabor")) flavorLimit = 3;
    else if (nameLower.includes("4 sabores") || nameLower.includes("cuatro sabores")) flavorLimit = 4;
    
    this.selectedProduct.flavorCount = flavorLimit;

    this.availableFlavors = this.dbFlavors.filter(e => this.verificarCategoria(e.targetCategories));
    
    const validAddons = this.dbAddons.filter(e => this.verificarCategoria(e.targetCategories));
    const validToppings = this.dbToppings.filter(e => this.verificarCategoria(e.targetCategories));
    this.availableAddons = [...validAddons, ...validToppings]; 

    this.availableCreams = this.dbCreams.filter(e => this.verificarCategoria(e.targetCategories)).map(e => e.name);
  }

  editCartItem(item: any, index: number) {
    if (!item.originalProduct) {
      this.toast.warning('Producto antiguo — elimínalo y agrégalo de nuevo para editar');
      return;
    }
    this.selectedProduct = JSON.parse(JSON.stringify(item.originalProduct));
    this.editingCartItemIndex = index;

    let flavorLimit = this.selectedProduct.flavorCount || 0;
    const nameLower = this.selectedProduct.name.toLowerCase();
    
    if (nameLower.includes("2 sabores") || nameLower.includes("dos sabores") || nameLower.includes("doble sabor")) flavorLimit = 2;
    else if (nameLower.includes("3 sabores") || nameLower.includes("tres sabores") || nameLower.includes("triple sabor")) flavorLimit = 3;
    else if (nameLower.includes("4 sabores") || nameLower.includes("cuatro sabores")) flavorLimit = 4;
    
    this.selectedProduct.flavorCount = flavorLimit;

    this.availableFlavors = this.dbFlavors;
    const validAddons = this.dbAddons.filter(e => this.verificarCategoria(e.targetCategories));
    const validToppings = this.dbToppings.filter(e => this.verificarCategoria(e.targetCategories));
    this.availableAddons = [...validAddons, ...validToppings];
    this.availableCreams = this.dbCreams.filter(e => this.verificarCategoria(e.targetCategories)).map(e => e.name);

    if (item.raw.variations && item.raw.variations.length > 0) {
      const vName = item.raw.variations[0].value;
      const groupIdx = item.raw.variations[0].groupIndex;
      const group = this.selectedProduct.variations[groupIdx];
      this.modalSelectedVariationOption = group?.options?.find((o: any) => o.name === vName) || null;
      this.modalSelectedVariationGroup = group;
      this.modalSelectedGroupIndex = groupIdx;
    }
    this.modalSelectedFlavors = [...item.raw.multiFlavors];
    this.modalSelectedAddons = [...item.raw.addons];
    this.modalSelectedCreams = [...item.raw.creams];
    this.modalComment = item.raw.comment;
  }

  closeModal() { this.selectedProduct = null; this.editingCartItemIndex = null; }
  selectVariationForModal(option: any, group: any, index: number) { this.modalSelectedVariationOption = option; this.modalSelectedVariationGroup = group; this.modalSelectedGroupIndex = index; }

  toggleFlavor(flavor: any) {
    const maxFlavors = this.selectedProduct.flavorCount || 0;
    const idx = this.modalSelectedFlavors.findIndex(f => f.id === flavor.id);
    if (idx > -1) this.modalSelectedFlavors.splice(idx, 1);
    else { if (this.modalSelectedFlavors.length < maxFlavors) this.modalSelectedFlavors.push(flavor); else this.toast.warning(`Máximo ${maxFlavors} sabores permitidos`); }
  }

  toggleAddon(addon: any) { const idx = this.modalSelectedAddons.findIndex(a => a.id === addon.id); if (idx > -1) this.modalSelectedAddons.splice(idx, 1); else this.modalSelectedAddons.push(addon); }
  toggleCream(cream: string) { const idx = this.modalSelectedCreams.indexOf(cream); if (idx > -1) this.modalSelectedCreams.splice(idx, 1); else this.modalSelectedCreams.push(cream); }
  isFlavorSelected(flavor: any): boolean { return this.modalSelectedFlavors.some(f => f.id === flavor.id); }
  isAddonSelected(addon: any): boolean { return this.modalSelectedAddons.some(a => a.id === addon.id); }

  confirmAddToCart() {
    if (this.selectedProduct.variations?.length > 0 && !this.modalSelectedVariationOption) { this.toast.warning('Selecciona una opción antes de continuar'); return; }
    const reqFlavors = this.selectedProduct.flavorCount || 0;
    if (reqFlavors > 0 && this.modalSelectedFlavors.length !== reqFlavors) { this.toast.warning(`Elige exactamente ${reqFlavors} sabores`); return; }

    let extraPrice = this.modalSelectedVariationOption?.price ? Number(this.modalSelectedVariationOption.price) : 0;
    this.modalSelectedFlavors.forEach(f => extraPrice += Number(f.price || 0));
    this.modalSelectedAddons.forEach(a => extraPrice += Number(a.price || 0));
    const finalPrice = Number(this.selectedProduct.price) + extraPrice;

    let noteParts: string[] = [];
    let rawVariations: any[] = [];
    if (this.modalSelectedVariationOption) { noteParts.push(`${this.modalSelectedVariationOption.name}`); rawVariations.push({ groupIndex: this.modalSelectedGroupIndex, value: this.modalSelectedVariationOption.name, stock: -1 }); }
    
    if (this.modalSelectedFlavors.length > 0) {
      const names = this.modalSelectedFlavors.map(f => f.name);
      let text = names.join(', ');
      if (names.length > 1) {
        text = names.slice(0, -1).join(', ') + ' y ' + names[names.length - 1];
      }
      noteParts.push(reqFlavors > 0 ? `${reqFlavors} Sabores - ${text}` : `🍦: ${text}`);
    }

    if (this.modalSelectedAddons.length > 0) noteParts.push(`➕: ${this.modalSelectedAddons.map(a => a.name).join(', ')}`);
    if (this.modalSelectedCreams.length > 0) noteParts.push(`🥫 ${this.modalSelectedCreams.join(', ')}`);
    if (this.modalComment.trim()) noteParts.push(`📝 ${this.modalComment.trim()}`);

    const cartItem = {
      _uiId: this.selectedProduct.id + noteParts.join(' | ') + Date.now(),
      id: this.selectedProduct.id,
      branchId: this.branchId,
      category: this.selectedProduct.category || 'Sin categoría',
      name: this.selectedProduct.name,
      price: finalPrice,
      qty: 1,
      note: noteParts.join(' | '),
      raw: { addons: [...this.modalSelectedAddons], comment: this.modalComment.trim(), creams: [...this.modalSelectedCreams], multiFlavors: [...this.modalSelectedFlavors], variations: rawVariations },
      originalProduct: this.selectedProduct
    };

    if (this.editingCartItemIndex !== null) {
      cartItem.qty = this.cart[this.editingCartItemIndex].qty;
      this.cart[this.editingCartItemIndex] = cartItem;
    } else {
      const existing = this.cart.find(item => item.note === cartItem.note && item.id === cartItem.id);
      if (existing) existing.qty += 1; else this.cart.push(cartItem);
    }
    this.closeModal();
    this.backToCategories();
  }

  get cartTotal(): number { return this.cart.reduce((sum, item) => sum + (item.price * item.qty), 0); }
  get cartItemCount(): number { return this.cart.reduce((sum, item) => sum + item.qty, 0); }
  increaseQuantity(item: any) { item.qty++; }
  decreaseQuantity(item: any) { if (item.qty > 1) item.qty--; else this.removeItem(item); }
  removeItem(item: any) { this.cart = this.cart.filter(i => i !== item); }

  onOrderTypeChange() { if (this.orderType === 'Mesa') this.clientName = ''; else this.tableNumber = null; }

  editOrder(order: any) {
    this.closeOrderFocus();
    this.editingOrderId = order.id;
    this.cart = JSON.parse(JSON.stringify(order.items));
    if (order.type === 'local') { this.orderType = 'Mesa'; this.tableNumber = order.table ? parseInt(order.table.replace('Mesa ', '')) : null; }
    else if (order.type === 'llevar') this.orderType = 'Llevar';
    else this.orderType = 'Delivery';
    this.clientName = order.clientName !== 'Varios' ? order.clientName : '';
    this.isBottomSheetOpen = true;
  }

  async eliminarComanda() {
    if (!this.editingOrderId || this.isProcessing) return;
    if (confirm("🚨 ¿Eliminar comanda permanentemente?")) {
      this.isProcessing = true;
      try {
        await this.orderService.deleteOrder(this.editingOrderId, this.authService.getCurrentWaiterName());
        this.toast.info('Comanda eliminada');
        this.closeNewOrder();
      } catch (e) {
        this.toast.error('Error al eliminar la comanda');
      } finally { this.isProcessing = false; }
    }
  }

  async enviarComanda() {
    if (this.isProcessing) return;
    if (this.cart.length === 0) { this.toast.warning('El carrito está vacío'); return; }
    if (this.orderType === 'Mesa' && !this.tableNumber) { this.toast.warning('Selecciona un número de mesa'); return; }
    if (this.orderType !== 'Mesa' && !this.clientName.trim()) { this.toast.warning('Ingresa el nombre del cliente'); return; }

    this.isProcessing = true;
    const waiter = this.authService.getCurrentWaiterName() || 'Desconocido';
    const orderData: any = {
      branchId: this.branchId, waiter, type: this.orderType === 'Mesa' ? 'local' : this.orderType.toLowerCase(),
      table: this.orderType === 'Mesa' ? `Mesa ${this.tableNumber}` : null, clientName: this.orderType === 'Mesa' ? 'Varios' : this.clientName,
      items: this.cart.map((item, i) => { const { _uiId, ...clean } = item; clean.order = i + 1; return clean; }),
      total: this.cartTotal, status: 'open', updatedAt: new Date()
    };

    try {
      if (this.editingOrderId) {
        await this.orderService.updateOrder(this.editingOrderId, orderData, waiter);
        orderData.id = this.editingOrderId;
      } else {
        orderData.createdAt = new Date();
        const res = await this.orderService.createOrder(orderData);
        orderData.id = res.id;
      }

      await this.printService.printKitchen(orderData);
      this.toast.success(this.editingOrderId ? 'Comanda actualizada' : 'Pedido registrado — comanda enviada a cocina');
      this.closeNewOrder();
    } catch (e) {
      this.toast.error('Error al procesar el pedido');
    } finally {
      this.isProcessing = false;
    }
  }

  openPaymentModal(order: any) { this.closeOrderFocus(); this.selectedOrderToPay = order; this.paymentClientName = order.clientName !== 'Varios' ? order.clientName : ''; this.isDeliFlashPayment = !!order.id_externo; }
  closePaymentModal() { this.selectedOrderToPay = null; this.paymentClientName = ''; this.isDeliFlashPayment = false; }

  async processPayment(method: string) {
    if (!this.selectedOrderToPay || this.isProcessing) return;
    this.isProcessing = true;
    try {
      const order  = this.selectedOrderToPay;
      const waiter = this.authService.getCurrentWaiterName() || 'Cajero';

      await this.orderService.payOrder(order.id, method, this.paymentClientName);
      await this.printService.printOrder(order, false);
      this.toast.success(`Pedido cobrado — ticket impreso (${method})`);

      // Descontar ingredientes de productos con escandallo (fuego y olvida — no bloquea el cobro)
      const orderItemsForInventory = (order.items || []).map((item: any) => ({
        product: item.originalProduct ?? item,
        qty:     item.qty ?? item.quantity ?? 1
      }));
      this.inventoryService
        .deductIngredientsByOrder(this.branchId, orderItemsForInventory, order.id, waiter)
        .then(() => this.inventoryService.getStockMap(this.branchId).then(m => this.ingredientStockMap = m))
        .catch(err => console.warn('Inventory deduction failed (non-blocking):', err));

      this.closePaymentModal();
    } catch (e) {
      this.toast.error('Error al cobrar el pedido');
    } finally {
      this.isProcessing = false;
    }
  }

  async imprimirPreCuenta(order: any) {
    if (this.isProcessing) return;
    this.isProcessing = true;
    try {
      await this.printService.printOrder(order, true);
      await this.orderService.forceReprint(order.id, 'precuenta');
      this.toast.info('Pre-cuenta impresa');
    } catch (e) {
      this.toast.error('Error al imprimir la pre-cuenta');
    } finally {
      this.isProcessing = false;
    }
  }

  async reimprimirCocina(order: any) {
    if (this.isProcessing) return;
    this.isProcessing = true;
    try {
      await this.printService.printKitchen(order);
      await this.orderService.forceReprint(order.id, 'cocina');
      this.toast.info('Comanda de cocina reimpresa');
    } catch (e) {
      this.toast.error('Error al reimprimir la comanda');
    } finally {
      this.isProcessing = false;
    }
  }

  async reimprimirTicket(order: any) {
    if (this.isProcessing) return;
    this.isProcessing = true;
    try {
      await this.printService.printOrder(order, false);
      await this.orderService.forceReprint(order.id, 'boleta');
      this.toast.info('Ticket reimpreso');
    } catch (e) {
      this.toast.error('Error al reimprimir el ticket');
    } finally {
      this.isProcessing = false;
    }
  }

  async editPaidOrder(order: any) {
    if (!this.isAdmin) { this.toast.warning('Sin permisos de administrador'); return; }
    if (confirm("⚠️ ¿Reabrir comanda cobrada? El pago se eliminará.")) {
      this.isProcessing = true;
      try {
        const orderRef = doc(this.firestore, `orders/${order.id}`);
        await updateDoc(orderRef, { status: 'open', paymentMethod: null, closedAt: null });
        this.toast.warning('Comanda reabierta — pago eliminado');
        this.closeOrderFocus();
        this.editOrder(order);
        this.setTab('active');
      } catch (e) {
        this.toast.error('Error al reabrir la comanda');
      } finally {
        this.isProcessing = false;
      }
    }
  }
}