import { Injectable, inject } from '@angular/core';
import { Firestore, doc, getDoc, collection, addDoc, updateDoc } from '@angular/fire/firestore';
import { TcpSocket } from 'capacitor-tcp-socket'; 

@Injectable({
  providedIn: 'root'
})
export class PrintService {
  private readonly firestore = inject(Firestore);
  private MAX_CHARS = 48;

  constructor() { }

  private async getBranchConfig(branchId: string): Promise<any> {
    const branchRef = doc(this.firestore, `branches/${branchId}`);
    const snap = await getDoc(branchRef);
    return snap.exists() ? snap.data() : null;
  }

  // ==========================================
  // 1. IMPRESIÓN PARA EL CLIENTE (BOLETA/PRECUENTA)
  // ==========================================
  async printOrder(order: any, isPreCuenta: boolean = false) {
    const config = await this.getBranchConfig(order.branchId);
    if (!config) { alert("⚠️ No hay configuración de sucursal."); return; }

    const printers = config['printers'] || [];
    const mainPrinter = printers.find((p: any) => p.isCashier && p.active) || printers[0] || null;
    this.MAX_CHARS = mainPrinter?.width === 58 ? 32 : 48;

    const rawText = this.generateCustomerTicket(order, isPreCuenta, config);
    const htmlData = { type: isPreCuenta ? 'precuenta' : 'boleta', config: config, order: order };
    
    // Le enviamos la IP (por si es Capacitor offline) y los datos
    await this.dispatchPrintJob(mainPrinter?.ip, rawText, htmlData, order.branchId);
  }

  // ==========================================
  // 2. ENRUTAMIENTO PARA LA COCINA (COMANDAS)
  // ==========================================
  async printKitchen(order: any) {
    const config = await this.getBranchConfig(order.branchId);
    if (!config) return;

    const printers = config['printers'] || [];
    const activePrinters = printers.filter((p: any) => p.active);

    if (activePrinters.length === 0) { alert("⚠️ No hay impresoras activas."); return; }

    const kitchenPrinters = activePrinters.filter((p: any) => !p.isCashier);

    // ──────────────────────────────────────────
    // ESCENARIO: NO HAY IMPRESORA DE COCINA
    // ──────────────────────────────────────────
    if (kitchenPrinters.length === 0) {
      const mainPrinter = activePrinters.find((p: any) => p.isCashier) || activePrinters[0];
      this.MAX_CHARS = mainPrinter?.width === 58 ? 32 : 48;
      
      const payload = this.generateKitchenPayload(order, order.items, 'Comanda General', config);
      
      // Eliminamos la sobreescritura del nombre lógico.
      // Forzamos 'null' en la IP para activar el fallback a HTML en la Caja.
      await this.dispatchPrintJob(null, payload.rawText, payload.htmlData, order.branchId);
      return;
    }

    // ──────────────────────────────────────────
    // ESCENARIO: SÍ HAY IMPRESORAS DE COCINA
    // ──────────────────────────────────────────
    for (const printer of kitchenPrinters) {
      this.MAX_CHARS = printer.width === 58 ? 32 : 48;
      const targetItems = printer.categoriesArray && printer.categoriesArray.length > 0 && !printer.categoriesArray.includes('todas')
        ? order.items.filter((item: any) => {
          const catNormalizada = item.category ? item.category.toLowerCase().trim() : '';
          return printer.categoriesArray.includes(catNormalizada);
        })
        : order.items;

      if (targetItems.length > 0) {
        const payload = this.generateKitchenPayload(order, targetItems, printer.name, config);
        await this.dispatchPrintJob(printer.ip, payload.rawText, payload.htmlData, order.branchId);
      }
    }
  }

  // ==========================================
  // 3. IMPRESIÓN DE ARQUEO / TURNO
  // ==========================================
  async printShift(shiftData: any, isPreArqueo: boolean = false) {
    const config = await this.getBranchConfig(shiftData.branchId);
    if (!config) { alert("⚠️ No hay configuración de sucursal."); return; }

    const printers = config['printers'] || [];
    const mainPrinter = printers.find((p: any) => p.isCashier && p.active) || printers[0] || null;
    this.MAX_CHARS = mainPrinter?.width === 58 ? 32 : 48;

    const rawText = this.generateShiftTicket(shiftData, isPreArqueo, config);
    const htmlData = {
      type: 'arqueo',
      isPreArqueo: isPreArqueo,
      config: config,
      shift: shiftData
    };

    await this.dispatchPrintJob(mainPrinter?.ip, rawText, htmlData, shiftData.branchId);
  }

