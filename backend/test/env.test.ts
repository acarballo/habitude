import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  describeDatabaseTarget,
  EnvConfigError,
  loadEnvConfig,
  type EnvSource,
} from '../src/config/env.js';

const VALID_ENV: EnvSource = {
  DATABASE_URL: 'mysql://habitude_app:contrasena-de-prueba@localhost:3306/habitude',
  ADMIN_EMAIL: ' Admin@Example.Local ',
};

function expectConfigError(source: EnvSource): EnvConfigError {
  try {
    loadEnvConfig(source);
  } catch (error) {
    assert.ok(error instanceof EnvConfigError, 'se esperaba un EnvConfigError');
    return error;
  }
  assert.fail('se esperaba que loadEnvConfig lanzara EnvConfigError');
}

describe('loadEnvConfig', () => {
  it('falla con un mensaje claro si falta DATABASE_URL', () => {
    const error = expectConfigError({ ADMIN_EMAIL: 'admin@example.local' });
    assert.match(error.message, /DATABASE_URL es obligatoria/);
  });

  it('falla si falta ADMIN_EMAIL', () => {
    const error = expectConfigError({
      DATABASE_URL: 'mysql://habitude_app:contrasena-de-prueba@localhost:3306/habitude',
    });
    assert.match(error.message, /ADMIN_EMAIL es obligatoria/);
  });

  it('acepta valores validos y aplica los valores por defecto', () => {
    const config = loadEnvConfig(VALID_ENV);
    assert.equal(config.databaseUrl, VALID_ENV['DATABASE_URL']);
    assert.equal(config.adminEmail, 'admin@example.local');
    assert.equal(config.adminPassword, undefined);
    assert.equal(config.nodeEnv, 'development');
    assert.equal(config.host, '0.0.0.0');
    assert.equal(config.port, 3000);
    assert.equal(config.logLevel, 'info');
    assert.equal(config.sessionCookieName, 'session');
  });

  it('acepta valores explicitos de PORT, HOST, LOG_LEVEL, NODE_ENV y cookie', () => {
    const config = loadEnvConfig({
      ...VALID_ENV,
      PORT: '8080',
      HOST: '127.0.0.1',
      LOG_LEVEL: 'debug',
      NODE_ENV: 'production',
      SESSION_COOKIE_NAME: 'habitude_session',
      ADMIN_PASSWORD: 'contrasena-admin',
    });
    assert.equal(config.port, 8080);
    assert.equal(config.host, '127.0.0.1');
    assert.equal(config.logLevel, 'debug');
    assert.equal(config.nodeEnv, 'production');
    assert.equal(config.sessionCookieName, 'habitude_session');
    assert.equal(config.adminPassword, 'contrasena-admin');
  });

  it('rechaza un PORT fuera de rango', () => {
    const error = expectConfigError({ ...VALID_ENV, PORT: '70000' });
    assert.match(error.message, /PORT debe ser un numero entero/);
  });

  it('rechaza un LOG_LEVEL desconocido', () => {
    const error = expectConfigError({ ...VALID_ENV, LOG_LEVEL: 'verbose' });
    assert.match(error.message, /LOG_LEVEL debe ser uno de/);
  });

  it('rechaza un NODE_ENV desconocido', () => {
    const error = expectConfigError({ ...VALID_ENV, NODE_ENV: 'staging' });
    assert.match(error.message, /NODE_ENV debe ser uno de/);
  });

  it('rechaza una DATABASE_URL que no es mysql://', () => {
    const error = expectConfigError({
      ...VALID_ENV,
      DATABASE_URL: 'postgresql://usuario:contrasena-de-prueba@localhost:5432/habitude',
    });
    assert.match(error.message, /esquema mysql:\/\//);
  });

  it('rechaza ADMIN_PASSWORD fuera de los limites de longitud', () => {
    const error = expectConfigError({ ...VALID_ENV, ADMIN_PASSWORD: 'corta' });
    assert.match(error.message, /ADMIN_PASSWORD debe tener al menos 6 caracteres/);
  });

  it('no incluye valores sensibles en el mensaje de error', () => {
    const secret = 'contrasena-de-prueba';
    const error = expectConfigError({
      ...VALID_ENV,
      DATABASE_URL: `mysql://habitude_app:${secret}@localhost:3306/habitude`,
      PORT: 'no-es-un-numero',
    });
    assert.ok(error.message.includes('PORT'));
    assert.ok(!error.message.includes(secret), 'el mensaje no debe contener la contrasena');
    assert.ok(
      !error.message.includes('mysql://habitude_app'),
      'el mensaje no debe contener la DATABASE_URL',
    );
  });
});

describe('describeDatabaseTarget', () => {
  it('devuelve host, puerto y base sin credenciales', () => {
    const target = describeDatabaseTarget(
      'mysql://habitude_app:contrasena-de-prueba@localhost:3306/habitude',
    );
    assert.deepEqual(target, { host: 'localhost', port: 3306, database: 'habitude' });
    assert.ok(!JSON.stringify(target).includes('contrasena-de-prueba'));
  });

  it('usa el puerto por defecto 3306 si la URL no lo indica', () => {
    const target = describeDatabaseTarget('mysql://usuario:clave@db.local/habitude');
    assert.equal(target.port, 3306);
  });
});
