import { Injectable } from '@angular/core';
import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable, from, switchMap } from 'rxjs';
import { baseUrl } from '../Config/api-config';
import { FirebaseService } from '../services/firebase.service';
import { SKIP_AUTH } from './http-context';

/**
 * Attaches `Authorization: Bearer <Firebase ID token>` to API calls when a user is
 * signed in. Guests' requests go out unchanged. The Firebase SDK refreshes the
 * token itself, so there is no refresh-token retry logic here.
 */
@Injectable()
export class TokenInterceptor implements HttpInterceptor {
  constructor(private firebase: FirebaseService) {}

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    // Never leak the token to third-party hosts.
    if (!request.url.startsWith(baseUrl) || request.context.get(SKIP_AUTH)) return next.handle(request);
    return from(this.firebase.getIdToken()).pipe(
      switchMap((token) =>
        next.handle(token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request),
      ),
    );
  }
}
