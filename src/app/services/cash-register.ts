import { Injectable, inject } from '@angular/core';
import { Firestore, collection, addDoc, updateDoc, doc, query, where, collectionData, getDocs } from '@angular/fire/firestore';
import { Observable, BehaviorSubject, map } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class CashRegisterService {
  private readonly firestore = inject(Firestore);

  // Observable para saber en toda la app si hay un turno abierto
  private activeShiftSource = new BehaviorSubject<any>(null);
  activeShift$ = this.activeShiftSource.asObservable();

  constructor() {}

  // 1. Verificar si hay un turno abierto en la sucursal y guardarlo en memoria
  async checkActiveShift(branchId: string): Promise<any> {
    const shiftsRef = collection(this.firestore, 'shifts');
    const q = query(shiftsRef, where('branchId', '==', branchId), where('status', '==', 'open'));
    const snapshot = await getDocs(q);
    
    if (!snapshot.empty) {
      const shift = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
      this.activeShiftSource.next(shift);
      return shift;
    } else {
      this.activeShiftSource.next(null);
      return null;
    }
  }

  // 2. Abrir Turno
  async openShift(branchId: string, waiterName: string, startingCash: number) {
    const shiftsRef = collection(this.firestore, 'shifts');
    const newShift = {
      branchId,
      openedBy: waiterName,
      openedAt: new Date(),
      startingCash,
      status: 'open'
    };
    const docRef = await addDoc(shiftsRef, newShift);
    const shiftData = { id: docRef.id, ...newShift };
    this.activeShiftSource.next(shiftData);
    return shiftData;
  }

  // 3. Cerrar Turno (Arqueo)
  async closeShift(shiftId: string, closingData: any) {
    const shiftRef = doc(this.firestore, `shifts/${shiftId}`);
    const dataToUpdate = {
      ...closingData, // Contiene: expectedCash, actualCash, difference, notes
      closedAt: new Date(),
      status: 'closed'
    };
    await updateDoc(shiftRef, dataToUpdate);
    this.activeShiftSource.next(null); // Limpiamos el turno activo
  }

  // 4. Obtener historial de turnos cerrados (Para el administrador)
  getShiftHistory(branchId: string): Observable<any[]> {
    const shiftsRef = collection(this.firestore, 'shifts');
    const q = query(shiftsRef, where('branchId', '==', branchId), where('status', '==', 'closed'));
    return collectionData(q, { idField: 'id' }).pipe(
      map(shifts => shifts.sort((a: any, b: any) => b.closedAt.toMillis() - a.closedAt.toMillis()))
    );
  }
}