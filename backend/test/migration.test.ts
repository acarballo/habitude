import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';

const MIGRATION_PATH = new URL(
  '../prisma/migrations/20261114000000_init_users_sessions/migration.sql',
  import.meta.url,
);
const TASKS_MIGRATION_PATH = new URL(
  '../prisma/migrations/20261114020000_add_tasks/migration.sql',
  import.meta.url,
);
const SCHEMA_PATH = new URL('../prisma/schema.prisma', import.meta.url);

async function migrationSql(): Promise<string> {
  return readFile(MIGRATION_PATH, 'utf8');
}

describe('migracion inicial de Prisma', () => {
  it('crea las tablas users y sessions', async () => {
    const sql = await migrationSql();

    assert.match(sql, /CREATE TABLE `users`/);
    assert.match(sql, /CREATE TABLE `sessions`/);
    assert.match(sql, /UNIQUE INDEX `users_email_key`\(`email`\)/);
    assert.match(
      sql,
      /FOREIGN KEY \(`user_id`\) REFERENCES `users`\(`id`\) ON DELETE CASCADE/,
    );
  });

  it('garantiza un unico administrador con columna generada + UNIQUE (ADR-0006)', async () => {
    const sql = await migrationSql();

    assert.match(
      sql,
      /`admin_slot` TINYINT\s+GENERATED ALWAYS AS \(IF\(`is_admin` = 1, 1, NULL\)\) STORED/,
    );
    assert.match(sql, /CREATE UNIQUE INDEX `users_admin_slot_key` ON `users`\(`admin_slot`\)/);
  });

  it('no usa sintaxis exclusiva de un motor (sin AUTOINCREMENT)', async () => {
    const sql = await migrationSql();

    assert.ok(!/AUTOINCREMENT/i.test(sql));
    assert.ok(!/IDENTITY/i.test(sql));
  });

  it('el esquema Prisma declara admin_slot para evitar drift en Prisma Migrate', async () => {
    const schema = await readFile(SCHEMA_PATH, 'utf8');

    assert.match(schema, /adminSlot\s+Unsupported\("TINYINT"\)\?\s+@unique/);
    assert.match(schema, /@@map\("users"\)/);
    assert.match(schema, /@@map\("sessions"\)/);
  });
});

describe('migracion de tareas (Slice 3)', () => {
  async function tasksMigrationSql(): Promise<string> {
    return readFile(TASKS_MIGRATION_PATH, 'utf8');
  }

  it('crea la tabla tasks con fecha DATE, peso TINYINT y version con default', async () => {
    const sql = await tasksMigrationSql();

    assert.match(sql, /CREATE TABLE `tasks`/);
    assert.match(sql, /`due_date` DATE NULL/);
    assert.match(sql, /`weight` TINYINT NOT NULL DEFAULT 3/);
    assert.match(sql, /`completed_at` DATETIME\(3\) NULL/);
    assert.match(sql, /`version` INTEGER NOT NULL DEFAULT 1/);
    assert.match(sql, /PRIMARY KEY \(`id`\)/);
  });

  it('declara los indices del diseno para pendientes y Hoy (P-11)', async () => {
    const sql = await tasksMigrationSql();

    assert.match(
      sql,
      /INDEX `tasks_pending_due_weight_idx`\(`user_id`, `completed_at`, `due_date`, `weight`\)/,
    );
    assert.match(
      sql,
      /INDEX `tasks_pending_due_idx`\(`user_id`, `completed_at`, `due_date`\)/,
    );
  });

  it('borra las tareas al eliminar la cuenta (FK en cascada, S-19)', async () => {
    const sql = await tasksMigrationSql();

    assert.match(
      sql,
      /FOREIGN KEY \(`user_id`\) REFERENCES `users`\(`id`\) ON DELETE CASCADE/,
    );
  });

  it('el esquema Prisma declara el modelo Task alineado con la migracion', async () => {
    const schema = await readFile(SCHEMA_PATH, 'utf8');

    assert.match(schema, /model Task \{/);
    assert.match(schema, /dueDate\s+DateTime\?\s+@map\("due_date"\)\s+@db\.Date/);
    assert.match(schema, /weight\s+Int\s+@default\(3\)\s+@db\.TinyInt/);
    assert.match(schema, /version\s+Int\s+@default\(1\)/);
    assert.match(schema, /@@map\("tasks"\)/);
  });
});
