import { Injectable, inject } from '@angular/core';
import { Firestore, collection, query, where, getDocs, Timestamp, addDoc, setDoc, updateDoc, deleteDoc, doc, getDoc } from '@angular/fire/firestore';
import { AuthService } from './auth'; // Asegúrate de tener este import para saber quién borra

@Injectable({
  providedIn: 'root'
})
export class AdminService {
  private readonly firestore = inject(Firestore);
  private readonly authService = inject(AuthService); // Inyectamos para saber el usuario activo

  // ==========================================
  // FUNCIÓN MAESTRA DE AUDITORÍA (NUEVO)
  // ==========================================
  private async deleteWithAudit(collectionName: string, id: string, entityType: string) {
    const docRef = doc(this.firestore, `${collectionName}/${id}`);
    
    // 1. LEER ANTES DE DESTRUIR
    const snap = await getDoc(docRef);
    
    if (snap.exists()) {
      const data = snap.data();
      const userName = this.authService.getCurrentWaiterName() || 'Admin Desconocido';
      const branchId = this.authService.getBranchId() || 'Desconocido';

      // 2. CREAR UN RESUMEN
      const itemName = data['name'] || data['clientName'] || id;
      const detailString = `Se eliminó [${entityType}]: ${itemName}`;

      // 3. REGISTRAR EN EL CENTINELA CON EL SNAPSHOT COMPLETO
      await addDoc(collection(this.firestore, "audit_logs"), {
        timestamp: Timestamp.now(),
        user: userName,
        action: `DELETE_${entityType.toUpperCase()}`,
        details: detailString,
        severity: "DANGER",
        branchId: branchId,
        snapshot: data // 🔥 GUARDAMOS LA EVIDENCIA COMPLETA
      });

      // 4. DESTRUIR EL DOCUMENTO ORIGINAL
      await deleteDoc(docRef);
    }
  }

  // ==========================================
  // REPORTES Y DASHBOARD
  // ==========================================
  async getOrdersByDateRange(branchId: string, startDate: Date, endDate: Date) {
    const ordersRef = collection(this.firestore, 'orders');
    
    const end = new Date(endDate); 
    end.setHours(23, 59, 59, 999);
    
    const start = new Date(startDate); 
    start.setHours(0, 0, 0, 0);

    const q = query(
      ordersRef, 
      where('branchId', '==', branchId), 
      where('createdAt', '>=', Timestamp.fromDate(start)), 
      where('createdAt', '<=', Timestamp.fromDate(end))
    );
    
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }

  // ==========================================
  // CATEGORÍAS
  // ==========================================
  async getCategories(branchId: string) {
    const catRef = collection(this.firestore, 'categories');
    const q = query(catRef, where('branchId', '==', branchId));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  async saveCategory(data: any) {
    if (data.id) {
      const ref = doc(this.firestore, `categories/${data.id}`);
      await updateDoc(ref, { name: data.name });
    } else {
      await addDoc(collection(this.firestore, 'categories'), data);
    }
  }

  async deleteCategory(id: string) {
    // Usamos la función de auditoría
    await this.deleteWithAudit('categories', id, 'Categoria');
  }

  // ==========================================
  // PRODUCTOS
  // ==========================================
  async getProducts(branchId: string) {
    const prodRef = collection(this.firestore, 'menu');
    const q = query(prodRef, where('branchId', '==', branchId));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  async saveProduct(data: any) {
    if (data.id) {
      const { id, ...updateData } = data;
      const ref = doc(this.firestore, `menu/${id}`);
      await updateDoc(ref, updateData);
    } else {
      await addDoc(collection(this.firestore, 'menu'), data);
    }
  }

  async deleteProduct(id: string) {
    // Usamos la función de auditoría
    await this.deleteWithAudit('menu', id, 'Producto');
  }

  // ==========================================
  // PERSONAL (MOZOS Y ADMINS)
  // ==========================================
  async getStaff(branchId: string) {
    const staffRef = collection(this.firestore, 'waiters');
    const q = query(staffRef, where('branchId', '==', branchId));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  async saveStaff(data: any) {
    if (data.id) {
      const { id, ...updateData } = data;
      await updateDoc(doc(this.firestore, `waiters/${id}`), updateData);
    } else {
      await addDoc(collection(this.firestore, 'waiters'), data);
    }
  }

  async deleteStaff(id: string) {
    // Usamos la función de auditoría
    await this.deleteWithAudit('waiters', id, 'Personal');
  }

  // ==========================================
  // EXTRAS (CREMAS, ADICIONALES, TOPPINGS, SABORES)
  // ==========================================
  async getExtras(branchId: string) {
    // 🔥 CORRECCIÓN: Añadido 'extras_flavors' a la lista de búsqueda
    const collectionsList = ['extras_creams', 'extras_addons', 'extras_toppings', 'extras_flavors'];
    let allExtras: any[] = [];

    for (const colName of collectionsList) {
      const q = query(collection(this.firestore, colName), where('branchId', '==', branchId));
      const snap = await getDocs(q);
      const items = snap.docs.map(d => ({ id: d.id, _collection: colName, ...d.data() }));
      allExtras = [...allExtras, ...items];
    }
    return allExtras;
  }

  async saveExtra(data: any) {
    let targetCollection = 'extras_creams';
    if (data.type === 'adicional') targetCollection = 'extras_addons';
    if (data.type === 'topping') targetCollection = 'extras_toppings';
    if (data.type === 'sabor') targetCollection = 'extras_flavors'; // 🔥 CORRECCIÓN: Mapeo de Sabores añadido

    if (data.id) {
      const { id, _collection, ...updateData } = data;
      
      if (_collection && _collection !== targetCollection) {
         await deleteDoc(doc(this.firestore, `${_collection}/${id}`));
         await addDoc(collection(this.firestore, targetCollection), updateData);
      } else {
         await updateDoc(doc(this.firestore, `${targetCollection}/${id}`), updateData);
      }
    } else {
      const { _collection, ...insertData } = data;
      await addDoc(collection(this.firestore, targetCollection), insertData);
    }
  }

  async deleteExtra(id: string, collectionName: string) {
    // Usamos la función de auditoría
    await this.deleteWithAudit(collectionName, id, 'Extra');
  }

// ==========================================
  // CONFIGURACIÓN DE SEDE (MESAS, ETC)
  // ==========================================
  async getBranchSettings(branchId: string) {
    const q = query(collection(this.firestore, 'branch_settings'), where('__name__', '==', branchId));
    const snap = await getDocs(q);
    if (!snap.empty) {
      return { id: snap.docs[0].id, ...snap.docs[0].data() };
    }
    return null;
  }

  async saveBranchSettings(branchId: string, data: any) {
    const ref = doc(this.firestore, `branch_settings/${branchId}`);
    try {
      await updateDoc(ref, data);
    } catch (e) {
      // 🔥 Cambiamos addDoc por setDoc para forzar que el ID sea el branchId
      await setDoc(ref, data); 
    }
  }
}