  // ==========================================
  // GENERADORES Y UTILIDADES
  // ==========================================
  private generateKitchenPayload(order: any, itemsToPrint: any[], printerName: string, config: any) {
    const adv = config.advanced || { dividerChar: '-', kitchenFontSize: 'gigante' };
    const divChar = adv.dividerChar || '-';
    const isGigante = adv.kitchenFontSize === 'gigante';
    
    const titleFont = isGigante ? '\x1B\x21\x30' : '\x1B\x21\x10';
    const catFont = isGigante ? '\x1B\x21\x10' : '\x1B\x21\x00';
    const itemFont = isGigante ? '\x1B\x21\x20' : '\x1B\x21\x00';
    const subFont = '\x1B\x21\x00';

    const groupedItems: { [key: string]: any[] } = {};
    itemsToPrint.forEach(item => {
      const cat = item.category || 'VARIOS';
      if (!groupedItems[cat]) groupedItems[cat] = [];
      groupedItems[cat].push(item);
    });

    let rawText = '\x1B\x40'; 
    rawText += titleFont + this.alignCenter(`-- ${printerName.toUpperCase()} --`) + '\x1B\x21\x00\n';
    rawText += this.drawLine(divChar) + '\n';
    rawText += `PEDIDO: ${order.type.toUpperCase()} ${order.table ? '- ' + order.table : ''}\n`;
    rawText += `HORA  : ${new Date().toLocaleTimeString()}\n`;
    rawText += this.drawLine(divChar) + '\n';

    for (const cat of Object.keys(groupedItems)) {
      rawText += `\n${catFont}--- ${cat.toUpperCase()} ---\x1B\x21\x00\n`; 
      for (const item of groupedItems[cat]) {
        rawText += itemFont + `${item.name.toUpperCase()}  [x${item.qty}]` + '\x1B\x21\x00\n';
        if (item.raw?.variations?.length > 0) { item.raw.variations.forEach((v: any) => rawText += `${subFont}  -> ${v.value}\n`); }
        if (item.note) { const notes = item.note.split(' | '); notes.forEach((n: string) => { if (n !== item.name) rawText += `${subFont}  >> ${n}\n`; }); }
        rawText += '\n';
      }
    }
    rawText += this.drawLine(divChar) + '\n\n\n\n\x1D\x56\x00';

    // No incluimos 'printerName' en htmlData para evitar que el servidor busque una impresora que no existe en el OS.
    const htmlData = { type: 'cocina', orderInfo: order, groupedItems: groupedItems, config: config };
    return { rawText, htmlData };
  }

  private generateCustomerTicket(order: any, isPreCuenta: boolean, config: any): string {
    const adv = config.advanced || { dividerChar: '-', showWaiter: true, showTime: true, showClient: true };
    const divChar = adv.dividerChar || '-';

    let ticket = '\x1B\x40'; 
    ticket += '\x1B\x21\x10' + this.alignCenter(config.name || 'TU NEGOCIO') + '\x1B\x21\x00\n';
    ticket += this.alignCenter(`RUC: ${config.ruc || '---'}`) + '\n';
    if (config.address) ticket += this.alignCenter(config.address) + '\n';
    ticket += this.drawLine(divChar) + '\n';
    ticket += this.alignCenter(isPreCuenta ? '*** PRE-CUENTA ***' : '*** NOTA DE VENTA ***') + '\n';
    ticket += this.drawLine(divChar) + '\n';
    
    if (adv.showTime) ticket += `Fecha  : ${new Date().toLocaleString()}\n`;
    if (adv.showWaiter) ticket += `Atiende: ${order.waiter || 'Caja'}\n`;
    if (adv.showClient && order.clientName) ticket += `Cliente: ${order.clientName}\n`;
    ticket += `Pedido : ${order.type.toUpperCase()} ${order.table ? '- ' + order.table : ''}\n`;
    
    ticket += this.drawLine(divChar) + '\n';
    for (const item of order.items) {
      const q = `${item.qty}x`.padEnd(5, ' ');
      const p = `S/ ${(item.price * item.qty).toFixed(2)}`.padStart(10, ' ');
      const m = this.MAX_CHARS - q.length - p.length;
      let n = (item.name || '').substring(0, m).padEnd(m, ' ');
      ticket += `${q}${n}${p}\n`;
    }
    ticket += this.drawLine(divChar) + '\n';
    ticket += '\x1B\x21\x10' + this.alignRight(`TOTAL: S/ ${Number(order.total).toFixed(2)}`) + '\x1B\x21\x00\n';
    ticket += '\n\n\n\n\x1D\x56\x00'; 
    return ticket;
  }

