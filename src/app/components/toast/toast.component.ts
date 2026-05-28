import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService, Toast } from '../../services/toast.service';

@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="toast-stack" aria-live="polite">
      <div
        *ngFor="let t of toastService.toasts$ | async; trackBy: trackById"
        class="toast-item"
        [class]="'toast-' + t.type"
        [class.leaving]="t.leaving"
        (click)="toastService.dismiss(t.id)">
        <span class="toast-icon">{{ t.icon }}</span>
        <span class="toast-msg">{{ t.message }}</span>
        <div class="toast-progress" [style.animation-duration]="t.duration + 'ms'"></div>
      </div>
    </div>
  `,
  styles: [`
    .toast-stack {
      position: fixed;
      top: 64px;
      right: 16px;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      gap: 8px;
      pointer-events: none;
    }

    .toast-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 11px 16px 14px;
      border-radius: 10px;
      min-width: 240px;
      max-width: 340px;
      box-shadow: 0 6px 24px rgba(0,0,0,0.18);
      font-size: 0.875rem;
      font-weight: 600;
      font-family: 'Montserrat', sans-serif;
      cursor: pointer;
      pointer-events: all;
      position: relative;
      overflow: hidden;
      animation: toastIn 0.28s cubic-bezier(0.34, 1.56, 0.64, 1) both;

      &.leaving { animation: toastOut 0.28s ease forwards; }

      &.toast-success { background: #1a2e1a; color: #86efac; border-left: 4px solid #22c55e; }
      &.toast-error   { background: #2e1a1a; color: #fca5a5; border-left: 4px solid #ef4444; }
      &.toast-info    { background: #1a1e2e; color: #93c5fd; border-left: 4px solid #3b82f6; }
      &.toast-warning { background: #2e261a; color: #fcd34d; border-left: 4px solid #f59e0b; }
    }

    .toast-icon { font-size: 1rem; flex-shrink: 0; }
    .toast-msg  { flex: 1; line-height: 1.3; }

    /* Barra de progreso que se consume */
    .toast-progress {
      position: absolute;
      bottom: 0; left: 0;
      height: 3px;
      background: rgba(255,255,255,0.25);
      width: 100%;
      animation: toastProgress linear forwards;
      transform-origin: left;
    }

    @keyframes toastIn {
      from { opacity: 0; transform: translateX(110%) scale(0.95); }
      to   { opacity: 1; transform: translateX(0)    scale(1);    }
    }

    @keyframes toastOut {
      to   { opacity: 0; transform: translateX(110%) scale(0.95); }
    }

    @keyframes toastProgress {
      from { transform: scaleX(1); }
      to   { transform: scaleX(0); }
    }

    @media (max-width: 600px) {
      .toast-stack {
        top: auto;
        bottom: 80px;
        right: 8px;
        left: 8px;
      }
      .toast-item { min-width: unset; max-width: 100%; }
    }
  `]
})
export class ToastComponent {
  toastService = inject(ToastService);
  trackById(_: number, t: Toast) { return t.id; }
}
