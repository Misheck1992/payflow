const { executeQuery } = require('../config/database');
const { formatResponse } = require('../utils/helpers');
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const Batch = require('../models/Batch');

// Get payment cut-off day from system settings
const getPaymentCutoffDay = async () => {
    try {
        const query = `
            SELECT setting_value FROM system_settings
            WHERE setting_key = 'payment_cutoff_day'
            AND institution_id IS NULL
        `;
        const results = await executeQuery(query);
        return results.length > 0 ? parseInt(results[0].setting_value) : 20; // Default to 20th
    } catch (error) {
        console.error('Error getting payment cut-off day:', error);
        return 20; // Default fallback
    }
};

// Calculate cut-off date for current month
const getCurrentCutoffDate = async () => {
    const cutoffDay = await getPaymentCutoffDay();
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth(); // 0-based

    // Create cut-off date for current month
    const cutoffDate = new Date(year, month, cutoffDay, 23, 59, 59, 999);

    return cutoffDate;
};

// Generate Excel file for employer's deduction requests
const generateEmployerDeductionFile = async (employerInstitutionId, cutoffDate, paymentPeriod) => {
    try {
        // Get employer details
        const employerQuery = `
            SELECT institution_name, institution_code
            FROM institutions
            WHERE id = ?
        `;
        const employerResults = await executeQuery(employerQuery, [employerInstitutionId]);

        if (employerResults.length === 0) {
            throw new Error(`Employer institution not found: ${employerInstitutionId}`);
        }

        const employer = employerResults[0];

        // Get deduction requests for this employer up to cut-off date
        const deductionQuery = `
            SELECT
                dr.request_number,
                e.employee_number,
                CONCAT(e.first_name, ' ', COALESCE(e.middle_name, ''), ' ', e.last_name) as employee_name,
                dr.deduction_type,
                dr.amount,
                dr.start_date,
                dr.end_date,
                dr.number_of_installments,
                dr.remaining_installments,
                dr.request_status,
                dr.is_reservation,
                dr.reason,
                dr.external_reference,
                ri.institution_name as requester_name,
                dr.requested_at,
                dr.approved_at
            FROM deduction_requests dr
            LEFT JOIN employees e ON dr.employee_id = e.id
            LEFT JOIN institutions ri ON dr.institution_id = ri.id
            WHERE dr.employer_institution_id = ?
                AND dr.request_status = 'APPROVED'
                AND dr.requested_at <= ?
                AND (dr.remaining_installments > 0 OR dr.remaining_installments IS NULL)
            ORDER BY dr.requested_at ASC
        `;

        const deductions = await executeQuery(deductionQuery, [employerInstitutionId, cutoffDate]);

        if (deductions.length === 0) {
            return null; // No deductions for this employer
        }

        // Create Excel workbook
        const workbook = XLSX.utils.book_new();

        // Prepare data for Excel
        const excelData = deductions.map(deduction => ({
            'Request Number': deduction.request_number,
            'Employee Number': deduction.employee_number,
            'Employee Name': deduction.employee_name,
            'Deduction Type': deduction.deduction_type,
            'Amount (MWK)': deduction.amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','),
            'Invoice Date': deduction.start_date,
            'End Date': deduction.end_date || '',
            'Installments': deduction.number_of_installments || '',
            'Remaining': deduction.remaining_installments || '',
            'Status': deduction.request_status,
            'Is Reservation': deduction.is_reservation,
            'Reason': deduction.reason || '',
            'External Reference': deduction.external_reference || '',
            'Requester': deduction.requester_name,
            'Requested Date': deduction.requested_at,
            'Approved Date': deduction.approved_at
        }));

        // Create worksheet
        const worksheet = XLSX.utils.json_to_sheet(excelData);

        // Auto-size columns
        const colWidths = [
            { wch: 15 }, // Request Number
            { wch: 15 }, // Employee Number
            { wch: 25 }, // Employee Name
            { wch: 20 }, // Deduction Type
            { wch: 15 }, // Amount
            { wch: 12 }, // Invoice Date
            { wch: 12 }, // End Date
            { wch: 12 }, // Installments
            { wch: 12 }, // Remaining
            { wch: 10 }, // Status
            { wch: 12 }, // Is Reservation
            { wch: 20 }, // Reason
            { wch: 15 }, // External Reference
            { wch: 20 }, // Requester
            { wch: 20 }, // Requested Date
            { wch: 20 }  // Approved Date
        ];
        worksheet['!cols'] = colWidths;

        // Add worksheet to workbook
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Deduction Requests');

        // Generate filename
        const cleanInstitutionName = employer.institution_name
            .replace(/[^a-zA-Z0-9]/g, '_')
            .replace(/_+/g, '_')
            .replace(/^_|_$/g, '')
            .substring(0, 20);

        const filename = `scheduled_deductions_${cleanInstitutionName}_${paymentPeriod.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.xlsx`;

        // Ensure uploads directory exists
        const uploadsDir = path.join(__dirname, '../uploads/scheduled_deductions');
        if (!fs.existsSync(uploadsDir)) {
            fs.mkdirSync(uploadsDir, { recursive: true });
        }

        // Write file
        const filePath = path.join(uploadsDir, filename);
        XLSX.writeFile(workbook, filePath);

        return {
            filename: filename,
            employer_name: employer.institution_name,
            employer_code: employer.institution_code,
            records_count: deductions.length,
            total_amount: deductions.reduce((sum, d) => sum + parseFloat(d.amount), 0),
            file_path: filePath
        };

    } catch (error) {
        console.error(`Error generating file for employer ${employerInstitutionId}:`, error);
        throw error;
    }
};

