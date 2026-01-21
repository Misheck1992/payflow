const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');

console.log('🔄 Loading deductionProcessing routes...');
const { deductionFileValidation } = require('../middleware/validation');

// Import controllers
const { 
    exportDeductionRequestsExcel, 
    getDeductionRequestsSummary 
} = require('../controllers/deductionExportController');

const {
    upload,
    uploadDeductionFile,
    getDeductionFiles,
    getDeductionFileById,
    downloadDeductionFile,
    getAvailableBatches,
    createInitialBatch
} = require('../controllers/deductionFileController');

const {
    approveDeductionFile,
    rejectDeductionFile,
    getPaymentTransactions
} = require('../controllers/deductionApprovalController');

const {
    processScheduledDeductions,
    getScheduledDeductionFiles,
    downloadScheduledDeductionFile,
    approveScheduledDeduction,
    bulkApproveScheduledDeductions
} = require('../controllers/scheduledProcessingController');

const {
    getAllDeductionProcessingRecords,
    getInstitutionDeductionProcessingRecords,
    getFinancialInstitutionDeductionProcessingRecords
} = require('../controllers/deductionProcessingRecordsController');

const {
    getSaccoPaymentFiles,
    getAllEmployerPaymentFiles,
    downloadEmployerPaymentFile,
    downloadEmployerPaymentFileHub,
    getEmployerPaymentFileById
} = require('../controllers/employerPaymentController');

// Test route
router.get('/test', authenticate, (req, res) => {
    res.json({ message: 'Deduction processing routes working!' });
});

// Batch Routes (moved to top for testing)
console.log('🔄 Registering batch routes at top...');
router.get('/batches-debug-top', authenticate, (req, res) => {
    res.json({ message: 'Batches debug route at top working!' });
});
console.log('🔄 Registering batches route at top with function:', typeof getAvailableBatches);
router.get('/batches-top', authenticate, getAvailableBatches);

// Excel Export Routes
router.get('/export/excel', authenticate, exportDeductionRequestsExcel);
router.get('/export/summary', authenticate, getDeductionRequestsSummary);

// File Upload Routes
router.post('/files/upload', authenticate, upload.single('deduction_file'), uploadDeductionFile);
router.get('/files', authenticate, getDeductionFiles);
router.get('/files/:id', authenticate, getDeductionFileById);

// Batch Routes
console.log('🔄 Registering batch routes...');
router.get('/batches-debug', authenticate, (req, res) => {
    res.json({ message: 'Batches debug route working!' });
});
console.log('🔄 Registering batches route with function:', typeof getAvailableBatches);
router.get('/batches', authenticate, getAvailableBatches);
router.post('/batches/create-initial', authenticate, createInitialBatch);

// File Download Route
router.get('/files/download/:filename', authenticate, downloadDeductionFile);

// File Approval Routes
router.post('/files/:id/approve', authenticate, deductionFileValidation.approve, approveDeductionFile);
router.post('/files/:id/reject', authenticate, deductionFileValidation.reject, rejectDeductionFile);

// Payment Transactions Routes
router.get('/transactions', authenticate, getPaymentTransactions);

// Scheduled Processing Routes (for cron job)
router.post('/scheduled/process', processScheduledDeductions); // No auth for cron job

// Scheduled Deduction Files Routes (for employers)
router.get('/scheduled/files', authenticate, getScheduledDeductionFiles);
router.get('/scheduled/download/:filename', authenticate, downloadScheduledDeductionFile);

// Scheduled Deduction Approval Routes (for employers)
router.put('/scheduled/:id/approve', authenticate, approveScheduledDeduction);
router.post('/scheduled/bulk-approve', authenticate, bulkApproveScheduledDeductions);

// Deduction Processing Records Routes
router.get('/records/all', authenticate, getAllDeductionProcessingRecords);
router.get('/records', authenticate, getInstitutionDeductionProcessingRecords);
router.get('/records/financial', authenticate, getFinancialInstitutionDeductionProcessingRecords);

// Employer Payment Files Routes (for SACCOs)
router.get('/employer-payments', authenticate, getSaccoPaymentFiles);
router.get('/employer-payments/all', authenticate, getAllEmployerPaymentFiles);
router.get('/employer-payments/:id', authenticate, getEmployerPaymentFileById);
router.get('/employer-payments/download/:filename', authenticate, downloadEmployerPaymentFile);
router.get('/employer-payments/hub/download/:filename', authenticate, downloadEmployerPaymentFileHub);

module.exports = router;
