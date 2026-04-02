const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net'); 

const admin = require('firebase-admin');
const serviceAccount = require(path.join(__dirname, 'serviceAccountKey.json'));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

let mainWindow;
let printWindow; 
let tray = null;
let unsubscribePrintQueue = null;
const configPath = path.join(app.getPath('userData'), 'config-centinela.json'); 

function createWindow() {
  mainWindow = new BrowserWindow({ 
    width: 1280, height: 800, title: " POS - Centinela", 
    webPreferences: { nodeIntegration: true, contextIsolation: false } 
  });
  
  mainWindow.on('close', function (event) { 
    if (!app.isQuiting) { event.preventDefault(); mainWindow.hide(); } 
    return false; 
  });

  if (fs.existsSync(configPath)) {
    const config = JSON.parse(fs.readFileSync(configPath));
    if (config.branchId) {
      iniciarEscuchaFirebase(config.branchId, config.printerName);
      mainWindow.loadFile(path.join(__dirname, 'dist/vaca-congelada-pos/browser/index.html'));
      return;
    }
  }
  mainWindow.loadFile('config.html');
}

function createPrintWindow() {
  printWindow = new BrowserWindow({ 
    width: 400, height: 600, show: false, webPreferences: { nodeIntegration: true } 
  });
}

function createTray() {
  const iconPath = path.join(__dirname, 'src', 'assets', 'icon.ico'); 
  try { tray = new Tray(iconPath); } 
  catch (error) { const emptyIcon = nativeImage.createEmpty(); tray = new Tray(emptyIcon); }
  
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Mostrar Pantalla POS', click: () => mainWindow.show() },
    { label: 'Cerrar Servidor', click: () => { app.isQuiting = true; app.quit(); } }
  ]);
  tray.setToolTip(' POS - Servidor Activo');
  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => { mainWindow.show(); });
}

app.whenReady().then(() => {
  createWindow();
  createPrintWindow(); 
  createTray();
});

function iniciarEscuchaFirebase(branchId, selectedPrinterName) {
  if (unsubscribePrintQueue) unsubscribePrintQueue();
  console.log(`\n========================================`);
  console.log(`📡 [CENTINELA] Escuchando Sede: ${branchId}`);
  console.log(`🖨️  Impresora Destino: ${selectedPrinterName}`);
  console.log(`========================================\n`);

  const printJobsRef = db.collection('print_jobs');
  const q = printJobsRef.where('branchId', '==', branchId).where('status', '==', 'pending');

  unsubscribePrintQueue = q.onSnapshot((snapshot) => {
      snapshot.docChanges().forEach(async (change) => {
        if (change.type === 'added') {
          const jobData = change.doc.data();
          const jobId = change.doc.id;

          try {
            if (jobData.htmlData) {
              const htmlContent = generateHtmlTicket(jobData.htmlData);
              const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(htmlContent);

              printWindow.loadURL(dataUrl);
              printWindow.webContents.once('did-finish-load', () => {
                printWindow.webContents.print({
                  silent: true,
                  printBackground: true,
                  deviceName: selectedPrinterName, 
                  margins: { marginType: 'custom', top: 0, bottom: 0, left: 0, right: 0 }
                }, async (success, errorReason) => {
                  if (success) { await db.collection('print_jobs').doc(jobId).update({ status: 'completed', printedAt: admin.firestore.FieldValue.serverTimestamp() }); } 
                  else { await db.collection('print_jobs').doc(jobId).update({ status: 'failed', error: errorReason }); }
                });
              });
            } else if (jobData.printerIp && jobData.content) {
               await printViaTCP(jobData.printerIp, jobData.content);
               await db.collection('print_jobs').doc(jobId).update({ status: 'completed' });
            }
          } catch (error) { await db.collection('print_jobs').doc(jobId).update({ status: 'failed', error: error.message }); }
        }
      });
    }, (error) => { console.error("❌ Error en Listener:", error); }
  );
}