// Main scheduled processing function (to be called by cron job)
const processScheduledDeductions = async (req, res) => {
    try {
        console.log('🕐 Starting scheduled deductions processing...');

        // Check if there's an active batch
        const activeBatch = await Batch.getActiveBatch();
        if (!activeBatch) {
            return res.status(400).json(
                formatResponse(false, 'No active batch found. Please create an active batch first.')
            );
        }

        console.log(`📦 Using active batch: ${activeBatch.batch_code} - ${activeBatch.batch_name}`);

        // Get cut-off date
        const cutoffDate = await getCurrentCutoffDate();
        const paymentPeriod = `${cutoffDate.getFullYear()}-${String(cutoffDate.getMonth() + 1).padStart(2, '0')}`;

        console.log(`📅 Processing period: ${paymentPeriod}, Cut-off date: ${cutoffDate.toISOString()}`);

        // Get all employer institutions that have deduction requests
        const employersQuery = `
            SELECT DISTINCT dr.employer_institution_id, i.institution_name
            FROM deduction_requests dr
            LEFT JOIN institutions i ON dr.employer_institution_id = i.id
            WHERE dr.request_status = 'APPROVED'
                AND dr.requested_at <= ?
                AND (dr.remaining_installments > 0 OR dr.remaining_installments IS NULL)
                AND i.institution_type = 'EMPLOYER'
        `;

        const employers = await executeQuery(employersQuery, [cutoffDate]);
        console.log(`🏢 Found ${employers.length} employers with deduction requests`);

        const processedFiles = [];
        const errors = [];

        // Process each employer
        for (const employer of employers) {
            try {
                const fileInfo = await generateEmployerDeductionFile(
                    employer.employer_institution_id,
                    cutoffDate,
                    paymentPeriod
                );

                if (fileInfo) {
                    // Save to scheduled_deductions table with batch_code
                    const insertQuery = `
                        INSERT INTO scheduled_deductions (
                            institution, file_name, payment_period, status, batch_code
                        ) VALUES (?, ?, ?, 'Active', ?)
                    `;

                    await executeQuery(insertQuery, [
                        employer.employer_institution_id,
                        fileInfo.filename,
                        paymentPeriod,
                        activeBatch.batch_code
                    ]);

                    processedFiles.push({
                        employer_id: employer.employer_institution_id,
                        employer_name: employer.institution_name,
                        filename: fileInfo.filename,
                        records_count: fileInfo.records_count,
                        total_amount: fileInfo.total_amount
                    });

                    console.log(`✅ Generated file for ${employer.institution_name}: ${fileInfo.filename}`);
                }
            } catch (error) {
                console.error(`❌ Error processing employer ${employer.institution_name}:`, error);
                errors.push({
                    employer_id: employer.employer_institution_id,
                    employer_name: employer.institution_name,
                    error: error.message
                });
            }
        }

        const result = {
            success: true,
            payment_period: paymentPeriod,
            cutoff_date: cutoffDate.toISOString(),
            total_employers: employers.length,
            files_generated: processedFiles.length,
            processed_files: processedFiles,
            errors: errors,
            summary: {
                total_files: processedFiles.length,
                total_records: processedFiles.reduce((sum, f) => sum + f.records_count, 0),
                total_amount: processedFiles.reduce((sum, f) => sum + f.total_amount, 0)
            }
        };

        console.log('🎉 Scheduled processing completed:', result.summary);

        res.json(formatResponse(true, 'Scheduled deductions processing completed', result));

    } catch (error) {
        console.error('Scheduled processing error:', error);
        res.status(500).json(formatResponse(false, 'Scheduled processing failed', null, [error.message]));
    }
};

