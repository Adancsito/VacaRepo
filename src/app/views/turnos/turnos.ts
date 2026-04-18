import { Component, inject, OnInit } from '@angular/core';
import { CommonModule, AsyncPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CashRegisterService } from '../../services/cash-register';
import { AuthService } from '../../services/auth';
import { OrderService } from '../../services/order';
import { PrintService } from '../../services/print';

@Component({
  selector: 'app-turnos',
  standalone: true,
  imports: [CommonModule, AsyncPipe, FormsModule, DatePipe],
  templateUrl: './turnos.html',
  styleUrl: './turnos.scss'
})
export class TurnosComponent implements OnInit {
  private cashService = inject(CashRegisterService);
  private authService = inject(AuthService);
  private orderService = inject(OrderService);
  private printService = inject(PrintService);

  branchId = this.authService.getBranchId();
  waiterName = this.authService.getCurrentWaiterName();
  isSupervisor = this.authService.isSupervisor();

  activeShift: any = null;
  shiftHistory$ = this.cashService.getShiftHistory(this.branchId);
  isLoading = true; 

  // Formularios
  startingCash: number = 0;
  actualCash: number = 0;
  closeNotes: string = '';

  // 🔥 NUEVO: Control de Movimientos (Ingresos/Salidas)
  movements: any[] = [];
  showMovementForm: boolean = false;
  movementType: 'IN' | 'OUT' = 'IN';
  movementAmount: number | null = null;
  movementReason: string = '';
  totalIngresos: number = 0;
  totalSalidas: number = 0;

  // Cálculos para el Arqueo
  expectedCash: number = 0;
  totalEfectivo: number = 0;
  totalYape: number = 0;
  totalTarjeta: number = 0;

  async ngOnInit() {
    await this.loadActiveShift();
  }

  async loadActiveShift() {
    this.isLoading = true;
    try {
      this.activeShift = await this.cashService.checkActiveShift(this.branchId);
      if (this.activeShift) {
        // Cargar movimientos si ya existían en Firebase
        this.movements = this.activeShift.movements || [];
        this.calculateMovementsTotals();
        this.calculateExpectedCash();
      } else {
        this.isLoading = false; 
      }
    } catch (error) {
      console.error("Error al cargar el turno:", error);
      this.isLoading = false;
    }
  }

  async openShift() {
    if (this.startingCash < 0) {
      alert("El monto base no puede ser negativo.");
      return;
    }
    this.isLoading = true;
    try {
      await this.cashService.openShift(this.branchId, this.waiterName, this.startingCash);
      await this.loadActiveShift();
    } catch (error) {
      console.error("Error al abrir turno:", error);
      alert("Hubo un error al abrir la caja.");
      this.isLoading = false;
    }
  }

  // 🔥 NUEVAS FUNCIONES DE MOVIMIENTOS
  openMovementForm(type: 'IN' | 'OUT') {
    this.movementType = type;
    this.movementAmount = null;
    this.movementReason = '';
    this.showMovementForm = true;
  }

  cancelMovementForm() {
    this.showMovementForm = false;
  }

  saveMovement() {
    if (!this.movementAmount || this.movementAmount <= 0) {
      alert('Ingresa un monto válido mayor a 0.');
      return;
    }
    if (!this.movementReason || this.movementReason.trim() === '') {
      alert('Debes ingresar un motivo o descripción para este movimiento.');
      return;
    }

    const newMovement = {
      type: this.movementType,
      amount: this.movementAmount,
      reason: this.movementReason,
      date: new Date()
    };

    // Agregamos a la lista local
    this.movements.push(newMovement);
    
    // Recalculamos los totales
    this.calculateMovementsTotals();
    this.calculateExpectedCash();
    
    this.showMovementForm = false;

    // (Opcional): Si deseas guardar esto en Firebase inmediatamente para evitar pérdida de datos 
    // en caso de apagón de PC, puedes llamar a un método del CashRegisterService aquí. 
    // Por ahora, se guardará todo junto al hacer el Cierre de Turno.
  }

  calculateMovementsTotals() {
    this.totalIngresos = this.movements
      .filter(m => m.type === 'IN')
      .reduce((sum, m) => sum + m.amount, 0);
      
    this.totalSalidas = this.movements
      .filter(m => m.type === 'OUT')
      .reduce((sum, m) => sum + m.amount, 0);
  }

