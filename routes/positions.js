const express = require('express');
const router = express.Router();
const {
    createPosition,
    getPositions,
    getPositionsByDepartment,
    getPositionById,
    updatePosition,
    deletePosition,
    getSalaryGrades,
    getPositionStats,
    bulkCreatePositions
} = require('../controllers/positionController');
const { authenticate, authorize } = require('../middleware/auth');
const { positionValidation, paramValidation, queryValidation } = require('../middleware/validation');
const { handleValidationErrors } = require('../utils/helpers');

// Apply authentication to all routes
router.use(authenticate);

/**
 * @route   POST /api/positions
 * @desc    Create a new position
 * @access  Private (All authenticated users)
 */
router.post('/',
    positionValidation.create,
    handleValidationErrors,
    createPosition
);

/**
 * @route   GET /api/positions
 * @desc    Get all positions for institution
 * @access  Private (All authenticated users)
 */
router.get('/',
    queryValidation.pagination,
    getPositions
);

/**
 * @route   GET /api/positions/salary-grades
 * @desc    Get salary grades
 * @access  Private (All authenticated users)
 */
router.get('/salary-grades',
    getSalaryGrades
);

/**
 * @route   GET /api/positions/stats
 * @desc    Get position statistics
 * @access  Private (All authenticated users)
 */
router.get('/stats',
    getPositionStats
);

/**
 * @route   GET /api/positions/department/:departmentId
 * @desc    Get positions by department
 * @access  Private (All authenticated users)
 */
router.get('/department/:departmentId',
    paramValidation.uuid,
    handleValidationErrors,
    getPositionsByDepartment
);

/**
 * @route   GET /api/positions/:id
 * @desc    Get position by ID
 * @access  Private (All authenticated users)
 */
router.get('/:id',
    paramValidation.uuid,
    handleValidationErrors,
    getPositionById
);

/**
 * @route   PUT /api/positions/:id
 * @desc    Update position
 * @access  Private (All authenticated users)
 */
router.put('/:id',
    paramValidation.uuid,
    positionValidation.update,
    handleValidationErrors,
    updatePosition
);

/**
 * @route   DELETE /api/positions/:id
 * @desc    Delete position
 * @access  Private (All authenticated users)
 */
router.delete('/:id',
    paramValidation.uuid,
    handleValidationErrors,
    deletePosition
);

/**
 * @route   POST /api/positions/bulk
 * @desc    Bulk create positions
 * @access  Private (All authenticated users)
 */
router.post('/bulk',
    bulkCreatePositions
);

module.exports = router;