// ========================================================
// 🎨 EL MOTOR GRÁFICO (FUSIÓN 70MM + DINÁMICO + ARQUEO)
// ========================================================
function generateHtmlTicket(data) {
  const config = data.config || {};
  const adv = config.advanced || { dividerChar: '-', showWaiter: true, showTime: true, showClient: true, kitchenFontSize: 'gigante' };
  
  let borderStyle = 'dashed';
  if (adv.dividerChar === '=') borderStyle = 'double';
  else if (adv.dividerChar === '.') borderStyle = 'dotted';
  else if (adv.dividerChar === '*') borderStyle = 'dashed';

  let css = `
    @page { margin: 0; }
    body { font-family: 'Consolas', 'Courier New', monospace; width: 70mm; margin: 0; padding: 5px; color: #000; font-size: 13px; }
    .text-center { text-align: center; }
    .bold { font-weight: bold; }
    .t-divider { border-bottom: 2px ${borderStyle} #000; margin: 10px 0; width: 100%; }
    
    .ticket-header { text-align: center; margin-bottom: 10px; }
    .t-name { font-family: 'Arial', sans-serif; font-size: 18px; font-weight: 900; margin: 0 0 5px 0; text-transform: uppercase; }
    .t-info { font-size: 11px; margin: 0; line-height: 1.4; }
    
    .ticket-meta { font-size: 13px; margin-bottom: 10px; line-height: 1.5; }
    .item-header { display: flex; font-size: 11px; font-weight: bold; margin-bottom: 6px; padding-bottom: 2px; border-bottom: 1px solid #000; }
    .item { display: flex; font-size: 13px; font-weight: 900; align-items: flex-start; margin-bottom: 4px; }
    .qty { width: 25px; text-align: left; }
    .name { flex-grow: 1; padding-right: 5px; }
    .price { width: 60px; text-align: right; }
    .nota { font-size: 12px; font-style: italic; margin-left: 25px; margin-bottom: 8px; font-weight: bold; color: #000; }
    
    .ticket-total { display: flex; justify-content: space-between; font-size: 16px; font-weight: 900; margin-top: 10px; }
    
    /* ESTILOS ESPECÍFICOS PARA EL ARQUEO */
    .arqueo-title { font-size: 16px; font-weight: 900; text-align: center; margin: 15px 0; background: #000; color: #fff; padding: 5px; }
    .arqueo-row { display: flex; justify-content: space-between; margin-bottom: 5px; font-size: 13px; }
    .arqueo-big-row { display: flex; justify-content: space-between; margin-top: 10px; font-size: 16px; font-weight: 900; }
    .diff-badge { padding: 2px 5px; border: 1px solid #000; }
    
    .ticket-footer { text-align: center; font-size: 12px; margin-top: 15px; }
    .t-message { font-family: 'Arial', sans-serif; font-weight: bold; font-size: 13px; margin-bottom: 10px; }
    .t-qr { margin: 10px 0; }
    .t-qr p { margin: 0 0 5px 0; font-size: 11px; font-weight: bold; }
    .t-qr img { width: 90px; height: 90px; } 
  `;

  let html = `<html><head><style>${css}</style></head><body>`;

  const formatDate = (dateObj) => {
    if (!dateObj) return '---';
    const d = new Date(dateObj.seconds ? dateObj.seconds * 1000 : dateObj);
    return d.toLocaleString();
  };

  // 🔥 1. TICKET DE ARQUEO / TURNO
  if (data.type === 'arqueo') {
    const shift = data.shift;
    html += `
      <div class="ticket-header">
        <h2 class="t-name">${config.name || 'TU NEGOCIO'}</h2>
      </div>
      
      <div class="arqueo-title">${data.isPreArqueo ? 'PRE-ARQUEO DE CAJA' : 'CIERRE DE CAJA'}</div>
      
      <div class="ticket-meta">
        <div><span class="bold">Cajero:</span> ${shift.openedBy}</div>
        <div><span class="bold">Apertura:</span> ${formatDate(shift.openedAt)}</div>
        <div><span class="bold">Cierre:</span> ${data.isPreArqueo ? 'EN CURSO' : formatDate(shift.closedAt)}</div>
      </div>
      
      <div class="t-divider"></div>
      
      <div class="arqueo-row"><span class="bold">Fondo Inicial:</span> <span>S/ ${shift.startingCash.toFixed(2)}</span></div>
      <div class="arqueo-row"><span>Ventas Efectivo:</span> <span>S/ ${shift.salesEfectivo.toFixed(2)}</span></div>
      <div class="arqueo-row"><span>Ventas Yape:</span> <span>S/ ${shift.salesYape.toFixed(2)}</span></div>
      <div class="arqueo-row"><span>Ventas Tarjeta:</span> <span>S/ ${shift.salesTarjeta.toFixed(2)}</span></div>
      
      <div class="t-divider"></div>
      
      <div style="text-align: center; font-weight: bold; margin-bottom: 5px;">TOTAL SISTEMA (Físico Esperado)</div>
      <div class="arqueo-big-row" style="justify-content: center; font-size: 20px;">S/ ${shift.expectedCash.toFixed(2)}</div>
      
      <div class="t-divider"></div>
      
      <div style="text-align: center; font-weight: bold; margin-bottom: 5px;">TOTAL FÍSICO (Gaveta Real)</div>
      <div class="arqueo-big-row" style="justify-content: center; font-size: 20px;">S/ ${shift.actualCash.toFixed(2)}</div>
      
      <div class="t-divider"></div>
      
      <div class="arqueo-row" style="align-items: center;">
        <span class="bold">Diferencia:</span> 
        <span class="diff-badge">${shift.difference > 0 ? '+' : ''}S/ ${shift.difference.toFixed(2)}</span>
      </div>
    `;

    if (shift.notes) {
      html += `
        <div class="t-divider"></div>
        <div class="bold" style="margin-bottom: 3px;">NOTAS:</div>
        <div style="font-size: 11px; font-style: italic;">${shift.notes}</div>
      `;
    }
  }

  // 🍳 2. TICKET DE COCINA
  else if (data.type === 'cocina') {
    const isGigante = adv.kitchenFontSize === 'gigante';

    // 🔥 INVERTIMOS PROPORCIONES: Título pequeño, Ítems GIGANTES
    const titleSize = isGigante ? '14px' : '12px';  // Título muy discreto
    const metaSize = isGigante ? '12px' : '15px';   // Hora y Mozo
    const catSize = isGigante ? '18px' : '15px';    // Categoría (Ej: PIZZAS)
    const itemSize = isGigante ? '26px' : '20px';   // 🔥 Nombre del platillo enorme
    const noteSize = isGigante ? '18px' : '15px';   // 🔥 Notas muy legibles
    const qtySize = isGigante ? '28px' : '22px';    // 🔥 Cantidad (1x) gigante y gruesa

    html += `
      <div style="font-size: ${metaSize}; line-height: 1.4; padding-bottom: 10px; border-bottom: 2px solid #000; margin-bottom: 15px;">
        <div style="font-size: ${isGigante ? '24px' : '20px'}; font-weight: 900; background: #000; color: #fff; text-align: center; padding: 6px; margin-bottom: 8px; text-transform: uppercase; border-radius: 4px;">
          ${data.orderInfo.type} ${data.orderInfo.table ? `➔ ${data.orderInfo.table}` : ''}
        </div>
        <div><span class="bold">Hora:</span> ${new Date().toLocaleTimeString()}</div>
        ${adv.showWaiter && data.orderInfo.waiter ? `<div><span class="bold">Mozo:</span> ${data.orderInfo.waiter}</div>` : ''}
      </div>
    `;

    for (const cat in data.groupedItems) {
      // Separador de categoría
      html += `
        <div class="bold" style="font-size: ${catSize}; text-align: left; border-bottom: 1px solid #000; margin: 15px 0 8px 0; text-transform: uppercase; padding-bottom: 3px;">
          [ ${cat} ]
        </div>
      `;

      data.groupedItems[cat].forEach(item => {
        // Ítem principal (Platillo + Cantidad)
        html += `
          <div class="item" style="font-size: ${itemSize}; margin-bottom: 8px; align-items: flex-start; line-height: 1.1;">
            <span class="qty" style="width: 40px; font-size: ${qtySize}; font-weight: 900;">${item.qty}x</span>
            <span class="name" style="flex-grow: 1; font-weight: 900;">${item.name}</span>
          </div>
        `;

        // Variaciones (Ej: Tamaño Familiar)
        if (item.raw?.variations?.length > 0) {
          item.raw.variations.forEach(v => {
            html += `<div class="nota" style="font-size: ${noteSize}; margin-left: 40px; margin-bottom: 5px; color: #333;">➔ ${v.value}</div>`;
          });
        }

        // Notas especiales y adicionales (Ej: Sin cebolla)
        if (item.note) {
          const notes = item.note.split(' | ');
          notes.forEach(n => {
            // Evitamos imprimir el nombre del producto de nuevo si viene en las notas
            if (n !== item.name) {
              html += `<div class="nota" style="font-size: ${noteSize}; margin-left: 40px; margin-bottom: 5px; border-left: 2px solid #000; padding-left: 6px; font-style: italic;">👉 ${n}</div>`;
            }
          });
        }
      });
    }
  }
  
  // 🧾 3. TICKET DE CLIENTE (Boleta / Precuenta)
  else {
    const order = data.order || {};
    const isPrecuenta = data.type === 'precuenta';
    const tituloTicket = isPrecuenta ? 'PRE-CUENTA<br><small style="font-size: 10px;">(Documento no válido para SUNAT)</small>' : 'BOLETA DE VENTA ELECTRÓNICA';

    html += `
      <div class="ticket-header">
        <h2 class="t-name">${config.name || 'TU NEGOCIO'}</h2>
        <p class="t-info">RUC: ${config.ruc || '00000000000'}<br>${config.address || 'Dirección de tu local'}<br>Tel: ${config.phone || '000 000 000'}</p>
      </div>
      
      <div class="text-center bold" style="font-size: 15px; margin-bottom: 10px;">${tituloTicket}</div>
      
      <div class="ticket-meta">
        ${adv.showTime ? `<div><span class="bold">Fecha:</span> ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}</div>` : ''}
        ${adv.showWaiter ? `<div><span class="bold">Atiende:</span> ${order.waiter || 'Caja'}</div>` : ''}
        <div><span class="bold">Pedido:</span> #${(order.id || '000000').substring(0, 6).toUpperCase()}</div>
        ${adv.showClient && order.clientName && order.clientName !== 'Varios' ? `<div><span class="bold">Cliente:</span> ${order.clientName}</div>` : ''}
        ${order.type === 'local' && order.table ? `<div><span class="bold">Mesa:</span> ${order.table}</div>` : ''}
      </div>
      
      <div class="t-divider"></div>
      <div class="item-header"><div style="width:25px;">CANT</div><div style="flex-grow:1;">DESCRIPCIÓN</div><div style="width:60px; text-align:right;">IMPORTE</div></div>
    `;

    if (order.items) {
      order.items.forEach(item => {
        html += `<div class="item"><span class="qty">${item.qty}x</span><span class="name">${item.name}</span><span class="price">S/${(item.price * item.qty).toFixed(2)}</span></div>`;
        if (item.note) { html += `<div class="nota">↳ ${item.note.replace(/ \| /g, '<br>↳ ')}</div>`; }
      });
    }

    html += `
      <div class="t-divider"></div>
      <div class="ticket-total"><span>TOTAL A PAGAR:</span><span>S/ ${Number(order.total).toFixed(2)}</span></div>
      <div class="t-divider"></div>
      
      <div class="ticket-footer">
        <div class="t-message">${config.footerMessage || '¡Gracias por su compra!'}</div>
        ${config.surveyUrl ? `<div class="t-qr"><p>¡Escanea y déjanos tu opinión!</p><img src="https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(config.surveyUrl)}" alt="QR Code"></div>` : ''}
        <div style="font-size: 10px; margin-top:5px;">Generado por ZERO POS</div>
      </div>
    `;
  }

  html += `</body></html>`;
  return html;
}