  // 🛠️ FUNCIÓN MODIFICADA PARA INCLUIR MOVIMIENTOS
  calculateExpectedCash() {
    this.orderService.getCompletedOrders(this.branchId).subscribe(orders => {
      const shiftOrders = orders.filter(o => o.closedAt?.toMillis() >= this.activeShift.openedAt.toMillis());
      
      this.totalEfectivo = shiftOrders.filter(o => o.paymentMethod === 'Efectivo').reduce((sum, o) => sum + o.total, 0);
      this.totalYape = shiftOrders.filter(o => o.paymentMethod === 'Yape/Plin').reduce((sum, o) => sum + o.total, 0);
      this.totalTarjeta = shiftOrders.filter(o => o.paymentMethod === 'Tarjeta').reduce((sum, o) => sum + o.total, 0);

      // 🔥 La matemática perfecta: Base + VentasEfectivo + Ingresos - Salidas
      this.expectedCash = this.activeShift.startingCash + this.totalEfectivo + this.totalIngresos - this.totalSalidas;
      
      this.isLoading = false; 
    });
  }

  get cashDifference(): number {
    return this.actualCash - this.expectedCash;
  }

  // 🛠️ FUNCIONES DE IMPRESIÓN ACTUALIZADAS
  async printPreArqueo() {
    const shiftData = {
      branchId: this.branchId,
      openedBy: this.activeShift.openedBy,
      openedAt: this.activeShift.openedAt,
      closedAt: null, 
      startingCash: this.activeShift.startingCash,
      salesEfectivo: this.totalEfectivo,
      salesYape: this.totalYape,
      salesTarjeta: this.totalTarjeta,
      totalIngresos: this.totalIngresos, // 🔥 Añadido para el ticket
      totalSalidas: this.totalSalidas,   // 🔥 Añadido para el ticket
      movements: this.movements,         // 🔥 Añadido para el ticket
      expectedCash: this.expectedCash,
      actualCash: this.actualCash || 0,
      difference: (this.actualCash !== null && this.actualCash !== undefined) ? this.cashDifference : 0,
      notes: this.closeNotes || 'PRE-ARQUEO EN CURSO (Sin cerrar)'
    };
    
    await this.printService.printShift(shiftData, true);
  }

  async printHistoricalShift(shift: any) {
    const shiftData = {
      branchId: this.branchId,
      openedBy: shift.openedBy,
      openedAt: shift.openedAt,
      closedAt: shift.closedAt,
      startingCash: shift.startingCash || 0,
      salesEfectivo: shift.salesEfectivo || 0,
      salesYape: shift.salesYape || 0,
      salesTarjeta: shift.salesTarjeta || 0,
      totalIngresos: shift.totalIngresos || 0, // 🔥 Recuperado del historial
      totalSalidas: shift.totalSalidas || 0,   // 🔥 Recuperado del historial
      movements: shift.movements || [],        // 🔥 Recuperado del historial
      expectedCash: shift.expectedCash || 0,
      actualCash: shift.actualCash || 0,
      difference: shift.difference || 0,
      notes: shift.notes || 'Sin observaciones'
    };
    await this.printService.printShift(shiftData, false);
  }

  // 🛠️ CIERRE DE TURNO MODIFICADO PARA GUARDAR LA NUEVA DATA
  async closeShift() {
    if (this.actualCash < 0 || this.actualCash === null || this.actualCash === undefined) {
      alert("Por favor ingresa cuánto dinero físico tienes en gaveta.");
      return;
    }

    if (confirm('🚨 ¿Estás seguro de cerrar el turno y hacer el arqueo? La caja quedará bloqueada hasta el siguiente turno.')) {
      this.isLoading = true;
      try {
        const closingData = {
          expectedCash: this.expectedCash,
          actualCash: this.actualCash,
          difference: this.cashDifference,
          salesEfectivo: this.totalEfectivo,
          salesYape: this.totalYape,
          salesTarjeta: this.totalTarjeta,
          totalIngresos: this.totalIngresos, // 🔥 Guardar en Firebase
          totalSalidas: this.totalSalidas,   // 🔥 Guardar en Firebase
          movements: this.movements,         // 🔥 Guardar en Firebase
          notes: this.closeNotes,
          closedBy: this.waiterName
        };

        await this.cashService.closeShift(this.activeShift.id, closingData);
        alert('✅ Turno cerrado exitosamente. El arqueo ha sido guardado.');
        
        const finalShiftData = {
          branchId: this.branchId,
          openedBy: this.activeShift.openedBy,
          openedAt: this.activeShift.openedAt,
          closedAt: new Date(), 
          startingCash: this.activeShift.startingCash,
          ...closingData
        };
        await this.printService.printShift(finalShiftData, false);
        
        // Limpiamos todo el estado
        this.activeShift = null;
        this.startingCash = 0;
        this.actualCash = 0;
        this.closeNotes = '';
        this.movements = [];
        this.totalIngresos = 0;
        this.totalSalidas = 0;
        this.showMovementForm = false;
        
      } catch (error) {
        console.error("Error cerrando el turno:", error);
        alert("Hubo un error al intentar cerrar el turno.");
      } finally {
        this.isLoading = false;
      }
    }
  }
}