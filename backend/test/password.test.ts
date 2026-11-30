import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  argon2PasswordHasher,
  generateTemporaryPassword,
  PASSWORD_HASH_OPTIONS,
} from '../src/auth/password.js';

describe('hash de contrasenas (argon2id)', () => {
  it('usa argon2id con m=19456, t=2, p=1 y verifica correctamente', async () => {
    const passwordHash = await argon2PasswordHasher.hash('secreto-123');

    assert.match(passwordHash, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    assert.equal(await argon2PasswordHasher.verify(passwordHash, 'secreto-123'), true);
    assert.equal(await argon2PasswordHasher.verify(passwordHash, 'otra-cosa'), false);
  });

  it('devuelve false ante un hash invalido en lugar de lanzar', async () => {
    assert.equal(await argon2PasswordHasher.verify('no-es-un-hash', 'x'), false);
  });

  it('los parametros declarados son argon2id', () => {
    // argon2id = 2 en node-argon2.
    assert.equal(PASSWORD_HASH_OPTIONS.type, 2);
  });

  it('la contrasena temporal cumple el minimo y no se repite', () => {
    const first = generateTemporaryPassword();
    const second = generateTemporaryPassword();

    assert.ok(first.length >= 6);
    assert.notEqual(first, second);
  });
});
