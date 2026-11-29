import { Component, output, input } from '@angular/core';
import { keyState } from '../../enums/config';


@Component({
    selector: 'app-keypad-key',
    template: `
    <div
      class="not-selectable"
      [class.disabled]="!key().enabled"
      (click)="onClick()"
    >
      {{ key().key }}
    </div>
  `,
    styles: [
        `
      div {
        text-align: center;
        color: white;
        width: 40px;
        height: 40px;
        border-radius: 22px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(90deg, rgb(1 39 65) 0%, rgb(0 85 181) 100%);
        text-transform: uppercase;
        margin-left: 10px;
        margin-right: 10px;
        &:hover {
          transform: scale(1.1);
          cursor: pointer;
        }
      }
      .disabled {
        background: #292828;
      }
    `,
        `
      @media only screen and (max-width: 576px) {
        div {
          width: 27px;
          height: 27px;
          margin-left: 4px;
          margin-right: 4px;
        }
      }
    `,
    ],
})
export class KeypadKeyComponent {
  readonly key = input.required<keyState>();
  readonly keyClicked = output<string>();

  onClick() {
    const { key, enabled } = this.key();
    if (enabled) this.keyClicked.emit(key);
  }
}
