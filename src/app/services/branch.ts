import { Injectable, inject } from '@angular/core';
import { Firestore, collection, collectionData } from '@angular/fire/firestore';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class BranchService {
  // Inyectamos Firestore de la nueva forma en Angular
  private readonly firestore: Firestore = inject(Firestore);

  constructor() { }

  // Método para obtener todas las sucursales
  getBranches(): Observable<any[]> {
    const branchesRef = collection(this.firestore, 'branches');
    // collectionData trae los datos en tiempo real. { idField: 'id' } agrega el ID del documento al objeto.
    return collectionData(branchesRef, { idField: 'id' }); 
  }
}