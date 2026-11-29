import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { KEYBOARD_ROWS } from '../../../../core/config/game.config';

type KeyState = 'idle' | 'correct' | 'wrong';

/** On-screen keyboard. Purely presentational: it reports presses, the page decides what they mean. */
@Component({
  selector: 'app-keypad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (showDigits()) {
      <div class="row">
        @for (key of rows.digits; track key) {
          <button type="button" class="key not-selectable" [class]="'key ' + stateOf(key)" [disabled]="isDisabled(key)" (click)="keyPress.emit(key)">
            {{ key }}
          </button>
        }
      </div>
    }
    @for (row of rows.letters; track $index) {
      <div class="row">
        @for (key of row; track key) {
          <button type="button" class="key not-selectable" [class]="'key ' + stateOf(key)" [disabled]="isDisabled(key)" (click)="keyPress.emit(key)">
            {{ key }}
          </button>
        }
      </div>
    }
  `,
  styleUrl: './keypad.component.scss',
})
export class KeypadComponent {
  readonly showDigits = input(false);
  readonly correctKeys = input<readonly string[]>([]);
  readonly wrongKeys = input<readonly string[]>([]);
  readonly pendingKeys = input<ReadonlySet<string>>(new Set());
  readonly disabled = input(false);
  readonly keyPress = output<string>();

  protected readonly rows = KEYBOARD_ROWS;

  private readonly correct = computed(() => new Set(this.correctKeys()));
  private readonly wrong = computed(() => new Set(this.wrongKeys()));

  protected stateOf(key: string): KeyState {
    return this.correct().has(key) ? 'correct' : this.wrong().has(key) ? 'wrong' : 'idle';
  }

  protected isDisabled(key: string): boolean {
    return this.disabled() || this.stateOf(key) !== 'idle' || this.pendingKeys().has(key);
  }
}
