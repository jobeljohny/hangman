import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { baseUrl } from '../Config/api-config';
import { SKIP_AUTH, quiet } from '../interceptors/http-context';
import { GameRef, GameView } from '../Models/game.model';
import { Profile, UsernameCheck } from '../Models/profile.model';
import { UserStat } from '../Models/stats.model';
import { LeaderboardEntry } from '../Models/user-statistics.model';

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private http = inject(HttpClient);


  // ---- gameplay (server-driven; no spinner) -------------------------------
  /** Signed-in users (with a username) get a saved D1 run; guests get an unsaved stateless run. */
  startGame() {
    return this.http.post<GameView>(baseUrl + 'games/start', {}, { context: quiet() });
  }

  submitGuess(payload: GameRef & { key: string }) {
    return this.http.post<GameView>(baseUrl + 'games/guess', payload, { context: quiet() });
  }

  reportTimeout(payload: GameRef) {
    return this.http.post<GameView>(baseUrl + 'games/timeout', payload, { context: quiet() });
  }

  nextRound(payload: GameRef) {
    return this.http.post<GameView>(baseUrl + 'games/next', payload, { context: quiet() });
  }

  // ---- stats ---------------------------------------------------------------
  getLeaderboard() {
    return this.http.get<LeaderboardEntry[]>(baseUrl + 'leaderboard');
  }

  getMyStats() {
    return this.http.get<UserStat>(baseUrl + 'me/stats');
  }

  // ---- profile -------------------------------------------------------------
  getMe() {
    return this.http.get<Profile>(baseUrl + 'me', { context: quiet() });
  }

  createProfile(body: { username: string; firstName: string; lastName: string }) {
    return this.http.post<Profile>(baseUrl + 'profile', body, { context: quiet() });
  }

  checkUsername(username: string) {
    return this.http.get<UsernameCheck>(baseUrl + 'users/check-username', {
      params: { username },
      context: quiet(new HttpContext().set(SKIP_AUTH, true)),
    });
  }
}
