const express = require('express');
const router = express.Router();
const {
    createDepartment,
    getDepartments,
    getDepartmentHierarchy,
    getDepartmentById,
    updateDepartment,
    deleteDepartment,
    getDepartmentStats,
    bulkCreateDepartments
} = require('../controllers/departmentController');
const { authenticate, authorize } = require('../middleware/auth');
const { departmentValidation, paramValidation, queryValidation } = require('../middleware/validation');
const { handleValidationErrors } = require('../utils/helpers');

// Apply authentication to all routes
router.use(authenticate);

/**
 * @route   POST /api/departments
 * @desc    Create a new department
 * @access  Private (All authenticated users)
 */
router.post('/',
    departmentValidation.create,
    handleValidationErrors,
    createDepartment
);

/**
 * @route   GET /api/departments
 * @desc    Get all departments for institution
 * @access  Private (All authenticated users)
 */
router.get('/',
    queryValidation.pagination,
    getDepartments
);

/**
 * @route   GET /api/departments/hierarchy
 * @desc    Get department hierarchy
 * @access  Private (All authenticated users)
 */
router.get('/hierarchy',
    getDepartmentHierarchy
);

/**
 * @route   GET /api/departments/stats
 * @desc    Get department statistics
 * @access  Private (All authenticated users)
 */
router.get('/stats',
    getDepartmentStats
);

/**
 * @route   GET /api/departments/:id
 * @desc    Get department by ID
 * @access  Private (All authenticated users)
 */
router.get('/:id',
    paramValidation.uuid,
    handleValidationErrors,
    getDepartmentById
);

/**
 * @route   PUT /api/departments/:id
 * @desc    Update department
 * @access  Private (All authenticated users)
 */
router.put('/:id',
    paramValidation.uuid,
    departmentValidation.update,
    handleValidationErrors,
    updateDepartment
);

/**
 * @route   DELETE /api/departments/:id
 * @desc    Delete department
 * @access  Private (All authenticated users)
 */
router.delete('/:id',
    paramValidation.uuid,
    handleValidationErrors,
    deleteDepartment
);

/**
 * @route   POST /api/departments/bulk
 * @desc    Bulk create departments
 * @access  Private (All authenticated users)
 */
router.post('/bulk',
    bulkCreateDepartments
);

module.exports = router;
