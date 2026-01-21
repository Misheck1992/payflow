const { validationResult } = require('express-validator');
const DeductionFile = require('../models/DeductionFile');
const DeductionProcessing = require('../models/DeductionProcessing');
const Institution = require('../models/Institution');
const User = require('../models/User');
const Batch = require('../models/Batch');
const EmployerPayment = require('../models/EmployerPayment');
const { executeQuery, executeTransaction } = require('../config/database');
const { formatResponse, formatValidationErrors, sanitizeInput } = require('../utils/helpers');
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

// Helper function to generate Excel files for SACCOs
const generateSaccoPaymentFiles = async (processingRecords, batchCode) => {
    try {
        console.log(`📊 Generating SACCO payment files for batch: ${batchCode}`);
        console.log(`📋 Processing ${processingRecords.length} records:`, processingRecords.map(r => ({
            id: r.id,
            financial_institution: r.financial_institution,
            institution_id: r.institution_id,
            batch_code: r.batch_code
        })));

        if (!processingRecords || processingRecords.length === 0) {
            console.log('⚠️ No processing records to generate SACCO files');
            return { success: true, files_generated: 0, sacco_files: [] };
        }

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

        // Ensure directory exists
        if (!fs.existsSync(employerPaymentDir)) {
            fs.mkdirSync(employerPaymentDir, { recursive: true });
        }

        for (const [saccoId, employerGroups] of Object.entries(saccoGroups)) {
            try {
                // Get SACCO details
                const saccoQuery = `
                    SELECT institution_name, institution_code
                    FROM institutions
                    WHERE id = ?
                `;
                const saccoResults = await executeQuery(saccoQuery, [saccoId]);

                if (saccoResults.length === 0) {
                    console.log(`⚠️ SACCO not found: ${saccoId}`);
                    continue;
                }

                const sacco = saccoResults[0];

                for (const [employerId, records] of Object.entries(employerGroups)) {
                    // Get employer details
                    const employerQuery = `
                        SELECT institution_name, institution_code
                        FROM institutions
                        WHERE id = ?
                    `;
                    const employerResults = await executeQuery(employerQuery, [employerId]);

                    if (employerResults.length === 0) {
                        console.log(`⚠️ Employer not found: ${employerId}`);
                        continue;
                    }

                    const employer = employerResults[0];

                    // Get detailed processing records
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

                    // Calculate total amount
                    const totalAmount = detailRecords.reduce((sum, record) => sum + parseFloat(record.actual_amount || 0), 0);
                    console.log(`💰 Total amount calculated: ${totalAmount} from ${detailRecords.length} records`);
                    console.log(`📊 Sample amounts:`, detailRecords.slice(0, 3).map(r => ({ actual_amount: r.actual_amount, parsed: parseFloat(r.actual_amount || 0) })));

                    // Create Excel workbook
                    const workbook = XLSX.utils.book_new();

                    // Prepare data for Excel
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

                    // Add summary row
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

                    // Create worksheet
                    const worksheet = XLSX.utils.json_to_sheet(excelData);

                    // Add header information
                    XLSX.utils.sheet_add_aoa(worksheet, [
                        [`EMPLOYER PAYMENT SUMMARY`],
                        [`Batch: ${batchCode}`],
                        [`SACCO: ${sacco.institution_name} (${sacco.institution_code})`],
                        [`Employer: ${employer.institution_name} (${employer.institution_code})`],
                        [`Generated on: ${new Date().toLocaleString()}`],
                        [`Total Records: ${detailRecords.length}`],
                        [`Total Amount: MWK ${totalAmount.toFixed(2)}`],
                        [''], // Empty row
                    ], { origin: 'A1' });

                    // Adjust data starting row
                    XLSX.utils.sheet_add_json(worksheet, excelData, {
                        origin: 'A10',
                        skipHeader: false
                    });

                    // Add worksheet to workbook
                    XLSX.utils.book_append_sheet(workbook, worksheet, 'Payment Details');

                    // Generate filename
                    const cleanSaccoName = sacco.institution_name.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 20);
                    const cleanEmployerName = employer.institution_name.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 20);
                    const timestamp = new Date().toISOString().split('T')[0];
                    const filename = `${cleanSaccoName}_${cleanEmployerName}_${batchCode}_${timestamp}.xlsx`;
                    const filePath = path.join(employerPaymentDir, filename);

                    // Write Excel file
                    XLSX.writeFile(workbook, filePath);

                    // Save to employer_payments table
                    const employerPayment = new EmployerPayment({
                        file_name: filename,
                        sacco_institution_id: saccoId,
                        employer_institution_id: employerId,
                        batch_no: batchCode,
                        total_amount: totalAmount
                    });

                    console.log(`💾 Saving employer payment:`, {
                        file_name: filename,
                        sacco_institution_id: saccoId,
                        employer_institution_id: employerId,
                        batch_no: batchCode,
                        total_amount: totalAmount
                    });

                    await employerPayment.save();
                    console.log(`✅ Saved employer payment with ID: ${employerPayment.employer_payment_id}`);

                    generatedFiles.push({
                        filename: filename,
                        sacco_id: saccoId,
                        sacco_name: sacco.institution_name,
                        employer_id: employerId,
                        employer_name: employer.institution_name,
                        total_amount: totalAmount,
                        record_count: detailRecords.length
                    });

                    console.log(`✅ Generated payment file: ${filename} (${detailRecords.length} records, MWK ${totalAmount.toFixed(2)})`);
                }
            } catch (saccoError) {
                console.error(`❌ Error generating file for SACCO ${saccoId}:`, saccoError);
            }
        }

        return {
            success: true,
            files_generated: generatedFiles.length,
            sacco_files: generatedFiles
        };

    } catch (error) {
        console.error('❌ Error generating SACCO payment files:', error);
        return {
            success: false,
            error: error.message,
            files_generated: 0,
            sacco_files: []
        };
    }
};

