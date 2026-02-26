import { Injectable, inject } from '@angular/core';
import { Firestore, collection, collectionData, query, where } from '@angular/fire/firestore';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class MenuService {
  private firestore: Firestore = inject(Firestore);

  // 1. Traer solo categorías de una sucursal
  getCategories(branchId: string): Observable<any[]> {
    const categoriesRef = collection(this.firestore, 'categories');
    const q = query(categoriesRef, where('branchId', '==', branchId));
    return collectionData(q, { idField: 'id' });
  }

  // 2. Traer productos que coincidan con la sucursal y el nombre de la categoría
  getProductsByCategory(branchId: string, categoryName: string): Observable<any[]> {
    const menuRef = collection(this.firestore, 'menu');
    const q = query(
      menuRef, 
      where('branchId', '==', branchId), 
      where('category', '==', categoryName)
    );
    return collectionData(q, { idField: 'id' });
  }
}