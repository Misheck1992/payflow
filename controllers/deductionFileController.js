const multer = require('multer');
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');
const { validationResult } = require('express-validator');
const DeductionFile = require('../models/DeductionFile');
const DeductionProcessing = require('../models/DeductionProcessing');
const Batch = require('../models/Batch');
const { executeQuery } = require('../config/database');
const { formatResponse, formatValidationErrors, sanitizeInput } = require('../utils/helpers');

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, '../uploads/deduction-files');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        // Get institution name and clean it for filename
        const institutionName = req.user?.institution?.name || 'Unknown';
        const cleanInstitutionName = institutionName
            .replace(/[^a-zA-Z0-9]/g, '_')  // Replace special chars with underscore
            .replace(/_+/g, '_')            // Replace multiple underscores with single
            .replace(/^_|_$/g, '')          // Remove leading/trailing underscores
            .substring(0, 20);              // Limit length

        // Create date string (YYYY-MM-DD)
        const date = new Date().toISOString().split('T')[0];

        // Get file extension
        const extension = path.extname(file.originalname);

        // Create filename: deduction_InstitutionName_YYYY-MM-DD_timestamp.xlsx
        const timestamp = Date.now();
        const filename = `deduction_${cleanInstitutionName}_${date}_${timestamp}${extension}`;

        cb(null, filename);
    }
});

const fileFilter = (req, file, cb) => {
    const allowedTypes = [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
        'application/vnd.ms-excel', // .xls
        'text/csv' // .csv
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Only Excel (.xlsx, .xls) and CSV files are allowed'), false);
    }
};

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB limit
    }
});

// Upload deduction file
const uploadDeductionFile = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json(
                formatResponse(false, 'No file uploaded')
            );
        }

        const institutionId = req.user.institution_id;
        const uploadedBy = req.user.id;
        const filePath = req.file.path;
        const { batch_code } = req.body;

        // Validate batch_code if provided
        let selectedBatch = null;
        if (batch_code) {
            selectedBatch = await Batch.findByCode(batch_code);
            if (!selectedBatch) {
                // Clean up uploaded file
                fs.unlinkSync(filePath);
                return res.status(400).json(
                    formatResponse(false, 'Invalid batch code provided')
                );
            }
            if (selectedBatch.status !== 'ACTIVE') {
                // Clean up uploaded file
                fs.unlinkSync(filePath);
                return res.status(400).json(
                    formatResponse(false, 'Selected batch is not active')
                );
            }
        } else {
            // Get active batch if no batch_code provided
            selectedBatch = await Batch.getActiveBatch();
            if (!selectedBatch) {
                // Clean up uploaded file
                fs.unlinkSync(filePath);
                return res.status(400).json(
                    formatResponse(false, 'No active batch available. Please contact administrator.')
                );
            }
        }

        // Store only filename in database, build full path when needed
        const filename = req.file.filename;

        // Read and validate Excel file
        const workbook = XLSX.readFile(filePath);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const data = XLSX.utils.sheet_to_json(worksheet);

        if (data.length === 0) {
            // Clean up uploaded file
            fs.unlinkSync(filePath);
            return res.status(400).json(
                formatResponse(false, 'Excel file is empty or has no valid data')
            );
        }

        // Validate required columns
        const requiredColumns = ['Request Number', 'Employee Number', 'Amount (MWK)'];
        const firstRow = data[0];
        const missingColumns = requiredColumns.filter(col => !(col in firstRow));

        if (missingColumns.length > 0) {
            fs.unlinkSync(filePath);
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
            fs.unlinkSync(filePath);
            return res.status(400).json(
                formatResponse(false, 'No valid records found in the file')
            );
        }

        // Create deduction file record
        const deductionFile = new DeductionFile({
            institution_id: institutionId,
            file: filename,  // Store only filename in database
            total_invoice: totalAmount,
            approved_by: '',
            comment: `Uploaded ${validRecords} records with total amount: ${totalAmount.toFixed(2)} MWK`,
            batch_code: selectedBatch.batch_code
        });

        await deductionFile.save();

        res.json(
            formatResponse(true, 'Deduction file uploaded successfully', {
                file: deductionFile.toJSON(),
                file_analysis: {
                    total_records: validRecords,
                    valid_records: validRecords,
                    invalid_records: 0,
                    total_amount: totalAmount.toFixed(2),
                    file_size: req.file.size,
                    original_filename: req.file.originalname,
                    upload_date: new Date().toISOString(),
                    sample_records: data.slice(0, 5).map((row, index) => ({
                        row: index + 2, // Excel row number (starting from 2, assuming row 1 is header)
                        request_number: row['Request Number'],
                        employee_number: row['Employee Number'],
                        employee_name: row['Employee Name'] || 'N/A',
                        amount: row['Amount (MWK)'],
                        status: 'VALID'
                    })),
                    validation_errors: []
                }
            })
        );

    } catch (error) {
        // Clean up uploaded file on error
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        
        console.error('Upload deduction file error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to upload deduction file', null, [error.message])
        );
    }
};

