import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SpinnerService } from '../services/spinner.service';
import { httpLoaderInterceptor } from './http-loader.interceptor';
import { quiet } from './http-context';

describe('httpLoaderInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let spinner: SpinnerService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([httpLoaderInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    spinner = TestBed.inject(SpinnerService);
  });

  it('shows the spinner while requests are in flight', () => {
    http.get('/a').subscribe();
    http.get('/b').subscribe();
    expect(spinner.visible()).toBe(true);

    controller.expectOne('/a').flush({});
    expect(spinner.visible()).toBe(true);
    controller.expectOne('/b').flush({});
    expect(spinner.visible()).toBe(false);
  });

  it('ignores quiet requests', () => {
    http.get('/a', { context: quiet(new HttpContext()) }).subscribe();
    expect(spinner.visible()).toBe(false);
    controller.expectOne('/a').flush({});
  });
});