// Helper function to create processing records from approved file
const createProcessingRecordsFromFile = async (fileId, approvedBy) => {
    try {
        // console.log(`🔍 Starting createProcessingRecordsFromFile for fileId: ${fileId}, approvedBy: ${approvedBy}`);

        // Get file details
        const file = await DeductionFile.findById(fileId);
        if (!file) {
            throw new Error('Deduction file not found');
        }
        console.log(`📁 File found: ${file.file}, institution: ${file.institution_id}`);

        // Build full file path
        const uploadsDir = path.join(__dirname, '../uploads/deduction-files');
        const filePath = path.join(uploadsDir, file.file);
        console.log(`📂 File path: ${filePath}`);

        // Check if file exists
        if (!fs.existsSync(filePath)) {
            console.error(`❌ Physical file not found at: ${filePath}`);
            throw new Error('Physical file not found on disk');
        }
        console.log(`✅ Physical file exists`);

        // Read Excel file
        const workbook = XLSX.readFile(filePath);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const data = XLSX.utils.sheet_to_json(worksheet);

        console.log(`📊 Excel data extracted: ${data.length} rows`);
        console.log(`📋 Sample data:`, JSON.stringify(data.slice(0, 2), null, 2));

        if (data.length === 0) {
            throw new Error('File contains no data');
        }

        const processingRecords = [];
        const errors = [];

        console.log(`🔄 Processing ${data.length} rows from Excel file`);

        for (let i = 0; i < data.length; i++) {
            const row = data[i];
            const rowNumber = i + 2; // Excel row number (assuming row 1 is header)

            console.log(`\n🔍 Processing Row ${rowNumber}:`, JSON.stringify(row, null, 2));

            try {
                const requestNumber = row['Request Number']?.toString().trim();
                const employeeNumber = row['Employee Number']?.toString().trim();
                const amountStr = row['Amount (MWK)']?.toString().replace(/[,\s]/g, '');
                const amount = parseFloat(amountStr);

                console.log(`📝 Extracted: RequestNumber="${requestNumber}", EmployeeNumber="${employeeNumber}", Amount="${amount}"`);

                if (!requestNumber) {
                    const error = `Row ${rowNumber}: Missing Request Number`;
                    console.log(`❌ ${error}`);
                    errors.push(error);
                    continue;
                }

                if (!employeeNumber) {
                    const error = `Row ${rowNumber}: Missing Employee Number`;
                    console.log(`❌ ${error}`);
                    errors.push(error);
                    continue;
                }

                if (isNaN(amount) || amount <= 0) {
                    const error = `Row ${rowNumber}: Invalid amount`;
                    console.log(`❌ ${error}`);
                    errors.push(error);
                    continue;
                }

                // Find the deduction request by request number and institution
                const deductionRequestQuery = `
                    SELECT
                        dr.id as deduction_request_id,
                        dr.institution_id,
                        dr.employee_id,
                        dr.employer_institution_id,
                        dr.amount as requested_amount,
                        e.employee_number
                    FROM deduction_requests dr
                    LEFT JOIN employees e ON dr.employee_id = e.id
                    WHERE dr.request_number = ?
                        AND e.employee_number = ?
                        AND dr.request_status = 'APPROVED'
                `;

                console.log(`🔍 Searching for deduction request with RequestNumber="${requestNumber}" and EmployeeNumber="${employeeNumber}"`);
                const deductionResults = await executeQuery(deductionRequestQuery, [requestNumber, employeeNumber]);
                console.log(`📊 Deduction request query results:`, JSON.stringify(deductionResults, null, 2));

                if (deductionResults.length === 0) {
                    const error = `Row ${rowNumber}: No approved deduction request found for Request Number ${requestNumber} and Employee Number ${employeeNumber}`;
                    console.log(`❌ ${error}`);
                    errors.push(error);
                    continue;
                }

                const deductionRequest = deductionResults[0];
                console.log(`✅ Found deduction request:`, JSON.stringify(deductionRequest, null, 2));

                // Find or create an active payroll period for the employer
                let payrollPeriodId = null;
                const payrollPeriodQuery = `
                    SELECT id FROM payroll_periods
                    WHERE institution_id = ?
                        AND status IN ('ACTIVE', 'OPEN')
                    ORDER BY created_at DESC
                    LIMIT 1
                `;

                const payrollResults = await executeQuery(payrollPeriodQuery, [deductionRequest.employer_institution_id]);

                if (payrollResults.length > 0) {
                    payrollPeriodId = payrollResults[0].id;
                } else {
                    // Create a default payroll period if none exists
                    const defaultPeriodId = uuidv4();
                    const currentDate = new Date();
                    const periodName = `Period_${currentDate.getFullYear()}_${String(currentDate.getMonth() + 1).padStart(2, '0')}`;

                    const createPeriodQuery = `
                        INSERT INTO payroll_periods (
                            id, institution_id, period_name, start_date, end_date, pay_date, status
                        ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')
                    `;

                    const startDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
                    const endDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
                    const payDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 15);

                    await executeQuery(createPeriodQuery, [
                        defaultPeriodId,
                        deductionRequest.employer_institution_id,
                        periodName,
                        startDate.toISOString().split('T')[0],
                        endDate.toISOString().split('T')[0],
                        payDate.toISOString().split('T')[0]
                    ]);

                    payrollPeriodId = defaultPeriodId;
                }

                // Check if processing record already exists
                const existingProcessingQuery = `
                    SELECT id FROM deduction_processing
                    WHERE deduction_request_id = ?
                        AND employee_id = ?
                        AND processing_status IN ('PENDING', 'PROCESSED')
                `;

                const existingResults = await executeQuery(existingProcessingQuery, [
                    deductionRequest.deduction_request_id,
                    deductionRequest.employee_id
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
                    payroll_period_id: payrollPeriodId,
                    employee_id: deductionRequest.employee_id,
                    scheduled_amount: amount,
                    actual_amount: amount,
                    processing_status: 'APPROVED',
                    processing_date: new Date(),
                    processed_by: approvedBy,
                    financial_institution: deductionRequest.institution_id,
                    batch_code: file.batch_code
                };

                processingRecords.push(processingRecord);

            } catch (rowError) {
                errors.push(`Row ${rowNumber}: ${rowError.message}`);
            }
        }

        console.log(`\n📊 Final Summary:`);
        console.log(`✅ Processing records to create: ${processingRecords.length}`);
        console.log(`❌ Errors encountered: ${errors.length}`);
        console.log(`📋 Errors:`, errors);

        // Insert processing records in batch if any valid records found
        if (processingRecords.length > 0) {
            console.log(`💾 Creating batch of ${processingRecords.length} processing records...`);
            console.log(`📝 Records to create:`, JSON.stringify(processingRecords.map(r => ({
                id: r.id,
                deduction_request_id: r.deduction_request_id,
                employee_id: r.employee_id,
                scheduled_amount: r.scheduled_amount,
                processing_status: r.processing_status
            })), null, 2));

            await DeductionProcessing.createBatch(processingRecords);
            console.log(`✅ Successfully created ${processingRecords.length} processing records`);
        } else {
            console.log(`⚠️ No valid processing records to create`);
        }

        const result = {
            success: true,
            records_created: processingRecords.length,
            total_rows_processed: data.length,
            errors: errors,
            processing_records: processingRecords.map(record => ({
                id: record.id,
                deduction_request_id: record.deduction_request_id,
                employee_id: record.employee_id,
                scheduled_amount: record.scheduled_amount,
                actual_amount: record.actual_amount,
                processing_status: record.processing_status,
                financial_institution: record.financial_institution,
                institution_id: record.institution_id,
                batch_code: record.batch_code
            }))
        };

        console.log(`🏁 Returning result:`, JSON.stringify(result, null, 2));
        return result;

    } catch (error) {
        console.error('Error creating processing records from file:', error);
        throw error;
    }
};

