import { Injectable } from '@angular/core';
import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable, finalize } from 'rxjs';
import { SpinnerService } from '../services/spinner.service';
import { SKIP_SPINNER } from './http-context';

@Injectable()
export class HttpLoaderInterceptor implements HttpInterceptor {
  private inFlight = 0;

  constructor(private spinner: SpinnerService) {}

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (request.context.get(SKIP_SPINNER)) return next.handle(request);
    if (this.inFlight++ === 0) this.spinner.show();
    return next.handle(request).pipe(
      finalize(() => {
        if (--this.inFlight === 0) this.spinner.hide();
      }),
    );
  }
}
