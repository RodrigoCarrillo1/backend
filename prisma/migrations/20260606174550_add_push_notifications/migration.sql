-- AlterTable
ALTER TABLE `MaintenanceService` ADD COLUMN `scheduledTime` VARCHAR(5) NULL;

-- CreateTable
CREATE TABLE `UserNotificationPreferences` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `reminderDaysAhead` INTEGER NOT NULL DEFAULT 7,
    `proximoKmThreshold` INTEGER NOT NULL DEFAULT 500,
    `pushEnabled` BOOLEAN NOT NULL DEFAULT false,
    `defaultNotificationTime` VARCHAR(5) NOT NULL DEFAULT '09:00',
    `hoursBeforeReminder` INTEGER NOT NULL DEFAULT 24,
    `timezone` VARCHAR(64) NOT NULL DEFAULT 'America/Mexico_City',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `UserNotificationPreferences_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PushToken` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `expoPushToken` VARCHAR(255) NOT NULL,
    `platform` ENUM('ios', 'android', 'web') NOT NULL,
    `deviceId` VARCHAR(191) NOT NULL,
    `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PushToken_expoPushToken_key`(`expoPushToken`),
    INDEX `PushToken_userId_idx`(`userId`),
    UNIQUE INDEX `PushToken_userId_deviceId_key`(`userId`, `deviceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NotificationDelivery` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `kind` ENUM('DAYS_BEFORE', 'HOURS_BEFORE', 'DUE') NOT NULL,
    `anchorReminderId` VARCHAR(191) NOT NULL,
    `anchorDate` DATE NOT NULL,
    `sentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `NotificationDelivery_userId_sentAt_idx`(`userId`, `sentAt`),
    UNIQUE INDEX `NotificationDelivery_userId_kind_anchorReminderId_key`(`userId`, `kind`, `anchorReminderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `UserNotificationPreferences` ADD CONSTRAINT `UserNotificationPreferences_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PushToken` ADD CONSTRAINT `PushToken_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NotificationDelivery` ADD CONSTRAINT `NotificationDelivery_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
