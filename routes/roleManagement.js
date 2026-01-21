const express = require('express');
const router = express.Router();

// Import controllers
const {
    seedInstitutionRoles,
    getPermissionTemplates,
    getInstitutionRoles,
    createCustomRole,
    updateRolePermissions,
    getRolePermissionsMatrix,
    checkUserPermissions,
    getUserPermissions,
    validatePermissions
} = require('../controllers/roleManagementController');

// Import middleware
const { authenticate, authorize } = require('../middleware/auth');
const { body, param } = require('express-validator');

/**
 * @route   POST /api/role-management/seed
 * @desc    Seed roles for an institution based on institution type
 * @access  Private (Admin only)
 */
router.post('/seed',
    authenticate,
    authorize(['INSTITUTION_ADMIN', 'SACCO_ADMIN', 'MFI_ADMIN', 'BANK_ADMIN', 'HR_ADMIN']),
    [
        body('institution_id')
            .notEmpty()
            .withMessage('Institution ID is required')
            .isUUID()
            .withMessage('Institution ID must be a valid UUID'),
        body('institution_type')
            .notEmpty()
            .withMessage('Institution type is required')
            .isIn(['SACCO', 'MFI', 'BANK', 'EMPLOYER'])
            .withMessage('Invalid institution type')
    ],
    seedInstitutionRoles
);

/**
 * @route   GET /api/role-management/permission-templates/:institution_type
 * @desc    Get permission templates and suggestions for institution type
 * @access  Private (Admin only)
 */
router.get('/permission-templates/:institution_type',
    authenticate,
    authorize(['INSTITUTION_ADMIN', 'ADMIN']),
    [
        param('institution_type')
            .isIn(['SACCO', 'MFI', 'BANK', 'EMPLOYER'])
            .withMessage('Invalid institution type')
    ],
    getPermissionTemplates
);

/**
 * @route   GET /api/role-management/institution-roles
 * @desc    Get all roles for current institution
 * @access  Private (Admin only)
 */
router.get('/institution-roles',
    authenticate,
    authorize(['INSTITUTION_ADMIN', 'ADMIN']),
    getInstitutionRoles
);

/**
 * @route   POST /api/role-management/custom-role
 * @desc    Create a custom role
 * @access  Private (Admin only)
 */
router.post('/custom-role',
    authenticate,
    authorize(['INSTITUTION_ADMIN', 'ADMIN']),
    [
        body('role_name')
            .notEmpty()
            .withMessage('Role name is required')
            .isLength({ min: 2, max: 100 })
            .withMessage('Role name must be between 2 and 100 characters'),
        body('role_code')
            .notEmpty()
            .withMessage('Role code is required')
            .matches(/^[A-Z_]+$/)
            .withMessage('Role code must contain only uppercase letters and underscores'),
        body('description')
            .optional()
            .isLength({ max: 500 })
            .withMessage('Description must not exceed 500 characters'),
        body('permissions')
            .isObject()
            .withMessage('Permissions must be an object')
    ],
    createCustomRole
);

/**
 * @route   PUT /api/role-management/role/:roleId/permissions
 * @desc    Update role permissions
 * @access  Private (Admin only)
 */
router.put('/role/:roleId/permissions',
    authenticate,
    authorize(['INSTITUTION_ADMIN', 'ADMIN']),
    [
        param('roleId')
            .isUUID()
            .withMessage('Role ID must be a valid UUID'),
        body('permissions')
            .isObject()
            .withMessage('Permissions must be an object'),
        body('description')
            .optional()
            .isLength({ max: 500 })
            .withMessage('Description must not exceed 500 characters')
    ],
    updateRolePermissions
);

/**
 * @route   GET /api/role-management/permissions-matrix
 * @desc    Get role permissions matrix for current institution
 * @access  Private (Admin only)
 */
router.get('/permissions-matrix',
    authenticate,
    authorize(['INSTITUTION_ADMIN', 'ADMIN']),
    getRolePermissionsMatrix
);

/**
 * @route   GET /api/role-management/check-permission/:resource/:action
 * @desc    Check if current user has specific permission
 * @access  Private (All authenticated users)
 */
router.get('/check-permission/:resource/:action',
    authenticate,
    [
        param('resource')
            .notEmpty()
            .withMessage('Resource is required'),
        param('action')
            .notEmpty()
            .withMessage('Action is required')
    ],
    checkUserPermissions
);

/**
 * @route   GET /api/role-management/my-permissions
 * @desc    Get current user's effective permissions
 * @access  Private (All authenticated users)
 */
router.get('/my-permissions',
    authenticate,
    getUserPermissions
);

/**
 * @route   POST /api/role-management/validate-permissions
 * @desc    Validate permissions structure
 * @access  Private (Admin only)
 */
router.post('/validate-permissions',
    authenticate,
    authorize(['INSTITUTION_ADMIN', 'ADMIN']),
    [
        body('permissions')
            .isObject()
            .withMessage('Permissions must be an object')
    ],
    validatePermissions
);

module.exports = router;
