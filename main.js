const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');

app.disableHardwareAcceleration();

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

// ========================================================
// SISTEMA DE COLA DE IMPRESIÓN (BLINDADO)
// ========================================================
const printQueue = [];
let isPrinting = false;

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
    width: 400, height: 600, show: true, // Cambia a false cuando lo instales en producción
    webPreferences: { nodeIntegration: true }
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

// ========================================================
// MOTOR DE COLA DE IMPRESIÓN (PROCESA 1 POR 1)
// ========================================================
async function processPrintQueue() {
  if (isPrinting || printQueue.length === 0) return;
  isPrinting = true;

  const job = printQueue.shift();

  try {
    await executePrintJob(job);
  } catch (err) {
    console.error("❌ Error grave en job de impresión:", err);
  }

  isPrinting = false;
  processPrintQueue();
}

// ========================================================
// NÚCLEO DE DECISIÓN REESTRUCTURADO: ¿TCP o HTML?
// ========================================================
function executePrintJob(job) {
  return new Promise(async (resolve) => {
    const { jobData, jobId, source } = job;

    // Determinamos de forma estricta la impresora de destino
    let localConfig = { printerName: '' };
    if (fs.existsSync(configPath)) localConfig = JSON.parse(fs.readFileSync(configPath));
    
    let targetPrinterName = localConfig.printerName || '';
    if (jobData.printerName) targetPrinterName = jobData.printerName;
    else if (jobData.htmlData && jobData.htmlData.printerName) targetPrinterName = jobData.htmlData.printerName;

    // Timeout aumentado a 60 segundos para evitar choques en pruebas manuales
    const failsafeTimeout = setTimeout(() => {
      console.error(`❌ [ANTI-FREEZE] Timeout de 60s alcanzado en job ${jobId || 'IPC'}. Liberando cola.`);
      resolve();
    }, 60000); 

    try {
      const type = (jobData.htmlData && jobData.htmlData.type) ? jobData.htmlData.type : null;
      const ip = jobData.printerIp && jobData.printerIp.trim() !== '' ? jobData.printerIp.trim() : null;
      const content = jobData.content && jobData.content.trim() !== '' ? jobData.content : null;

      console.log(`\n📋 [JOB] source=${source} | type=${type} | ip=${ip || 'sin-ip'} | targetPrinter=${targetPrinterName}`);

      let useTCP = false;
      let useHTML = false;

      // ──────────────────────────────────────────────────────
      // LÓGICA DE ENRUTAMIENTO INTELIGENTE
      // ──────────────────────────────────────────────────────
      if (['boleta', 'precuenta', 'arqueo'].includes(type)) {
        useHTML = true; // Recibos siempre por HTML
      } 
      else if (type === 'cocina') {
        if (ip && content) {
          useTCP = true; // Comanda con IP -> Red TCP
        } else if (!ip && jobData.htmlData) {
          useHTML = true; // Comanda sin IP -> Redirección a Caja HTML
          console.warn(`⚠️ [REDIRECCIÓN] Comanda sin IP de red. Usando renderizado HTML...`);
        }
      } 
      else {
        // Fallback para tipos futuros
        if (ip && content) useTCP = true;
        else if (jobData.htmlData) useHTML = true;
      }

      // ──────────────────────────────────────────────────────
      // RUTA DE EJECUCIÓN TCP (RED)
      // ──────────────────────────────────────────────────────
      if (useTCP) {
        console.log(`🖨️  [TCP] Enviando directo a la IP: ${ip}...`);
        await printViaTCP(ip, content);
        if (jobId) await db.collection('print_jobs').doc(jobId).update({ status: 'completed' });
        clearTimeout(failsafeTimeout);
        return resolve();
      }
      
      // ──────────────────────────────────────────────────────
      // RUTA DE EJECUCIÓN HTML (SPOOLER DE WINDOWS)
      // ──────────────────────────────────────────────────────
      else if (useHTML) {
        console.log(`🖨️  [HTML] Imprimiendo formato "${type}" en "${targetPrinterName}"...`);
        const htmlContent = generateHtmlTicket(jobData.htmlData);
        const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(htmlContent);

        printWindow.webContents.once('did-finish-load', () => {
          // Delay de 500ms para asegurar que Chromium termine de pintar el DOM antes de imprimir
          setTimeout(() => {
            printWindow.webContents.print({
              silent: false, // ⚠️ En producción, cámbialo a TRUE para que no pregunte.
              printBackground: true,
              deviceName: targetPrinterName !== '' ? targetPrinterName : undefined,
              margins: { marginType: 'custom', top: 0, bottom: 0, left: 0, right: 0 }
            }, async (success, errorReason) => {
              clearTimeout(failsafeTimeout);
              
              if (jobId) {
                const upd = success 
                  ? { status: 'completed', printedAt: admin.firestore.FieldValue.serverTimestamp() } 
                  : { status: 'failed', error: errorReason };
                await db.collection('print_jobs').doc(jobId).update(upd);
              }
              
              if (!success) console.error(`❌ [HTML] Falló la impresión local:`, errorReason);
              else console.log(`✅ [HTML] Impresión exitosa.`);
              resolve(); // Solo avanza al siguiente ticket cuando este termina o falla.
            });
          }, 500);
        });

        printWindow.webContents.once('did-fail-load', () => {
          clearTimeout(failsafeTimeout);
          console.error("❌ [HTML] Falló la carga visual del ticket en la ventana de Electron.");
          resolve();
        });

        printWindow.loadURL(dataUrl);
        return;
      } 
      else {
        console.error(`❌ [DESCARTADO] El Job no tiene IP para red ni datos HTML para caja.`);
        if (jobId) await db.collection('print_jobs').doc(jobId).update({ status: 'failed', error: 'Payload inválido' });
        clearTimeout(failsafeTimeout);
        resolve();
      }

    } catch (error) {
      clearTimeout(failsafeTimeout);
      console.error(`❌ Error crítico en el proceso de impresión: ${error.message}`);
      if (jobId) await db.collection('print_jobs').doc(jobId).update({ status: 'failed', error: error.message });
      resolve();
    }
  });
}

