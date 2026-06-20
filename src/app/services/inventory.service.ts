import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
  query, where, writeBatch, serverTimestamp, addDoc, orderBy
} from '@angular/fire/firestore';
import {
  Ingredient, IngredientWithStatus, Merma, MermaReason,
  RecipeItem, StockStatus, InventoryMovement
} from '../models/inventory.models';

@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly firestore = inject(Firestore);

  // ══════════════════════════════════════════════════════════════
  // INGREDIENTES — CRUD
  // ══════════════════════════════════════════════════════════════

  async getIngredients(branchId: string): Promise<IngredientWithStatus[]> {
    const col  = collection(this.firestore, 'ingredients');
    const q    = query(col, where('branchId', '==', branchId));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => this.enrichIngredient(d.data() as Ingredient))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async saveIngredient(ingredient: Partial<Ingredient> & { branchId: string }): Promise<string> {
    if (ingredient.id) {
      const ref = doc(this.firestore, `ingredients/${ingredient.id}`);
      await updateDoc(ref, { ...ingredient, updatedAt: serverTimestamp() });
      return ingredient.id;
    } else {
      const ref = doc(collection(this.firestore, 'ingredients'));
      await setDoc(ref, { ...ingredient, id: ref.id, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      return ref.id;
    }
  }

  async deleteIngredient(ingredientId: string): Promise<void> {
    await deleteDoc(doc(this.firestore, `ingredients/${ingredientId}`));
  }

  // ══════════════════════════════════════════════════════════════
  // NÚCLEO DE VENTA — descuenta ingredientes al cobrar una orden
  // Se llama desde processPayment() en nueva-venta.ts
  // ══════════════════════════════════════════════════════════════

  async deductIngredientsByOrder(
    branchId:    string,
    orderItems:  { product: any; qty: number }[],
    orderId:     string,
    performedBy: string
  ): Promise<void> {
    // 1. Consolidar todo lo que necesita esta orden en un Map
    //    ingredientId → cantidad total a descontar (en baseUnit)
    const deductionMap = new Map<string, { total: number; recipeItem: RecipeItem }>();

    for (const { product, qty } of orderItems) {
      if (product.stockMode !== 'recipe' || !product.recipe?.length) continue;
      for (const ri of product.recipe as RecipeItem[]) {
        const prev = deductionMap.get(ri.ingredientId);
        const totalQty = ri.quantity * qty;
        if (prev) {
          prev.total += totalQty;
        } else {
          deductionMap.set(ri.ingredientId, { total: totalQty, recipeItem: ri });
        }
      }
    }

    if (deductionMap.size === 0) return;

    // 2. Leer estado actual de todos los ingredientes involucrados
    const refs  = Array.from(deductionMap.keys())
      .map(id => doc(this.firestore, `ingredients/${id}`));
    const snaps = await Promise.all(refs.map(r => getDoc(r)));

    // 3. Batch atómico: actualizar stock + registrar movimiento
    const batch      = writeBatch(this.firestore);
    const movCol     = collection(this.firestore, 'inventory_movements');

    for (const snap of snaps) {
      if (!snap.exists()) continue;
      const ing      = snap.data() as Ingredient;
      const entry    = deductionMap.get(ing.id)!;
      const stockAfter = Math.max(0, ing.stock - entry.total);

      batch.update(snap.ref, { stock: stockAfter, updatedAt: serverTimestamp() });

      const movRef = doc(movCol);
      batch.set(movRef, {
        id: movRef.id, branchId,
        type: 'sale',
        ingredientId:   ing.id,
        ingredientName: ing.name,
        delta:          -entry.total,
        unit:           ing.baseUnit,
        stockAfter,
        relatedOrderId: orderId,
        performedBy,
        performedAt:    serverTimestamp()
      } as Omit<InventoryMovement, 'id'> & { id: string });
    }

    await batch.commit();
  }

  // ══════════════════════════════════════════════════════════════
  // REPOSICIÓN — cuando llega mercadería del proveedor
  // purchaseQty está en purchaseUnit; se convierte internamente
  // ══════════════════════════════════════════════════════════════

  async restockIngredient(
    branchId:     string,
    ingredientId: string,
    purchaseQty:  number,
    performedBy:  string,
    notes?:       string
  ): Promise<void> {
    const ref  = doc(this.firestore, `ingredients/${ingredientId}`);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Ingrediente no encontrado');

    const ing         = snap.data() as Ingredient;
    const baseToAdd   = purchaseQty * ing.conversionFactor;  // conversión aquí
    const stockAfter  = ing.stock + baseToAdd;

    const batch  = writeBatch(this.firestore);
    batch.update(ref, { stock: stockAfter, updatedAt: serverTimestamp() });

    const movRef = doc(collection(this.firestore, 'inventory_movements'));
    batch.set(movRef, {
      id: movRef.id, branchId,
      type: 'restock',
      ingredientId:   ing.id,
      ingredientName: ing.name,
      delta:          +baseToAdd,
      unit:           ing.baseUnit,
      stockAfter,
      notes: notes ?? `Compra: ${purchaseQty} ${ing.purchaseUnit}`,
      performedBy,
      performedAt: serverTimestamp()
    });

    await batch.commit();
  }

  // ══════════════════════════════════════════════════════════════
  // MERMA — registra pérdida con log independiente para reportes
  // ══════════════════════════════════════════════════════════════

  async registerMerma(
    branchId:     string,
    ingredientId: string,
    quantity:     number,    // en baseUnit
    reason:       MermaReason,
    performedBy:  string,
    notes?:       string
  ): Promise<string> {
    const ref  = doc(this.firestore, `ingredients/${ingredientId}`);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Ingrediente no encontrado');

    const ing        = snap.data() as Ingredient;
    const stockAfter = Math.max(0, ing.stock - quantity);

    const batch   = writeBatch(this.firestore);
    batch.update(ref, { stock: stockAfter, updatedAt: serverTimestamp() });

    // Registro en colección de mermas (para cuadre de cierre de caja)
    const mermaRef = doc(collection(this.firestore, 'mermas'));
    batch.set(mermaRef, {
      id:             mermaRef.id,
      branchId,
      ingredientId:   ing.id,
      ingredientName: ing.name,
      quantity,
      unit:           ing.baseUnit,
      reason,
      notes,
      registeredBy:   performedBy,
      registeredAt:   serverTimestamp()
    } as Omit<Merma, 'id'> & { id: string });

    // Movimiento de auditoría
    const movRef = doc(collection(this.firestore, 'inventory_movements'));
    batch.set(movRef, {
      id: movRef.id, branchId,
      type: 'merma',
      ingredientId:   ing.id,
      ingredientName: ing.name,
      delta:          -quantity,
      unit:           ing.baseUnit,
      stockAfter,
      relatedMermaId: mermaRef.id,
      notes: `${reason}${notes ? ': ' + notes : ''}`,
      performedBy,
      performedAt: serverTimestamp()
    });

    await batch.commit();
    return mermaRef.id;
  }

  // ══════════════════════════════════════════════════════════════
  // UTILIDADES
  // ══════════════════════════════════════════════════════════════

  // Obtener mapa rápido ingredientId→stock para el POS (sin overhead)
  async getStockMap(branchId: string): Promise<Map<string, number>> {
    const col  = collection(this.firestore, 'ingredients');
    const q    = query(col, where('branchId', '==', branchId));
    const snap = await getDocs(q);
    const map  = new Map<string, number>();
    snap.docs.forEach(d => map.set(d.id, (d.data() as Ingredient).stock ?? 0));
    return map;
  }

  // Clasificar un ingrediente en el semáforo
  getStatus(ing: Ingredient): StockStatus {
    if (ing.stock <= ing.criticalThreshold) return 'red';
    if (ing.stock <= ing.alertThreshold)    return 'yellow';
    return 'green';
  }

  // Enriquecer ingrediente con status + stock en unidad de compra
  enrichIngredient(ing: Ingredient): IngredientWithStatus {
    return {
      ...ing,
      status:               this.getStatus(ing),
      stockInPurchaseUnits: +(ing.stock / (ing.conversionFactor || 1)).toFixed(2)
    };
  }

  // Estado de stock de un producto basado en su receta
  getProductStockStatus(
    product: any,
    stockMap: Map<string, number>
  ): 'ok' | 'warning' | 'out' {
    if (product.stockMode !== 'recipe' || !product.recipe?.length) return 'ok';
    const hasOut = (product.recipe as RecipeItem[]).some(
      ri => (stockMap.get(ri.ingredientId) ?? 0) <= 0
    );
    if (hasOut) return 'out';
    return 'ok';
  }
}
