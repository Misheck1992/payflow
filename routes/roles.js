const express = require('express');
const router = express.Router();

// Import controllers
const {
    getRoles,
    getRoleById,
    getRolesByInstitution,
    createRole,
    updateRole,
    deleteRole
} = require('../controllers/roleController');

// Import middleware
const { authenticate, authorize } = require('../middleware/auth');
const { roleValidation, paramValidation } = require('../middleware/validation');

/**
 * @route   GET /api/roles
 * @desc    Get all roles with filtering
 * @access  Protected (All authenticated users)
 */
router.get('/',
    authenticate,
    getRoles
);

/**
 * @route   POST /api/roles
 * @desc    Create new role
 * @access  Protected (All authenticated users)
 */
router.post('/',
    authenticate,
    roleValidation.create,
    createRole
);

/**
 * @route   GET /api/roles/institution/:institution_id
 * @desc    Get roles by institution
 * @access  Protected (All authenticated users)
 */
router.get('/institution/:institution_id',
    authenticate,
    paramValidation.uuid.map(rule => rule.withMessage('Invalid institution ID format')),
    getRolesByInstitution
);

/**
 * @route   GET /api/roles/:id
 * @desc    Get role by ID
 * @access  Protected (All authenticated users)
 */
router.get('/:id',
    authenticate,
    paramValidation.uuid,
    getRoleById
);

/**
 * @route   PUT /api/roles/:id
 * @desc    Update role
 * @access  Protected (All authenticated users)
 */
router.put('/:id',
    authenticate,
    paramValidation.uuid,
    roleValidation.update,
    updateRole
);

/**
 * @route   DELETE /api/roles/:id
 * @desc    Delete role
 * @access  Protected (All authenticated users)
 */
router.delete('/:id',
    authenticate,
    paramValidation.uuid,
    deleteRole
);

module.exports = router;
