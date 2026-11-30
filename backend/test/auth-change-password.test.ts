import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { MAX_FAILED_ATTEMPTS } from '../src/auth/service.js';
import { cookiePairFrom, seedUser } from './support/in-memory.js';
import {
  createTaskTestFixture,
  type TaskTestFixture,
} from './support/in-memory-tasks.js';

const CURRENT_PASSWORD = 'secreto-123';
const NEW_PASSWORD = 'nueva-clave-456';

interface FieldErrorBody {
  code: string;
  message: string;
  fieldErrors?: { field: string; message: string }[];
}

/**
 * Slice 5: cambio de contrasena propia (FP-10, FP-13, CA-13, CA-14).
 * Se usa el fixture con rutas de tareas reales para comprobar que, al cambiar
 * la contrasena temporal, la guarda deja de devolver 403.
 */
describe('POST /api/auth/change-password', () => {
  let fixture: TaskTestFixture;

  beforeEach(() => {
    fixture = createTaskTestFixture('2026-11-12T10:00:00.000Z');
    seedUser(fixture.users, {
      email: 'ana@example.local',
      password: CURRENT_PASSWORD,
    });
  });

  afterEach(async () => {
    await fixture.app.close();
  });

  async function login(email: string, password: string): Promise<string> {
    const response = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password },
    });
    assert.equal(response.statusCode, 200);
    return cookiePairFrom(response, fixture.cookieName);
  }

  function changePassword(
    payload: Record<string, unknown>,
    session?: string,
  ) {
    return fixture.app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: session === undefined ? {} : { cookie: session },
      payload,
    });
  }

  it('cambia la contrasena, conserva la sesion actual e invalida las demas', async () => {
    const deviceA = await login('ana@example.local', CURRENT_PASSWORD);
    const deviceB = await login('ana@example.local', CURRENT_PASSWORD);
    const user = await fixture.users.findByEmail('ana@example.local');
    assert.ok(user !== null);
    assert.equal(fixture.sessions.countForUser(user.id), 2);

    const response = await changePassword(
      { currentPassword: CURRENT_PASSWORD, newPassword: NEW_PASSWORD },
      deviceA,
    );

    assert.equal(response.statusCode, 204);
    assert.equal(response.body, '');

    // Solo sobrevive la sesion del dispositivo que hizo el cambio (S-20).
    assert.equal(fixture.sessions.countForUser(user.id), 1);

    const meA = await fixture.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: deviceA },
    });
    assert.equal(meA.statusCode, 200);

    const meB = await fixture.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: deviceB },
    });
    assert.equal(meB.statusCode, 401);

    // La contrasena anterior deja de ser valida y la nueva si.
    const oldLogin = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'ana@example.local', password: CURRENT_PASSWORD },
    });
    assert.equal(oldLogin.statusCode, 401);

    const newLogin = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'ana@example.local', password: NEW_PASSWORD },
    });
    assert.equal(newLogin.statusCode, 200);

    const updated = await fixture.users.findByEmail('ana@example.local');
    assert.equal(updated?.passwordHash, `fake-hash:${NEW_PASSWORD}`);
    assert.equal(updated?.mustChangePassword, false);
  });

  it('rechaza la contrasena actual incorrecta sin cambiarla y cuenta el fallo (FE-12, CL-22)', async () => {
    const cookie = await login('ana@example.local', CURRENT_PASSWORD);

    const response = await changePassword(
      { currentPassword: 'incorrecta', newPassword: NEW_PASSWORD },
      cookie,
    );

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().code, 'CURRENT_PASSWORD_INCORRECT');

    const user = await fixture.users.findByEmail('ana@example.local');
    assert.equal(user?.failedAttempts, 1);
    assert.equal(user?.passwordHash, `fake-hash:${CURRENT_PASSWORD}`);

    // La sesion sigue abierta y la contrasena no cambio.
    const me = await fixture.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie },
    });
    assert.equal(me.statusCode, 200);
  });

  it('la quinta contrasena actual incorrecta bloquea la cuenta con 423 (S-21)', async () => {
    const cookie = await login('ana@example.local', CURRENT_PASSWORD);

    for (let attempt = 1; attempt < MAX_FAILED_ATTEMPTS; attempt += 1) {
      const response = await changePassword(
        { currentPassword: 'incorrecta', newPassword: NEW_PASSWORD },
        cookie,
      );
      assert.equal(response.statusCode, 400);
      assert.equal(response.json().code, 'CURRENT_PASSWORD_INCORRECT');
    }

    const fifth = await changePassword(
      { currentPassword: 'incorrecta', newPassword: NEW_PASSWORD },
      cookie,
    );
    assert.equal(fifth.statusCode, 423);
    assert.equal(fifth.json().code, 'ACCOUNT_LOCKED');

    const locked = await fixture.users.findByEmail('ana@example.local');
    assert.ok(locked?.lockedUntil !== null);
    assert.equal(locked?.failedAttempts, 0);
    assert.equal(locked?.passwordHash, `fake-hash:${CURRENT_PASSWORD}`);

    // Con la cuenta bloqueada ni siquiera la contrasena correcta cambia nada.
    const withCorrect = await changePassword(
      { currentPassword: CURRENT_PASSWORD, newPassword: NEW_PASSWORD },
      cookie,
    );
    assert.equal(withCorrect.statusCode, 423);
    assert.equal(withCorrect.json().code, 'ACCOUNT_LOCKED');
  });

  it('rechaza una contrasena nueva fuera del rango 6..128 (P-04, S-26)', async () => {
    const cookie = await login('ana@example.local', CURRENT_PASSWORD);

    const tooShort = await changePassword(
      { currentPassword: CURRENT_PASSWORD, newPassword: 'corta' },
      cookie,
    );
    assert.equal(tooShort.statusCode, 400);
    const shortBody = tooShort.json<FieldErrorBody>();
    assert.equal(shortBody.code, 'VALIDATION_ERROR');
    assert.deepEqual(
      shortBody.fieldErrors?.map((item) => item.field),
      ['newPassword'],
    );

    const tooLong = await changePassword(
      { currentPassword: CURRENT_PASSWORD, newPassword: 'a'.repeat(129) },
      cookie,
    );
    assert.equal(tooLong.statusCode, 400);
    assert.equal(tooLong.json().code, 'VALIDATION_ERROR');

    // Un error de formato no reinicia ni incrementa los fallos de la cuenta.
    const user = await fixture.users.findByEmail('ana@example.local');
    assert.equal(user?.failedAttempts, 0);
    assert.equal(user?.passwordHash, `fake-hash:${CURRENT_PASSWORD}`);
  });

  it('exige la contrasena actual cuando no hay temporal pendiente (P-08)', async () => {
    const cookie = await login('ana@example.local', CURRENT_PASSWORD);

    const response = await changePassword({ newPassword: NEW_PASSWORD }, cookie);

    assert.equal(response.statusCode, 400);
    const body = response.json<FieldErrorBody>();
    assert.equal(body.code, 'VALIDATION_ERROR');
    assert.deepEqual(
      body.fieldErrors?.map((item) => item.field),
      ['currentPassword'],
    );
  });

  it('rechaza propiedades no declaradas con 400 (decision 2026-11-14)', async () => {
    const cookie = await login('ana@example.local', CURRENT_PASSWORD);

    const response = await changePassword(
      {
        currentPassword: CURRENT_PASSWORD,
        newPassword: NEW_PASSWORD,
        isAdmin: true,
      },
      cookie,
    );

    assert.equal(response.statusCode, 400);
    const body = response.json<FieldErrorBody>();
    assert.equal(body.code, 'VALIDATION_ERROR');
    assert.deepEqual(
      body.fieldErrors?.map((item) => item.field),
      ['isAdmin'],
    );
  });

  it('rechaza la peticion sin newPassword', async () => {
    const cookie = await login('ana@example.local', CURRENT_PASSWORD);

    const response = await changePassword({ currentPassword: CURRENT_PASSWORD }, cookie);

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().code, 'VALIDATION_ERROR');
  });

  it('responde 401 sin sesion', async () => {
    const response = await changePassword({
      currentPassword: CURRENT_PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    assert.equal(response.statusCode, 401);
    assert.equal(response.json().code, 'UNAUTHENTICATED');
  });

  it('con temporal pendiente no exige la actual, limpia must_change_password y desbloquea tareas (FP-13)', async () => {
    seedUser(fixture.users, {
      email: 'temporal@example.local',
      password: 'temporal-123',
      mustChangePassword: true,
    });

    const cookie = await login('temporal@example.local', 'temporal-123');

    const blocked = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks',
      headers: { cookie },
    });
    assert.equal(blocked.statusCode, 403);
    assert.equal(blocked.json().code, 'PASSWORD_CHANGE_REQUIRED');

    const changed = await changePassword({ newPassword: NEW_PASSWORD }, cookie);
    assert.equal(changed.statusCode, 204);

    const me = await fixture.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie },
    });
    assert.equal(me.statusCode, 200);
    assert.equal(me.json().mustChangePassword, false);

    const unlocked = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks',
      headers: { cookie },
    });
    assert.equal(unlocked.statusCode, 200);

    // La temporal deja de ser valida; la nueva es la unica que funciona.
    const oldLogin = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'temporal@example.local', password: 'temporal-123' },
    });
    assert.equal(oldLogin.statusCode, 401);

    const newLogin = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'temporal@example.local', password: NEW_PASSWORD },
    });
    assert.equal(newLogin.statusCode, 200);
  });
});
