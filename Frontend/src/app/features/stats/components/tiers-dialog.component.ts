import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TiersListComponent } from './tiers-list.component';

@Component({
  selector: 'app-tiers-dialog',
  imports: [TiersListComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-tiers-list [roundsWon]="data.roundsWon" [closable]="true" (closed)="ref.close()" />`,
})
export class TiersDialogComponent {
  protected readonly ref = inject(DialogRef);
  protected readonly data = inject<{ roundsWon: number }>(DIALOG_DATA);
}
