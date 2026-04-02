import { Injectable, inject } from '@angular/core';
import { Firestore, collection, query, where, collectionData, getDocs } from '@angular/fire/firestore';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class MenuService {
  private firestore = inject(Firestore);

  constructor() { }

  // ==========================================
  // CATEGORÍAS EN TIEMPO REAL
  // ==========================================
  getCategories(branchId: string): Observable<any[]> {
    const catRef = collection(this.firestore, 'categories');
    const q = query(catRef, where('branchId', '==', branchId));
    // Devuelve un Observable para que el POS se actualice solo si agregas algo
    return collectionData(q, { idField: 'id' });
  }

  // ==========================================
  // PRODUCTOS POR CATEGORÍA
  // ==========================================
  getProductsByCategory(branchId: string, categoryName: string): Observable<any[]> {
    const prodRef = collection(this.firestore, 'menu'); // Usando tu nombre real de colección 'menu'
    const q = query(
      prodRef, 
      where('branchId', '==', branchId),
      where('category', '==', categoryName)
    );
    return collectionData(q, { idField: 'id' });
  }

  // ==========================================
  // EXTRAS (SABORES, ADICIONALES, CREMAS)
  // ==========================================
  // Se ejecuta una sola vez al cargar la vista de Nueva Venta
  async getAllExtras(branchId: string) {
    const collectionsList = ['extras_creams', 'extras_addons', 'extras_toppings'];
    let allExtras: any[] = [];

    // Lee de las 3 colecciones de forma unificada
    for (const colName of collectionsList) {
      const q = query(collection(this.firestore, colName), where('branchId', '==', branchId));
      const snap = await getDocs(q);
      const items = snap.docs.map(d => ({ 
        id: d.id, 
        _collection: colName, 
        ...d.data() 
      }));
      allExtras = [...allExtras, ...items];
    }
    
    return allExtras;
  }
}