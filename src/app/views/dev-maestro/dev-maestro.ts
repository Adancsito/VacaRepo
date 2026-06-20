import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Firestore, collection, getDocs, query, orderBy, limit, deleteDoc, addDoc, doc, where, Timestamp, setDoc } from '@angular/fire/firestore';

@Component({
  selector: 'app-dev-maestro',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dev-maestro.html',
  styleUrl: './dev-maestro.scss'
})
export class DevMaestroComponent implements OnInit {
  private readonly firestore = inject(Firestore);

  // --- SEGURIDAD ---
  private readonly DEV_KEY = "2010";
  isLoggedIn = false;
  inputPin = '';

  // --- LOGS ---
  allLogs: any[] = [];
  filteredLogs: any[] = [];
  filterUser = '';
  filterType = 'all';
  logsLoading = false;
  logsError = '';

  // --- GESTIÓN DE RED (SEDES) ---
  branches: any[] = [];
  newBranchId = '';   // El ID exacto del documento (ej. sede_breña)
  newBranchName = ''; // El nombre visible (ej. Sede Breña)

  // --- GESTIÓN DE ACCESOS (STAFF / ADMINS) ---
  newAdminName = '';
  newAdminUser = '';
  newAdminPass = '';
  newAdminBranch = '';
  newAdminRole = 'admin'; // Por defecto será admin, pero ahora se puede elegir

  // --- CLONACIÓN Y PURGA ---
  cloneSource = '';
  cloneTarget = '';
  purgeTarget = '';
  cloneOutput = '> SISTEMA ESPERANDO INSTRUCCIONES...';
  purgeOutput = '> SISTEMA LISTO PARA DESTRUCCIÓN...';

  // Colecciones exactas de tu sistema a clonar/purgar
  private readonly CORE_COLLECTIONS = [
    'categories', 'menu', 'extras_creams', 'extras_addons', 'extras_toppings'
  ];

  ngOnInit() {}

  loginDev() {
    if (this.inputPin === this.DEV_KEY) {
      this.isLoggedIn = true;
      this.loadSentinelLogs();
      this.loadBranches();
    } else {
      alert("ACCESO DENEGADO. INTENTO REGISTRADO.");
      this.inputPin = '';
    }
  }

  // ==========================================
  // [01] LOGS DEL CENTINELA
  // ==========================================
  async loadSentinelLogs() {
    this.logsLoading = true;
    this.logsError = '';
    try {
      const q = query(collection(this.firestore, "audit_logs"), orderBy("timestamp", "desc"), limit(100));
      const snap = await getDocs(q);
      this.allLogs = snap.docs.map(d => d.data());
      this.applyFilter();
    } catch (e: any) {
      this.logsError = `[ERROR FATAL] RECHAZO DE CONEXIÓN FIREBASE: ${e.message}`;
    }
    this.logsLoading = false;
  }

  applyFilter() {
    const userSearch = this.filterUser.toLowerCase();
    this.filteredLogs = this.allLogs.filter(log => {
      const matchUser = (log.user || '').toLowerCase().includes(userSearch);
      const matchType = this.filterType === 'all' || log.severity === this.filterType;
      return matchUser && matchType;
    });
  }

  // ==========================================
  // [02] HERRAMIENTAS DE MANTENIMIENTO
  // ==========================================
  async cleanZombieOrders() {
    if (!confirm("⚠️ ¿Ejecutar protocolo de limpieza de órdenes abiertas hace más de 24h?")) return;
    const yesterday = new Date(); 
    yesterday.setDate(yesterday.getDate() - 1);
    
    const q = query(collection(this.firestore, "orders"), where("status", "==", "open"), where("createdAt", "<", Timestamp.fromDate(yesterday)));
    
    try {
      const snap = await getDocs(q);
      if (snap.empty) return alert("Sistema Limpio. No hay órdenes zombie.");
      
      const deletePromises = snap.docs.map(d => deleteDoc(doc(this.firestore, "orders", d.id)));
      await Promise.all(deletePromises);

      await this.logAction("SYSADMIN", "LIMPIEZA", `Purgadas ${deletePromises.length} órdenes zombie`, "WARN");
      alert(`🗑️ Protocolo completado: ${deletePromises.length} registros eliminados.`);
    } catch (e: any) { alert("Error: " + e.message); }
  }

