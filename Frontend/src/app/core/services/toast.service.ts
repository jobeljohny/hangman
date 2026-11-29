import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  readonly id: number;
  readonly message: string;
  readonly type: ToastType;
}

/** Holds the active toasts; `ToastContainerComponent` renders them. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private static readonly DURATION_MS = 3500;
  private nextId = 0;
  private readonly _toasts = signal<readonly Toast[]>([]);
  readonly toasts = this._toasts.asReadonly();

  success(message: string) {
    this.show(message, 'success');
  }
  error(message: string) {
    this.show(message, 'error');
  }
  warning(message: string) {
    this.show(message, 'warning');
  }
  info(message: string) {
    this.show(message, 'info');
  }

  dismiss(id: number) {
    this._toasts.update((list) => list.filter((t) => t.id !== id));
  }

  private show(message: string, type: ToastType) {
    const id = this.nextId++;
    // Cap the stack so a burst of errors can't cover the screen.
    this._toasts.update((list) => [...list.slice(-3), { id, message, type }]);
    setTimeout(() => this.dismiss(id), ToastService.DURATION_MS);
  }
}