// Get available scheduled deduction files for an employer
const getScheduledDeductionFiles = async (req, res) => {
    try {
        const institutionId = req.user.institution_id;

        const query = `
            SELECT
                scheduled_deduction_id,
                file_name,
                payment_period,
                status,
                generated_on
            FROM scheduled_deductions
            WHERE institution = ?
                AND status = 'Active'
            ORDER BY generated_on DESC
            LIMIT 10
        `;

        const files = await executeQuery(query, [institutionId]);

        res.json(formatResponse(true, 'Scheduled deduction files retrieved', {
            files: files.map(file => ({
                id: file.scheduled_deduction_id,
                filename: file.file_name,
                payment_period: file.payment_period,
                status: file.status,
                generated_on: file.generated_on,
                download_url: `/api/deduction-processing/scheduled/download/${file.file_name}`
            }))
        }));

    } catch (error) {
        console.error('Get scheduled files error:', error);
        res.status(500).json(formatResponse(false, 'Failed to get scheduled files', null, [error.message]));
    }
};

// Download scheduled deduction file
const downloadScheduledDeductionFile = async (req, res) => {
    try {
        const { filename } = req.params;
        const institutionId = req.user.institution_id;

        // Verify user has access to this file
        const verifyQuery = `
            SELECT file_name FROM scheduled_deductions
            WHERE file_name = ? AND institution = ? AND status = 'Active'
        `;
        const verification = await executeQuery(verifyQuery, [filename, institutionId]);

        if (verification.length === 0) {
            return res.status(404).json(formatResponse(false, 'File not found or access denied'));
        }

        // Build file path
        const filePath = path.join(__dirname, '../uploads/scheduled_deductions', filename);

        // Check if file exists
        if (!fs.existsSync(filePath)) {
            return res.status(404).json(formatResponse(false, 'File not found on disk'));
        }

        // Set headers for download
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        // Send file
        res.sendFile(filePath);

    } catch (error) {
        console.error('Download scheduled file error:', error);
        res.status(500).json(formatResponse(false, 'Failed to download file', null, [error.message]));
    }
};

