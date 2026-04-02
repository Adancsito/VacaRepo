import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule, AsyncPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MenuService } from '../../../services/menu';
import { AuthService } from '../../../services/auth';
import { OrderService } from '../../../services/order';
import { PrintService } from '../../../services/print';
import { CashRegisterService } from '../../../services/cash-register';
import { AdminService } from '../../../services/admin';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Firestore, collection, query, where, getDocs, doc, updateDoc, onSnapshot } from '@angular/fire/firestore';
import { App } from '@capacitor/app';

@Component({
  selector: 'app-nueva-venta',
  standalone: true,
  imports: [CommonModule, AsyncPipe, FormsModule],
  templateUrl: './nueva-venta.html',
  styleUrl: './nueva-venta.scss'
})
export class NuevaVentaComponent implements OnInit, OnDestroy {
  private firestore = inject(Firestore);
  private menuService = inject(MenuService);
  private authService = inject(AuthService);
  private orderService = inject(OrderService);
  private printService = inject(PrintService);
  private cashRegisterService = inject(CashRegisterService);
  private adminService = inject(AdminService);

  branchId = this.authService.getBranchId();
  activeShift: any = null;
  isLoadingShift = true;

  isAdmin: boolean = this.authService.isSupervisor();
  // 🔥 NUEVO ESTADO PARA LA PESTAÑA DELIFLASH
  currentTab: 'active' | 'deliflash' | 'history' = 'active'; 
  
  // 🔥 OBSERVABLES SEPARADOS PARA EN CURSO Y DELIFLASH
  activeOrders$!: Observable<any[]>;
  deliFlashOrders$!: Observable<any[]>;
  completedOrders$!: Observable<any[]>;

  tables: number[] = [];
  occupiedTables: number[] = [];

  isBottomSheetOpen = false;
  categories$ = this.menuService.getCategories(this.branchId);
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

  // 🔥 CONFIGURACIÓN DE DELIFLASH
  deliFlashEnabled = false;
  private deliFlashListenerUnsubscribe: any = null;
  private readonly BRAND_ID = 'pizza_family'; // ID del negocio en la app central

