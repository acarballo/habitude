import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { createSessionGuard, requireTaskAccess } from '../src/auth/guard.js';
import {
  cookiePairFrom,
  createAuthTestFixture,
  seedUser,
  type AuthTestFixture,
} from './support/in-memory.js';

describe('sesiones: /api/auth/me y /api/auth/logout', () => {
  let fixture: AuthTestFixture;

  beforeEach(() => {
    fixture = createAuthTestFixture();
    seedUser(fixture.users, { email: 'ana@example.local', password: 'secreto-123' });
  });

  afterEach(async () => {
    await fixture.app.close();
  });

  async function login(): Promise<string> {
    const response = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'ana@example.local', password: 'secreto-123' },
    });
    assert.equal(response.statusCode, 200);
    return cookiePairFrom(response, fixture.cookieName);
  }

  it('GET /auth/me devuelve el usuario con una sesion valida', async () => {
    const cookie = await login();
    const response = await fixture.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie },
    });

    assert.equal(response.statusCode, 200);
    assert.equal(response.json().email, 'ana@example.local');
    assert.equal(response.json().isAdmin, false);
    assert.equal(response.json().mustChangePassword, false);
  });

  it('GET /auth/me devuelve 401 sin cookie o con un token desconocido', async () => {
    const withoutCookie = await fixture.app.inject({ method: 'GET', url: '/api/auth/me' });
    assert.equal(withoutCookie.statusCode, 401);
    assert.equal(withoutCookie.json().code, 'UNAUTHENTICATED');

    const unknown = await fixture.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: `${fixture.cookieName}=token-inventado` },
    });
    assert.equal(unknown.statusCode, 401);
    assert.equal(unknown.json().code, 'UNAUTHENTICATED');
  });

  it('POST /auth/logout invalida la sesion y borra la cookie', async () => {
    const cookie = await login();
    const logout = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie },
    });

    assert.equal(logout.statusCode, 204);
    assert.equal(logout.body, '');
    assert.match(String(logout.headers['set-cookie']), /Max-Age=0/);
    assert.equal(fixture.sessions.size, 0);

    const afterLogout = await fixture.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie },
    });
    assert.equal(afterLogout.statusCode, 401);
  });

  it('POST /auth/logout sin sesion responde 401', async () => {
    const response = await fixture.app.inject({ method: 'POST', url: '/api/auth/logout' });
    assert.equal(response.statusCode, 401);
  });
});

describe('mecanismo de contrasena temporal pendiente', () => {
  let fixture: AuthTestFixture;
  let probeApp: FastifyInstance;

  beforeEach(async () => {
    fixture = createAuthTestFixture();
    seedUser(fixture.users, {
      email: 'temporal@example.local',
      password: 'temporal-123',
      mustChangePassword: true,
    });

    // Ruta de sonda: simula un endpoint de tareas protegido con la guarda
    // preparada para los Slices 3 y 4. No forma parte de la API publica.
    probeApp = fixture.app;
    await probeApp.register(async (scope) => {
      scope.decorateRequest('authContext', null);
      const requireSession = createSessionGuard(fixture.auth, fixture.cookieName);
      scope.get(
        '/api/__probe/tasks',
        { preHandler: [requireSession, requireTaskAccess] },
        async () => ({ ok: true }),
      );
    });
    await probeApp.ready();
  });

  afterEach(async () => {
    await fixture.app.close();
  });

  it('login y /me informan del estado mustChangePassword', async () => {
    const login = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'temporal@example.local', password: 'temporal-123' },
    });
    assert.equal(login.statusCode, 200);
    assert.equal(login.json().mustChangePassword, true);

    const cookie = cookiePairFrom(login, fixture.cookieName);
    const me = await fixture.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie },
    });
    assert.equal(me.statusCode, 200);
    assert.equal(me.json().mustChangePassword, true);
  });

  it('los endpoints de tareas se rechazan con 403 mientras la temporal este pendiente', async () => {
    const login = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'temporal@example.local', password: 'temporal-123' },
    });
    const cookie = cookiePairFrom(login, fixture.cookieName);

    const response = await fixture.app.inject({
      method: 'GET',
      url: '/api/__probe/tasks',
      headers: { cookie },
    });

    assert.equal(response.statusCode, 403);
    assert.equal(response.json().code, 'PASSWORD_CHANGE_REQUIRED');
  });

  it('la guarda deja pasar a una cuenta sin temporal pendiente', async () => {
    seedUser(fixture.users, { email: 'normal@example.local', password: 'secreto-123' });
    const login = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'normal@example.local', password: 'secreto-123' },
    });
    const cookie = cookiePairFrom(login, fixture.cookieName);

    const response = await fixture.app.inject({
      method: 'GET',
      url: '/api/__probe/tasks',
      headers: { cookie },
    });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { ok: true });
  });
});
