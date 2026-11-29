import { LucideDynamicIcon, LucideIcon } from '@lucide/angular';
import { Component, input } from '@angular/core';

@Component({
    selector: 'app-stat-box',
    templateUrl: './stat-box.component.html',
    styleUrl: './stat-box.component.scss',
    imports: [LucideDynamicIcon],
})
export class StatBoxComponent {
  readonly title = input('');
  readonly value = input(0);
  readonly icon = input.required<LucideIcon>();
}
