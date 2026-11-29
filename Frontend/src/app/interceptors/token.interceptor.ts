import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, switchMap } from 'rxjs';
import { baseUrl } from '../Config/api-config';
import { FirebaseService } from '../services/firebase.service';
import { SKIP_AUTH } from './http-context';

/**
 * Attaches `Authorization: Bearer <Firebase ID token>` to API calls when a user is
 * signed in. Guests' requests go out unchanged. The Firebase SDK refreshes the
 * token itself, so there is no refresh-token retry logic here.
 */
export const tokenInterceptor: HttpInterceptorFn = (request, next) => {
  // Never leak the token to third-party hosts.
  if (!request.url.startsWith(baseUrl) || request.context.get(SKIP_AUTH)) return next(request);
  return from(inject(FirebaseService).getIdToken()).pipe(
    switchMap((token) => next(token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request)),
  );
};
