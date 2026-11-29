import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import { tips } from '../../enums/config';

@Component({
  selector: 'app-tips-slider',
  templateUrl: './tips-slider.component.html',
  styleUrl: './tips-slider.component.scss',
})
export class TipsSliderComponent {
  private readonly index = signal(0);
  protected readonly currentTip = computed(() => tips[this.index()]);

  constructor() {
    interval(5000)
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.index.update((i) => (i + 1) % tips.length));
  }
}
