import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StatProfileComponent } from './stat-profile.component';

describe('StatProfileComponent', () => {
  let component: StatProfileComponent;
  let fixture: ComponentFixture<StatProfileComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
    imports: [StatProfileComponent]
});
    fixture = TestBed.createComponent(StatProfileComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('profile', { username: 'u', highscore: 0, highestRound: 0, gamesPlayed: 0, roundsWon: 0, bestStreak: 0, firstName: null, lastName: null, currentStreak: 0 });
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
