import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs';
import { SpinnerService } from '../services/spinner.service';
import { SKIP_SPINNER } from './http-context';

let inFlight = 0;

export const httpLoaderInterceptor: HttpInterceptorFn = (request, next) => {
  if (request.context.get(SKIP_SPINNER)) return next(request);
  const spinner = inject(SpinnerService);
  if (inFlight++ === 0) spinner.show();
  return next(request).pipe(
    finalize(() => {
      if (--inFlight === 0) spinner.hide();
    }),
  );
};
