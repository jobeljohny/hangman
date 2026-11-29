import { Component, computed, input } from '@angular/core';
import { Vals } from '../../../enums/config';

@Component({
  selector: 'app-message-panel',
  templateUrl: './message-panel.component.html',
  styleUrl: './message-panel.component.scss',
})
export class MessagePanelComponent {
  readonly type = input(-1);
  readonly key = input('');

  protected readonly panelMessage = computed(() => {
    const value = `<b>${this.key().toUpperCase()}</b>`;
    const messageMap: Record<number, string> = {
      [Vals.CORRECT_MSG]: `${value} is a correct guess 😄`,
      [Vals.INCORRECT_MSG]: `${value} is an incorrect guess 😕`,
      [Vals.ERRORLIST_MSG]: `${value} is already in the error list`,
    };
    return messageMap[this.type()] ?? Vals.PANEL_DEFAULT_MSG;
  });
}
