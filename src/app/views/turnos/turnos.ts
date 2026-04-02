import { Component, inject, OnInit } from '@angular/core';
import { CommonModule, AsyncPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CashRegisterService } from '../../services/cash-register';
import { AuthService } from '../../services/auth';
import { OrderService } from '../../services/order';
import { PrintService } from '../../services/print'; // 🔥 IMPORTAMOS EL SERVICIO DE IMPRESIÓN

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
  private printService = inject(PrintService); // 🔥 INYECTADO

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

  calculateExpectedCash() {
    this.orderService.getCompletedOrders(this.branchId).subscribe(orders => {
      const shiftOrders = orders.filter(o => o.closedAt?.toMillis() >= this.activeShift.openedAt.toMillis());
      
      this.totalEfectivo = shiftOrders.filter(o => o.paymentMethod === 'Efectivo').reduce((sum, o) => sum + o.total, 0);
      this.totalYape = shiftOrders.filter(o => o.paymentMethod === 'Yape/Plin').reduce((sum, o) => sum + o.total, 0);
      this.totalTarjeta = shiftOrders.filter(o => o.paymentMethod === 'Tarjeta').reduce((sum, o) => sum + o.total, 0);

      this.expectedCash = this.activeShift.startingCash + this.totalEfectivo;
      
      this.isLoading = false; 
    });
  }

  get cashDifference(): number {
    return this.actualCash - this.expectedCash;
  }

  // 🔥 NUEVO: IMPRIMIR PRE-ARQUEO
  async printPreArqueo() {
    const shiftData = {
      branchId: this.branchId,
      openedBy: this.activeShift.openedBy,
      openedAt: this.activeShift.openedAt,
      closedAt: null, // Aún no cierra
      startingCash: this.activeShift.startingCash,
      salesEfectivo: this.totalEfectivo,
      salesYape: this.totalYape,
      salesTarjeta: this.totalTarjeta,
      expectedCash: this.expectedCash,
      actualCash: this.actualCash || 0,
      difference: this.actualCash ? this.cashDifference : 0,
      notes: this.closeNotes || 'PRE-ARQUEO EN CURSO (Sin cerrar)'
    };
    
    await this.printService.printShift(shiftData, true);
  }

  // 🔥 NUEVO: IMPRIMIR HISTORIAL
  async printHistoricalShift(shift: any) {
    // Acomodamos la data histórica al formato que espera el PrintService
    const shiftData = {
      branchId: this.branchId,
      openedBy: shift.openedBy,
      openedAt: shift.openedAt,
      closedAt: shift.closedAt,
      startingCash: shift.startingCash || 0,
      salesEfectivo: shift.salesEfectivo || 0,
      salesYape: shift.salesYape || 0,
      salesTarjeta: shift.salesTarjeta || 0,
      expectedCash: shift.expectedCash || 0,
      actualCash: shift.actualCash || 0,
      difference: shift.difference || 0,
      notes: shift.notes || 'Sin observaciones'
    };
    await this.printService.printShift(shiftData, false);
  }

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
          notes: this.closeNotes,
          closedBy: this.waiterName
        };

        await this.cashService.closeShift(this.activeShift.id, closingData);
        alert('✅ Turno cerrado exitosamente. El arqueo ha sido guardado.');
        
        // 🔥 IMPRESIÓN AUTOMÁTICA AL CERRAR
        const finalShiftData = {
          branchId: this.branchId,
          openedBy: this.activeShift.openedBy,
          openedAt: this.activeShift.openedAt,
          closedAt: new Date(), // Simulado para el ticket
          startingCash: this.activeShift.startingCash,
          ...closingData
        };
        await this.printService.printShift(finalShiftData, false);
        
        this.activeShift = null;
        this.startingCash = 0;
        this.actualCash = 0;
        this.closeNotes = '';
      } catch (error) {
        console.error("Error cerrando el turno:", error);
        alert("Hubo un error al intentar cerrar el turno.");
      } finally {
        this.isLoading = false;
      }
    }
  }
}