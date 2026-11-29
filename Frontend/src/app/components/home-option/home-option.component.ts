import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
    selector: 'app-home-option',
    templateUrl: './home-option.component.html',
    styleUrl: './home-option.component.scss',
    imports: [RouterLink]
})
export class HomeOptionComponent {
  readonly logo = input('');
  readonly title = input('');
  readonly route = input('');
}