  async ngOnInit() {
    await this.cargarExtrasDirectamente();
    await this.verificarTurnoDeEmergencia();

    const settings: any = await this.adminService.getBranchSettings(this.branchId);
    if (settings) {
      this.tables = Array.from({ length: settings.tableCount || 15 }, (_, i) => i + 1);
      this.deliFlashEnabled = settings.deliFlashEnabled || false;
    } else {
      this.tables = Array.from({ length: 15 }, (_, i) => i + 1);
    }

    // 🔥 INICIALIZAR EL PUENTE SI ESTÁ ACTIVADO
    if (this.deliFlashEnabled) {
      this.iniciarPuenteDeliFlash();
    }

    // 🔥 SEPARAR COMANDAS NORMALES DE LAS DE DELIFLASH (NO CONFIRMADAS)
    const allActive$ = this.orderService.getActiveOrders(this.branchId);
    
    this.activeOrders$ = allActive$.pipe(
      map(orders => orders.filter(o => o.confirmado !== false)) // Muestra solo los que no sean false (es decir, true o undefined)
    );

    this.deliFlashOrders$ = allActive$.pipe(
      map(orders => orders.filter(o => o.confirmado === false)) // Solo los de DeliFlash esperando confirmación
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
    if (this.deliFlashListenerUnsubscribe) {
      this.deliFlashListenerUnsubscribe();
    }
  }

  // ==========================================
  // 🛵 LÓGICA DELIFLASH (PUENTE)
  // ==========================================
  iniciarPuenteDeliFlash() {
    console.log(`📡 CONEXION: Iniciando puente DeliFlash para sede ${this.branchId}...`);
    
    // Escuchamos la colección central "marketplace_orders" usando el mismo Firestore (asumiendo que está en el mismo proyecto por ahora)
    const qBridge = query(
      collection(this.firestore, "marketplace_orders"),
      where("businessId", "==", this.BRAND_ID),
      where("estado", "==", "PENDIENTE")
    );

    this.deliFlashListenerUnsubscribe = onSnapshot(qBridge, (snapshot) => {
      snapshot.docChanges().forEach(async (change) => {
        if (change.type === "added") {
          // 🔥 AQUÍ ESTÁ LA MAGIA: Le decimos explícitamente que es de tipo "any"
          const pedidoWeb: any = change.doc.data();
          const pedidoIdWeb = change.doc.id;

          console.log("🔔 ¡LLEGÓ PEDIDO WEB!", pedidoWeb);

          // Crear la comanda local en estado 'open' pero con 'confirmado: false'
          const orderData: any = {
            waiter: "WEB DELIVERY",
            table: "Delivery Web",
            type: "delivery",
            status: "open",
            clientName: pedidoWeb.cliente?.nombre || "Sin nombre",
            clientPhone: pedidoWeb.cliente?.telefono,
            address: pedidoWeb.delivery?.direccion,
            note: pedidoWeb.cliente?.nota,
            items: pedidoWeb.items.map((i: any, index: number) => ({
              id: i.product?.id || 'web-item',
              name: i.product?.name,
              price: i.subtotal,
              note: i.note || '',
              qty: i.quantity,
              order: index + 1
            })),
            total: pedidoWeb.pagos?.total || 0,
            createdAt: new Date(),
            branchId: this.branchId,
            id_externo: pedidoIdWeb,
            confirmado: false 
          };

          try {
            await this.orderService.createOrder(orderData);
            
            // Marcar como recibido en la nube para que no caiga de nuevo
            await updateDoc(doc(this.firestore, "marketplace_orders", pedidoIdWeb), {
              estado: "RECIBIDO_EN_POS"
            });
            
            // Opcional: Sonido o alerta UI
            alert(`🔔 ¡Nuevo Pedido DeliFlash de ${orderData.clientName}!`);
          } catch (e) {
            console.error("Error insertando pedido web:", e);
          }
        }
      });
    });
  }

  async confirmarPedidoWeb(order: any) {
    if (this.isProcessing) return;
    if (!confirm("¿Aceptar pedido y enviarlo a cocina?")) return;
    
    this.isProcessing = true;
    try {
      // 1. Lo marcamos como confirmado localmente
      await updateDoc(doc(this.firestore, `orders/${order.id}`), { confirmado: true });
      
      // 2. Avisamos a la nube que ya está en preparación
      if (order.id_externo) {
        await updateDoc(doc(this.firestore, "marketplace_orders", order.id_externo), {
          estado: "EN_COCINA"
        });
      }

      // 3. Imprimimos en cocina
      await this.printService.printKitchen(order);
      
      this.closeOrderFocus();
      // Al ser confirmado, pasará automáticamente a la pestaña 'active' gracias al RxJS
    } catch (e) {
      console.error(e);
      alert("Error al confirmar pedido DeliFlash.");
    } finally {
      this.isProcessing = false;
    }
  }

  async rechazarPedidoWeb(order: any) {
    if (this.isProcessing) return;
    const motivo = prompt("Motivo del rechazo (se le mostrará al cliente):");
    if (motivo === null) return;
    
    this.isProcessing = true;
    try {
      // 1. Cancelamos localmente
      await updateDoc(doc(this.firestore, `orders/${order.id}`), { 
        status: 'cancelled',
        motivo: motivo || 'No especificado'
      });
      
      // 2. Avisamos a la nube
      if (order.id_externo) {
        await updateDoc(doc(this.firestore, "marketplace_orders", order.id_externo), {
          estado: "CANCELADO",
          motivo_rechazo: motivo || 'No especificado'
        });
      }
      
      this.closeOrderFocus();
    } catch (e) {
      console.error(e);
      alert("Error al rechazar pedido DeliFlash.");
    } finally {
      this.isProcessing = false;
    }
  }


  async cargarExtrasDirectamente() {
    try {
      const qsFlavors = await getDocs(query(collection(this.firestore, "extras_flavors"), where("branchId", "==", this.branchId), where("active", "==", true)));
      this.dbFlavors = qsFlavors.docs.map(d => ({ id: d.id, ...d.data() }));

      const qsCreams = await getDocs(query(collection(this.firestore, "extras_creams"), where("branchId", "==", this.branchId), where("active", "==", true)));
      this.dbCreams = qsCreams.docs.map(d => ({ id: d.id, ...d.data() }));

      const qsAddons = await getDocs(query(collection(this.firestore, "extras_addons"), where("branchId", "==", this.branchId), where("active", "==", true)));
      this.dbAddons = qsAddons.docs.map(d => ({ id: d.id, ...d.data() }));

      const qsToppings = await getDocs(query(collection(this.firestore, "extras_toppings"), where("branchId", "==", this.branchId), where("active", "==", true)));
      this.dbToppings = qsToppings.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (e) {
      console.error("Error cargando extras:", e);
    }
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
  openOrderFocus(order: any) { this.focusedOrder = order; }
  closeOrderFocus() { this.focusedOrder = null; }
  openNewOrder() { this.isBottomSheetOpen = true; }
  closeNewOrder() { this.isBottomSheetOpen = false; this.selectedCategory = null; this.cart = []; this.editingOrderId = null; }
  selectCategory(category: any) { this.selectedCategory = category; this.products$ = this.menuService.getProductsByCategory(this.branchId, category.name); }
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

    this.availableFlavors = this.dbFlavors; 
    
    const validAddons = this.dbAddons.filter(e => this.verificarCategoria(e.targetCategories));
    const validToppings = this.dbToppings.filter(e => this.verificarCategoria(e.targetCategories));
    this.availableAddons = [...validAddons, ...validToppings]; 

    this.availableCreams = this.dbCreams.filter(e => this.verificarCategoria(e.targetCategories)).map(e => e.name);
  }

  editCartItem(item: any, index: number) {
    if (!item.originalProduct) {
      alert("Este producto es antiguo y no se puede editar. Bórralo y agrégalo de nuevo.");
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
    else { if (this.modalSelectedFlavors.length < maxFlavors) this.modalSelectedFlavors.push(flavor); else alert(`Máximo ${maxFlavors} sabores.`); }
  }

  toggleAddon(addon: any) { const idx = this.modalSelectedAddons.findIndex(a => a.id === addon.id); if (idx > -1) this.modalSelectedAddons.splice(idx, 1); else this.modalSelectedAddons.push(addon); }
  toggleCream(cream: string) { const idx = this.modalSelectedCreams.indexOf(cream); if (idx > -1) this.modalSelectedCreams.splice(idx, 1); else this.modalSelectedCreams.push(cream); }
  isFlavorSelected(flavor: any): boolean { return this.modalSelectedFlavors.some(f => f.id === flavor.id); }
  isAddonSelected(addon: any): boolean { return this.modalSelectedAddons.some(a => a.id === addon.id); }

  confirmAddToCart() {
    if (this.selectedProduct.variations?.length > 0 && !this.modalSelectedVariationOption) { alert("Selecciona una opción."); return; }
    const reqFlavors = this.selectedProduct.flavorCount || 0;
    if (reqFlavors > 0 && this.modalSelectedFlavors.length !== reqFlavors) { alert(`Elige exactamente ${reqFlavors} sabores.`); return; }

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
        this.closeNewOrder();
      } catch (e) { alert("Error al eliminar."); } finally { this.isProcessing = false; }
    }
  }

  async enviarComanda() {
    if (this.isProcessing) return;
    if (this.cart.length === 0) { alert("Carrito vacío."); return; }
    if (this.orderType === 'Mesa' && !this.tableNumber) { alert("Falta Mesa."); return; }
    if (this.orderType !== 'Mesa' && !this.clientName.trim()) { alert("Falta Cliente."); return; }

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

      this.closeNewOrder();
    } catch (e) { 
      alert("Error al procesar."); 
    } finally { 
      this.isProcessing = false; 
    }
  }

