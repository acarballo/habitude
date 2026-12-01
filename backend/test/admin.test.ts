import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { cookiePairFrom, seedUser } from './support/in-memory.js';
import {
  createTaskTestFixture,
  type TaskTestFixture,
} from './support/in-memory-tasks.js';

const ADMIN_EMAIL = 'admin@example.local';
const ADMIN_PASSWORD = 'admin-clave-123';
const USER_EMAIL = 'ana@example.local';
const USER_PASSWORD = 'secreto-123';
const FUTURE = '2026-11-12T10:10:00.000Z';
const PAST = '2026-11-12T09:00:00.000Z';
const NOW = '2026-11-12T10:00:00.000Z';

interface ErrorBody {
  code: string;
  message: string;
}

/**
 * Slice 6: administracion de cuentas (CA-12, CL-20, CL-28, CL-29, FE-15,
 * FE-16, FE-17, S-30 a S-33). Sin UI: se prueba la API con repositorios en
 * memoria (Fastify `inject`).
 */
describe('Administracion de cuentas (/api/admin/*)', () => {
  let fixture: TaskTestFixture;

  beforeEach(() => {
    fixture = createTaskTestFixture(NOW);
    seedUser(fixture.users, {
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      isAdmin: true,
    });
    seedUser(fixture.users, {
      email: USER_EMAIL,
      password: USER_PASSWORD,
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
    assert.equal(response.statusCode, 200, `login de ${email} deberia ser 200`);
    return cookiePairFrom(response, fixture.cookieName);
  }

  async function adminCookie(): Promise<string> {
    return login(ADMIN_EMAIL, ADMIN_PASSWORD);
  }

  function lock(userId: string, failedAttempts: number, until: string): void {
    void fixture.users.updateLockState(userId, failedAttempts, new Date(until));
  }

  it('lista las cuentas (admin) con solo id, email, locked y mustChangePassword', async () => {
    const admin = await fixture.users.findByEmail(ADMIN_EMAIL);
    const user = await fixture.users.findByEmail(USER_EMAIL);
    assert.ok(admin !== null && user !== null);
    lock(user.id, 3, FUTURE);

    const cookie = await adminCookie();
    const response = await fixture.app.inject({
      method: 'GET',
      url: '/api/admin/accounts',
      headers: { cookie },
    });

    assert.equal(response.statusCode, 200);
    const body = response.json<Array<Record<string, unknown>>>();
    assert.equal(body.length, 2);
    for (const account of body) {
      // No hay tareas ni contadores en ninguna respuesta de administracion (P-08).
      assert.deepEqual(
        Object.keys(account).sort(),
        ['email', 'id', 'locked', 'mustChangePassword'],
      );
    }
    const ana = body.find((account) => account['email'] === USER_EMAIL);
    assert.deepEqual(ana, {
      id: user.id,
      email: USER_EMAIL,
      locked: true,
      mustChangePassword: false,
    });
    const self = body.find((account) => account['email'] === ADMIN_EMAIL);
    assert.equal(self?.['locked'], false);
  });

  it('marca una cuenta como no bloqueada cuando el bloqueo ya expiro', async () => {
    const user = await fixture.users.findByEmail(USER_EMAIL);
    assert.ok(user !== null);
    lock(user.id, 3, PAST);

    const cookie = await adminCookie();
    const response = await fixture.app.inject({
      method: 'GET',
      url: '/api/admin/accounts',
      headers: { cookie },
    });

    assert.equal(response.statusCode, 200);
    const ana = response
      .json<Array<Record<string, unknown>>>()
      .find((account) => account['email'] === USER_EMAIL);
    assert.equal(ana?.['locked'], false);
  });

  it('sin sesion responde 401 en todos los endpoints de administracion', async () => {
    const user = await fixture.users.findByEmail(USER_EMAIL);
    assert.ok(user !== null);

    const list = await fixture.app.inject({ method: 'GET', url: '/api/admin/accounts' });
    assert.equal(list.statusCode, 401);
    assert.equal(list.json<ErrorBody>().code, 'UNAUTHENTICATED');

    const unlock = await fixture.app.inject({
      method: 'POST',
      url: `/api/admin/accounts/${user.id}/unlock`,
    });
    assert.equal(unlock.statusCode, 401);
    assert.equal(unlock.json<ErrorBody>().code, 'UNAUTHENTICATED');

    const reset = await fixture.app.inject({
      method: 'POST',
      url: `/api/admin/accounts/${user.id}/reset-password`,
    });
    assert.equal(reset.statusCode, 401);
    assert.equal(reset.json<ErrorBody>().code, 'UNAUTHENTICATED');
  });

  it('un usuario normal recibe 403 y no cambia nada (FE-16)', async () => {
    const target = await fixture.users.findByEmail(USER_EMAIL);
    assert.ok(target !== null);
    // Se abre la sesion antes de bloquear el acceso (el bloqueo no revoca la sesion).
    const cookie = await login(USER_EMAIL, USER_PASSWORD);
    lock(target.id, 4, FUTURE);

    const list = await fixture.app.inject({
      method: 'GET',
      url: '/api/admin/accounts',
      headers: { cookie },
    });
    assert.equal(list.statusCode, 403);
    assert.equal(list.json<ErrorBody>().code, 'ADMIN_ACCESS_REQUIRED');

    const unlock = await fixture.app.inject({
      method: 'POST',
      url: `/api/admin/accounts/${target.id}/unlock`,
      headers: { cookie },
    });
    assert.equal(unlock.statusCode, 403);
    assert.equal(unlock.json<ErrorBody>().code, 'ADMIN_ACCESS_REQUIRED');

    const reset = await fixture.app.inject({
      method: 'POST',
      url: `/api/admin/accounts/${target.id}/reset-password`,
      headers: { cookie },
    });
    assert.equal(reset.statusCode, 403);
    assert.equal(reset.json<ErrorBody>().code, 'ADMIN_ACCESS_REQUIRED');

    // Nada cambio: sigue bloqueada y con la misma contrasena.
    const after = await fixture.users.findByEmail(USER_EMAIL);
    assert.equal(after?.failedAttempts, 4);
    assert.equal(after?.lockedUntil?.toISOString(), FUTURE);
    assert.equal(after?.passwordHash, `fake-hash:${USER_PASSWORD}`);
    assert.equal(after?.mustChangePassword, false);
  });

  it('desbloquea una cuenta bloqueada y vuelve a permitir el acceso (CL-20)', async () => {
    const target = await fixture.users.findByEmail(USER_EMAIL);
    assert.ok(target !== null);
    lock(target.id, 3, FUTURE);
    const cookie = await adminCookie();

    const response = await fixture.app.inject({
      method: 'POST',
      url: `/api/admin/accounts/${target.id}/unlock`,
      headers: { cookie },
    });

    assert.equal(response.statusCode, 204);
    assert.equal(response.body, '');

    const after = await fixture.users.findByEmail(USER_EMAIL);
    assert.equal(after?.failedAttempts, 0);
    assert.equal(after?.lockedUntil, null);

    // El acceso ya funciona y ademas reinicia de forma coherente el contador.
    await login(USER_EMAIL, USER_PASSWORD);
  });

  it('permite al administrador desbloquear su propia cuenta', async () => {
    const admin = await fixture.users.findByEmail(ADMIN_EMAIL);
    assert.ok(admin !== null);
    const cookie = await adminCookie();
    // Se bloquea el acceso despues de tener la sesion abierta (S-33).
    lock(admin.id, 4, FUTURE);

    const response = await fixture.app.inject({
      method: 'POST',
      url: `/api/admin/accounts/${admin.id}/unlock`,
      headers: { cookie },
    });

    assert.equal(response.statusCode, 204);
    const after = await fixture.users.findByEmail(ADMIN_EMAIL);
    assert.equal(after?.failedAttempts, 0);
    assert.equal(after?.lockedUntil, null);
    await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  });

  it('restablece la contrasena: temporal de un solo uso, cambio obligatorio e invalida sesiones', async () => {
    const target = await fixture.users.findByEmail(USER_EMAIL);
    assert.ok(target !== null);
    // Dos dispositivos con sesion abierta antes del restablecimiento.
    await login(USER_EMAIL, USER_PASSWORD);
    await login(USER_EMAIL, USER_PASSWORD);
    assert.equal(fixture.sessions.countForUser(target.id), 2);

    const cookie = await adminCookie();
    const response = await fixture.app.inject({
      method: 'POST',
      url: `/api/admin/accounts/${target.id}/reset-password`,
      headers: { cookie },
    });

    assert.equal(response.statusCode, 200);
    const temporary = response.json<{ temporaryPassword: string }>().temporaryPassword;
    assert.equal(typeof temporary, 'string');
    assert.ok(temporary.length >= 6);
    assert.notEqual(temporary, USER_PASSWORD);

    // La temporal se guarda hasheada; la cuenta queda pendiente de cambio y sin sesiones.
    const after = await fixture.users.findByEmail(USER_EMAIL);
    assert.equal(after?.passwordHash, `fake-hash:${temporary}`);
    assert.equal(after?.mustChangePassword, true);
    assert.equal(fixture.sessions.countForUser(target.id), 0);

    // La contrasena anterior deja de valer; la temporal permite entrar.
    const oldLogin = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: USER_EMAIL, password: USER_PASSWORD },
    });
    assert.equal(oldLogin.statusCode, 401);

    const tempLogin = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: USER_EMAIL, password: temporary },
    });
    assert.equal(tempLogin.statusCode, 200);
    assert.equal(tempLogin.json<{ mustChangePassword: boolean }>().mustChangePassword, true);
    const tempCookie = cookiePairFrom(tempLogin, fixture.cookieName);

    // Con la temporal pendiente no se accede a tareas (FP-13, S-30).
    const blocked = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks',
      headers: { cookie: tempCookie },
    });
    assert.equal(blocked.statusCode, 403);
    assert.equal(blocked.json<ErrorBody>().code, 'PASSWORD_CHANGE_REQUIRED');

    // Al cambiarla por una propia, la guarda deja pasar.
    const changed = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: { cookie: tempCookie },
      payload: { newPassword: 'propia-456' },
    });
    assert.equal(changed.statusCode, 204);
    const allowed = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks',
      headers: { cookie: tempCookie },
    });
    assert.equal(allowed.statusCode, 200);
  });

  it('el restablecimiento no altera el bloqueo de la cuenta (CL-28, P-20)', async () => {
    const target = await fixture.users.findByEmail(USER_EMAIL);
    assert.ok(target !== null);
    lock(target.id, 0, FUTURE);
    const cookie = await adminCookie();

    const response = await fixture.app.inject({
      method: 'POST',
      url: `/api/admin/accounts/${target.id}/reset-password`,
      headers: { cookie },
    });
    assert.equal(response.statusCode, 200);
    const temporary = response.json<{ temporaryPassword: string }>().temporaryPassword;

    const after = await fixture.users.findByEmail(USER_EMAIL);
    assert.equal(after?.lockedUntil?.toISOString(), FUTURE);
    assert.equal(after?.mustChangePassword, true);

    // Sigue bloqueada: ni siquiera la temporal entra hasta desbloquear.
    const lockedLogin = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: USER_EMAIL, password: temporary },
    });
    assert.equal(lockedLogin.statusCode, 423);
    assert.equal(lockedLogin.json<ErrorBody>().code, 'ACCOUNT_LOCKED');

    const unlock = await fixture.app.inject({
      method: 'POST',
      url: `/api/admin/accounts/${target.id}/unlock`,
      headers: { cookie },
    });
    assert.equal(unlock.statusCode, 204);

    const unlockedLogin = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: USER_EMAIL, password: temporary },
    });
    assert.equal(unlockedLogin.statusCode, 200);
    assert.equal(unlockedLogin.json<{ mustChangePassword: boolean }>().mustChangePassword, true);
  });

  it('responde 404 para una cuenta inexistente sin crear nada (FE-17, CL-29)', async () => {
    const cookie = await adminCookie();
    const missing = randomUUID();
    const usersBefore = fixture.users.size;

    const unlock = await fixture.app.inject({
      method: 'POST',
      url: `/api/admin/accounts/${missing}/unlock`,
      headers: { cookie },
    });
    assert.equal(unlock.statusCode, 404);
    assert.equal(unlock.json<ErrorBody>().code, 'ACCOUNT_NOT_FOUND');

    const reset = await fixture.app.inject({
      method: 'POST',
      url: `/api/admin/accounts/${missing}/reset-password`,
      headers: { cookie },
    });
    assert.equal(reset.statusCode, 404);
    assert.equal(reset.json<ErrorBody>().code, 'ACCOUNT_NOT_FOUND');

    assert.equal(fixture.users.size, usersBefore);
  });

  it('el administrador no accede a tareas ni a Hoy (FE-15, P-08)', async () => {
    const cookie = await adminCookie();

    const tasks = await fixture.app.inject({
      method: 'GET',
      url: '/api/tasks',
      headers: { cookie },
    });
    assert.equal(tasks.statusCode, 403);
    assert.equal(tasks.json<ErrorBody>().code, 'TASK_ACCESS_FORBIDDEN');

    const create = await fixture.app.inject({
      method: 'POST',
      url: '/api/tasks',
      headers: { cookie },
      payload: { title: 'no deberia crearse' },
    });
    assert.equal(create.statusCode, 403);
    assert.equal(create.json<ErrorBody>().code, 'TASK_ACCESS_FORBIDDEN');

    const today = await fixture.app.inject({
      method: 'GET',
      url: '/api/today?date=2026-11-12',
      headers: { cookie },
    });
    assert.equal(today.statusCode, 403);
    assert.equal(today.json<ErrorBody>().code, 'TASK_ACCESS_FORBIDDEN');
  });

  it('la contrasena temporal no aparece en los logs', async () => {
    const chunks: string[] = [];
    const logged = createTaskTestFixture(NOW, {
      level: 'info',
      stream: { write: (message: string) => void chunks.push(message) },
    });
    try {
      seedUser(logged.users, {
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        isAdmin: true,
      });
      seedUser(logged.users, { email: USER_EMAIL, password: USER_PASSWORD });
      const target = await logged.users.findByEmail(USER_EMAIL);
      assert.ok(target !== null);

      const loginResponse = await logged.app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
      });
      assert.equal(loginResponse.statusCode, 200);
      const cookie = cookiePairFrom(loginResponse, logged.cookieName);

      const reset = await logged.app.inject({
        method: 'POST',
        url: `/api/admin/accounts/${target.id}/reset-password`,
        headers: { cookie },
      });
      assert.equal(reset.statusCode, 200);
      const temporary = reset.json<{ temporaryPassword: string }>().temporaryPassword;

      const logs = chunks.join('');
      assert.ok(logs.length > 0, 'deberia haber al menos un log de peticion');
      assert.equal(logs.includes(temporary), false);
      assert.equal(logs.includes('temporaryPassword'), false);
      assert.equal(logs.includes('fake-hash'), false);
    } finally {
      await logged.app.close();
    }
  });
});
