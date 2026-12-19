import { LucideDynamicIcon } from '@lucide/angular';
import { AppIcon } from '../../core/lucide';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Centered icon + message used for empty / error states. Projects optional actions. */
@Component({
  selector: 'app-state-message',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="empty-state">
      <svg [lucideIcon]="icon()"></svg>
      <p>{{ message() }}</p>
      <ng-content />
    </div>
  `,
})
export class StateMessageComponent {
  readonly icon = input.required<AppIcon>();
  readonly message = input.required<string>();
}