ipcMain.on('get-initial-data', (event) => {
  let config = { branchId: '', printerName: '' };
  if (fs.existsSync(configPath)) config = JSON.parse(fs.readFileSync(configPath));
  mainWindow.webContents.getPrintersAsync().then(printers => { event.reply('initial-data-reply', { config, printers }); });
});

ipcMain.on('save-config', (event, data) => {
  fs.writeFileSync(configPath, JSON.stringify(data)); 
  iniciarEscuchaFirebase(data.branchId, data.printerName); 
  event.reply('config-saved');
  setTimeout(() => { mainWindow.loadFile(path.join(__dirname, 'dist/vaca-congelada-pos/browser/index.html')); }, 1500);
});

function printViaTCP(ip, text) {
  return new Promise((resolve, reject) => {
    const client = new net.Socket();
    client.setTimeout(4000); 
    client.connect(9100, ip, () => {
      const initPrinter = Buffer.from([0x1B, 0x40]);
      const ticketBody = Buffer.from(text, 'latin1'); 
      const cutPaper = Buffer.from([0x1D, 0x56, 0x00]);
      client.write(Buffer.concat([initPrinter, ticketBody, cutPaper]));
      client.destroy(); 
      resolve(true);
    });
    client.on('error', (err) => { client.destroy(); reject(err); });
    client.on('timeout', () => { client.destroy(); reject(new Error('Timeout')); });
  });
}