  async resetMasterPin() {
    if (!confirm("¿Forzar reseteo de PIN de seguridad principal a '1234'?")) return;
    try {
      await setDoc(doc(this.firestore, "settings", "security"), { ownerPin: "1234" }, { merge: true });
      await this.logAction("SYSADMIN", "BRECHA_SEGURIDAD", "Master PIN reseteado a 1234", "DANGER");
      alert("✅ PIN sobrescrito correctamente.");
    } catch (e: any) { alert("Error: " + e.message); }
  }

  async exportFullBackup() {
    alert("Generando volcado de memoria (JSON)...");
    try {
      const snap = await getDocs(collection(this.firestore, "menu"));
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); 
      a.href = url; 
      a.download = `SISTEMA_BACKUP_MENU_${new Date().getTime()}.json`; 
      a.click();
      await this.logAction("SYSADMIN", "EXPORTAR_DATOS", "Volcado de menú principal descargado", "INFO");
    } catch (e: any) { alert("Error de Exportación: " + e.message); }
  }

  async checkSystemHealth() {
    const start = Date.now();
    try {
      await getDocs(query(collection(this.firestore, "categories"), limit(1))); 
      alert(`[ESTADO: EN LÍNEA] Latencia de Base de Datos: ${Date.now() - start}ms`);
    } catch (e: any) { alert("[ESTADO: FUERA DE LÍNEA] " + e.message); }
  }

  // ==========================================
  // [03] CREACIÓN DE SEDES (CON ID MANUAL)
  // ==========================================
  async loadBranches() {
    try {
      const snap = await getDocs(query(collection(this.firestore, "branches")));
      this.branches = snap.docs.map(d => ({ id: d.id, name: d.data()['name'] || d.id }));
    } catch (e: any) { console.error("Error cargando sedes:", e); }
  }

  formatBranchId() {
    this.newBranchId = this.newBranchId.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_');
  }

  async createNewBranch() {
    if (!this.newBranchId || !this.newBranchName) {
      return alert("El ID del Documento y el Nombre de la sede son obligatorios.");
    }
    
    const branchIdClean = this.newBranchId.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
    const branchNameClean = this.newBranchName.trim().toUpperCase();

    if (!confirm(`¿Instanciar nueva sede en Firestore?\nDocumento ID: [${branchIdClean}]\nNombre: ${branchNameClean}`)) return;

    try {
      const docRef = doc(this.firestore, "branches", branchIdClean);
      await setDoc(docRef, {
        name: branchNameClean,
        active: true,
        createdAt: Timestamp.now(),
        config: { advanced: { dividerChar: '-', showWaiter: true } }
      });
      
      await this.logAction("SYSADMIN", "CREAR_SEDE", `Sede instanciada: ${branchNameClean} [ID: ${branchIdClean}]`, "WARN");
      alert(`✅ Sede [${branchNameClean}] desplegada exitosamente con el ID: ${branchIdClean}`);
      
      this.newBranchId = '';
      this.newBranchName = '';
      await this.loadBranches();
    } catch (e: any) {
      alert(`[ERROR] No se pudo crear la sede: ${e.message}`);
    }
  }

  // ==========================================
  // [04] CREACIÓN DE ACCESOS (STAFF EN COLECCIÓN 'waiters')
  // ==========================================
  async createAdmin() {
    if (!this.newAdminName || !this.newAdminUser || !this.newAdminPass || !this.newAdminBranch || !this.newAdminRole) {
      return alert("Todos los campos son obligatorios para crear el usuario.");
    }

    const branchName = this.branches.find(b => b.id === this.newAdminBranch)?.name || 'Sede Desconocida';

    if (!confirm(`¿Crear cuenta [${this.newAdminRole.toUpperCase()}] para [${this.newAdminUser}] en la sede [${branchName}]?`)) return;

    try {
      // 🔥 FIX APLICADO: Ahora guarda todo en la colección 'waiters'
      await addDoc(collection(this.firestore, "waiters"), {
        name: this.newAdminName.trim(),
        responsable: this.newAdminUser.trim(),
        pass: this.newAdminPass.trim(), 
        role: this.newAdminRole, // Admin, Mesero o Cajero
        branchId: this.newAdminBranch,
        active: true,
        createdAt: Timestamp.now()
      });

      await this.logAction("SYSADMIN", "CREAR_ACCESO", `Cuenta ${this.newAdminRole} creada: ${this.newAdminUser} para [${this.newAdminBranch}]`, "WARN");
      alert(`✅ Credenciales generadas correctamente en BD (Waiters). [${this.newAdminUser}] ya puede ingresar.`);

      // Limpiar formulario
      this.newAdminName = '';
      this.newAdminUser = '';
      this.newAdminPass = '';
      this.newAdminBranch = '';
      this.newAdminRole = 'admin'; // reset a default
    } catch (e: any) {
      alert(`[ERROR] No se pudo crear el acceso: ${e.message}`);
    }
  }

  // ==========================================
  // [05] Y [06] SISTEMA DE CLONACIÓN Y PURGA
  // ==========================================
  async executeCloneSequence() {
    if (!this.cloneSource || !this.cloneTarget) return alert("Requerido: Sede de Origen y Sede de Destino.");
    if (this.cloneSource === this.cloneTarget) return alert("El origen y destino no pueden ser iguales (Bucle infinito abortado).");
    
    if (!confirm(`⚠️ ATENCIÓN: ¿Ejecutar clonación estructural?\nOrigen: [${this.cloneSource}]\nDestino: [${this.cloneTarget}]`)) return;

    this.cloneOutput = "> INICIALIZANDO CLONACIÓN DE ESTRUCTURAS...\n";

    try {
      for (const colName of this.CORE_COLLECTIONS) {
        this.cloneOutput += `> Leyendo [${colName}]...\n`;
        const qCol = query(collection(this.firestore, colName), where("branchId", "==", this.cloneSource));
        const snap = await getDocs(qCol);
        
        let count = 0;
        for (const d of snap.docs) {
          const data = d.data();
          await addDoc(collection(this.firestore, colName), { ...data, branchId: this.cloneTarget });
          count++;
        }
        this.cloneOutput += `> ÉXITO: ${count} entidades inyectadas.\n`;
      }
      this.cloneOutput += "\n[PROCESO TERMINADO] CLONACIÓN EXITOSA.";
      await this.logAction("SYSADMIN", "CLONAR_ESTRUCTURA", `Clonación de ${this.cloneSource} a ${this.cloneTarget}`, "WARN");
    } catch (e: any) {
      this.cloneOutput += `\n[ERROR FATAL] ${e.message}`;
    }
  }

  async executeMenuPurge() {
    if (!this.purgeTarget) return alert("Requerido: Seleccionar sede objetivo.");
    
    if (!confirm("🛑 ADVERTENCIA CRÍTICA: Destrucción total de catálogo en la sede seleccionada.")) return;
    const word = prompt("Escriba 'PURGAR' para autorizar:");
    if (word !== "PURGAR") return alert("Secuencia abortada por seguridad.");

    this.purgeOutput = "> INICIALIZANDO PROTOCOLO DE PURGA...\n";

    try {
      let total = 0;
      for (const colName of this.CORE_COLLECTIONS) {
        this.purgeOutput += `> Escaneando [${colName}]...`;
        const q = query(collection(this.firestore, colName), where("branchId", "==", this.purgeTarget));
        const snap = await getDocs(q);
        
        if (snap.empty) {
          this.purgeOutput += " [0 registros]\n";
          continue;
        }

        const deletePromises = snap.docs.map(d => deleteDoc(doc(this.firestore, colName, d.id)));
        await Promise.all(deletePromises);
        
        this.purgeOutput += ` [${snap.size} registros ELIMINADOS]\n`;
        total += snap.size;
      }

      this.purgeOutput += `\n[PROCESO TERMINADO] LIMPIEZA COMPLETADA. ${total} ENTIDADES DESTRUIDAS.`;
      await this.logAction("SYSADMIN", "PURGAR_ESTRUCTURA", `Purga masiva ejecutada en sede: ${this.purgeTarget}`, "DANGER");
    } catch (e: any) {
      this.purgeOutput += `\n[ERROR FATAL] ${e.message}`;
    }
  }

  async logAction(user: string, action: string, details: string, severity: string) {
    try { 
      await addDoc(collection(this.firestore, "audit_logs"), { timestamp: Timestamp.now(), user, action, details, severity }); 
    } catch(e) {}
  }
}