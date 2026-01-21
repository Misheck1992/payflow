-- Migration: Create deduction_processing table
-- This script ensures the deduction_processing table exists with the correct structure

-- Check if table exists and create if it doesn't
CREATE TABLE IF NOT EXISTS `deduction_processing` (
  `id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT (uuid()),
  `institution_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `deduction_request_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `payroll_period_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `employee_id` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `scheduled_amount` decimal(15,2) NOT NULL,
  `actual_amount` decimal(15,2) DEFAULT NULL,
  `processing_status` enum('PENDING','APPROVED','PROCESSED','FAILED','CANCELLED') COLLATE utf8mb4_unicode_ci DEFAULT 'PENDING',
  `processing_date` timestamp NULL DEFAULT NULL,
  `failure_reason` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `processed_by` char(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `processed_by` (`processed_by`),
  KEY `idx_deduction_processing_institution` (`institution_id`),
  KEY `idx_deduction_processing_request` (`deduction_request_id`),
  KEY `idx_deduction_processing_period` (`payroll_period_id`),
  KEY `idx_deduction_processing_employee` (`employee_id`),
  KEY `idx_deduction_processing_status` (`processing_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add foreign key constraints if they don't exist
ALTER TABLE `deduction_processing`
  ADD CONSTRAINT `deduction_processing_ibfk_1` FOREIGN KEY (`institution_id`) REFERENCES `institutions` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `deduction_processing_ibfk_2` FOREIGN KEY (`deduction_request_id`) REFERENCES `deduction_requests` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `deduction_processing_ibfk_3` FOREIGN KEY (`payroll_period_id`) REFERENCES `payroll_periods` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `deduction_processing_ibfk_4` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `deduction_processing_ibfk_5` FOREIGN KEY (`processed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL;