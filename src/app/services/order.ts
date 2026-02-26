import { Injectable, inject } from '@angular/core';
import { Firestore, collection, addDoc, updateDoc, doc, query, where, collectionData } from '@angular/fire/firestore';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class OrderService {
  private firestore = inject(Firestore);

  // Obtener comandas activas ('open') en tiempo real
  getActiveOrders(branchId: string): Observable<any[]> {
    const ordersRef = collection(this.firestore, 'orders');
    const q = query(ordersRef, where('branchId', '==', branchId), where('status', '==', 'open'));
    return collectionData(q, { idField: 'id' });
  }

  // Crear nueva comanda
  async createOrder(orderData: any) {
    const ordersRef = collection(this.firestore, 'orders');
    return await addDoc(ordersRef, orderData);
  }

  // Cobrar comanda
  async payOrder(orderId: string, paymentMethod: string, clientName: string) {
    const orderRef = doc(this.firestore, `orders/${orderId}`);
    return await updateDoc(orderRef, {
      status: 'paid',
      paymentMethod: paymentMethod,
      clientName: clientName || 'Varios',
      closedAt: new Date()
    });
  }
}