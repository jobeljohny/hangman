import { LucideDynamicIcon, LucideIcon } from '@lucide/angular';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
    selector: 'app-home-option',
    templateUrl: './home-option.component.html',
    styleUrl: './home-option.component.scss',
    imports: [RouterLink, LucideDynamicIcon]
})
export class HomeOptionComponent {
  readonly icon = input.required<LucideIcon>();
  readonly title = input('');
  readonly route = input('');
}
