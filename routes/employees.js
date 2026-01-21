const express = require('express');
const router = express.Router();
const {
    createEmployee,
    getEmployees,
    getEmployeeById,
    updateEmployee,
    deleteEmployee,
    getEmployeesByDepartment,
    getEmployeesByPosition,
    getEmployeeStats,
    bulkCreateEmployees,
    generateEmployeeNumber,
    uploadEmployeesExcel,
    downloadEmployeeTemplate,
    previewEmployeesExcel
} = require('../controllers/employeeController');
const { authenticate, authorize } = require('../middleware/auth');
const { employeeValidation, paramValidation, queryValidation } = require('../middleware/validation');
const { handleValidationErrors } = require('../utils/helpers');
const { upload, handleUploadError, cleanupMiddleware } = require('../middleware/upload');

// Apply authentication to all routes
router.use(authenticate);

/**
 * @route   POST /api/employees
 * @desc    Create a new employee
 * @access  Private
 */
router.post('/',
    employeeValidation.create,
    handleValidationErrors,
    createEmployee
);

/**
 * @route   GET /api/employees
 * @desc    Get all employees for institution
 * @access  Private (All authenticated users)
 */
router.get('/',
    queryValidation.pagination,
    getEmployees
);

/**
 * @route   GET /api/employees/stats
 * @desc    Get employee statistics
 * @access  Private
 */
router.get('/stats',
    getEmployeeStats
);

/**
 * @route   GET /api/employees/generate-number
 * @desc    Generate next employee number
 * @access  Private
 */
router.get('/generate-number',
    generateEmployeeNumber
);

/**
 * @route   GET /api/employees/template
 * @desc    Download employee Excel template
 * @access  Private (Institution Admin, HR Manager)
 */
router.get('/template',
    authorize(['INSTITUTION_ADMIN']),
    downloadEmployeeTemplate
);

/**
 * @route   POST /api/employees/upload
 * @desc    Upload Excel file and import employees
 * @access  Private (Institution Admin, HR Manager)
 */
router.post('/upload',
    authorize(['INSTITUTION_ADMIN']),
    cleanupMiddleware,
    upload.single('excel_file'),
    handleUploadError,
    uploadEmployeesExcel
);

/**
 * @route   POST /api/employees/preview
 * @desc    Preview Excel file before import
 * @access  Private (Institution Admin, HR Manager)
 */
router.post('/preview',
    authorize(['INSTITUTION_ADMIN']),
    cleanupMiddleware,
    upload.single('excel_file'),
    handleUploadError,
    previewEmployeesExcel
);

/**
 * @route   POST /api/employees/bulk
 * @desc    Bulk create employees
 * @access  Private (Institution Admin, HR Manager)
 */
router.post('/bulk',
    authorize(['INSTITUTION_ADMIN']),
    employeeValidation.bulkCreate,
    handleValidationErrors,
    bulkCreateEmployees
);

/**
 * @route   GET /api/employees/department/:departmentId
 * @desc    Get employees by department
 * @access  Private (All authenticated users)
 */
router.get('/department/:departmentId',
    paramValidation.uuid,
    handleValidationErrors,
    getEmployeesByDepartment
);

/**
 * @route   GET /api/employees/position/:positionId
 * @desc    Get employees by position
 * @access  Private (All authenticated users)
 */
router.get('/position/:positionId',
    paramValidation.uuid,
    handleValidationErrors,
    getEmployeesByPosition
);

/**
 * @route   GET /api/employees/:id
 * @desc    Get employee by ID
 * @access  Private (All authenticated users)
 */
router.get('/:id',
    paramValidation.uuid,
    handleValidationErrors,
    getEmployeeById
);

/**
 * @route   PUT /api/employees/:id
 * @desc    Update employee
 * @access  Private
 */
router.put('/:id',
    paramValidation.uuid,
    employeeValidation.update,
    handleValidationErrors,
    updateEmployee
);

/**
 * @route   DELETE /api/employees/:id
 * @desc    Delete employee (soft delete)
 * @access  Private
 */
router.delete('/:id',
    paramValidation.uuid,
    handleValidationErrors,
    deleteEmployee
);

module.exports = router;
