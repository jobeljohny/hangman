import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { baseUrl } from '../config/api.config';
import { SKIP_AUTH } from '../interceptors/http-context';
import {
  API_ROUTES,
  CreateDuelBody,
  CreatedDuel,
  CreateProfileBody,
  GameRef,
  GameTicket,
  GameView,
  LeaderboardEntry,
  Profile,
  UnlockedAchievement,
  UserStat,
  UsernameCheck,
} from '@hangman/shared';

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private http = inject(HttpClient);


  // ---- gameplay (server-driven) -------------------------------
  /** Signed-in users (with a username) get a saved D1 run; guests get an unsaved stateless run. */
  startGame() {
    return this.http.post<GameView>(baseUrl + API_ROUTES.gamesStart, {});
  }

  submitGuess(payload: GameRef & { key: string }) {
    return this.http.post<GameView>(baseUrl + API_ROUTES.gamesGuess, payload);
  }

  reportTimeout(payload: GameRef) {
    return this.http.post<GameView>(baseUrl + API_ROUTES.gamesTimeout, payload);
  }

  nextRound(payload: GameRef) {
    return this.http.post<GameView>(baseUrl + API_ROUTES.gamesNext, payload);
  }

  /** Signed-in only: a short-lived credential for the game WebSocket. */
  getGameTicket() {
    return this.http.post<GameTicket>(baseUrl + API_ROUTES.gamesTicket, {});
  }

  // ---- duels (signed-in) ----------------------------------------------------
  /** Creates a room with the caller as host. Then connect to it over the duel WebSocket. */
  createDuel(body: CreateDuelBody) {
    return this.http.post<CreatedDuel>(baseUrl + API_ROUTES.duels, body);
  }

  // ---- stats ---------------------------------------------------------------
  getLeaderboard() {
    return this.http.get<LeaderboardEntry[]>(baseUrl + API_ROUTES.leaderboard);
  }

  getMyStats() {
    return this.http.get<UserStat>(baseUrl + API_ROUTES.myStats);
  }

  getMyAchievements() {
    return this.http.get<UnlockedAchievement[]>(baseUrl + API_ROUTES.myAchievements);
  }

  // ---- profile -------------------------------------------------------------
  getMe() {
    return this.http.get<Profile>(baseUrl + API_ROUTES.me);
  }

  /** Erases the signed-in user's profile and all gameplay data. */
  deleteMe() {
    return this.http.delete<{ deleted: boolean }>(baseUrl + API_ROUTES.me);
  }

  createProfile(body: CreateProfileBody) {
    return this.http.post<Profile>(baseUrl + API_ROUTES.profile, body);
  }

  checkUsername(username: string) {
    return this.http.get<UsernameCheck>(baseUrl + API_ROUTES.checkUsername, {
      params: { username },
      context: new HttpContext().set(SKIP_AUTH, true),
    });
  }
}
