import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { createAuthTestFixture, type AuthTestFixture } from './support/in-memory.js';

/**
 * El contrato declara `additionalProperties: false` en los cuerpos de entrada
 * (decision 2026-11-14, `openapi.yaml`) para que no se cuelen campos como
 * `isAdmin`. Requiere `removeAdditional: false` en Ajv: con el valor por
 * defecto de Fastify los campos extra se descartarian en silencio.
 */
describe('auth: rechazo de propiedades no declaradas', () => {
  let fixture: AuthTestFixture;

  beforeEach(() => {
    fixture = createAuthTestFixture();
  });

  afterEach(async () => {
    await fixture.app.close();
  });

  it('register rechaza `isAdmin` con 400 y no crea la cuenta', async () => {
    const response = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'ana@example.local', password: 'secreto-123', isAdmin: true },
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().code, 'VALIDATION_ERROR');
    assert.deepEqual(
      response.json().fieldErrors.map((item: { field: string }) => item.field),
      ['isAdmin'],
    );
    assert.equal(fixture.users.size, 0);
  });

  it('login rechaza propiedades no declaradas con 400', async () => {
    const response = await fixture.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'ana@example.local', password: 'secreto-123', remember: true },
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().code, 'VALIDATION_ERROR');
    assert.deepEqual(
      response.json().fieldErrors.map((item: { field: string }) => item.field),
      ['remember'],
    );
  });
});
