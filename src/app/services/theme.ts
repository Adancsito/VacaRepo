import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private darkMode = false;

  constructor() {
    // 1. Al iniciar, revisamos si el usuario ya tenía una preferencia guardada
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      this.enableDarkMode();
    } else if (savedTheme === 'light') {
      this.enableLightMode();
    } else {
      // Si es la primera vez, detectamos la preferencia del sistema operativo
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (prefersDark) {
        this.enableDarkMode();
      }
    }
  }

  isDarkMode() {
    return this.darkMode;
  }

  toggleTheme() {
    if (this.darkMode) {
      this.enableLightMode();
    } else {
      this.enableDarkMode();
    }
  }

  private enableDarkMode() {
    this.darkMode = true;
    // Aquí está la magia: agregamos el atributo al <html> que activa el CSS oscuro
    document.documentElement.setAttribute('data-theme', 'dark');
    localStorage.setItem('theme', 'dark');
  }

  private enableLightMode() {
    this.darkMode = false;
    document.documentElement.removeAttribute('data-theme');
    localStorage.setItem('theme', 'light');
  }
}