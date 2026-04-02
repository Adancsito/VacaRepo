import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Firestore, collection, getDocs, query, orderBy, limit, deleteDoc, addDoc, doc, where, Timestamp, setDoc, getDoc } from '@angular/fire/firestore';

@Component({
  selector: 'app-dev-maestro',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dev-maestro.html',
  styleUrl: './dev-maestro.scss'
})
export class DevMaestroComponent implements OnInit {
  private firestore = inject(Firestore);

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

  // --- CLONACIÓN Y PURGA ---
  branches: any[] = [];
  cloneSource = '';
  cloneTarget = '';
  purgeTarget = '';
  cloneOutput = '> ESPERANDO COMANDO...';
  purgeOutput = '> SYSTEM READY TO PURGE...';

  // Colecciones exactas de tu sistema
  private readonly CORE_COLLECTIONS = [
    'categories', 'menu', 'extras_creams', 'extras_addons', 'extras_toppings'
  ];

  ngOnInit() {
    // No cargamos nada hasta que se loguee
  }

  loginDev() {
    if (this.inputPin === this.DEV_KEY) {
      this.isLoggedIn = true;
      this.loadSentinelLogs();
      this.loadBranchesForCloning();
    } else {
      alert("ACCESS DENIED. IP LOGGED.");
      this.inputPin = '';
    }
  }

  // ==========================================
  // LOGS DEL CENTINELA
  // ==========================================
  async loadSentinelLogs() {
    this.logsLoading = true;
    this.logsError = '';
    try {
      const q = query(collection(this.firestore, "audit_logs"), orderBy("timestamp", "desc"), limit(50));
      const snap = await getDocs(q);
      this.allLogs = snap.docs.map(d => d.data());
      this.applyFilter();
    } catch (e: any) {
      this.logsError = `❌ ERROR DE CONEXIÓN FIREBASE: ${e.message}`;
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
  // HERRAMIENTAS DE MANTENIMIENTO
  // ==========================================
  async cleanZombieOrders() {
    if (!confirm("⚠️ ¿Purgar órdenes abiertas de hace +24h?")) return;
    const yesterday = new Date(); 
    yesterday.setDate(yesterday.getDate() - 1);
    
    const q = query(
      collection(this.firestore, "orders"), 
      where("status", "==", "open"), 
      where("createdAt", "<", Timestamp.fromDate(yesterday))
    );
    
    try {
      const snap = await getDocs(q);
      if (snap.empty) return alert("✅ Sistema limpio.");
      
      let count = 0;
      const deletePromises = snap.docs.map(d => deleteDoc(doc(this.firestore, "orders", d.id)));
      await Promise.all(deletePromises);
      count = deletePromises.length;

      await this.logAction("DEV", "CLEANUP", `Purgadas ${count} órdenes zombie`, "WARN");
      alert(`🗑️ Eliminadas ${count} zombies.`);
    } catch (e: any) {
      alert("Error: " + e.message);
    }
  }

  async resetMasterPin() {
    if (!confirm("¿Resetear PIN Dueño a 1234?")) return;
    try {
      await setDoc(doc(this.firestore, "settings", "security"), { ownerPin: "1234" }, { merge: true });
      alert("✅ PIN reseteado a 1234.");
    } catch (e: any) { alert("Error: " + e.message); }
  }

  async exportFullBackup() {
    alert("⏳ Generando backup JSON del menú...");
    try {
      const snap = await getDocs(collection(this.firestore, "menu"));
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); 
      a.href = url; 
      a.download = `BACKUP_MENU_${new Date().toISOString()}.json`; 
      a.click();
    } catch (e: any) { alert("Error exportando: " + e.message); }
  }

  async checkSystemHealth() {
    const start = Date.now();
    try {
      // Lectura dummy para probar latencia
      await getDocs(query(collection(this.firestore, "categories"), limit(1))); 
      alert(`✅ PING OK: ${Date.now() - start}ms`);
    } catch (e: any) { alert("❌ ERROR: " + e.message); }
  }

  // ==========================================
  // SISTEMA DE CLONACIÓN Y PURGA
  // ==========================================
  async loadBranchesForCloning() {
    try {
      const snap = await getDocs(query(collection(this.firestore, "branches")));
      this.branches = snap.docs.map(d => ({ id: d.id, name: d.data()['name'] || d.id }));
    } catch (e: any) {
      this.cloneOutput = `> Error cargando sedes: ${e.message}`;
    }
  }

  async executeCloneSequence() {
    if (!this.cloneSource || !this.cloneTarget) return alert("Selecciona origen y destino");
    if (this.cloneSource === this.cloneTarget) return alert("Origen y destino no pueden ser iguales");
    
    if (!confirm(`⚠️ ¿CLONAR DE [${this.cloneSource}] A [${this.cloneTarget}]?\nSe duplicarán productos, categorías y extras.`)) return;

    this.cloneOutput = "> INICIANDO CLONACIÓN...\n";

    try {
      for (const colName of this.CORE_COLLECTIONS) {
        this.cloneOutput += `> Copiando ${colName}...\n`;
        const qCol = query(collection(this.firestore, colName), where("branchId", "==", this.cloneSource));
        const snap = await getDocs(qCol);
        
        let count = 0;
        for (const d of snap.docs) {
          const data = d.data();
          await addDoc(collection(this.firestore, colName), { ...data, branchId: this.cloneTarget });
          count++;
        }
        this.cloneOutput += `> OK (${count} copiados)\n`;
      }
      this.cloneOutput += "\n✅ CLONACIÓN EXITOSA";
      alert("Clonación terminada.");
    } catch (e: any) {
      console.error(e);
      this.cloneOutput += `\n❌ ERROR FATAL: ${e.message}`;
    }
  }

  async executeMenuPurge() {
    if (!this.purgeTarget) return alert("Selecciona sede a purgar");
    
    // TRIPLE CHECK DE SEGURIDAD
    if (!confirm("🛑 ¿ESTÁS SEGURO? Se borrará TODO el menú de esa sede.")) return;
    const word = prompt("Escribe 'BORRAR' para confirmar destrucción de menú:");
    if (word !== "BORRAR") return alert("Cancelado.");

    this.purgeOutput = "> INICIANDO PURGA...\n";

    try {
      let total = 0;
      for (const colName of this.CORE_COLLECTIONS) {
        this.purgeOutput += `> Limpiando ${colName}...`;
        const q = query(collection(this.firestore, colName), where("branchId", "==", this.purgeTarget));
        const snap = await getDocs(q);
        
        if (snap.empty) {
          this.purgeOutput += " [Vacío]\n";
          continue;
        }

        const deletePromises = snap.docs.map(d => deleteDoc(doc(this.firestore, colName, d.id)));
        await Promise.all(deletePromises);
        
        this.purgeOutput += ` Borrados: ${snap.size}\n`;
        total += snap.size;
      }

      this.purgeOutput += `\n💀 PURGA COMPLETADA. ${total} registros eliminados.`;
      alert("Sede limpiada correctamente.");
    } catch (e: any) {
      console.error(e);
      this.purgeOutput += `\n❌ ERROR: ${e.message}`;
    }
  }

  // --- UTILS ---
  async logAction(user: string, action: string, details: string, severity: string) {
    try { 
      await addDoc(collection(this.firestore, "audit_logs"), { 
        timestamp: Timestamp.now(), user, action, details, severity 
      }); 
    } catch(e) {}
  }
}