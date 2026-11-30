import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  cookiePairFrom,
  createAuthTestFixture,
  type AuthTestFixture,
} from './support/in-memory.js';

describe('POST /api/auth/register', () => {
  let fixture: AuthTestFixture;

  beforeEach(() => {
    fixture = createAuthTestFixture();
  });

  afterEach(async () => {
    await fixture.app.close();
  });

  function register(payload: Record<string, unknown>) {
    return fixture.app.inject({ method: 'POST', url: '/api/auth/register', payload });
  }

  it('crea la cuenta, abre sesion y devuelve el usuario sin datos sensibles', async () => {
    const response = await register({ email: 'ana@example.local', password: 'secreto-123' });

    assert.equal(response.statusCode, 201);
    const body = response.json();
    assert.equal(typeof body.id, 'string');
    assert.equal(body.email, 'ana@example.local');
    assert.equal(body.isAdmin, false);
    assert.equal(body.mustChangePassword, false);
    assert.deepEqual(Object.keys(body).sort(), ['email', 'id', 'isAdmin', 'mustChangePassword']);
    assert.ok(!response.body.includes('passwordHash'));
    assert.ok(!response.body.includes('fake-hash'));
    assert.equal(fixture.sessions.size, 1);

    const setCookie = String(response.headers['set-cookie']);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.match(setCookie, /Path=\//);
    assert.ok(!/Secure/.test(setCookie), 'en red local HTTP no se marca Secure');
    assert.doesNotThrow(() => cookiePairFrom(response, fixture.cookieName));
  });

  it('normaliza el email a minusculas y sin espacios', async () => {
    const response = await register({ email: '  Ana@Example.Local ', password: 'secreto-123' });

    assert.equal(response.statusCode, 201);
    assert.equal(response.json().email, 'ana@example.local');
    assert.notEqual(await fixture.users.findByEmail('ana@example.local'), null);
  });

  it('rechaza un email duplicado sin distinguir mayusculas (409)', async () => {
    await register({ email: 'ana@example.local', password: 'secreto-123' });
    const response = await register({ email: 'ANA@example.local', password: 'otra-clave' });

    assert.equal(response.statusCode, 409);
    assert.equal(response.json().code, 'EMAIL_ALREADY_REGISTERED');
    assert.equal(fixture.users.size, 1);
  });

  it('nunca crea administradores por la via publica', async () => {
    await register({ email: 'ana@example.local', password: 'secreto-123' });
    const user = await fixture.users.findByEmail('ana@example.local');

    assert.equal(user?.isAdmin, false);
    assert.equal(await fixture.users.findAdministrator(), null);
  });

  it('rechaza un email con formato invalido con error de campo (400)', async () => {
    const response = await register({ email: 'no-es-un-email', password: 'secreto-123' });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().code, 'VALIDATION_ERROR');
    const fields = response.json().fieldErrors.map((item: { field: string }) => item.field);
    assert.deepEqual(fields, ['email']);
  });

  it('rechaza una contrasena de menos de 6 caracteres (400)', async () => {
    const response = await register({ email: 'ana@example.local', password: 'corta' });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().code, 'VALIDATION_ERROR');
    const fields = response.json().fieldErrors.map((item: { field: string }) => item.field);
    assert.deepEqual(fields, ['password']);
  });
});
