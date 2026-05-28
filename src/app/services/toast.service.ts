import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id:       number;
  message:  string;
  type:     ToastType;
  icon:     string;
  duration: number;
  leaving:  boolean;   // controla la animación de salida
}

const ICONS: Record<ToastType, string> = {
  success: '✅',
  error:   '❌',
  info:    '📋',
  warning: '⚠️',
};

@Injectable({ providedIn: 'root' })
export class ToastService {
  private _toasts$ = new BehaviorSubject<Toast[]>([]);
  readonly toasts$ = this._toasts$.asObservable();

  success(message: string, duration = 2600) { this._add(message, 'success', duration); }
  error  (message: string, duration = 3500) { this._add(message, 'error',   duration); }
  info   (message: string, duration = 2800) { this._add(message, 'info',    duration); }
  warning(message: string, duration = 3000) { this._add(message, 'warning', duration); }

  dismiss(id: number) {
    // Activa animación de salida, luego elimina
    this._toasts$.next(
      this._toasts$.value.map(t => t.id === id ? { ...t, leaving: true } : t)
    );
    setTimeout(() => {
      this._toasts$.next(this._toasts$.value.filter(t => t.id !== id));
    }, 300);
  }

  private _add(message: string, type: ToastType, duration: number) {
    const id = Date.now() + Math.random();
    const toast: Toast = { id, message, type, icon: ICONS[type], duration, leaving: false };
    this._toasts$.next([...this._toasts$.value, toast]);
    setTimeout(() => this.dismiss(id), duration);
  }
}
