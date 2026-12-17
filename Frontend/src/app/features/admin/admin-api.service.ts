import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { AdminOverview, AdminPlayerPage, AdminPlayerSort } from '@hangman/shared';
import { baseUrl } from '../../core/config/api.config';

@Injectable({
  providedIn: 'root',
})
export class AdminApiService {
  private http = inject(HttpClient);

  /** Dashboard data; day buckets use the browser's timezone. */
  overview() {
    return this.http.get<AdminOverview>(baseUrl + 'admin/overview', {
      params: { tz: new Date().getTimezoneOffset() },
    });
  }

  players(q: string, sort: AdminPlayerSort, offset = 0) {
    return this.http.get<AdminPlayerPage>(baseUrl + 'admin/users', {
      params: { q, sort, offset },
    });
  }

  resetStatistics() {
    return this.http.post<{ reset: number }>(baseUrl + 'admin/reset-stats', {});
  }

  /** One page of the achievements backfill; call again with `next` until it is null. */
  backfillAchievements(after?: string) {
    return this.http.post<{ processed: number; awarded: number; next: string | null }>(
      baseUrl + 'admin/backfill-achievements',
      {},
      { params: after ? { after } : {} },
    );
  }

  removeUser(username: string) {
    return this.http.delete<{ deleted: string }>(baseUrl + `admin/users/${encodeURIComponent(username)}`);
  }
}
