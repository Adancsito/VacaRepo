import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.vaca.pos',
  appName: 'Vaca Congelada POS',
  // 🔥 AQUÍ ESTÁ EL TRUCO: Ruta completa al index.html
  webDir: 'dist/vaca-congelada-pos/browser', 
  server: {
    androidScheme: 'https'
  }
};

export default config;