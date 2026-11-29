import { Injectable } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

/** Dependency-free toast notifications rendered straight into the DOM. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private static readonly TIMEOUT_MS = 1500;
  private container?: HTMLElement;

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

  private show(message: string, type: ToastType) {
    const container = this.getContainer();
    const el = document.createElement('div');
    el.className = `app-toast app-toast-${type}`;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.textContent = message;
    container.appendChild(el);

    const remove = () => {
      el.classList.add('app-toast-leaving');
      setTimeout(() => el.remove(), 200);
    };
    const timer = setTimeout(remove, ToastService.TIMEOUT_MS);
    el.addEventListener('click', () => {
      clearTimeout(timer);
      remove();
    });
  }

  private getContainer(): HTMLElement {
    if (!this.container || !this.container.isConnected) {
      this.container = document.createElement('div');
      this.container.className = 'app-toast-container';
      document.body.appendChild(this.container);
    }
    return this.container;
  }
}
