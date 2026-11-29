import { Component, input, output } from '@angular/core';
import { KeyStates } from '../../Classes/key-states';
import { KeypadKeyComponent } from '../keypad-key/keypad-key.component';

@Component({
  selector: 'app-virtual-keypad',
  templateUrl: './virtual-keypad.component.html',
  styleUrl: './virtual-keypad.component.scss',
  imports: [KeypadKeyComponent],
})
export class VirtualKeypadComponent {
  readonly keyStates = input.required<KeyStates>();
  readonly digits = input(false);
  readonly keyClick = output<string>();

  protected get keys() {
    return this.keyStates().keys;
  }
}
