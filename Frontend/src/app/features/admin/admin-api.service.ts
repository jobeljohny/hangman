import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { baseUrl } from '../../core/config/api.config';

@Injectable({
  providedIn: 'root',
})
export class AdminApiService {
  private http = inject(HttpClient);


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
