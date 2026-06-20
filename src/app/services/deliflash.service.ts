import { Injectable, inject } from '@angular/core';
import { Firestore, doc, updateDoc, collection as localCollection, getDocs as getLocalDocs, query as localQuery, where as localWhere } from '@angular/fire/firestore';
import { OrderService } from './order'; // Ajusta la ruta si es necesario
import { environment } from '../environments/environment'; // Ajusta la ruta a tu environment

// 🔥 IMPORTAMOS FIREBASE NATIVO (CON ALIAS PARA QUE NO CHOQUE CON ANGULARFIRE)
import { initializeApp as initCentralApp } from 'firebase/app';
import {
    getFirestore as getCentralFirestore,
    collection as centralCollection,
    query as centralQuery,
    where as centralWhere,
    onSnapshot as centralOnSnapshot,
    doc as centralDoc,
    updateDoc as centralUpdateDoc,
    writeBatch as centralWriteBatch,
    Timestamp as centralTimestamp
} from 'firebase/firestore';

@Injectable({
    providedIn: 'root'
})
export class DeliflashService {
    private readonly firestoreLocal = inject(Firestore); // Tu base de datos POS
    private readonly orderService = inject(OrderService); // Para inyectar comandas locales

    private dbCentral: any;
    private unsubscribeBridge: any = null;

    constructor() {
        // 🚀 1. INICIALIZAMOS LA SEGUNDA BASE DE DATOS (DELIFLASH)
        try {
            const centralApp = initCentralApp(environment.deliFlashFirebase, 'DeliFlashApp');
            this.dbCentral = getCentralFirestore(centralApp);
            console.log("🟢 Conectado a la base de datos central de DeliFlash");
        } catch (error) {
            console.error("Error al conectar con DeliFlash (revisa el environment):", error);
        }
    }

    // ==========================================
    // 1. EL PUENTE: ESCUCHAR PEDIDOS DE LA WEB
    // ==========================================
    iniciarPuente(branchId: string) {
        if (!branchId || !this.dbCentral) return;

        console.log(`📡 CONEXION: Iniciando puente DeliFlash para sede ${branchId}...`);

        const qBridge = centralQuery(
            centralCollection(this.dbCentral, "marketplace_orders"),
            centralWhere("branchId", "==", branchId),
            centralWhere("estado", "==", "PENDIENTE")
        );

        this.unsubscribeBridge = centralOnSnapshot(qBridge, (snapshot) => {
            snapshot.docChanges().forEach(async (change) => {
                if (change.type === "added") {
                    const pedidoWeb: any = change.doc.data(); const pedidoIdWeb = change.doc.id;

                    console.log("🔔 ¡LLEGÓ PEDIDO WEB!", pedidoWeb);

                    // A. Adaptamos el pedido al formato local
                    const orderData: any = {
                        waiter: "WEB DELIVERY",
                        table: "Delivery Web",
                        type: "delivery",
                        status: "open",
                        clientName: pedidoWeb.cliente?.nombre || "Sin nombre",
                        clientPhone: pedidoWeb.cliente?.telefono,
                        address: pedidoWeb.delivery?.direccion,
                        note: pedidoWeb.cliente?.nota,
                        items: pedidoWeb.items.map((i: any, index: number) => ({
                            id: i.product?.id || 'web-item',
                            name: i.product?.name,
                            price: i.subtotal,
                            note: i.note || '',
                            qty: i.quantity,
                            order: index + 1,
                            stock: -1
                        })),
                        total: pedidoWeb.pagos?.total || 0,
                        createdAt: new Date(),
                        branchId: branchId,
                        id_externo: pedidoIdWeb,
                        confirmado: false // Entra sin confirmar
                    };

                    try {
                        // B. Insertamos en el POS local usando tu OrderService
                        await this.orderService.createOrder(orderData);

                        // C. Marcamos como RECIBIDO en la nube central
                        const docRefCentral = centralDoc(this.dbCentral, "marketplace_orders", pedidoIdWeb);
                        await centralUpdateDoc(docRefCentral, { estado: "RECIBIDO_EN_POS" });

                        // D. Alerta Sonora (opcional si ya manejas alertas)
                        alert(`🔔 ¡Nuevo Pedido DeliFlash de ${orderData.clientName}!`);

                    } catch (error) {
                        console.error("Error procesando pedido entrante:", error);
                    }
                }
            });
        });
    }