// ========================================================
// ESCUCHA DIRECTA (IPC) — desde Angular en la PC local
// ========================================================
ipcMain.on('print-local-direct', (event, jobData) => {
  console.log(`📨 [IPC] Job recibido: type=${jobData.htmlData?.type || '?'} | ip=${jobData.printerIp || 'sin-ip'}`);
  printQueue.push({ jobData: jobData, jobId: null, source: 'IPC' });
  processPrintQueue();
});

// ========================================================
// ESCUCHA FIREBASE — desde móviles u otras sucursales
// ========================================================
function iniciarEscuchaFirebase(branchId, selectedPrinterName) {
  if (unsubscribePrintQueue) unsubscribePrintQueue();

  console.log(`\n========================================`);
  console.log(`📡 [CENTINELA] Escuchando Sede: ${branchId}`);
  console.log(`🖨️  Impresora Caja (fallback local): ${selectedPrinterName}`);
  console.log(`========================================\n`);

  const printJobsRef = db.collection('print_jobs');
  const q = printJobsRef.where('branchId', '==', branchId).where('status', '==', 'pending');

  unsubscribePrintQueue = q.onSnapshot((snapshot) => {
    snapshot.docChanges().forEach((change) => {
      if (change.type === 'added') {
        const jobData = change.doc.data();
        const jobId = change.doc.id;
        console.log(`📨 [FIREBASE] Job recibido: id=${jobId} | type=${jobData.htmlData?.type || '?'} | ip=${jobData.printerIp || 'sin-ip'}`);
        printQueue.push({ jobData: jobData, jobId: jobId, source: 'FIREBASE' });
        processPrintQueue();
      }
    });
  }, (error) => {
    console.error("❌ Error en Listener de Firebase:", error);
  });
}