// Get all deduction files for super admin review
const getAllDeductionFiles = async (req, res) => {
    try {
        const { status = 'uploaded', institution_id, limit = 50, page = 1, start_date, end_date } = req.query;
        
        // Build WHERE clause dynamically
        let whereClause = '';
        const params = [];

        // Filter by status
        if (status && status !== 'all') {
            if (status === 'uploaded') {
                whereClause += ' WHERE (df.approved_by IS NULL OR df.approved_by = "")';
            } else if (status === 'approved') {
                whereClause += ' WHERE df.approved_by IS NOT NULL AND df.approved_by != "" AND df.approved_on IS NOT NULL';
            } else if (status === 'rejected') {
                whereClause += ' WHERE df.approved_by IS NOT NULL AND df.approved_by != "" AND df.approved_on IS NULL';
            }
        }

        // Filter by institution
        if (institution_id) {
            whereClause += (whereClause ? ' AND' : ' WHERE') + ' df.institution_id = ?';
            params.push(institution_id);
        }

        // Filter by date range
        if (start_date) {
            whereClause += (whereClause ? ' AND' : ' WHERE') + ' DATE(df.created_on) >= ?';
            params.push(start_date);
        }

        if (end_date) {
            whereClause += (whereClause ? ' AND' : ' WHERE') + ' DATE(df.created_on) <= ?';
            params.push(end_date);
        }
        
        // Calculate offset for pagination
        const offset = (parseInt(page) - 1) * parseInt(limit);
        const limitInt = parseInt(limit);

        const query = `
            SELECT
                df.*,
                i.institution_name,
                i.institution_type,
                i.institution_code,
                i.contact_email
            FROM deduction_files df
            LEFT JOIN institutions i ON df.institution_id = i.id
            ${whereClause}
            ORDER BY df.created_on DESC
            LIMIT ${limitInt} OFFSET ${offset}
        `;

        // Use original params without limit/offset since they're now in the query string
        const queryParams = [...params];
        
        const files = await executeQuery(query, queryParams);

        // Get total count for pagination
        const countQuery = `
            SELECT COUNT(*) as total
            FROM deduction_files df
            ${whereClause}
        `;
        const countResult = await executeQuery(countQuery, params);
        const total = countResult[0].total;
        const pages = Math.ceil(total / parseInt(limit));
        
        // Get summary statistics
        const summaryQuery = `
            SELECT 
                COUNT(*) as total_files,
                SUM(CASE WHEN approved_by = '' THEN 1 ELSE 0 END) as pending_approval,
                SUM(CASE WHEN approved_by != '' AND approved_on IS NOT NULL THEN 1 ELSE 0 END) as approved_today,
                SUM(CASE WHEN approved_by != '' AND approved_on IS NULL THEN 1 ELSE 0 END) as rejected_today,
                SUM(CASE WHEN approved_by = '' THEN total_invoice ELSE 0 END) as total_amount_pending,
                COUNT(DISTINCT CASE WHEN approved_by = '' THEN institution_id END) as institutions_with_pending
            FROM deduction_files df
            WHERE DATE(df.created_on) = CURDATE()
        `;
        
        const summaryResult = await executeQuery(summaryQuery);
        const summary = summaryResult[0];
        
        res.json(
            formatResponse(true, 'Deduction files retrieved successfully', {
                files: files.map(file => ({
                    id: file.deduction_file_id,
                    institution_id: file.institution_id,
                    file: file.file,
                    total_invoice: file.total_invoice,
                    approved_by: file.approved_by,
                    created_on: file.created_on,
                    approved_on: file.approved_on,
                    comment: file.comment,
                    status: file.approved_by === '' ? 'UPLOADED' : (file.approved_on ? 'APPROVED' : 'REJECTED'),
                    institution: {
                        id: file.institution_id,
                        institution_name: file.institution_name,
                        institution_type: file.institution_type,
                        institution_code: file.institution_code,
                        contact_email: file.contact_email
                    },
                    uploaded_by: file.uploaded_by_username ? {
                        username: file.uploaded_by_username,
                        first_name: file.uploaded_by_first_name,
                        last_name: file.uploaded_by_last_name
                    } : null,
                    approved_by_user: file.approved_by_username ? {
                        username: file.approved_by_username,
                        first_name: file.approved_by_first_name,
                        last_name: file.approved_by_last_name
                    } : null,
                    pending_approval: file.approved_by === '',
                    days_pending: file.approved_by === '' ? Math.floor((new Date() - new Date(file.created_on)) / (1000 * 60 * 60 * 24)) : 0
                })),
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total: total,
                    pages: pages,
                    has_next: parseInt(page) < pages,
                    has_prev: parseInt(page) > 1
                },
                summary: {
                    total_files: summary.total_files,
                    pending_approval: summary.pending_approval,
                    approved_today: summary.approved_today,
                    rejected_today: summary.rejected_today,
                    total_amount_pending: summary.total_amount_pending || '0.00',
                    institutions_with_pending: summary.institutions_with_pending
                }
            })
        );
        
    } catch (error) {
        console.error('Get all deduction files error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve deduction files', null, [error.message])
        );
    }
};

