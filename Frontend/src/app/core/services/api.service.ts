import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { baseUrl } from '../config/api.config';
import { SKIP_AUTH } from '../interceptors/http-context';
import { GameRef, GameView } from '../models/game.model';
import { Profile, UsernameCheck } from '../models/profile.model';
import { UnlockedAchievement, UserStat } from '../models/stats.model';
import { LeaderboardEntry } from '../models/user-statistics.model';

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private http = inject(HttpClient);


  // ---- gameplay (server-driven) -------------------------------
  /** Signed-in users (with a username) get a saved D1 run; guests get an unsaved stateless run. */
  startGame() {
    return this.http.post<GameView>(baseUrl + 'games/start', {});
  }

  submitGuess(payload: GameRef & { key: string }) {
    return this.http.post<GameView>(baseUrl + 'games/guess', payload);
  }

  reportTimeout(payload: GameRef) {
    return this.http.post<GameView>(baseUrl + 'games/timeout', payload);
  }

  nextRound(payload: GameRef) {
    return this.http.post<GameView>(baseUrl + 'games/next', payload);
  }

  // ---- stats ---------------------------------------------------------------
  getLeaderboard() {
    return this.http.get<LeaderboardEntry[]>(baseUrl + 'leaderboard');
  }

  getMyStats() {
    return this.http.get<UserStat>(baseUrl + 'me/stats');
  }

  getMyAchievements() {
    return this.http.get<UnlockedAchievement[]>(baseUrl + 'me/achievements');
  }

  // ---- profile -------------------------------------------------------------
  getMe() {
    return this.http.get<Profile>(baseUrl + 'me');
  }

  /** Erases the signed-in user's profile and all gameplay data. */
  deleteMe() {
    return this.http.delete<{ deleted: boolean }>(baseUrl + 'me');
  }

  createProfile(body: { username: string; firstName: string; lastName: string }) {
    return this.http.post<Profile>(baseUrl + 'profile', body);
  }

  checkUsername(username: string) {
    return this.http.get<UsernameCheck>(baseUrl + 'users/check-username', {
      params: { username },
      context: new HttpContext().set(SKIP_AUTH, true),
    });
  }
}
