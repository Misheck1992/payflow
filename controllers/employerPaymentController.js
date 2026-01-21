const EmployerPayment = require('../models/EmployerPayment');
const { formatResponse } = require('../utils/helpers');
const path = require('path');
const fs = require('fs');

// Get employer payment files for SACCO
const getSaccoPaymentFiles = async (req, res) => {
    try {
        const saccoInstitutionId = req.user.institution_id;
        const {
            batch_no,
            employer_institution_id,
            start_date,
            end_date,
            limit = 50,
            page = 1
        } = req.query;

        const filters = {
            batch_no,
            employer_institution_id,
            start_date,
            end_date,
            limit,
            page
        };

        const result = await EmployerPayment.findBySacco(saccoInstitutionId, filters);

        res.json(formatResponse(true, 'SACCO payment files retrieved successfully', {
            files: result.payments.map(payment => payment.toJSON()),
            pagination: result.pagination,
            filters: {
                batch_no,
                employer_institution_id,
                start_date,
                end_date
            }
        }));

    } catch (error) {
        console.error('Get SACCO payment files error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve SACCO payment files', null, [error.message]));
    }
};

// Get all employer payment files (for hub)
const getAllEmployerPaymentFiles = async (req, res) => {
    try {
        const {
            sacco_institution_id,
            employer_institution_id,
            batch_no,
            start_date,
            end_date,
            limit = 50,
            page = 1
        } = req.query;

        const filters = {
            sacco_institution_id,
            employer_institution_id,
            batch_no,
            start_date,
            end_date,
            limit,
            page
        };

        const result = await EmployerPayment.getAllForHub(filters);

        res.json(formatResponse(true, 'All employer payment files retrieved successfully', {
            files: result.payments.map(payment => payment.toJSON()),
            pagination: result.pagination,
            filters: {
                sacco_institution_id,
                employer_institution_id,
                batch_no,
                start_date,
                end_date
            }
        }));

    } catch (error) {
        console.error('Get all employer payment files error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve employer payment files', null, [error.message]));
    }
};

// Download employer payment file
const downloadEmployerPaymentFile = async (req, res) => {
    try {
        const { filename } = req.params;
        const userInstitutionId = req.user.institution_id;

        // Validate filename to prevent directory traversal
        if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
            return res.status(400).json(formatResponse(false, 'Invalid filename'));
        }

        // Find the payment file record to verify access
        const paymentFiles = await EmployerPayment.findBySacco(userInstitutionId, { limit: 1000, page: 1 });
        const paymentFile = paymentFiles.payments.find(file => file.file_name === filename);

        if (!paymentFile) {
            return res.status(404).json(formatResponse(false, 'Payment file not found or access denied'));
        }

        // Build file path
        const employerPaymentDir = path.join(__dirname, '../uploads/employer-payments');
        const filePath = path.join(employerPaymentDir, filename);

        // Check if file exists
        if (!fs.existsSync(filePath)) {
            return res.status(404).json(formatResponse(false, 'Physical file not found on server'));
        }

        // Set headers for file download
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        // Send file
        res.sendFile(filePath, (err) => {
            if (err) {
                console.error('File download error:', err);
                if (!res.headersSent) {
                    res.status(500).json(formatResponse(false, 'Failed to download file', null, [err.message]));
                }
            }
        });

    } catch (error) {
        console.error('Download employer payment file error:', error);
        res.status(500).json(formatResponse(false, 'Failed to download payment file', null, [error.message]));
    }
};

// Download employer payment file for hub (no access restrictions)
const downloadEmployerPaymentFileHub = async (req, res) => {
    try {
        const { filename } = req.params;

        // Validate filename to prevent directory traversal
        if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
            return res.status(400).json(formatResponse(false, 'Invalid filename'));
        }

        // Build file path
        const employerPaymentDir = path.join(__dirname, '../uploads/employer-payments');
        const filePath = path.join(employerPaymentDir, filename);

        // Check if file exists
        if (!fs.existsSync(filePath)) {
            return res.status(404).json(formatResponse(false, 'Physical file not found on server'));
        }

        // Set headers for file download
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        // Send file
        res.sendFile(filePath, (err) => {
            if (err) {
                console.error('File download error:', err);
                if (!res.headersSent) {
                    res.status(500).json(formatResponse(false, 'Failed to download file', null, [err.message]));
                }
            }
        });

    } catch (error) {
        console.error('Download employer payment file (hub) error:', error);
        res.status(500).json(formatResponse(false, 'Failed to download payment file', null, [error.message]));
    }
};

// Get payment file by ID
const getEmployerPaymentFileById = async (req, res) => {
    try {
        const { id } = req.params;
        const userInstitutionId = req.user.institution_id;

        const paymentFile = await EmployerPayment.findById(id);

        if (!paymentFile) {
            return res.status(404).json(formatResponse(false, 'Payment file not found'));
        }

        // Check if user has access (must be the SACCO)
        if (paymentFile.sacco_institution_id !== userInstitutionId) {
            return res.status(403).json(formatResponse(false, 'Access denied'));
        }

        res.json(formatResponse(true, 'Payment file details retrieved successfully', {
            file: paymentFile.toJSON()
        }));

    } catch (error) {
        console.error('Get payment file by ID error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve payment file details', null, [error.message]));
    }
};

module.exports = {
    getSaccoPaymentFiles,
    getAllEmployerPaymentFiles,
    downloadEmployerPaymentFile,
    downloadEmployerPaymentFileHub,
    getEmployerPaymentFileById
};