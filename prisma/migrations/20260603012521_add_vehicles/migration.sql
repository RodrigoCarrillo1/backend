-- CreateTable
CREATE TABLE `Vehicle` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `brand` VARCHAR(191) NOT NULL,
    `model` VARCHAR(191) NOT NULL,
    `year` INTEGER NOT NULL,
    `trim` VARCHAR(191) NOT NULL,
    `color` VARCHAR(191) NOT NULL,
    `licensePlate` VARCHAR(191) NOT NULL,
    `vin` VARCHAR(191) NULL,
    `engineNumber` VARCHAR(191) NULL,
    `vehicleType` ENUM('SEDAN', 'SUV', 'PICKUP', 'MOTORCYCLE') NOT NULL,
    `fuelType` ENUM('GASOLINE', 'DIESEL', 'HYBRID', 'ELECTRIC') NOT NULL,
    `transmission` ENUM('MANUAL', 'AUTOMATIC') NOT NULL,
    `displacement` VARCHAR(191) NULL,
    `tankCapacityLiters` DECIMAL(6, 2) NULL,
    `currentMileage` INTEGER NOT NULL,
    `lastServiceDate` DATE NULL,
    `maintenanceFrequencyMonths` INTEGER NOT NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Vehicle_userId_idx`(`userId`),
    INDEX `Vehicle_userId_createdAt_idx`(`userId`, `createdAt`),
    UNIQUE INDEX `Vehicle_userId_licensePlate_key`(`userId`, `licensePlate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Vehicle` ADD CONSTRAINT `Vehicle_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
