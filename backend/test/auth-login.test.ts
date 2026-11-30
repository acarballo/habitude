import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { LOCK_DURATION_MS, MAX_FAILED_ATTEMPTS } from '../src/auth/service.js';
import {
  cookiePairFrom,
  createAuthTestFixture,
  seedUser,
  type AuthTestFixture,
} from './support/in-memory.js';

describe('POST /api/auth/login', () => {
  let fixture: AuthTestFixture;

  beforeEach(() => {
    fixture = createAuthTestFixture('2026-11-12T10:00:00.000Z');
    seedUser(fixture.users, { email: 'ana@example.local', password: 'secreto-123' });
  });

  afterEach(async () => {
    await fixture.app.close();
  });

  function login(email: string, password: string) {
    return fixture.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
  }

  it('abre sesion con las credenciales correctas', async () => {
    const response = await login('  Ana@Example.Local ', 'secreto-123');

    assert.equal(response.statusCode, 200);
    assert.equal(response.json().email, 'ana@example.local');
    assert.equal(response.json().isAdmin, false);
    assert.equal(fixture.sessions.size, 1);
    assert.doesNotThrow(() => cookiePairFrom(response, fixture.cookieName));
  });

  it('devuelve el mismo 401 generico para contrasena incorrecta y email inexistente', async () => {
    const wrongPassword = await login('ana@example.local', 'incorrecta');
    const unknownEmail = await login('nadie@example.local', 'incorrecta');

    assert.equal(wrongPassword.statusCode, 401);
    assert.equal(unknownEmail.statusCode, 401);
    assert.deepEqual(wrongPassword.json(), unknownEmail.json());
    assert.deepEqual(wrongPassword.json(), {
      code: 'INVALID_CREDENTIALS',
      message: 'Email o contrasena incorrectos.',
    });
  });

  it('cuenta un fallo solo si la cuenta existe', async () => {
    await login('ana@example.local', 'incorrecta');
    const existing = await fixture.users.findByEmail('ana@example.local');
    assert.equal(existing?.failedAttempts, 1);

    // Un email inexistente no crea estado ni cuenta.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await login('nadie@example.local', 'incorrecta');
      assert.equal(response.statusCode, 401);
    }
    assert.equal(fixture.users.size, 1);
  });

  it('bloquea la cuenta 15 minutos al quinto fallo y rechaza la contrasena correcta', async () => {
    for (let attempt = 1; attempt < MAX_FAILED_ATTEMPTS; attempt += 1) {
      const response = await login('ana@example.local', 'incorrecta');
      assert.equal(response.statusCode, 401);
    }

    const fifth = await login('ana@example.local', 'incorrecta');
    assert.equal(fifth.statusCode, 423);
    assert.equal(fifth.json().code, 'ACCOUNT_LOCKED');
    assert.equal(fifth.json().message, 'Cuenta bloqueada temporalmente.');
    assert.ok(!fifth.body.includes('15'), 'no debe revelar el tiempo restante');

    // Incluso con la contrasena correcta, el bloqueo impide entrar (S-22).
    const correctWhileLocked = await login('ana@example.local', 'secreto-123');
    assert.equal(correctWhileLocked.statusCode, 423);
    assert.equal(correctWhileLocked.json().code, 'ACCOUNT_LOCKED');

    const user = await fixture.users.findByEmail('ana@example.local');
    assert.equal(user?.failedAttempts, 0);
    assert.equal(
      user?.lockedUntil?.getTime(),
      new Date('2026-11-12T10:00:00.000Z').getTime() + LOCK_DURATION_MS,
    );
  });

  it('se desbloquea sola al pasar los 15 minutos y reinicia el contador', async () => {
    for (let attempt = 0; attempt < MAX_FAILED_ATTEMPTS; attempt += 1) {
      await login('ana@example.local', 'incorrecta');
    }
    assert.equal((await login('ana@example.local', 'secreto-123')).statusCode, 423);

    fixture.clock.advance(LOCK_DURATION_MS);
    const response = await login('ana@example.local', 'secreto-123');

    assert.equal(response.statusCode, 200);
    const user = await fixture.users.findByEmail('ana@example.local');
    assert.equal(user?.failedAttempts, 0);
    assert.equal(user?.lockedUntil, null);
  });

  it('reinicia el contador de fallos tras un acceso correcto', async () => {
    await login('ana@example.local', 'incorrecta');
    await login('ana@example.local', 'incorrecta');
    await login('ana@example.local', 'incorrecta');

    const success = await login('ana@example.local', 'secreto-123');
    assert.equal(success.statusCode, 200);

    const user = await fixture.users.findByEmail('ana@example.local');
    assert.equal(user?.failedAttempts, 0);

    // Un unico fallo posterior no bloquea.
    assert.equal((await login('ana@example.local', 'incorrecta')).statusCode, 401);
  });

  it('aplica el bloqueo tambien a la cuenta administradora (S-33)', async () => {
    const admin = seedUser(fixture.users, {
      id: '00000000-0000-4000-8000-000000000099',
      email: 'admin@example.local',
      password: 'secreto-admin',
      isAdmin: true,
    });
    assert.equal(admin.isAdmin, true);

    for (let attempt = 0; attempt < MAX_FAILED_ATTEMPTS; attempt += 1) {
      await login('admin@example.local', 'incorrecta');
    }
    const locked = await login('admin@example.local', 'secreto-admin');
    assert.equal(locked.statusCode, 423);
  });
});
