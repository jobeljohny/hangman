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

  removeUser(username: string) {
    return this.http.delete<{ deleted: string }>(baseUrl + `admin/users/${encodeURIComponent(username)}`);
  }
}
