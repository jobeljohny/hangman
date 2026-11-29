import { LucideUser } from '@lucide/angular';
import { Component, input } from '@angular/core';
import { UserStatistic } from '../../Models/user-statistics.model';

@Component({
    selector: 'app-stat-profile',
    templateUrl: './stat-profile.component.html',
    styleUrl: './stat-profile.component.scss',
    imports: [LucideUser],
})
export class StatProfileComponent {
  readonly profile = input.required<UserStatistic>();
}
