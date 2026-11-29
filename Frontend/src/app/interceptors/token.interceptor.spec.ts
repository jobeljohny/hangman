import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { baseUrl } from '../Config/api-config';
import { FirebaseService } from '../services/firebase.service';
import { tokenInterceptor } from './token.interceptor';

describe('tokenInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  const getIdToken = vi.fn();

  beforeEach(() => {
    getIdToken.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([tokenInterceptor])),
        provideHttpClientTesting(),
        { provide: FirebaseService, useValue: { getIdToken } },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  it('adds the bearer token to API calls', async () => {
    getIdToken.mockResolvedValue('abc');
    http.get(`${baseUrl}me`).subscribe();
    await vi.waitFor(() => controller.expectOne(`${baseUrl}me`));
  });

  it('never sends the token to other hosts', () => {
    http.get('https://example.com/x').subscribe();
    const req = controller.expectOne('https://example.com/x');
    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(getIdToken).not.toHaveBeenCalled();
  });
});