// ========================================================
// MOTOR GRÁFICO HTML — solo para recibos de caja
// ========================================================
function generateHtmlTicket(data) {
  const config = data.config || {};
  const adv = config.advanced || { dividerChar: '-', showWaiter: true, showTime: true, showClient: true };

  const LOGO_BASE64 = "";

  let borderStyle = 'dashed';
  if (adv.dividerChar === '=') borderStyle = 'double';
  else if (adv.dividerChar === '.') borderStyle = 'dotted';
  else if (adv.dividerChar === '*') borderStyle = 'dashed';

  let css = `
    @page { margin: 0; }
    body { font-family: 'Arial', 'Helvetica', sans-serif; width: 70mm; margin: 0; padding: 5px; color: #000; font-size: 13px; }
    .text-center { text-align: center; }
    .bold { font-weight: bold; }
    .t-divider { border-bottom: 2px ${borderStyle} #000; margin: 10px 0; width: 100%; }
  `;

  let html = `<html><head><style>${css}</style></head><body>`;

  const formatDate = (dateObj) => {
    if (!dateObj) return new Date().toLocaleString();
    if (typeof dateObj === 'string') return new Date(dateObj).toLocaleString();
    if (dateObj.toDate) return dateObj.toDate().toLocaleString();
    const d = new Date(dateObj.seconds ? dateObj.seconds * 1000 : (dateObj._seconds ? dateObj._seconds * 1000 : dateObj));
    return d.toLocaleString();
  };

  // ── ARQUEO / CORTE DE CAJA ──
  if (data.type === 'arqueo') {
    const shift = data.shift;
    const isPre = data.isPreArqueo;

    const apertura     = (shift.startingCash  || 0).toFixed(2);
    const ventasEfec   = (shift.salesEfectivo || 0).toFixed(2);
    const ventasYape   = (shift.salesYape     || 0).toFixed(2);
    const ventasTarj   = (shift.salesTarjeta  || 0).toFixed(2);
    const entradas     = (shift.totalIngresos || shift.inAmount  || 0).toFixed(2);
    const salidas      = (shift.totalSalidas  || shift.outAmount || 0).toFixed(2);
    const teorico      = (shift.expectedCash  || 0).toFixed(2);
    const real         = (shift.actualCash    || 0).toFixed(2);
    const diff         = (shift.difference    || 0).toFixed(2);
    const totalDigital = (parseFloat(ventasYape) + parseFloat(ventasTarj)).toFixed(2);
    const totalVentas  = (parseFloat(ventasEfec) + parseFloat(totalDigital)).toFixed(2);

    html += `
      <div style="font-family:'Courier New', monospace; width:100%; font-size:13px; color:black;">
        <div style="text-align:center;">
          <h3 style="margin:0; font-size:18px;">${isPre ? 'PRE-ARQUEO (X)' : 'CORTE DE CAJA (Z)'}</h3>
          <p style="margin:5px 0;">${formatDate(isPre ? new Date() : shift.closedAt)}</p>
        </div>
        <div style="margin-bottom:5px;">CAJERO: ${(shift.openedBy || shift.closedBy || '---').toUpperCase()}</div>
        <hr style="border-top:1px dashed #000; margin:5px 0;">
        <table width="100%" style="font-size:13px;">
          <tr><td>Fondo Inicial:</td><td align="right">${apertura}</td></tr>
          <tr><td>Ventas Efec:</td><td align="right">+ ${ventasEfec}</td></tr>
          <tr><td>Ingresos Extras:</td><td align="right">+ ${entradas}</td></tr>
          <tr><td>Salidas Extras:</td><td align="right">- ${salidas}</td></tr>
          <tr><td colspan="2"><hr style="border-top:1px solid #000; margin:2px 0;"></td></tr>
          <tr><td><b>TEÓRICO:</b></td><td align="right"><b>S/ ${teorico}</b></td></tr>
          <tr><td>REAL:</td><td align="right">S/ ${isPre ? '---' : real}</td></tr>
          <tr><td><b>DIFERENCIA:</b></td><td align="right"><b>${isPre ? '---' : ((shift.difference > 0 ? '+ ' : '') + diff)}</b></td></tr>
        </table>
        <br>
        <div style="text-align:center;"><b>== VENTAS TOTALES ==</b></div>
        <table width="100%" style="font-size:13px;">
          <tr><td>Efectivo:</td><td align="right">${ventasEfec}</td></tr>
          <tr><td>Digital (Yape/Tarj):</td><td align="right">${totalDigital}</td></tr>
          <tr><td colspan="2"><hr style="border-top:1px solid #000; margin:2px 0;"></td></tr>
          <tr><td><b>TOTAL:</b></td><td align="right"><b>S/ ${totalVentas}</b></td></tr>
        </table>
        ${shift.notes ? `<br><b>NOTAS:</b><br><span style="font-size:11px;">${shift.notes}</span>` : ''}
        <br><br>
        <div style="text-align:center;">. . .</div>
        <div style="height:40px;">&nbsp;</div>
      </div>
    `;
  }

  // ── COMANDA DE COCINA (HTML) ──
  else if (data.type === 'cocina') {
    const o = data.orderInfo || {};
    let headerLabel = '';
    if (o.type === 'local')        headerLabel = `MESA: ${o.table}`;
    else if (o.type === 'llevar')  headerLabel = `LLEVAR: ${o.clientName || ''}`;
    else                           headerLabel = `DELIVERY: ${o.clientName || ''}`;

    html += `
      <div style="text-align:center; margin-bottom:10px;">
        <h1 style="margin:0; font-size:36px; font-weight:900;">COCINA</h1>
        <div style="font-size:16px; margin-top:5px;">${new Date().toLocaleTimeString()}</div>
        <div style="font-size:18px; font-weight:bold; margin-top:5px;">Mesero: ${(o.waiter || '---').toUpperCase()}</div>
      </div>
      <div style="border:5px solid #000; padding:5px; text-align:center; font-size:28px; font-weight:900; margin-bottom:15px; text-transform:uppercase;">
        ${headerLabel}
      </div>
    `;

    if (data.groupedItems) {
      for (const catName in data.groupedItems) {
        html += `
          <div style="background:#000; color:#fff; font-weight:bold; font-size:20px; padding:5px 0; margin-top:15px; text-align:center; text-transform:uppercase; -webkit-print-color-adjust:exact;">
            ${catName}
          </div>
        `;
        data.groupedItems[catName].forEach(item => {
          let extrasHtml = '';
          if (item.note) {
            extrasHtml = item.note.split('|').map(n => `<div style="font-size:18px; font-weight:normal; margin-left:5px;">▪ ${n.trim()}</div>`).join('');
          }
          html += `
            <div style="margin-top:10px; padding-bottom:10px; border-bottom:2px dashed #000;">
              <div style="display:flex; align-items:flex-start;">
                <div style="font-size:28px; font-weight:900; min-width:40px; line-height:1;">${item.qty || 1}</div>
                <div style="font-size:24px; font-weight:bold; line-height:1;">${item.name.toUpperCase()}</div>
              </div>
              ${extrasHtml ? `<div style="margin-top:4px; padding-left:40px;">${extrasHtml}</div>` : ''}
              ${item.raw && item.raw.comment ? `<div style="margin-top:5px; padding-left:40px; font-weight:bold; font-size:18px; background:#000; color:#fff; display:inline-block; padding:0 4px; -webkit-print-color-adjust:exact;">⚠️ ${item.raw.comment.toUpperCase()}</div>` : ''}
            </div>
          `;
        });
      }
    }

    html += `<div style="margin-top:25px; text-align:center; font-size:20px; font-weight:bold;">*** FIN ***</div><div style="height:40px;">&nbsp;</div>`;
  }

  // ── BOLETA / PRE-CUENTA ──
  else {
    const order = data.order || {};
    const isPrecuenta = data.type === 'precuenta';
    const tituloTicket = isPrecuenta
      ? 'PRE-CUENTA<br><small style="font-size:10px; font-weight:normal;"></small>'
      : 'NOTA DE VENTA';

    let headerLabel = order.type === 'local'
      ? `MESA: ${order.table}`
      : (order.type === 'llevar'
        ? `LLEVAR: ${order.clientName || 'Sin Nombre'}`
        : `DELIVERY: ${order.clientName || 'Sin Nombre'}`);

    html += `
      <div style="text-align:center;">
        ${!isPrecuenta && LOGO_BASE64 ? `<img src="${LOGO_BASE64}" style="width:100px; display:block; margin:0 auto 5px auto;">` : `<h2 style="margin:0 0 5px 0;">${config.name || 'TU NEGOCIO'}</h2>`}
        <div style="font-size:18px; font-weight:900; margin-bottom:5px;">${tituloTicket}</div>
        ${!isPrecuenta && config.address ? `<div style="font-size:12px;">${config.address}</div>` : ''}
        ${!isPrecuenta && config.phone   ? `<div style="font-size:12px;">Tel: ${config.phone}</div>` : ''}
        ${adv.showTime ? `<div style="margin-top:5px; font-size:12px;">${formatDate(order.createdAt || order.date)}</div>` : ''}
      </div>
      <div style="border-bottom:2px solid #000; margin:10px 0;"></div>
      <div style="text-align:center; font-size:15px; font-weight:bold;">${headerLabel}</div>
      ${adv.showClient && order.clientName ? `<div style="text-align:center; margin-top:2px;">CLIENTE: ${order.clientName}</div>` : ''}
      <div style="border-bottom:2px solid #000; margin:10px 0;"></div>
      <div>
        <div style="display:flex; font-size:10px; font-weight:bold; margin-bottom:5px; border-bottom:1px solid #000;">
          <div style="flex:1;">DESCRIPCIÓN</div>
          <div style="width:60px; text-align:right;">TOTAL</div>
        </div>
    `;

    if (order.items) {
      order.items.forEach(item => {
        const catName = (item.category && item.category !== 'Sin categoría') ? `${item.category.toUpperCase()} ` : '';
        html += `
          <div style="margin-bottom:8px;">
            <div style="display:flex; align-items:flex-start;">
              <div style="flex:1; font-weight:bold; font-size:14px; padding-right:5px;">
                ${item.qty || 1} <span style="font-weight:normal; font-size:12px;">${catName}</span>${item.name}
              </div>
              <div style="width:60px; text-align:right; font-weight:bold; font-size:14px;">${(item.price * (item.qty || 1)).toFixed(2)}</div>
            </div>
            ${item.note ? `<div style="font-size:11px; margin-left:15px; margin-top:2px;">+ ${item.note.replace(/ \| /g, '<br>+ ')}</div>` : ''}
          </div>
        `;
      });
    }

    html += `
      </div>
      <div style="border-bottom:2px solid #000; margin:5px 0;"></div>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:5px;">
        <div style="font-size:18px; font-weight:bold;">TOTAL:</div>
        <div style="font-size:24px; font-weight:900;">S/ ${Number(order.total).toFixed(2)}</div>
      </div>
      <div style="border-bottom:1px dashed #000; margin:15px 0;"></div>
      <div style="font-size:12px;">
        ${!isPrecuenta && order.paymentMethod ? `<div><b>Método Pago:</b> ${order.paymentMethod}</div>` : ''}
        ${adv.showWaiter ? `<div><b>Atendido por:</b> ${order.waiter || 'Caja'}</div>` : ''}
        <div><b>Pedido:</b> #${(order.id || '000000').substring(0, 6).toUpperCase()}</div>
      </div>
      <div style="margin-top:20px; text-align:center; font-weight:bold; font-size:14px;">
        ${!isPrecuenta ? (config.footerMessage || '¡GRACIAS POR SU PREFERENCIA!') : 'REVISE SU PEDIDO'}
      </div>
      ${config.surveyUrl ? `
        <div style="text-align:center; margin-top:15px;">
          <p style="margin:0 0 5px 0; font-size:11px; font-weight:bold;">¡Escanea y déjanos tu opinión!</p>
          <img src="https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(config.surveyUrl)}" alt="QR" style="width:90px; height:90px;">
        </div>
      ` : ''}
      <div style="height:40px;">&nbsp;</div>
    `;
  }

  html += `</body></html>`;
  return html;
}

