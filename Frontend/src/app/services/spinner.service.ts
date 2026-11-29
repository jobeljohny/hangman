import { Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class SpinnerService {
  private readonly _visible = signal(false);
  readonly visible = this._visible.asReadonly();

  show() {
    this._visible.set(true);
  }

  hide() {
    this._visible.set(false);
  }
}