// Get uploaded deduction files
const getDeductionFiles = async (req, res) => {
    try {
        const institutionId = req.user.institution_id;
        const { file_status, approval_status, limit = 50 } = req.query;

        const filters = { limit: parseInt(limit) };
        if (file_status) filters.file_status = file_status;
        if (approval_status) filters.approval_status = approval_status;

        const files = await DeductionFile.findByInstitution(institutionId, filters);

        res.json(
            formatResponse(true, 'Deduction files retrieved successfully', {
                files: files.map(file => file.toJSON())
            })
        );

    } catch (error) {
        console.error('Get deduction files error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to get deduction files', null, [error.message])
        );
    }
};

// Get single deduction file
const getDeductionFileById = async (req, res) => {
    try {
        const { id } = req.params;
        const file = await DeductionFile.findById(id);

        if (!file) {
            return res.status(404).json(
                formatResponse(false, 'Deduction file not found')
            );
        }

        // Check access permissions
        if (file.institution_id !== req.user.institution_id) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        res.json(
            formatResponse(true, 'Deduction file retrieved successfully', file.toJSON())
        );

    } catch (error) {
        console.error('Get deduction file error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to get deduction file', null, [error.message])
        );
    }
};

// Download deduction file
const downloadDeductionFile = async (req, res) => {
    try {
        const { filename } = req.params;

        // Get file info from database to check permissions
        const fileRecord = await DeductionFile.findByFilename(filename);
        if (!fileRecord) {
            return res.status(404).json(
                formatResponse(false, 'File record not found')
            );
        }

        // Check if user has access to this file
        if (!req.user.is_super_admin && req.user.institution_id !== fileRecord.institution_id) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        // Get full file path using the model method
        const filePath = fileRecord.getFullFilePath();

        // Check if file exists
        if (!fs.existsSync(filePath)) {
            return res.status(404).json(
                formatResponse(false, 'File not found on disk')
            );
        }

        // Set appropriate headers for file download
        const originalName = filename.replace(/deduction_.*?_\d{4}-\d{2}-\d{2}_\d+/, 'deduction_file');
        res.setHeader('Content-Disposition', `attachment; filename="${originalName}"`);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        // Send file
        res.sendFile(filePath);

    } catch (error) {
        console.error('Download deduction file error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to download file', null, [error.message])
        );
    }
};

// Get available batches for file upload
const getAvailableBatches = async (req, res) => {
    try {
        const activeBatch = await Batch.getActiveBatch();
        const allBatches = await Batch.getAllBatches(10, 1); // Get recent 10 batches

        res.json(
            formatResponse(true, 'Available batches retrieved successfully', {
                active_batch: activeBatch ? activeBatch.toJSON() : null,
                recent_batches: allBatches.batches.map(batch => batch.toJSON()),
                pagination: allBatches.pagination
            })
        );

    } catch (error) {
        console.error('Get available batches error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to get available batches', null, [error.message])
        );
    }
};

// Create initial batch (for system initialization)
const createInitialBatch = async (req, res) => {
    try {
        console.log('🔄 Creating initial batch...');

        // Check if any batch exists
        const allBatches = await Batch.getAllBatches(1, 1);

        if (allBatches.batches.length > 0) {
            // Check if there's an active batch
            const activeBatch = await Batch.getActiveBatch();

            if (activeBatch) {
                return res.json(
                    formatResponse(true, 'Active batch already exists', {
                        batch: activeBatch.toJSON(),
                        message: 'System already has an active batch'
                    })
                );
            } else {
                // Create new active batch
                const newBatch = await Batch.createNextBatch(req.user.id);
                console.log(`✅ Created new active batch: ${newBatch.batch_code}`);

                return res.json(
                    formatResponse(true, 'New active batch created successfully', {
                        batch: newBatch.toJSON(),
                        message: 'No active batch found, created new one'
                    })
                );
            }
        } else {
            // Create first batch ever
            const firstBatch = await Batch.createNextBatch(req.user.id);
            console.log(`🆕 Created first batch in system: ${firstBatch.batch_code}`);

            return res.json(
                formatResponse(true, 'Initial batch created successfully', {
                    batch: firstBatch.toJSON(),
                    message: 'First batch created in the system'
                })
            );
        }

    } catch (error) {
        console.error('Create initial batch error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to create initial batch', null, [error.message])
        );
    }
};

module.exports = {
    upload,
    uploadDeductionFile,
    getDeductionFiles,
    getDeductionFileById,
    downloadDeductionFile,
    getAvailableBatches,
    createInitialBatch
};