// ========================================================
// IPC — CONFIG INICIAL Y GUARDADO
// ========================================================
ipcMain.on('get-initial-data', (event) => {
  let config = { branchId: '', printerName: '' };
  if (fs.existsSync(configPath)) config = JSON.parse(fs.readFileSync(configPath));
  mainWindow.webContents.getPrintersAsync().then(printers => {
    event.reply('initial-data-reply', { config, printers });
  });
});

ipcMain.on('save-config', (event, data) => {
  fs.writeFileSync(configPath, JSON.stringify(data));
  iniciarEscuchaFirebase(data.branchId, data.printerName);
  event.reply('config-saved');
  setTimeout(() => {
    mainWindow.loadFile(path.join(__dirname, 'dist/vaca-congelada-pos/browser/index.html'));
  }, 1500);
});

// ========================================================
// TCP: ENVÍO DIRECTO A TICKETERA DE COCINA
// Puerto estándar ESC/POS: 9100
// ========================================================
function printViaTCP(ip, text) {
  return new Promise((resolve, reject) => {
    const client = new net.Socket();
    client.setTimeout(5000);
    client.connect(9100, ip, () => {
      const initPrinter = Buffer.from([0x1B, 0x40]);
      const ticketBody  = Buffer.from(text, 'latin1');
      const cutPaper    = Buffer.from([0x1D, 0x56, 0x00]);
      client.write(Buffer.concat([initPrinter, ticketBody, cutPaper]));
      client.destroy();
      console.log(`✅ [TCP] Enviado correctamente a ${ip}`);
      resolve(true);
    });
    client.on('error', (err) => {
      client.destroy();
      console.error(`❌ [TCP] Error conectando a ${ip}: ${err.message}`);
      reject(err);
    });
    client.on('timeout', () => {
      client.destroy();
      console.error(`❌ [TCP] Timeout conectando a ${ip}. Impresora apagada o IP incorrecta.`);
      reject(new Error(`Timeout TCP. Verificar que la impresora ${ip} esté encendida y en red.`));
    });
  });
}