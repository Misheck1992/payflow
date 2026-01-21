-- Migration: Create batches table for tracking processing batches
-- Date: 2025-09-20
-- Description: Create batches table to track processing cycles

USE payflow;

-- Create batches table
CREATE TABLE IF NOT EXISTS `batches` (
  `id` int NOT NULL AUTO_INCREMENT,
  `batch_code` varchar(50) NOT NULL UNIQUE,
  `batch_name` varchar(200) NOT NULL,
  `status` enum('ACTIVE','USED','CANCELLED') NOT NULL DEFAULT 'ACTIVE',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `used_at` timestamp NULL DEFAULT NULL,
  `created_by` char(36) DEFAULT NULL,
  `description` text,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_batch_code` (`batch_code`),
  KEY `idx_batch_status` (`status`),
  KEY `idx_batch_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add batch_code column to deduction_files table
ALTER TABLE `deduction_files` 
ADD COLUMN `batch_code` varchar(50) DEFAULT NULL AFTER `comment`,
ADD KEY `idx_deduction_files_batch_code` (`batch_code`);

-- Add batch_code column to scheduled_deductions table
ALTER TABLE `scheduled_deductions` 
ADD COLUMN `batch_code` varchar(50) DEFAULT NULL AFTER `status`,
ADD KEY `idx_scheduled_deductions_batch_code` (`batch_code`);

-- Add batch_code column to deduction_processing table
ALTER TABLE `deduction_processing` 
ADD COLUMN `batch_code` varchar(50) DEFAULT NULL AFTER `financial_institution`,
ADD KEY `idx_deduction_processing_batch_code` (`batch_code`);

-- Create initial active batch
INSERT INTO `batches` (`batch_code`, `batch_name`, `status`, `description`) 
VALUES ('BATCH_001', 'Initial Processing Batch', 'ACTIVE', 'First processing batch for the system');

-- Verify tables
DESCRIBE batches;
SHOW COLUMNS FROM deduction_files LIKE 'batch_code';
SHOW COLUMNS FROM scheduled_deductions LIKE 'batch_code';
SHOW COLUMNS FROM deduction_processing LIKE 'batch_code';
