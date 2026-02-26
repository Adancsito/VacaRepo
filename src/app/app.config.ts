import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { getAuth, provideAuth } from '@angular/fire/auth';
import { getFirestore, provideFirestore } from '@angular/fire/firestore';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes), provideFirebaseApp(() => initializeApp({ projectId: "pizzafamilyfuzion-30419", appId: "1:965133184789:web:ea10d56df3528124c1831c", storageBucket: "pizzafamilyfuzion-30419.firebasestorage.app", apiKey: "AIzaSyCUzckcCBnAXIsk3BnDXRQ7Oxj-UFD_nmQ", authDomain: "pizzafamilyfuzion-30419.firebaseapp.com", messagingSenderId: "965133184789", measurementId: "G-CJD0EE22D6" })), provideAuth(() => getAuth()), provideFirestore(() => getFirestore())
  ]
};
