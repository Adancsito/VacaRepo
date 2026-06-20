import { Injectable, inject } from '@angular/core';
import { Firestore, collection, query, where, collectionData, getDocs } from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators'; // 🔥 IMPORTACIÓN NUEVA PARA EL ORDENAMIENTO

@Injectable({
  providedIn: 'root'
})
export class MenuService {
  private readonly firestore = inject(Firestore);

  constructor() { }

  // ==========================================
  // CATEGORÍAS EN TIEMPO REAL (AHORA ORDENADAS)
  // ==========================================
  getCategories(branchId: string): Observable<any[]> {
    const catRef = collection(this.firestore, 'categories');
    const q = query(catRef, where('branchId', '==', branchId));
    
    // Devuelve un Observable ordenado por el campo 'order'
    return collectionData(q, { idField: 'id' }).pipe(
      map(categories => {
        return categories.sort((a: any, b: any) => {
          // Si no tienen 'order', las manda al final (999) para no romper categorías viejas
          const orderA = a.order !== undefined ? a.order : 999;
          const orderB = b.order !== undefined ? b.order : 999;
          return orderA - orderB;
        });
      })
    );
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