// Approve scheduled deduction and process the file
const approveScheduledDeduction = async (req, res) => {
    try {
        const { id } = req.params;
        const institutionId = req.user.institution_id;
        const uploadedBy = req.user.id;

        // Verify the scheduled deduction exists and belongs to the institution
        const verifyQuery = `
            SELECT scheduled_deduction_id, status, institution, file_name, payment_period, batch_code
            FROM scheduled_deductions
            WHERE scheduled_deduction_id = ? AND institution = ?
        `;
        const verification = await executeQuery(verifyQuery, [id, institutionId]);

        if (verification.length === 0) {
            return res.status(404).json(
                formatResponse(false, 'Scheduled deduction not found or access denied')
            );
        }

        const scheduledDeduction = verification[0];

        // Check if already approved
        if (scheduledDeduction.status === 'Approved') {
            return res.status(400).json(
                formatResponse(false, 'Scheduled deduction is already approved')
            );
        }

        // Check if elapsed
        if (scheduledDeduction.status === 'Elapsed') {
            return res.status(400).json(
                formatResponse(false, 'Cannot approve elapsed scheduled deduction')
            );
        }

        // Get the file from scheduled_deductions folder
        const scheduledFilePath = path.join(__dirname, '../uploads/scheduled_deductions', scheduledDeduction.file_name);

        // Check if file exists
        if (!fs.existsSync(scheduledFilePath)) {
            return res.status(404).json(
                formatResponse(false, 'Scheduled deduction file not found on disk')
            );
        }

        // Read and validate Excel file
        const workbook = XLSX.readFile(scheduledFilePath);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const data = XLSX.utils.sheet_to_json(worksheet);

        if (data.length === 0) {
            return res.status(400).json(
                formatResponse(false, 'Excel file is empty or has no valid data')
            );
        }

        // Validate required columns
        const requiredColumns = ['Request Number', 'Employee Number', 'Amount (MWK)'];
        const firstRow = data[0];
        const missingColumns = requiredColumns.filter(col => !(col in firstRow));

        if (missingColumns.length > 0) {
            return res.status(400).json(
                formatResponse(false, `Missing required columns: ${missingColumns.join(', ')}`)
            );
        }

        // Calculate totals
        let totalAmount = 0;
        let validRecords = 0;

        for (const row of data) {
            const amountStr = row['Amount (MWK)']?.toString().replace(/[,\s]/g, '');
            const amount = parseFloat(amountStr);

            if (!isNaN(amount) && amount > 0) {
                totalAmount += amount;
                validRecords++;
            }
        }

        if (validRecords === 0) {
            return res.status(400).json(
                formatResponse(false, 'No valid records found in the file')
            );
        }

        // Copy file to deduction-files folder
        const deductionFilesDir = path.join(__dirname, '../uploads/deduction-files');
        if (!fs.existsSync(deductionFilesDir)) {
            fs.mkdirSync(deductionFilesDir, { recursive: true });
        }

        // Create new filename for deduction-files
        const timestamp = Date.now();
        const newFilename = `deduction_approved_${scheduledDeduction.payment_period}_${timestamp}.xlsx`;
        const newFilePath = path.join(deductionFilesDir, newFilename);

        // Copy the file
        fs.copyFileSync(scheduledFilePath, newFilePath);

        // Create deduction file record (approved_by null so it appears as "uploaded" awaiting super-admin approval)
        const DeductionFile = require('../models/DeductionFile');
        const deductionFile = new DeductionFile({
            institution_id: institutionId,
            file: newFilename,
            total_invoice: totalAmount,
            approved_by: '', // Empty so it appears as "uploaded" status awaiting super-admin approval
            comment: `Auto-created from approved scheduled deduction by employer (${validRecords} records, ${totalAmount.toFixed(2)} MWK)`,
            batch_code: scheduledDeduction.batch_code || null
        });

        console.log('💾 Saving deduction file:', {
            institution_id: institutionId,
            file: newFilename,
            total_invoice: totalAmount,
            batch_code: scheduledDeduction.batch_code,
            approved_by: ''
        });

        await deductionFile.save();
        console.log('✅ Deduction file saved with ID:', deductionFile.deduction_file_id);

        // Automatically trigger the super-admin approval process
        console.log('🚀 Starting automatic approval process...');

        // Update deduction file to "approved" status
        const approveFileQuery = `
            UPDATE deduction_files
            SET approved_by = ?, approved_on = NOW(), comment = ?
            WHERE deduction_file_id = ?
        `;

        await executeQuery(approveFileQuery, [
            'SYSTEM',
            `Auto-approved from scheduled deduction approval by employer (${validRecords} records, ${totalAmount.toFixed(2)} MWK)`,
            deductionFile.deduction_file_id
        ]);
        console.log('✅ Deduction file marked as approved');

        // Import helper functions from superAdminDeductionController
        const DeductionProcessing = require('../models/DeductionProcessing');
        const Batch = require('../models/Batch');

        // Create processing records from the approved file
        let processingResult = null;
        try {
            // Read Excel file again for processing
            const workbookForProcessing = XLSX.readFile(scheduledFilePath);
            const sheetNameForProcessing = workbookForProcessing.SheetNames[0];
            const worksheetForProcessing = workbookForProcessing.Sheets[sheetNameForProcessing];
            const dataForProcessing = XLSX.utils.sheet_to_json(worksheetForProcessing);

            console.log(`🔄 Processing ${dataForProcessing.length} rows from Excel file`);

            const processingRecords = [];
            const errors = [];

            for (let i = 0; i < dataForProcessing.length; i++) {
                const row = dataForProcessing[i];
                const rowNumber = i + 2;

                try {
                    const requestNumber = row['Request Number']?.toString().trim();
                    const employeeNumber = row['Employee Number']?.toString().trim();
                    const amountStr = row['Amount (MWK)']?.toString().replace(/[,\s]/g, '');
                    const amount = parseFloat(amountStr);

                    if (!requestNumber) {
                        errors.push(`Row ${rowNumber}: Missing Request Number`);
                        continue;
                    }

                    if (!employeeNumber) {
                        errors.push(`Row ${rowNumber}: Missing Employee Number`);
                        continue;
                    }

                    if (isNaN(amount) || amount <= 0) {
                        errors.push(`Row ${rowNumber}: Invalid amount`);
                        continue;
                    }

                    // Get deduction request details
                    const deductionRequestQuery = `
                        SELECT
                            dr.id as deduction_request_id,
                            dr.employee_id,
                            dr.employer_institution_id,
                            dr.institution_id,
                            e.employee_number
                        FROM deduction_requests dr
                        LEFT JOIN employees e ON dr.employee_id = e.id
                        WHERE dr.request_number = ? AND e.employee_number = ?
                    `;

                    const deductionResults = await executeQuery(deductionRequestQuery, [requestNumber, employeeNumber]);

                    if (deductionResults.length === 0) {
                        errors.push(`Row ${rowNumber}: Deduction request not found for Request Number ${requestNumber} and Employee Number ${employeeNumber}`);
                        continue;
                    }

                    const deductionRequest = deductionResults[0];

                    // Check for existing processing record
                    const existingQuery = `
                        SELECT id FROM deduction_processing
                        WHERE deduction_request_id = ? AND batch_code = ?
                    `;
                    const existingResults = await executeQuery(existingQuery, [
                        deductionRequest.deduction_request_id,
                        scheduledDeduction.batch_code
                    ]);

                    if (existingResults.length > 0) {
                        errors.push(`Row ${rowNumber}: Processing record already exists for Request Number ${requestNumber}`);
                        continue;
                    }

                    // Create processing record
                    const processingRecord = {
                        id: uuidv4(),
                        institution_id: deductionRequest.employer_institution_id,
                        deduction_request_id: deductionRequest.deduction_request_id,
                        payroll_period_id: null,
                        employee_id: deductionRequest.employee_id,
                        scheduled_amount: amount,
                        actual_amount: amount,
                        processing_status: 'APPROVED',
                        processing_date: new Date(),
                        processed_by: 'SYSTEM',
                        financial_institution: deductionRequest.institution_id,
                        batch_code: scheduledDeduction.batch_code
                    };

                    processingRecords.push(processingRecord);

                } catch (rowError) {
                    errors.push(`Row ${rowNumber}: ${rowError.message}`);
                }
            }

            console.log(`📊 Processing Summary: ${processingRecords.length} valid, ${errors.length} errors`);

            // Insert processing records
            if (processingRecords.length > 0) {
                await DeductionProcessing.createBatch(processingRecords);
                console.log(`✅ Successfully created ${processingRecords.length} processing records`);
            }

            processingResult = {
                success: true,
                records_created: processingRecords.length,
                total_rows_processed: dataForProcessing.length,
                errors: errors,
                processing_records: processingRecords
            };

        } catch (processingError) {
            console.error('❌ Error creating processing records:', processingError);
            processingResult = {
                success: false,
                error: processingError.message,
                records_created: 0,
                errors: [processingError.message]
            };
        }

        // Handle batch processing and SACCO file generation
        let batchProcessingResult = null;
        if (scheduledDeduction.batch_code && processingResult && processingResult.success && processingResult.records_created > 0) {
            try {
                console.log(`📦 Processing batch operations for batch: ${scheduledDeduction.batch_code}`);

                // Mark current batch as used
                await Batch.markAsUsed(scheduledDeduction.batch_code, new Date());
                console.log(`✅ Marked batch ${scheduledDeduction.batch_code} as USED`);

                // Create next batch
                const nextBatch = await Batch.createNextBatch('SYSTEM');
                console.log(`🆕 Created next batch: ${nextBatch.batch_code} - ${nextBatch.batch_name}`);

                // Generate SACCO payment files
                const generateSaccoPaymentFiles = async (processingRecords, batchCode) => {
                    // Group processing records by financial institution (SACCO)
                    const saccoGroups = {};

                    for (const record of processingRecords) {
                        const saccoId = record.financial_institution;
                        const employerId = record.institution_id;

                        if (!saccoId) continue;

                        if (!saccoGroups[saccoId]) {
                            saccoGroups[saccoId] = {};
                        }

                        if (!saccoGroups[saccoId][employerId]) {
                            saccoGroups[saccoId][employerId] = [];
                        }

                        saccoGroups[saccoId][employerId].push(record);
                    }

                    const generatedFiles = [];
                    const employerPaymentDir = path.join(__dirname, '../uploads/employer-payments');

                    if (!fs.existsSync(employerPaymentDir)) {
                        fs.mkdirSync(employerPaymentDir, { recursive: true });
                    }

                    const EmployerPayment = require('../models/EmployerPayment');

                    for (const [saccoId, employerGroups] of Object.entries(saccoGroups)) {
                        const saccoQuery = `SELECT institution_name, institution_code FROM institutions WHERE id = ?`;
                        const saccoResults = await executeQuery(saccoQuery, [saccoId]);

                        if (saccoResults.length === 0) continue;

                        const sacco = saccoResults[0];

                        for (const [employerId, records] of Object.entries(employerGroups)) {
                            const employerQuery = `SELECT institution_name, institution_code FROM institutions WHERE id = ?`;
                            const employerResults = await executeQuery(employerQuery, [employerId]);

                            if (employerResults.length === 0) continue;

                            const employer = employerResults[0];

                            const detailQuery = `
                                SELECT
                                    dp.id,
                                    dp.scheduled_amount,
                                    dp.actual_amount,
                                    dp.processing_date,
                                    e.employee_number,
                                    CONCAT(e.first_name, ' ', COALESCE(e.middle_name, ''), ' ', e.last_name) as employee_name,
                                    dr.request_number,
                                    dr.deduction_type,
                                    dr.external_reference,
                                    dr.reason
                                FROM deduction_processing dp
                                LEFT JOIN employees e ON dp.employee_id = e.id
                                LEFT JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
                                WHERE dp.financial_institution = ?
                                    AND dp.institution_id = ?
                                    AND dp.batch_code = ?
                                ORDER BY e.employee_number ASC
                            `;

                            const detailRecords = await executeQuery(detailQuery, [saccoId, employerId, batchCode]);

                            if (detailRecords.length === 0) continue;

                            const totalAmount = detailRecords.reduce((sum, record) => sum + parseFloat(record.actual_amount || 0), 0);

                            const workbook = XLSX.utils.book_new();

                            const excelData = detailRecords.map((record, index) => ({
                                'S/N': index + 1,
                                'Employee Number': record.employee_number,
                                'Employee Name': record.employee_name,
                                'Request Number': record.request_number,
                                'Deduction Type': record.deduction_type,
                                'Amount (MWK)': parseFloat(record.actual_amount || 0).toFixed(2),
                                'External Reference': record.external_reference || '',
                                'Reason': record.reason || '',
                                'Processing Date': record.processing_date ? new Date(record.processing_date).toLocaleDateString() : ''
                            }));

                            excelData.push({
                                'S/N': '',
                                'Employee Number': '',
                                'Employee Name': '',
                                'Request Number': '',
                                'Deduction Type': '',
                                'Amount (MWK)': `TOTAL: ${totalAmount.toFixed(2)}`,
                                'External Reference': '',
                                'Reason': '',
                                'Processing Date': ''
                            });

                            const worksheet = XLSX.utils.json_to_sheet(excelData);
                            worksheet['!cols'] = [
                                { wch: 8 }, { wch: 15 }, { wch: 25 }, { wch: 15 },
                                { wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 20 }, { wch: 15 }
                            ];

                            XLSX.utils.book_append_sheet(workbook, worksheet, 'Payment Details');

                            const cleanSaccoName = sacco.institution_name.replace(/[^a-zA-Z0-9]/g, '_').replace(/_+/g, '_').substring(0, 15);
                            const cleanEmployerName = employer.institution_name.replace(/[^a-zA-Z0-9]/g, '_').replace(/_+/g, '_').substring(0, 15);
                            const timestamp = Date.now();
                            const filename = `payment_${cleanSaccoName}_${cleanEmployerName}_${batchCode}_${timestamp}.xlsx`;
                            const filePath = path.join(employerPaymentDir, filename);

                            XLSX.writeFile(workbook, filePath);

                            const employerPayment = new EmployerPayment({
                                sacco_institution_id: saccoId,
                                employer_institution_id: employerId,
                                filename: filename,
                                batch_code: batchCode,
                                record_count: detailRecords.length,
                                total_amount: totalAmount
                            });

                            await employerPayment.save();

                            generatedFiles.push({
                                filename: filename,
                                sacco_id: saccoId,
                                sacco_name: sacco.institution_name,
                                employer_id: employerId,
                                employer_name: employer.institution_name,
                                total_amount: totalAmount,
                                record_count: detailRecords.length
                            });

                            console.log(`✅ Generated payment file: ${filename}`);
                        }
                    }

                    return {
                        success: true,
                        files_generated: generatedFiles.length,
                        sacco_files: generatedFiles
                    };
                };

                const saccoFilesResult = await generateSaccoPaymentFiles(processingResult.processing_records, scheduledDeduction.batch_code);
                console.log(`📊 SACCO files generated: ${saccoFilesResult.files_generated}`);

                batchProcessingResult = {
                    current_batch_marked_used: scheduledDeduction.batch_code,
                    next_batch_created: nextBatch.batch_code,
                    next_batch_name: nextBatch.batch_name,
                    sacco_files: saccoFilesResult
                };

            } catch (batchError) {
                console.error('❌ Batch processing error:', batchError);
                batchProcessingResult = {
                    error: `Batch processing failed: ${batchError.message}`,
                    current_batch: scheduledDeduction.batch_code
                };
            }
        }

        // Update scheduled deduction status to Approved
        const updateQuery = `
            UPDATE scheduled_deductions
            SET status = 'Approved'
            WHERE scheduled_deduction_id = ?
        `;
        await executeQuery(updateQuery, [id]);

        // Get the updated record
        const updatedRecord = await executeQuery(
            'SELECT * FROM scheduled_deductions WHERE scheduled_deduction_id = ?',
            [id]
        );

        res.json(
            formatResponse(true, 'Scheduled deduction approved and automatically processed successfully', {
                scheduled_deduction: {
                    id: updatedRecord[0].scheduled_deduction_id,
                    filename: updatedRecord[0].file_name,
                    payment_period: updatedRecord[0].payment_period,
                    status: updatedRecord[0].status,
                    generated_on: updatedRecord[0].generated_on
                },
                deduction_file: {
                    id: deductionFile.deduction_file_id,
                    file: newFilename,
                    total_invoice: totalAmount,
                    status: 'APPROVED'
                },
                file_analysis: {
                    total_records: validRecords,
                    valid_records: validRecords,
                    total_amount: totalAmount.toFixed(2)
                },
                processing_summary: {
                    success: processingResult ? processingResult.success : false,
                    records_created: processingResult ? processingResult.records_created : 0,
                    total_rows_processed: processingResult ? processingResult.total_rows_processed : 0,
                    processing_errors: processingResult ? processingResult.errors : []
                },
                batch_processing: batchProcessingResult
            })
        );

    } catch (error) {
        console.error('Approve scheduled deduction error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to approve scheduled deduction', null, [error.message])
        );
    }
};

