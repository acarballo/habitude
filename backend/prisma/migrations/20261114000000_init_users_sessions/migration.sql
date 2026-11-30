-- Migracion inicial de F-001 (Slice 2): cuentas y sesiones.
--
-- Compatible con MySQL 5.7 (desarrollo) y MariaDB 11.4 (produccion): no usa
-- SQL especifico de un motor. La columna generada `admin_slot` + UNIQUE
-- garantiza un unico administrador a nivel de base de datos (ADR-0006), ya que
-- MySQL/MariaDB no admiten indices parciales.

-- CreateTable
CREATE TABLE `users` (
    `id` CHAR(36) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `must_change_password` BOOLEAN NOT NULL DEFAULT false,
    `is_admin` BOOLEAN NOT NULL DEFAULT false,
    `failed_attempts` INTEGER NOT NULL DEFAULT 0,
    `locked_until` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Administrador unico (ADR-0006): `NULL` no colisiona entre filas y `1` solo
-- puede existir una vez, de modo que no puede haber dos cuentas `is_admin = 1`.
ALTER TABLE `users`
    ADD COLUMN `admin_slot` TINYINT
        GENERATED ALWAYS AS (IF(`is_admin` = 1, 1, NULL)) STORED;
CREATE UNIQUE INDEX `users_admin_slot_key` ON `users`(`admin_slot`);

-- CreateTable
CREATE TABLE `sessions` (
    `token_hash` CHAR(64) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `last_used_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `sessions_user_id_idx`(`user_id`),
    PRIMARY KEY (`token_hash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
