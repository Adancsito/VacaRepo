import { Component, inject } from '@angular/core';
import { CommonModule, AsyncPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MenuService } from '../../../services/menu';
import { AuthService } from '../../../services/auth';
import { OrderService } from '../../../services/order';
import { Observable } from 'rxjs';

@Component({
  selector: 'app-nueva-venta',
  standalone: true,
  imports: [CommonModule, AsyncPipe, FormsModule],
  templateUrl: './nueva-venta.html',
  styleUrl: './nueva-venta.scss'
})
export class NuevaVentaComponent {
  private menuService = inject(MenuService);
  private authService = inject(AuthService);
  private orderService = inject(OrderService);

  branchId = this.authService.getCurrentBranchId(); 
  activeOrders$ = this.orderService.getActiveOrders(this.branchId);

  // --- ESTADOS DE LA UI ---
  isBottomSheetOpen = false;
  categories$ = this.menuService.getCategories(this.branchId);
  products$!: Observable<any[]>; 
  selectedCategory: any = null; 
  
  // --- ESTADO DEL MODAL ARMADOR DE PRODUCTO ---
  selectedProduct: any = null; 
  modalSelectedVariationOption: any = null;
  modalSelectedVariationGroup: any = null;
  modalSelectedGroupIndex: number = 0;
  modalSelectedCreams: string[] = [];
  modalComment: string = '';
  availableCreams: string[] = ['Ketchup', 'Mostaza', 'Mayonesa', 'Ají', 'Tártara', 'Golf', 'Rocoto'];

  // --- ESTADO DE LA COMANDA Y COBRO ---
  cart: any[] = []; 
  orderType: 'Mesa' | 'Llevar' | 'Delivery' = 'Mesa';
  tableNumber: number | null = null;
  clientName: string = '';
  selectedOrderToPay: any = null; 
  paymentClientName: string = ''; 

  // --- CONTROL DEL PANEL INFERIOR ---
  openNewOrder() { this.isBottomSheetOpen = true; }
  closeNewOrder() { this.isBottomSheetOpen = false; this.selectedCategory = null; }

  // --- NAVEGACIÓN DE MENÚ ---
  selectCategory(category: any) {
    this.selectedCategory = category;
    this.products$ = this.menuService.getProductsByCategory(this.branchId, category.name);
  }
  backToCategories() { this.selectedCategory = null; }

  // --- LÓGICA DEL ARMADOR DE PRODUCTOS ---
  onProductClick(product: any) {
    this.selectedProduct = product; 
    this.modalSelectedVariationOption = null;
    this.modalSelectedVariationGroup = null;
    this.modalSelectedGroupIndex = 0;
    this.modalSelectedCreams = [];
    this.modalComment = '';
  }

  closeModal() { this.selectedProduct = null; }

  selectVariationForModal(option: any, group: any, index: number) {
    this.modalSelectedVariationOption = option;
    this.modalSelectedVariationGroup = group;
    this.modalSelectedGroupIndex = index;
  }

  toggleCream(cream: string) {
    const idx = this.modalSelectedCreams.indexOf(cream);
    if (idx > -1) { this.modalSelectedCreams.splice(idx, 1); } 
    else { this.modalSelectedCreams.push(cream); }
  }

