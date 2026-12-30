import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { baseUrl } from '../../core/config/api.config';
import { AuthService } from '../../core/services/auth.service';
import { LeaderboardComponent } from './leaderboard.component';

describe('LeaderboardComponent', () => {
  it('requests the leaderboard and renders the rows', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: { username: () => 'bob', isLoggedIn: () => false, user: () => null } }],
    });
    const fixture = TestBed.createComponent(LeaderboardComponent);
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    const req = await vi.waitFor(() => http.expectOne(`${baseUrl}leaderboard`));
    req.flush([{ username: 'bob', highscore: 10, gamesPlayed: 1, roundsWon: 1, bestStreak: 1, achievements: 3 }]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.pod-name')?.textContent).toContain('bob');
  });
});
