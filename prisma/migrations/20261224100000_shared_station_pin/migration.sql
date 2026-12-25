-- Estacion compartida: solo agrega columnas; no modifica datos existentes.
ALTER TABLE `memberships`
  ADD COLUMN `pinHash` VARCHAR(191) NULL,
  ADD COLUMN `pinFailedCount` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `pinLockedUntil` DATETIME(3) NULL;

ALTER TABLE `organizations` ADD COLUMN `stationModeEnabled` BOOLEAN NOT NULL DEFAULT false;