  confirmAddToCart() {
    if (this.selectedProduct.variations?.length > 0 && !this.modalSelectedVariationOption) {
      alert("Por favor selecciona una opción obligatoria."); return;
    }

    const extraPrice = this.modalSelectedVariationOption?.price ? Number(this.modalSelectedVariationOption.price) : 0;
    const finalPrice = Number(this.selectedProduct.price) + extraPrice;

    let noteParts: string[] = [];
    let rawVariations: any[] = [];
    
    if (this.modalSelectedVariationOption) {
      noteParts.push(`${this.modalSelectedVariationOption.name}`); 
      rawVariations.push({ groupIndex: this.modalSelectedGroupIndex, value: this.modalSelectedVariationOption.name, stock: -1 });
    }
    if (this.modalSelectedCreams.length > 0) noteParts.push(this.modalSelectedCreams.join(', '));
    if (this.modalComment.trim()) noteParts.push(`📝 ${this.modalComment.trim()}`);

    const finalNoteStr = noteParts.join(' | ');

    const cartItem = {
      _uiId: this.selectedProduct.id + finalNoteStr, 
      cartId: Date.now(),
      id: this.selectedProduct.id,
      branchId: this.branchId,
      category: this.selectedProduct.category || 'Sin categoría',
      name: this.selectedProduct.name,
      price: finalPrice,
      qty: 1, 
      note: finalNoteStr,
      currentStock: this.selectedProduct.stock !== undefined ? this.selectedProduct.stock : 9999,
      raw: {
        addons: [],
        comment: this.modalComment.trim(),
        creams: [...this.modalSelectedCreams],
        multiFlavors: [],
        variations: rawVariations
      }
    };

    const existingItem = this.cart.find(item => item._uiId === cartItem._uiId);
    if (existingItem) { existingItem.qty += 1; } else { this.cart.push(cartItem); }
    
    this.closeModal();
  }

  // --- OPERACIONES DEL CARRITO ---
  get cartTotal(): number { return this.cart.reduce((sum, item) => sum + (item.price * item.qty), 0); }
  get cartItemCount(): number { return this.cart.reduce((sum, item) => sum + item.qty, 0); }
  increaseQuantity(item: any) { item.qty++; }
  decreaseQuantity(item: any) { if (item.qty > 1) { item.qty--; } else { this.removeItem(item); } }
  removeItem(item: any) { this.cart = this.cart.filter(i => i !== item); }

  setOrderType(type: 'Mesa' | 'Llevar' | 'Delivery') {
    this.orderType = type;
    if (type !== 'Mesa') this.tableNumber = null;
  }

  // --- FIREBASE: ENVIAR COMANDA ---
  async enviarComanda() {
    if (this.cart.length === 0) { alert("Agrega al menos un producto."); return; }
    if (this.orderType === 'Mesa' && !this.tableNumber) { alert("Ingresa el número de mesa."); return; }

    const newOrder = {
      branchId: this.branchId,
      waiter: this.authService.getCurrentWaiterName(),
      type: this.orderType === 'Mesa' ? 'local' : this.orderType.toLowerCase(),
      table: this.orderType === 'Mesa' ? `Mesa ${this.tableNumber}` : null,
      clientName: this.clientName || 'Varios',
      items: this.cart.map((item, index) => {
        const { _uiId, ...cleanItem } = item;
        cleanItem.order = index + 1;
        return cleanItem;
      }), 
      total: this.cartTotal,
      status: 'open', 
      createdAt: new Date(),
      updatedAt: new Date()
    };

    try {
      await this.orderService.createOrder(newOrder); 
      this.cart = []; this.orderType = 'Mesa'; this.tableNumber = null; this.clientName = '';
      this.closeNewOrder();
    } catch (error) { console.error(error); alert("Error al enviar la comanda."); }
  }

  // --- FIREBASE: COBRAR ---
  openPaymentModal(order: any) {
    this.selectedOrderToPay = order;
    this.paymentClientName = order.clientName !== 'Varios' ? order.clientName : '';
  }
  closePaymentModal() { this.selectedOrderToPay = null; this.paymentClientName = ''; }

  async processPayment(method: 'Efectivo' | 'Yape/Plin' | 'Tarjeta') {
    if (!this.selectedOrderToPay) return;
    try {
      await this.orderService.payOrder(this.selectedOrderToPay.id, method, this.paymentClientName);
      this.closePaymentModal();
      alert(`Cobro exitoso con ${method}`);
    } catch (error) { console.error(error); alert("Error al cobrar."); }
  }
}