// Get single deduction file details for review
const getDeductionFileDetails = async (req, res) => {
    try {
        const { file_id } = req.params;
        
        const query = `
            SELECT 
                df.*,
                i.institution_name,
                i.institution_type,
                i.institution_code,
                i.contact_email,
                i.contact_phone,
                i.status as institution_status,
                u.username as uploaded_by_username,
                u.first_name as uploaded_by_first_name,
                u.last_name as uploaded_by_last_name,
                u.email as uploaded_by_email
            FROM deduction_files df
            LEFT JOIN institutions i ON df.institution_id = i.id
            LEFT JOIN users u ON df.institution_id = u.institution_id AND u.role_id IN (
                SELECT id FROM roles WHERE role_code = 'INSTITUTION_ADMIN' AND institution_id = df.institution_id
            )
            WHERE df.deduction_file_id = ?
        `;
        
        const results = await executeQuery(query, [file_id]);
        
        if (results.length === 0) {
            return res.status(404).json(
                formatResponse(false, 'Deduction file not found')
            );
        }
        
        const file = results[0];
        
        res.json(
            formatResponse(true, 'Deduction file details retrieved successfully', {
                file: {
                    id: file.deduction_file_id,
                    institution_id: file.institution_id,
                    file: file.file,
                    total_invoice: file.total_invoice,
                    approved_by: file.approved_by,
                    created_on: file.created_on,
                    approved_on: file.approved_on,
                    comment: file.comment,
                    status: file.approved_by === '' ? 'UPLOADED' : (file.approved_on ? 'APPROVED' : 'REJECTED')
                },
                institution: {
                    id: file.institution_id,
                    institution_name: file.institution_name,
                    institution_type: file.institution_type,
                    institution_code: file.institution_code,
                    contact_email: file.contact_email,
                    contact_phone: file.contact_phone,
                    status: file.institution_status
                },
                uploaded_by: file.uploaded_by_username ? {
                    username: file.uploaded_by_username,
                    first_name: file.uploaded_by_first_name,
                    last_name: file.uploaded_by_last_name,
                    email: file.uploaded_by_email
                } : null,
                file_analysis: {
                    total_amount: file.total_invoice,
                    upload_date: file.created_on,
                    filename: file.file,
                    file_path: `uploads/deduction-files/${file.file}`
                },
                risk_assessment: {
                    risk_level: parseFloat(file.total_invoice) > 1000000 ? 'HIGH' : 'LOW',
                    large_amount_flag: parseFloat(file.total_invoice) > 1000000,
                    new_institution: file.institution_status === 'PENDING'
                }
            })
        );
        
    } catch (error) {
        console.error('Get deduction file details error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve deduction file details', null, [error.message])
        );
    }
};

