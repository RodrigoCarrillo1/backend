-- AlterTable
ALTER TABLE `Vehicle` ADD COLUMN `maintenanceIntervalKm` INTEGER NULL;

-- CreateTable
CREATE TABLE `MaintenanceService` (
    `id` VARCHAR(191) NOT NULL,
    `vehicleId` VARCHAR(191) NOT NULL,
    `serviceType` ENUM('OIL_CHANGE', 'FILTERS', 'BRAKES', 'TIRES', 'ALIGNMENT', 'GENERAL_INSPECTION', 'OTHER') NOT NULL,
    `customTypeLabel` VARCHAR(191) NULL,
    `performedAt` DATE NOT NULL,
    `mileageAtService` INTEGER NOT NULL,
    `cost` DECIMAL(10, 2) NULL,
    `provider` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `nextDueDate` DATE NULL,
    `nextDueMileage` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `MaintenanceService_vehicleId_performedAt_idx`(`vehicleId`, `performedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `MaintenanceService` ADD CONSTRAINT `MaintenanceService_vehicleId_fkey` FOREIGN KEY (`vehicleId`) REFERENCES `Vehicle`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
