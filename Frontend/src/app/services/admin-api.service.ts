import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { baseUrl } from '../Config/api-config';

@Injectable({
  providedIn: 'root',
})
export class AdminApiService {
  constructor(private http: HttpClient) {}

  resetStatistics() {
    return this.http.post<{ reset: number }>(baseUrl + 'admin/reset-stats', {});
  }

  removeUser(username: string) {
    return this.http.delete<{ deleted: string }>(baseUrl + `admin/users/${encodeURIComponent(username)}`);
  }
}
