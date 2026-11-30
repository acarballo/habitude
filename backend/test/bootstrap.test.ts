import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ensureAdministrator } from '../src/bootstrap/admin.js';
import { fakePasswordHasher, InMemoryUserRepository, seedUser } from './support/in-memory.js';

function bootstrapOptions(
  users: InMemoryUserRepository,
  overrides: Partial<Parameters<typeof ensureAdministrator>[0]> = {},
): Parameters<typeof ensureAdministrator>[0] {
  return {
    users,
    passwordHasher: fakePasswordHasher,
    adminEmail: ' Admin@Example.Local ',
    ...overrides,
  };
}

describe('bootstrap del administrador', () => {
  it('crea el administrador una sola vez y normaliza el email', async () => {
    const users = new InMemoryUserRepository();

    const first = await ensureAdministrator(
      bootstrapOptions(users, { adminPassword: 'secreto-admin' }),
    );
    assert.equal(first.status, 'created');
    assert.equal(users.size, 1);

    const admin = await users.findAdministrator();
    assert.equal(admin?.email, 'admin@example.local');
    assert.equal(admin?.isAdmin, true);
    assert.equal(admin?.mustChangePassword, false);

    const second = await ensureAdministrator(
      bootstrapOptions(users, { adminPassword: 'otra-distinta' }),
    );
    assert.equal(second.status, 'already-provisioned');
    assert.equal(users.size, 1);
  });

  it('sin ADMIN_PASSWORD genera una temporal, la devuelve una vez y marca el cambio', async () => {
    const users = new InMemoryUserRepository();

    const result = await ensureAdministrator(bootstrapOptions(users));

    assert.equal(result.status, 'created-with-temporary-password');
    const temporaryPassword = result.temporaryPassword;
    assert.equal(typeof temporaryPassword, 'string');
    assert.ok((temporaryPassword ?? '').length >= 6);

    const admin = await users.findAdministrator();
    assert.equal(admin?.mustChangePassword, true);
    assert.equal(
      await fakePasswordHasher.verify(admin?.passwordHash ?? '', temporaryPassword ?? ''),
      true,
    );

    // Una segunda ejecucion no regenera ni revela nada.
    const second = await ensureAdministrator(bootstrapOptions(users));
    assert.equal(second.status, 'already-provisioned');
    assert.equal(second.temporaryPassword, undefined);
  });

  it('no promociona en silencio una cuenta normal que ocupe ADMIN_EMAIL', async () => {
    const users = new InMemoryUserRepository();
    seedUser(users, { email: 'admin@example.local', password: 'secreto-123' });

    const result = await ensureAdministrator(bootstrapOptions(users));

    assert.equal(result.status, 'email-conflict');
    assert.equal(await users.findAdministrator(), null);
    assert.equal(users.size, 1);
  });

  it('dos arranques concurrentes no crean dos administradores', async () => {
    const users = new InMemoryUserRepository();

    const results = await Promise.all([
      ensureAdministrator(bootstrapOptions(users, { adminPassword: 'secreto-admin' })),
      ensureAdministrator(bootstrapOptions(users, { adminPassword: 'secreto-admin' })),
    ]);

    const statuses = results.map((result) => result.status).sort();
    assert.deepEqual(statuses, ['already-provisioned', 'created']);
    assert.equal(users.size, 1);
  });
});