// Approve deduction file
const approveDeductionFile = async (req, res) => {
    try {
        const { file_id } = req.params;
        const sanitizedData = sanitizeInput(req.body);
        const { approval_comment, processing_date, notify_institution = true, notify_saccos = true } = sanitizedData;

        // Get file details
        const file = await DeductionFile.findById(file_id);
        if (!file) {
            return res.status(404).json(
                formatResponse(false, 'Deduction file not found')
            );
        }

        if (file.approved_by !== '') {
            return res.status(400).json(
                formatResponse(false, 'File has already been processed')
            );
        }

        // Update file status
        const updateQuery = `
            UPDATE deduction_files
            SET approved_by = ?, approved_on = NOW(), comment = ?
            WHERE deduction_file_id = ?
        `;

        await executeQuery(updateQuery, [
            req.user.id,
            approval_comment || `Approved by ${req.user.first_name} ${req.user.last_name}`,
            file_id
        ]);

        // Create processing records from the approved file
        let processingResult = null;
        try {
            processingResult = await createProcessingRecordsFromFile(file_id, req.user.id);
        } catch (processingError) {
            console.error('Error creating processing records:', processingError);
            // Don't fail the approval if processing records creation fails
            // Log the error and continue
            processingResult = {
                success: false,
                error: processingError.message,
                records_created: 0,
                errors: [processingError.message]
            };
        }

        // Handle batch processing after successful approval
        let batchProcessingResult = null;
        if (file.batch_code && processingResult && processingResult.success && processingResult.records_created > 0) {
            try {
                console.log(`📦 Processing batch operations for batch: ${file.batch_code}`);

                // Mark current batch as used
                await Batch.markAsUsed(file.batch_code, new Date());
                console.log(`✅ Marked batch ${file.batch_code} as USED`);

                // Create next batch
                const nextBatch = await Batch.createNextBatch(req.user.id);
                console.log(`🆕 Created next batch: ${nextBatch.batch_code} - ${nextBatch.batch_name}`);

                // Generate SACCO payment files after successful processing
                let saccoFilesResult = null;
                if (processingResult && processingResult.processing_records && processingResult.processing_records.length > 0) {
                    console.log(`📊 Starting SACCO payment file generation...`);
                    console.log(`📊 Processing result:`, {
                        success: processingResult.success,
                        records_created: processingResult.records_created,
                        processing_records_count: processingResult.processing_records.length,
                        batch_code: file.batch_code
                    });
                    saccoFilesResult = await generateSaccoPaymentFiles(processingResult.processing_records, file.batch_code);
                    console.log(`📊 SACCO files generation result:`, saccoFilesResult);
                } else {
                    console.log(`⚠️ No processing records available for SACCO file generation:`, {
                        processingResult: !!processingResult,
                        processing_records: processingResult?.processing_records?.length || 0,
                        batch_code: file.batch_code
                    });
                }

                batchProcessingResult = {
                    current_batch_marked_used: file.batch_code,
                    next_batch_created: nextBatch.batch_code,
                    next_batch_name: nextBatch.batch_name,
                    sacco_files: saccoFilesResult
                };
            } catch (batchError) {
                console.error('Batch processing error:', batchError);
                batchProcessingResult = {
                    error: `Batch processing failed: ${batchError.message}`,
                    current_batch: file.batch_code
                };
            }
        }

        // Get updated file
        const updatedFile = await DeductionFile.findById(file_id);

        res.json(
            formatResponse(true, 'Deduction file approved successfully', {
                file: {
                    id: updatedFile.deduction_file_id,
                    institution_id: updatedFile.institution_id,
                    file: updatedFile.file,
                    total_invoice: updatedFile.total_invoice,
                    approved_by: updatedFile.approved_by,
                    created_on: updatedFile.created_on,
                    approved_on: updatedFile.approved_on,
                    comment: updatedFile.comment,
                    status: 'APPROVED'
                },
                processing_summary: {
                    total_amount_approved: updatedFile.total_invoice,
                    processing_date: processing_date || new Date().toISOString().split('T')[0],
                    approved_by: `${req.user.first_name} ${req.user.last_name}`,
                    processing_records_created: processingResult ? processingResult.records_created : 0,
                    total_rows_processed: processingResult ? processingResult.total_rows_processed : 0,
                    processing_errors: processingResult ? processingResult.errors : []
                },
                deduction_processing: {
                    success: processingResult ? processingResult.success : false,
                    records_created: processingResult ? processingResult.records_created : 0,
                    processing_records: processingResult ? processingResult.processing_records : [],
                    errors: processingResult ? processingResult.errors : []
                },
                notifications_sent: {
                    institution_notified: notify_institution,
                    saccos_notified: notify_saccos
                },
                batch_processing: batchProcessingResult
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
        const { file_id } = req.params;
        const sanitizedData = sanitizeInput(req.body);
        const { rejection_reason, rejection_comment, notify_institution = true, allow_resubmission = true } = sanitizedData;

        // Get file details
        const file = await DeductionFile.findById(file_id);
        if (!file) {
            return res.status(404).json(
                formatResponse(false, 'Deduction file not found')
            );
        }

        if (file.approved_by !== '') {
            return res.status(400).json(
                formatResponse(false, 'File has already been processed')
            );
        }

        // Update file status (approved_by filled but approved_on remains NULL for rejection)
        const updateQuery = `
            UPDATE deduction_files
            SET approved_by = ?, approved_on = NULL, comment = ?
            WHERE deduction_file_id = ?
        `;

        const rejectionComment = `REJECTED: ${rejection_comment || 'File rejected by super administrator'}`;

        await executeQuery(updateQuery, [
            req.user.id,
            rejectionComment,
            file_id
        ]);

        // Get updated file
        const updatedFile = await DeductionFile.findById(file_id);

        res.json(
            formatResponse(true, 'Deduction file rejected successfully', {
                file: {
                    id: updatedFile.deduction_file_id,
                    institution_id: updatedFile.institution_id,
                    file: updatedFile.file,
                    total_invoice: updatedFile.total_invoice,
                    approved_by: updatedFile.approved_by,
                    created_on: updatedFile.created_on,
                    approved_on: updatedFile.approved_on,
                    comment: updatedFile.comment,
                    status: 'REJECTED'
                },
                rejection_details: {
                    rejection_reason: rejection_reason || 'GENERAL',
                    can_resubmit: allow_resubmission,
                    rejected_by: `${req.user.first_name} ${req.user.last_name}`
                },
                notifications_sent: {
                    institution_notified: notify_institution,
                    rejection_report_sent: true
                }
            })
        );

    } catch (error) {
        console.error('Reject deduction file error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to reject deduction file', null, [error.message])
        );
    }
};

// Get dashboard for file approvals
const getDeductionFilesDashboard = async (req, res) => {
    try {
        const summaryQuery = `
            SELECT
                COUNT(CASE WHEN approved_by = '' THEN 1 END) as pending_approval,
                COUNT(CASE WHEN approved_by != '' AND approved_on IS NOT NULL AND DATE(approved_on) = CURDATE() THEN 1 END) as approved_today,
                COUNT(CASE WHEN approved_by != '' AND approved_on IS NULL AND DATE(created_on) = CURDATE() THEN 1 END) as rejected_today,
                SUM(CASE WHEN approved_by = '' THEN total_invoice ELSE 0 END) as total_amount_pending,
                SUM(CASE WHEN approved_by != '' AND approved_on IS NOT NULL AND DATE(approved_on) = CURDATE() THEN total_invoice ELSE 0 END) as total_amount_approved_today,
                COUNT(DISTINCT CASE WHEN approved_by = '' THEN institution_id END) as institutions_with_pending
            FROM deduction_files
        `;

        const summaryResult = await executeQuery(summaryQuery);
        const summary = summaryResult[0];

        // Get pending files
        const pendingQuery = `
            SELECT
                df.deduction_file_id as id,
                i.institution_name,
                df.total_invoice as total_amount,
                df.created_on as uploaded_date,
                DATEDIFF(NOW(), df.created_on) as days_pending,
                CASE WHEN df.total_invoice > 1000000 THEN 'HIGH' ELSE 'NORMAL' END as priority
            FROM deduction_files df
            LEFT JOIN institutions i ON df.institution_id = i.id
            WHERE df.approved_by = ''
            ORDER BY df.created_on ASC
            LIMIT 10
        `;

        const pendingFiles = await executeQuery(pendingQuery);

        // Get recent activity
        const activityQuery = `
            SELECT
                CASE
                    WHEN df.approved_on IS NOT NULL THEN 'APPROVED'
                    WHEN df.approved_by != '' THEN 'REJECTED'
                END as action,
                df.deduction_file_id as file_id,
                i.institution_name,
                df.total_invoice as amount,
                CONCAT(u.first_name, ' ', u.last_name) as processed_by,
                COALESCE(df.approved_on, df.created_on) as timestamp,
                df.comment
            FROM deduction_files df
            LEFT JOIN institutions i ON df.institution_id = i.id
            LEFT JOIN users u ON df.approved_by = u.id
            WHERE df.approved_by != ''
            ORDER BY COALESCE(df.approved_on, df.created_on) DESC
            LIMIT 10
        `;

        const recentActivity = await executeQuery(activityQuery);

        res.json(
            formatResponse(true, 'Deduction files dashboard retrieved successfully', {
                summary: {
                    pending_approval: summary.pending_approval,
                    approved_today: summary.approved_today,
                    rejected_today: summary.rejected_today,
                    total_amount_pending: summary.total_amount_pending || '0.00',
                    total_amount_approved_today: summary.total_amount_approved_today || '0.00',
                    institutions_with_pending: summary.institutions_with_pending
                },
                pending_files: pendingFiles.map(file => ({
                    id: file.id,
                    institution_name: file.institution_name,
                    total_amount: file.total_amount,
                    uploaded_date: file.uploaded_date,
                    days_pending: file.days_pending,
                    priority: file.priority
                })),
                recent_activity: recentActivity.map(activity => ({
                    action: activity.action,
                    file_id: activity.file_id,
                    institution_name: activity.institution_name,
                    amount: activity.amount,
                    processed_by: activity.processed_by,
                    timestamp: activity.timestamp,
                    reason: activity.action === 'REJECTED' ? activity.comment : null
                })),
                statistics: {
                    approval_rate: summary.approved_today + summary.rejected_today > 0
                        ? `${Math.round((summary.approved_today / (summary.approved_today + summary.rejected_today)) * 100)}%`
                        : '0%',
                    average_processing_time: '2.5 hours', // This could be calculated from actual data
                    total_institutions_active: await executeQuery('SELECT COUNT(DISTINCT institution_id) as count FROM deduction_files WHERE DATE(created_on) >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)').then(r => r[0].count),
                    total_amount_processed_this_month: await executeQuery('SELECT SUM(total_invoice) as total FROM deduction_files WHERE approved_by != "" AND approved_on IS NOT NULL AND MONTH(approved_on) = MONTH(CURDATE()) AND YEAR(approved_on) = YEAR(CURDATE())').then(r => r[0].total || '0.00')
                }
            })
        );

    } catch (error) {
        console.error('Get deduction files dashboard error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve dashboard data', null, [error.message])
        );
    }
};

module.exports = {
    getAllDeductionFiles,
    getDeductionFileDetails,
    approveDeductionFile,
    rejectDeductionFile,
    getDeductionFilesDashboard
};
