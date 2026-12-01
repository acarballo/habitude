import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, type Routes } from '@angular/router';
import { authErrorInterceptor } from './auth.interceptor';
import { guestGuard, taskGuard } from './guards';

@Component({ template: '' })
class StubPage {}

const routes: Routes = [
  { path: 'login', component: StubPage, canActivate: [guestGuard] },
  { path: 'register', component: StubPage, canActivate: [guestGuard] },
  { path: 'today', component: StubPage, canActivate: [taskGuard] },
];

/**
 * Integracion guarda + interceptor para la carga directa de una ruta con el
 * sondeo de sesion `GET /auth/me` respondiendo 401 (sin sesion).
 */
describe('guards con sesion ausente (D-09)', () => {
  let router: Router;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    router = TestBed.inject(Router);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    controller.verify();
  });

  async function navigateWithoutSession(path: string): Promise<void> {
    const navigation = router.navigateByUrl(path);
    await new Promise((resolve) => setTimeout(resolve, 0));
    controller
      .expectOne('/api/auth/me')
      .flush(
        { code: 'UNAUTHENTICATED', message: 'Sesion no valida.' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await navigation;
  }

  it('muestra /register al cargarla directamente sin sesion', async () => {
    await navigateWithoutSession('/register');

    expect(router.url).toBe('/register');
  });

  it('sigue enviando /today a /login sin sesion (ruta protegida)', async () => {
    await navigateWithoutSession('/today');

    expect(router.url).toBe('/login');
  });
});