  private generateShiftTicket(shift: any, isPreArqueo: boolean, config: any): string {
    const adv = config.advanced || { dividerChar: '-' };
    const divChar = adv.dividerChar || '-';
    
    const formatDate = (dateObj: any) => {
      if (!dateObj) return '---';
      if (typeof dateObj === 'string') return new Date(dateObj).toLocaleString();
      if (dateObj.toDate) return dateObj.toDate().toLocaleString();
      const d = new Date(dateObj.seconds ? dateObj.seconds * 1000 : (dateObj._seconds ? dateObj._seconds * 1000 : dateObj));
      return d.toLocaleString();
    };

    let ticket = '\x1B\x40'; 
    ticket += '\x1B\x21\x10' + this.alignCenter(config.name || 'TU NEGOCIO') + '\x1B\x21\x00\n';
    ticket += this.drawLine(divChar) + '\n';
    ticket += '\x1B\x21\x10' + this.alignCenter(isPreArqueo ? '*** PRE-ARQUEO DE CAJA ***' : '*** CIERRE DE CAJA ***') + '\x1B\x21\x00\n';
    ticket += this.drawLine(divChar) + '\n';
    
    ticket += `Cajero  : ${shift.openedBy || '---'}\n`;
    ticket += `Apertura: ${formatDate(shift.openedAt)}\n`;
    ticket += `Cierre  : ${isPreArqueo ? 'EN CURSO' : formatDate(shift.closedAt)}\n`;
    
    ticket += this.drawLine(divChar) + '\n';
    ticket += `Fondo Inicial  : S/ ${(shift.startingCash || 0).toFixed(2)}\n`;
    ticket += `Ventas Efectivo: S/ ${(shift.salesEfectivo || 0).toFixed(2)}\n`;
    ticket += `Ventas Yape    : S/ ${(shift.salesYape || 0).toFixed(2)}\n`;
    ticket += `Ventas Tarjeta : S/ ${(shift.salesTarjeta || 0).toFixed(2)}\n`;
    
    ticket += `Ingresos Extras: S/ ${(shift.totalIngresos || shift.inAmount || 0).toFixed(2)}\n`;
    ticket += `Salidas Extras : S/ ${(shift.totalSalidas || shift.outAmount || 0).toFixed(2)}\n`;
    
    ticket += this.drawLine(divChar) + '\n';
    ticket += `TOTAL SISTEMA (Físico Esperado)\n`;
    ticket += '\x1B\x21\x10' + `S/ ${(shift.expectedCash || 0).toFixed(2)}\n\x1B\x21\x00`;
    
    ticket += `\nTOTAL FÍSICO (Gaveta Real)\n`;
    ticket += '\x1B\x21\x10' + `S/ ${(shift.actualCash || 0).toFixed(2)}\n\x1B\x21\x00`;
    
    ticket += this.drawLine(divChar) + '\n';
    ticket += `DIFERENCIA (Sobrante/Faltante)\n`;
    const diffSign = (shift.difference || 0) > 0 ? '+' : '';
    ticket += '\x1B\x21\x10' + `${diffSign} S/ ${(shift.difference || 0).toFixed(2)}\n\x1B\x21\x00`;
    
    if (shift.notes) {
      ticket += this.drawLine(divChar) + '\n';
      ticket += `NOTAS: ${shift.notes}\n`;
    }

    ticket += '\n\n\n\n\x1D\x56\x00'; 
    return ticket;
  }