// Bulk approve scheduled deductions
const bulkApproveScheduledDeductions = async (req, res) => {
    try {
        const { ids } = req.body;
        const institutionId = req.user.institution_id;

        if (!Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json(
                formatResponse(false, 'IDs array is required and cannot be empty')
            );
        }

        const approved = [];
        const errors = [];

        for (const id of ids) {
            try {
                // Verify the scheduled deduction exists and belongs to the institution
                const verifyQuery = `
                    SELECT scheduled_deduction_id, status, institution
                    FROM scheduled_deductions
                    WHERE scheduled_deduction_id = ? AND institution = ?
                `;
                const verification = await executeQuery(verifyQuery, [id, institutionId]);

                if (verification.length === 0) {
                    errors.push({ id, error: 'Not found or access denied' });
                    continue;
                }

                const scheduledDeduction = verification[0];

                if (scheduledDeduction.status === 'Approved') {
                    errors.push({ id, error: 'Already approved' });
                    continue;
                }

                if (scheduledDeduction.status === 'Elapsed') {
                    errors.push({ id, error: 'Cannot approve elapsed deduction' });
                    continue;
                }

                // Update status to Approved
                const updateQuery = `
                    UPDATE scheduled_deductions
                    SET status = 'Approved'
                    WHERE scheduled_deduction_id = ?
                `;
                await executeQuery(updateQuery, [id]);

                approved.push(id);

            } catch (error) {
                errors.push({ id, error: error.message });
            }
        }

        res.json(
            formatResponse(true, 'Bulk approval completed', {
                approved_count: approved.count,
                approved_ids: approved,
                errors: errors,
                summary: {
                    total: ids.length,
                    approved: approved.length,
                    failed: errors.length
                }
            })
        );

    } catch (error) {
        console.error('Bulk approve error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to bulk approve scheduled deductions', null, [error.message])
        );
    }
};

module.exports = {
    processScheduledDeductions,
    getScheduledDeductionFiles,
    downloadScheduledDeductionFile,
    approveScheduledDeduction,
    bulkApproveScheduledDeductions
};