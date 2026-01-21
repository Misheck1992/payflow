const express = require('express');
const router = express.Router();

// Import controllers
const {
    searchEmployees,
    getEmployeeDetails,
    createDeductionRequest,
    getDeductionRequests,
    getReceivedDeductionRequests,
    getAllDueRequests,
    getDeductionRequestById,
    updateDeductionRequest,
    deleteDeductionRequest,
    calculateAffordability,
    getDeductionRequestStats
} = require('../controllers/deductionRequestController');

// Import middleware
const { authenticate, authorize } = require('../middleware/auth');
const { deductionRequestValidation, paramValidation, handleValidationErrors } = require('../middleware/validation');

/**
 * @route   GET /api/deduction-requests/search/employees
 * @desc    Search employees for deduction requests
 * @access  Private (SACCO users)
 */
router.get('/search/employees',
    authenticate,
    authorize(['ADMIN', 'MANAGER', 'OFFICER', 'INSTITUTION_ADMIN']),
    searchEmployees
);

/**
 * @route   GET /api/deduction-requests/employees/:employeeId
 * @desc    Get employee details for deduction request
 * @access  Private (SACCO users)
 */
router.get('/employees/:employeeId',
    authenticate,
    authorize(['ADMIN', 'MANAGER', 'OFFICER', 'INSTITUTION_ADMIN']),
    paramValidation.uuid,
    handleValidationErrors,
    getEmployeeDetails
);

/**
 * @route   POST /api/deduction-requests/affordability
 * @desc    Calculate employee affordability
 * @access  Private (SACCO users)
 */
router.post('/affordability',
    authenticate,
    authorize(['ADMIN', 'MANAGER', 'OFFICER', 'INSTITUTION_ADMIN']),
    deductionRequestValidation.affordability,
    handleValidationErrors,
    calculateAffordability
);

/**
 * @route   POST /api/deduction-requests
 * @desc    Create deduction request
 * @access  Private (SACCO users)
 */
router.post('/',
    authenticate,
    authorize(['ADMIN', 'MANAGER', 'OFFICER', 'INSTITUTION_ADMIN']),
    deductionRequestValidation.create,
    handleValidationErrors,
    createDeductionRequest
);

/**
 * @route   GET /api/deduction-requests
 * @desc    Get deduction requests (requester view - for SACCOs)
 * @access  Private (SACCO users)
 */
router.get('/',
    authenticate,
    authorize(['ADMIN', 'MANAGER', 'OFFICER', 'INSTITUTION_ADMIN']),
    getDeductionRequests
);

/**
 * @route   GET /api/deduction-requests/received
 * @desc    Get received deduction requests (employer view)
 * @access  Private (Institution Admin)
 */
router.get('/received',
    authenticate,
    authorize(['ADMIN', 'MANAGER', 'OFFICER', 'INSTITUTION_ADMIN']),
    getReceivedDeductionRequests
);

/**
 * @route   GET /api/deduction-requests/all-due
 * @desc    Get all due requests across all employers (hub view)
 * @access  Private (Hub users - ADMIN, MANAGER, OFFICER)
 */
router.get('/all-due',
    authenticate,
    authorize(['ADMIN', 'MANAGER', 'OFFICER']),
    getAllDueRequests
);

/**
 * @route   GET /api/deduction-requests/stats
 * @desc    Get deduction request statistics
 * @access  Private (All authenticated users)
 */
router.get('/stats',
    authenticate,
    authorize(['ADMIN', 'MANAGER', 'OFFICER', 'STAFF', 'INSTITUTION_ADMIN']),
    getDeductionRequestStats
);

/**
 * @route   GET /api/deduction-requests/:id
 * @desc    Get single deduction request
 * @access  Private (Requester or Employer)
 */
router.get('/:id',
    authenticate,
    authorize(['ADMIN', 'MANAGER', 'OFFICER', 'STAFF', 'INSTITUTION_ADMIN']),
    paramValidation.uuid,
    handleValidationErrors,
    getDeductionRequestById
);

/**
 * @route   PUT /api/deduction-requests/:id
 * @desc    Update deduction request
 * @access  Private (Requester or Employer)
 */
router.put('/:id',
    authenticate,
    authorize(['ADMIN', 'MANAGER', 'OFFICER', 'INSTITUTION_ADMIN']),
    paramValidation.uuid,
    deductionRequestValidation.update,
    handleValidationErrors,
    updateDeductionRequest
);

/**
 * @route   DELETE /api/deduction-requests/:id
 * @desc    Cancel deduction request
 * @access  Private (Requester only)
 */
router.delete('/:id',
    authenticate,
    authorize(['ADMIN', 'MANAGER', 'INSTITUTION_ADMIN']),
    paramValidation.uuid,
    handleValidationErrors,
    deleteDeductionRequest
);

module.exports = router;