  // ==========================================
  // CEREBRO DE ENRUTAMIENTO DIRECTO
  // ==========================================
  private async dispatchPrintJob(ip: string | undefined | null, rawText: string, htmlData: any, branchId: string) {
    const env = this.detectEnvironment();
    const isPrintServer = localStorage.getItem('isPrintServer') === 'true'; 

    let cleanHtmlData: any = null;
    try {
      // Limpiamos la data de funciones de Firebase (fechas, métodos, etc) que rompen Electron
      cleanHtmlData = JSON.parse(JSON.stringify(htmlData));
      const printJobsRef = collection(this.firestore, 'print_jobs');

      // 1. SI SOMOS LA PC PRINCIPAL
      if (env === 'ELECTRON' && isPrintServer) {
        const win = window as any;
        if (win.require) {
          const ipc = win.require('electron').ipcRenderer;
          ipc.send('print-local-direct', {
            printerIp: ip || null,
            content: rawText,
            htmlData: cleanHtmlData, 
            printerName: cleanHtmlData.printerName || null
          });
        }
        await addDoc(printJobsRef, { branchId: branchId, printerIp: ip || null, content: rawText, htmlData: cleanHtmlData, status: 'completed_by_local_ipc', createdAt: new Date() });
        return;
      }

      // 2. SI SOMOS CELULAR/TABLETA
      const docRef = await addDoc(printJobsRef, { branchId: branchId, printerIp: ip || null, content: rawText, htmlData: cleanHtmlData, status: 'pending', createdAt: new Date() });

      if (env === 'CAPACITOR' && ip) {
        setTimeout(async () => {
          try {
            const checkSnap = await getDoc(docRef);
            if (checkSnap.exists() && checkSnap.data()['status'] === 'pending') {
              const connectResult = await (TcpSocket as any).connect({ ipAddress: ip, port: 9100, timeout: 5000 });
              const cleanedText = this.prepareText(rawText);
              await (TcpSocket as any).send({ ...connectResult, data: cleanedText });
              await new Promise(r => setTimeout(r, 500));
              await (TcpSocket as any).disconnect(connectResult);
              await updateDoc(docRef, { status: 'completed_by_mobile' });
            }
          } catch (rescueError) { console.error("❌ Falló auto-rescate", rescueError); }
        }, 3000); 
      }

    } 
    catch (firebaseError) {
      if (env === 'ELECTRON' && isPrintServer) {
        const win = window as any;
        if (win.require) {
          const ipc = win.require('electron').ipcRenderer;
          ipc.send('print-local-direct', { printerIp: ip || null, content: rawText, htmlData: cleanHtmlData, printerName: cleanHtmlData.printerName || null });
        }
      } else if (env === 'CAPACITOR' && ip) {
        try {
          const connectResult = await (TcpSocket as any).connect({ ipAddress: ip, port: 9100, timeout: 5000 });
          const cleanedText = this.prepareText(rawText);
          await (TcpSocket as any).send({ ...connectResult, data: cleanedText });
          await new Promise(r => setTimeout(r, 500));
          await (TcpSocket as any).disconnect(connectResult);
        } catch (e) { alert(`❌ Error: Sistema Offline y no se detecta ticketera local.`); }
      } else { 
        alert("❌ Error: Sin conexión a internet y no se pudo forzar la impresión."); 
      }
    }
  }

  private detectEnvironment() {
    const win = window as any;
    if (navigator.userAgent.toLowerCase().indexOf('electron') > -1 || win.electronAPI) return 'ELECTRON';
    if (win.Capacitor?.platform !== 'web') return 'CAPACITOR';
    return 'WEB';
  }

  private prepareText(text: string): string { return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ñ/g, 'n').replace(/Ñ/g, 'N'); }
  private alignCenter(text: string): string { if (text.length >= this.MAX_CHARS) return text.substring(0, this.MAX_CHARS); const pad = Math.floor((this.MAX_CHARS - text.length) / 2); return ' '.repeat(pad) + text + ' '.repeat(this.MAX_CHARS - text.length - pad); }
  private alignRight(text: string): string { if (text.length >= this.MAX_CHARS) return text.substring(0, this.MAX_CHARS); return ' '.repeat(this.MAX_CHARS - text.length) + text; }
  private drawLine(char: string = '-'): string { return char.repeat(this.MAX_CHARS); }
}