import { Injectable, inject } from '@angular/core';
import { Firestore, collection, query, where, deleteDoc, getDocs, Timestamp, addDoc, updateDoc, doc, collectionData, orderBy, getDoc } from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators'; // <-- Asegúrate de importar 'map' arriba

@Injectable({
  providedIn: 'root'
})
export class OrderService {
  private readonly firestore = inject(Firestore);

  // Obtener comandas activas ('open') en tiempo real
  getActiveOrders(branchId: string): Observable<any[]> {
    const ordersRef = collection(this.firestore, 'orders');
    const q = query(ordersRef, where('branchId', '==', branchId), where('status', '==', 'open'));
    return collectionData(q, { idField: 'id' });
  }

// Crear nueva comanda
  async createOrder(orderData: any) {
    const ordersRef = collection(this.firestore, 'orders');
    
    // 🔥 Ahora usamos el comando específico
    orderData.printStatus = 'comando_cocina'; 

    return await addDoc(ordersRef, orderData);
  }
  // 🔥 NUEVA FUNCIÓN: ACTUALIZAR ORDEN CON AUDITORÍA
  async updateOrder(orderId: string, orderData: any, userName: string) {
    const orderRef = doc(this.firestore, `orders/${orderId}`);

    // 1. Snapshot para el Centinela (Leemos cómo estaba antes)
    const snap = await getDoc(orderRef);
    if (snap.exists()) {
      const oldData = snap.data();
      const mesa = oldData['table'] || oldData['clientName'] || 'Desconocido';

      // 2. Registramos la modificación en el Centinela
      await addDoc(collection(this.firestore, "audit_logs"), {
        timestamp: Timestamp.now(),
        user: userName,
        action: "UPDATE_ORDER",
        details: `Comanda editada. Mesa/Cliente: ${mesa}. Total anterior: S/ ${oldData['total']} -> Nuevo: S/ ${orderData['total']}`,
        severity: "WARN",
        branchId: orderData.branchId,
        snapshot: { before: oldData, after: orderData } // Guardamos el antes y el después
      });
    }

    // 3. Actualizamos en Firebase
    await updateDoc(orderRef, {
      ...orderData,
      printStatus: 'comando_cocina' // Dispara el ticket actualizado
    });
  }
  // 🔥 NUEVA FUNCIÓN: ELIMINAR ORDEN CON AUDITORÍA
  async deleteOrder(orderId: string, userName: string) {
    const orderRef = doc(this.firestore, `orders/${orderId}`);

    // Leemos cómo estaba antes de destruirla para el Centinela
    const snap = await getDoc(orderRef);
    if (snap.exists()) {
      const oldData = snap.data();
      const mesa = oldData['table'] || oldData['clientName'] || 'Desconocido';

      // Registramos la aniquilación en el Centinela
      await addDoc(collection(this.firestore, "audit_logs"), {
        timestamp: Timestamp.now(),
        user: userName,
        action: "DELETE_ORDER",
        details: `🚨 Comanda ELIMINADA. Mesa/Cliente: ${mesa}. Total perdido: S/ ${oldData['total']}`,
        severity: "DANGER",
        branchId: oldData['branchId'],
        snapshot: oldData // Guardamos toda la evidencia
      });
    }

    // Destruimos el documento en Firebase
    await deleteDoc(orderRef);
  }
  // Cobrar comanda
// Cobrar comanda
  async payOrder(orderId: string, paymentMethod: string, clientName: string) {
    const orderRef = doc(this.firestore, `orders/${orderId}`);
    return await updateDoc(orderRef, {
      status: 'paid',
      paymentMethod: paymentMethod,
      clientName: clientName || 'Varios',
      closedAt: new Date(),
      
      // 🔥 Comando exclusivo para la CAJA
      printStatus: 'comando_boleta' 
    });
  }
  // 4. Enviar ticket a la cola de impresión
  // 🔥 NUEVO: Agregamos printerIp como parámetro
  async sendToPrintQueue(branchId: string, ticketContent: string, copies: number = 1, printerIp: string | null = null) {
    const printJobsRef = collection(this.firestore, 'print_jobs');
    return await addDoc(printJobsRef, {
      branchId: branchId,
      printerIp: printerIp, // <-- Aquí guardamos la IP destino
      content: ticketContent,
      copies: copies,
      status: 'pending',
      createdAt: new Date()
    });
  }
  // Obtener historial del turno (comandas pagadas)
  getCompletedOrders(branchId: string): Observable<any[]> {
    const ordersRef = collection(this.firestore, 'orders');
    // Traemos las pagadas
    const q = query(
      ordersRef,
      where('branchId', '==', branchId),
      where('status', '==', 'paid')
    );

    // Usamos map para ordenarlas de la más reciente a la más antigua en memoria
    // (Esto evita que Firebase te pida crear índices compuestos por ahora)
    return collectionData(q, { idField: 'id' }).pipe(
      map(orders => orders.sort((a: any, b: any) => {
        const dateA = a.closedAt?.toMillis() || 0;
        const dateB = b.closedAt?.toMillis() || 0;
        return dateB - dateA;
      }))
    );
  }
  // 🔥 NUEVA FUNCIÓN: Forzar reimpresión desde la app
// 🔥 ACTUALIZADA: Soportar Pre-cuenta y Reimpresión
  async forceReprint(orderId: string, tipo: 'cocina' | 'boleta' | 'precuenta') {
    const orderRef = doc(this.firestore, `orders/${orderId}`);
    
    let comando = '';
    if (tipo === 'cocina') comando = 'comando_reimprimir_cocina';
    else if (tipo === 'boleta') comando = 'comando_reimprimir_boleta';
    else if (tipo === 'precuenta') comando = 'comando_precuenta'; // <-- EL NUEVO COMANDO
    
    return await updateDoc(orderRef, { printStatus: comando });
  }
}