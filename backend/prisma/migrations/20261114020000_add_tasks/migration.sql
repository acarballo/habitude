-- Migracion de F-001 (Slice 3): tareas puntuales.
--
-- Compatible con MySQL 5.7 (desarrollo) y MariaDB 11.4 (produccion).
-- - `due_date` DATE: fecha de calendario sin hora (S-01).
-- - `completed_at` DATETIME(3): instante de cierre en UTC; NULL = pendiente (P-17).
-- - `version` base 1: concurrencia de ultima escritura (ADR-0004).
-- - Indices del diseno para el listado de pendientes y la vista Hoy (P-11).

-- CreateTable
CREATE TABLE `tasks` (
    `id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `title` VARCHAR(120) NOT NULL,
    `due_date` DATE NULL,
    `weight` TINYINT NOT NULL DEFAULT 3,
    `completed_at` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `tasks_pending_due_weight_idx`(`user_id`, `completed_at`, `due_date`, `weight`),
    INDEX `tasks_pending_due_idx`(`user_id`, `completed_at`, `due_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `tasks` ADD CONSTRAINT `tasks_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
