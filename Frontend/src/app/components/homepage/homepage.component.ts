import { LucideCircleQuestionMark, LucideGamepad2, LucideInfo } from '@lucide/angular';
import { Component } from '@angular/core';
import { HomeOptionComponent } from '../home-option/home-option.component';
import { TipsSliderComponent } from '../tips-slider/tips-slider.component';

@Component({
    selector: 'app-homepage',
    templateUrl: './homepage.component.html',
    styleUrl: './homepage.component.scss',
    imports: [HomeOptionComponent, TipsSliderComponent]
})
export class HomepageComponent {
  protected readonly icons = {
    help: LucideCircleQuestionMark,
    game: LucideGamepad2,
    about: LucideInfo,
  };
}
