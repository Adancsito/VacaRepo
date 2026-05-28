export type PurchaseUnit = 'kg' | 'L' | 'caja' | 'unidad';
export type BaseUnit     = 'g'  | 'ml' | 'unidad';
export type StockMode    = 'unlimited' | 'recipe' | 'fixed';
export type StockStatus  = 'green' | 'yellow' | 'red';
export type MermaReason  = 'quemado' | 'vencido' | 'caido_roto' | 'robo' | 'ajuste' | 'otro';

// ── Un ingrediente físico en cocina (pollo, pan, salsa, etc.)
export interface Ingredient {
  id:               string;
  branchId:         string;
  name:             string;
  stock:            number;        // siempre en baseUnit
  baseUnit:         BaseUnit;
  purchaseUnit:     PurchaseUnit;
  conversionFactor: number;        // baseUnits por purchaseUnit (ej: 1000 para kg→g)
  alertThreshold:   number;        // en baseUnit → AMARILLO
  criticalThreshold:number;        // en baseUnit → ROJO
  costPerBaseUnit:  number;        // costo en S/ por baseUnit (para reportes)
  supplier?:        string;
  updatedAt?:       any;
  createdAt?:       any;
}

// ── Un ingrediente dentro de la receta de un producto
export interface RecipeItem {
  ingredientId:   string;
  ingredientName: string;   // desnormalizado para evitar joins
  quantity:       number;   // en baseUnit del ingrediente
  unit:           BaseUnit;
}

// ── Registro de una pérdida o desperdicio
export interface Merma {
  id:             string;
  branchId:       string;
  ingredientId:   string;
  ingredientName: string;
  quantity:       number;
  unit:           BaseUnit;
  reason:         MermaReason;
  notes?:         string;
  registeredBy:   string;
  registeredAt:   any;
}

// ── Log de auditoría de todos los movimientos de stock
export interface InventoryMovement {
  id:              string;
  branchId:        string;
  type:            'sale' | 'restock' | 'merma' | 'adjustment';
  ingredientId:    string;
  ingredientName:  string;
  delta:           number;      // negativo = resta, positivo = suma
  unit:            BaseUnit;
  stockAfter:      number;
  relatedOrderId?: string;
  relatedMermaId?: string;
  notes?:          string;
  performedBy:     string;
  performedAt:     any;
}

// ── Ingrediente enriquecido con estado visual (calculado en cliente)
export interface IngredientWithStatus extends Ingredient {
  status:               StockStatus;
  stockInPurchaseUnits: number;  // para mostrar "3.5 kg" en lugar de "3500 g"
}