  openPaymentModal(order: any) { this.closeOrderFocus(); this.selectedOrderToPay = order; this.paymentClientName = order.clientName !== 'Varios' ? order.clientName : ''; }
  closePaymentModal() { this.selectedOrderToPay = null; this.paymentClientName = ''; }

  async processPayment(method: string) {
    if (!this.selectedOrderToPay || this.isProcessing) return;
    this.isProcessing = true;
    try {
      await this.orderService.payOrder(this.selectedOrderToPay.id, method, this.paymentClientName);
      await this.printService.printOrder(this.selectedOrderToPay, false);
      this.closePaymentModal();
    } catch (e) { 
      alert("Error al cobrar."); 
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
    } catch (e) { 
      alert("Error al imprimir."); 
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
    } catch (e) { 
      alert("Error."); 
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
    } catch (e) { 
      alert("Error."); 
    } finally { 
      this.isProcessing = false; 
    }
  }

  async editPaidOrder(order: any) {
    if (!this.isAdmin) { alert("Sin permisos."); return; }
    if (confirm("⚠️ ¿Reabrir comanda cobrada? El pago se eliminará.")) {
      this.isProcessing = true;
      try {
        const orderRef = doc(this.firestore, `orders/${order.id}`);
        await updateDoc(orderRef, { status: 'open', paymentMethod: null, closedAt: null });
        this.closeOrderFocus();
        this.editOrder(order);
        this.setTab('active');
      } catch (e) { 
        alert("Error al reabrir."); 
      } finally { 
        this.isProcessing = false; 
      }
    }
  }
}