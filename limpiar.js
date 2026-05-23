const admin = require('firebase-admin');
const serviceAccount = require('./serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function limpiarCola() {
  console.log("🔍 Buscando tickets pendientes...");
  
  const snapshot = await db.collection('print_jobs')
    .where('status', '==', 'pending')
    .get();

  if (snapshot.empty) {
    console.log("✅ No hay tickets pendientes por limpiar.");
    return;
  }

  console.log(`🧨 Se encontraron ${snapshot.size} tickets. Empezando limpieza...`);

  const batch = db.batch();

  snapshot.docs.forEach((doc) => {
    // Usamos 'skipped' o 'completed' para que el servidor los ignore
    batch.update(doc.ref, { 
        status: 'skipped', 
        notes: 'Limpieza masiva pre-producción' 
    });
  });

  await batch.commit();
  console.log("🚀 ¡Listo! Todos los tickets antiguos han sido marcados como 'skipped'.");
  process.exit();
}

limpiarCola().catch(err => {
  console.error("❌ Error en la limpieza:", err);
  process.exit(1);
});