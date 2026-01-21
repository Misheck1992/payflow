-- Migration: Add is_reservation column to deduction_requests table
-- Date: 2025-09-19
-- Description: Add is_reservation column that stores 'Yes' or 'No' values

USE payflow;

-- Add is_reservation column to deduction_requests table
ALTER TABLE deduction_requests 
ADD COLUMN is_reservation ENUM('Yes', 'No') DEFAULT 'No' 
AFTER external_reference;

-- Add index for better query performance
CREATE INDEX idx_deduction_requests_reservation ON deduction_requests(is_reservation);

-- Verify the column was added
DESCRIBE deduction_requests;

-- Show sample data structure
SELECT 
    id, 
    request_number, 
    deduction_type, 
    amount, 
    is_reservation, 
    request_status 
FROM deduction_requests 
LIMIT 5;
