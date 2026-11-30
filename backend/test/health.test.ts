import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { buildApp } from '../src/app.js';

describe('GET /api/health', () => {
  const app = buildApp();

  after(async () => {
    await app.close();
  });

  it('responde 200 con { status: "ok" }', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/health' });

    assert.equal(response.statusCode, 200);
    assert.match(response.headers['content-type'] ?? '', /application\/json/);
    assert.deepEqual(response.json(), { status: 'ok' });
  });

  it('no expone la configuracion ni datos de la base de datos', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/health' });
    const body = response.body;

    assert.deepEqual(Object.keys(response.json() as Record<string, unknown>), ['status']);
    assert.ok(!body.includes('mysql://'));
    assert.ok(!body.includes('DATABASE_URL'));
  });

  it('la ruta existe solo bajo el prefijo /api', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });
    assert.equal(response.statusCode, 404);
  });
});