    // ==========================================
    // 2. CONFIRMAR PEDIDO
    // ==========================================
    async confirmarPedidoWeb(idLocal: string, idExterno: string) {
        try {
            // 1. Actualizar Local
            const localRef = doc(this.firestoreLocal, `orders/${idLocal}`);
            await updateDoc(localRef, { confirmado: true });

            // 2. Avisar a la Web Central
            if (idExterno && this.dbCentral) {
                const centralRef = centralDoc(this.dbCentral, "marketplace_orders", idExterno);
                await centralUpdateDoc(centralRef, { estado: "EN_COCINA" });
            }
            return true;
        } catch (error) {
            console.error("Error al confirmar pedido puente:", error);
            throw error;
        }
    }

    // ==========================================
    // 3. RECHAZAR PEDIDO
    // ==========================================
    async rechazarPedidoWeb(idLocal: string, idExterno: string, motivo: string) {
        try {
            // 1. Actualizar Local
            const localRef = doc(this.firestoreLocal, `orders/${idLocal}`);
            await updateDoc(localRef, { status: 'cancelled', motivo: motivo });

            // 2. Avisar a la Web Central
            if (idExterno && this.dbCentral) {
                const centralRef = centralDoc(this.dbCentral, "marketplace_orders", idExterno);
                await centralUpdateDoc(centralRef, { estado: "CANCELADO", motivo_rechazo: motivo });
            }
            return true;
        } catch (error) {
            console.error("Error al rechazar pedido puente:", error);
            throw error;
        }
    }

    // ==========================================
    // 4. SINCRONIZAR MENÚ (EL ESPEJO)
    // ==========================================
    async sincronizarMenuConWeb(branchId: string) {
        if (!this.dbCentral) throw new Error("No hay conexión a la base de datos central.");

        const colecciones = [
            'menu', 'categories', 'sizes', 'flavors', 'product_sizes',
            'extras_creams', 'extras_addons', 'extras_toppings', 'extras_flavors'
        ];

        const batch = centralWriteBatch(this.dbCentral);
        let totalOps = 0;

        for (const colName of colecciones) {
            // Leemos de la BD Local
            const qLocal = localQuery(localCollection(this.firestoreLocal, colName), localWhere("branchId", "==", branchId));
            const snapshot = await getLocalDocs(qLocal);

            snapshot.forEach(docLocal => {
                const data = docLocal.data();

                // Escribimos en la BD Central
                const docRefCentral = centralDoc(this.dbCentral, colName, docLocal.id);
                const dataEspejo = {
                    ...data,
                    branchId: branchId,
                    lastUpdate: centralTimestamp.now()
                };

                batch.set(docRefCentral, dataEspejo);
                totalOps++;
            });
        }

        if (totalOps > 0) {
            await batch.commit();
        }

        return totalOps;
    }

    // ==========================================
    // 5. MARCAR LISTO PARA EL MOTORIZADO
    // ==========================================
    async marcarListoParaMotorizado(idExterno: string) {
        if (!idExterno || !this.dbCentral) return;
        const centralRef = centralDoc(this.dbCentral, "marketplace_orders", idExterno);
        await centralUpdateDoc(centralRef, { estado: "BUSCANDO_MOTORIZADO" });
    }

    // Limpieza al destruir
    detenerPuente() {
        if (this.unsubscribeBridge) {
            this.unsubscribeBridge();
        }
    }
}