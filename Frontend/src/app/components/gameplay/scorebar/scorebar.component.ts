import { Component, inject } from '@angular/core';
import { GameStateService } from '../../../services/game-state.service';

@Component({
  selector: 'app-scorebar',
  templateUrl: './scorebar.component.html',
  styleUrl: './scorebar.component.scss',
})
export class ScorebarComponent {
  protected readonly game = inject(GameStateService);
}
