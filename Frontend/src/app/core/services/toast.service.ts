import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'achievement';

export interface Toast {
  readonly id: number;
  readonly message: string;
  readonly type: ToastType;
  readonly heading?: string;
  /** True while the exit animation plays, just before removal. */
  readonly leaving?: boolean;
}

/** Holds the active toasts; `ToastContainerComponent` renders them. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private static readonly DURATION_MS = 3500;
  private static readonly ACHIEVEMENT_DURATION_MS = 5000;
  /** Must match the exit animation in `ToastContainerComponent`. */
  private static readonly EXIT_MS = 260;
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

  /** `heading` is a short label shown above the message. */
  achievement(message: string, heading = 'Achievement unlocked') {
    this.show(message, 'achievement', heading);
  }

  /** Slides the toast out, then removes it. Safe to call more than once. */
  dismiss(id: number) {
    if (this._toasts().find((t) => t.id === id)?.leaving !== false) return;
    this._toasts.update((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => this._toasts.update((list) => list.filter((t) => t.id !== id)), ToastService.EXIT_MS);
  }

  private show(message: string, type: ToastType, heading?: string) {
    const id = this.nextId++;
    // Cap the stack so a burst of errors can't cover the screen.
    this._toasts.update((list) => [...list.slice(-3), { id, message, type, heading, leaving: false }]);
    setTimeout(() => this.dismiss(id), type === 'achievement' ? ToastService.ACHIEVEMENT_DURATION_MS : ToastService.DURATION_MS);
  }
}
