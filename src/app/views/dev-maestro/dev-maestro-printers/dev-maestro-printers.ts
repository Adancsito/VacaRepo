import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Firestore, doc, getDoc, setDoc, collection, getDocs } from '@angular/fire/firestore';

@Component({
  selector: 'app-dev-maestro-printers',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dev-maestro-printers.html',
  styleUrls: ['./dev-maestro-printers.scss']
})
export class DevMaestroPrintersComponent implements OnInit {
  private readonly firestore = inject(Firestore);

  sucursales: any[] = [];
  selectedBranchId = '';
  isLoading = false;
  saveMessage = '';

  // 🔥 Modelo de datos Unificado (Diseño + Enrutamiento + Ajustes Avanzados)
  printerConfig = {
    name: '',
    ruc: '',
    address: '',
    phone: '',
    footerMessage: '',
    surveyUrl: '',
    advanced: {
      dividerChar: '-', // Puede ser '-', '=', '.', '*'
      showWaiter: true,
      showTime: true,
      showClient: true,
      kitchenFontSize: 'gigante' // 'normal' o 'gigante'
    },
    printers: [] as any[]
  };

  ngOnInit() {
    this.loadBranches();
  }

  async loadBranches() {
    try {
      const snap = await getDocs(collection(this.firestore, 'branches'));
      this.sucursales = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      
      if (this.sucursales.length === 0) {
        this.sucursales = [{ id: 'fam_pizza', name: 'Family Fuzion' }];
      }
      
      this.selectedBranchId = this.sucursales[0].id;
      this.loadBranchSettings();
    } catch (error) {
      console.error('Error cargando sucursales reales:', error);
    }
  }

  async loadBranchSettings() {
    if (!this.selectedBranchId) return;
    this.isLoading = true;
    this.saveMessage = '';
    
    try {
      const docRef = doc(this.firestore, `branches/${this.selectedBranchId}`);
      const snap = await getDoc(docRef);
      
      if (snap.exists()) {
        const data = snap.data();
        this.printerConfig.name = data['name'] || '';
        this.printerConfig.ruc = data['ruc'] || '';
        this.printerConfig.address = data['address'] || '';
        this.printerConfig.phone = data['phone'] || '';
        this.printerConfig.footerMessage = data['footerMessage'] || '';
        this.printerConfig.surveyUrl = data['surveyUrl'] || '';
        this.printerConfig.printers = data['printers'] || [];
        
        // 🔥 Cargamos la config avanzada o le damos valores por defecto
        this.printerConfig.advanced = data['advanced'] || {
          dividerChar: '-', showWaiter: true, showTime: true, showClient: true, kitchenFontSize: 'gigante'
        };
      } else {
        this.resetConfig();
      }
    } catch (error) {
      console.error('Error al cargar config:', error);
    } finally {
      this.isLoading = false;
    }
  }

  addPrinter(isCashier: boolean) {
    this.printerConfig.printers.push({
      id: 'printer_' + new Date().getTime(),
      name: isCashier ? 'Caja Principal' : 'Nuevo Punto (Ej: Cocina)',
      active: true,
      ip: '',
      port: 9100,
      width: 80,
      isCashier: isCashier,
      categories: isCashier ? 'todas' : 'comida, postre'
    });
  }

  removePrinter(index: number) {
    if(confirm('¿Seguro que deseas eliminar este punto de impresión?')) {
      this.printerConfig.printers.splice(index, 1);
    }
  }

  async saveSettings() {
    this.isLoading = true;
    try {
      const configToSave = JSON.parse(JSON.stringify(this.printerConfig));
      configToSave.printers.forEach((p: any) => {
        if (!p.isCashier && typeof p.categories === 'string') {
          p.categoriesArray = p.categories.split(',').map((c: string) => c.trim().toLowerCase());
        }
      });

      // Guardamos en BRANCHES con MERGE
      const docRef = doc(this.firestore, `branches/${this.selectedBranchId}`);
      await setDoc(docRef, configToSave, { merge: true });
      
      this.saveMessage = '✅ Configuración guardada exitosamente. El Centinela se acaba de actualizar.';
      setTimeout(() => this.saveMessage = '', 4000);
    } catch (error) {
      console.error('Error al guardar:', error);
      this.saveMessage = '❌ Error al guardar en Firebase.';
    } finally {
      this.isLoading = false;
    }
  }

  resetConfig() {
    this.printerConfig = {
      name: '', ruc: '', address: '', phone: '', footerMessage: '', surveyUrl: '', printers: [],
      advanced: { dividerChar: '-', showWaiter: true, showTime: true, showClient: true, kitchenFontSize: 'gigante' }
    };
  }

  // Utilidades para la vista previa
  get qrImagePreview() {
    if (!this.printerConfig.surveyUrl) return 'https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=FuzionPOS';
    return `https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(this.printerConfig.surveyUrl)}`;
  }

  get previewDivider() {
    const char = this.printerConfig.advanced.dividerChar || '-';
    return char.repeat(32); // Simula el ancho de 58mm en texto
  }
}