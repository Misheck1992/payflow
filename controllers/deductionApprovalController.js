const XLSX = require('xlsx');
const fs = require('fs');
const { validationResult } = require('express-validator');
const DeductionFile = require('../models/DeductionFile');
const DeductionProcessing = require('../models/DeductionProcessing');
const { executeQuery } = require('../config/database');
const { formatResponse, formatValidationErrors, sanitizeInput } = require('../utils/helpers');
const { v4: uuidv4 } = require('uuid');

// Approve deduction file and create payment transactions
const approveDeductionFile = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
            );
        }

        const { id } = req.params;
        const { approval_comment } = sanitizeInput(req.body);
        const approvedBy = req.user.id;
        const institutionId = req.user.institution_id;

        // Get the deduction file
        const deductionFile = await DeductionFile.findById(id);
        if (!deductionFile) {
            return res.status(404).json(
                formatResponse(false, 'Deduction file not found')
            );
        }

        // Check access permissions
        if (deductionFile.institution_id !== institutionId) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        // Check if already processed
        if (deductionFile.approval_status !== 'PENDING') {
            return res.status(400).json(
                formatResponse(false, `File already ${deductionFile.approval_status.toLowerCase()}`)
            );
        }

        // Read Excel file and process data
        const workbook = XLSX.readFile(deductionFile.file_path);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const data = XLSX.utils.sheet_to_json(worksheet);

        // Use a simple payroll period ID for now
        const payrollPeriodId = uuidv4();

        const processingRecords = [];
        const processingErrors = [];
        let processedCount = 0;
        let failedCount = 0;

        // Process each row in the Excel file
        for (let i = 0; i < data.length; i++) {
            const row = data[i];
            try {
                const requestNumber = row['Request Number']?.toString().trim();
                const employeeNumber = row['Employee Number']?.toString().trim();
                const amountStr = row['Amount (MWK)']?.toString().replace(/[,\s]/g, '');
                const amount = parseFloat(amountStr);

                if (!requestNumber || !employeeNumber || isNaN(amount) || amount <= 0) {
                    processingErrors.push(`Row ${i + 2}: Invalid data - Request Number, Employee Number, or Amount`);
                    failedCount++;
                    continue;
                }

                // Find the deduction request
                const requestQuery = `
                    SELECT dr.id, dr.employee_id, dr.institution_id
                    FROM deduction_requests dr
                    LEFT JOIN employees e ON dr.employee_id = e.id
                    WHERE dr.request_number = ? 
                    AND e.employee_number = ?
                    AND dr.employer_institution_id = ?
                    AND dr.request_status = 'APPROVED'
                `;
                
                const requestResults = await executeQuery(requestQuery, [requestNumber, employeeNumber, institutionId]);
                
                if (requestResults.length === 0) {
                    processingErrors.push(`Row ${i + 2}: Deduction request not found or not approved - ${requestNumber} for employee ${employeeNumber}`);
                    failedCount++;
                    continue;
                }

                const request = requestResults[0];

                // Create processing record
                const processingRecord = {
                    id: uuidv4(),
                    institution_id: institutionId,
                    deduction_request_id: request.id,
                    payroll_period_id: payrollPeriodId,
                    employee_id: request.employee_id,
                    scheduled_amount: amount,
                    actual_amount: amount,
                    processing_status: 'PROCESSED',
                    processing_date: new Date(),
                    processed_by: approvedBy
                };

                processingRecords.push(processingRecord);
                processedCount++;

            } catch (error) {
                processingErrors.push(`Row ${i + 2}: Processing error - ${error.message}`);
                failedCount++;
            }
        }

        // Create processing records in batch
        if (processingRecords.length > 0) {
            await DeductionProcessing.createBatch(processingRecords);
        }

        // Update deduction file status
        await deductionFile.approve(approvedBy, approval_comment);
        
        // Update processed and failed counts
        const updateCountsQuery = `
            UPDATE deduction_files 
            SET processed_records = ?, failed_records = ?, file_status = 'PROCESSED'
            WHERE id = ?
        `;
        await executeQuery(updateCountsQuery, [processedCount, failedCount, id]);

        res.json(
            formatResponse(true, 'Deduction file approved and processed successfully', {
                file_id: id,
                processed_records: processedCount,
                failed_records: failedCount,
                total_amount_processed: processingRecords.reduce((sum, record) => sum + parseFloat(record.actual_amount), 0),
                processing_errors: processingErrors.length > 0 ? processingErrors.slice(0, 10) : [], // Show first 10 errors
                payment_transactions_created: processingRecords.length
            })
        );

    } catch (error) {
        console.error('Approve deduction file error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to approve deduction file', null, [error.message])
        );
    }
};

// Reject deduction file
const rejectDeductionFile = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
            );
        }

        const { id } = req.params;
        const { rejection_reason } = sanitizeInput(req.body);
        const rejectedBy = req.user.id;
        const institutionId = req.user.institution_id;

        if (!rejection_reason) {
            return res.status(400).json(
                formatResponse(false, 'Rejection reason is required')
            );
        }

        // Get the deduction file
        const deductionFile = await DeductionFile.findById(id);
        if (!deductionFile) {
            return res.status(404).json(
                formatResponse(false, 'Deduction file not found')
            );
        }

        // Check access permissions
        if (deductionFile.institution_id !== institutionId) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        // Check if already processed
        if (deductionFile.approval_status !== 'PENDING') {
            return res.status(400).json(
                formatResponse(false, `File already ${deductionFile.approval_status.toLowerCase()}`)
            );
        }

        // Reject the file
        await deductionFile.reject(rejectedBy, rejection_reason);

        res.json(
            formatResponse(true, 'Deduction file rejected successfully', {
                file_id: id,
                rejection_reason: rejection_reason,
                rejected_by: rejectedBy
            })
        );

    } catch (error) {
        console.error('Reject deduction file error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to reject deduction file', null, [error.message])
        );
    }
};

// Get payment transactions (deduction processing records)
const getPaymentTransactions = async (req, res) => {
    try {
        const institutionId = req.user.institution_id;
        const { processing_status, employee_id, limit = 50 } = req.query;

        const filters = { limit: parseInt(limit) };
        if (processing_status) filters.processing_status = processing_status;
        if (employee_id) filters.employee_id = employee_id;

        const transactions = await DeductionProcessing.findByInstitution(institutionId, filters);

        res.json(
            formatResponse(true, 'Payment transactions retrieved successfully', {
                transactions: transactions.map(transaction => transaction.toJSON())
            })
        );

    } catch (error) {
        console.error('Get payment transactions error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to get payment transactions', null, [error.message])
        );
    }
};

module.exports = {
    approveDeductionFile,
    rejectDeductionFile,
    getPaymentTransactions
};
