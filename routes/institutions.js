const express = require('express');
const router = express.Router();

// Import controllers
const {
    createInstitution,
    getInstitutions,
    getInstitutionById,
    getInstitutionByCode,
    updateInstitution,
    deleteInstitution,
    getInstitutionStats
} = require('../controllers/institutionController');

// Import validation middleware
const {
    institutionValidation,
    paramValidation,
    queryValidation
} = require('../middleware/validation');

// Import auth middleware (will be created later)
// const { authenticate, authorize } = require('../middleware/auth');

/**
 * @route   GET /api/institutions/stats
 * @desc    Get institution statistics
 * @access  Public (will be protected later)
 */
router.get('/stats', getInstitutionStats);

/**
 * @route   GET /api/institutions
 * @desc    Get all institutions with filtering and pagination
 * @access  Public (will be protected later)
 */
router.get('/', 
    [...queryValidation.pagination, ...queryValidation.institutionFilters],
    getInstitutions
);

// Middleware to convert camelCase to snake_case for institution creation
const convertCamelToSnake = (req, res, next) => {
    if (req.body) {
        const mapping = {
            'institutionName': 'institution_name',
            'institutionCode': 'institution_code',
            'institutionType': 'institution_type',
            'registrationNumber': 'registration_number',
            'taxNumber': 'tax_number',
            'contactPhone': 'contact_phone',
            'contactEmail': 'contact_email',
            'physicalAddress': 'physical_address',
            'postalAddress': 'postal_address'
        };

        for (const [camelKey, snakeKey] of Object.entries(mapping)) {
            if (req.body[camelKey] !== undefined) {
                req.body[snakeKey] = req.body[camelKey];
                // Keep the original for backward compatibility
                // delete req.body[camelKey];
            }
        }
    }
    next();
};

/**
 * @route   POST /api/institutions
 * @desc    Create new institution
 * @access  Protected (Admin only)
 */
router.post('/',
    // authenticate,
    // authorize(['SUPER_ADMIN', 'INSTITUTION_ADMIN']),
    convertCamelToSnake,
    institutionValidation.create,
    createInstitution
);

/**
 * @route   GET /api/institutions/code/:code
 * @desc    Get institution by code
 * @access  Public (will be protected later)
 */
router.get('/code/:code',
    paramValidation.institutionCode,
    getInstitutionByCode
);

/**
 * @route   GET /api/institutions/:id
 * @desc    Get institution by ID
 * @access  Public (will be protected later)
 */
router.get('/:id',
    paramValidation.uuid,
    getInstitutionById
);

/**
 * @route   PUT /api/institutions/:id
 * @desc    Update institution
 * @access  Protected (Admin only)
 */
router.put('/:id',
    // authenticate,
    // authorize(['SUPER_ADMIN', 'INSTITUTION_ADMIN']),
    paramValidation.uuid,
    institutionValidation.update,
    updateInstitution
);

/**
 * @route   DELETE /api/institutions/:id
 * @desc    Delete institution
 * @access  Protected (Super Admin only)
 */
router.delete('/:id',
    // authenticate,
    // authorize(['SUPER_ADMIN']),
    paramValidation.uuid,
    deleteInstitution
);

module.exports = router;
