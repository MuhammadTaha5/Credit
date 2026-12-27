-- AlterTable
ALTER TABLE `audit_logs` MODIFY `entity_type` ENUM('customer', 'credit', 'payment', 'balance_adjustment') NOT NULL;

-- CreateTable
CREATE TABLE `balance_adjustments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `customer_id` INTEGER NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `adjustment_date` DATE NOT NULL,
    `reason` VARCHAR(500) NOT NULL,
    `created_by` INTEGER NOT NULL,
    `created_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `idx_adjustment_customer_date`(`customer_id`, `adjustment_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `balance_adjustments` ADD CONSTRAINT `balance_adjustments_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
