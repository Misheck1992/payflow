const express = require('express');
const router = express.Router();

// Import controllers
const {
    createUser,
    getUsers,
    getUserById,
    updateUser,
    deleteUser,
    getUsersByInstitution
} = require('../controllers/userController');

// Import middleware
const { authenticate, authorize, requireInstitution } = require('../middleware/auth');
const { userValidation, paramValidation, queryValidation } = require('../middleware/validation');

/**
 * @route   GET /api/users/ping
 * @desc    Test users route
 * @access  Public
 */
router.get('/ping', (req, res) => {
    console.log('Users ping route hit');
    res.json({ message: 'Users routes working' });
});

/**
 * @route   GET /api/users/me
 * @desc    Get current user info (debug)
 * @access  Protected
 */
router.get('/me', authenticate, (req, res) => {
    res.json({
        success: true,
        message: 'Current user information',
        data: {
            id: req.user.id,
            username: req.user.username,
            email: req.user.email,
            first_name: req.user.first_name,
            last_name: req.user.last_name,
            institution_id: req.user.institution_id,
            role_id: req.user.role_id,
            is_super_admin: req.user.is_super_admin,
            status: req.user.status,
            role: req.user.role ? {
                id: req.user.role.id,
                code: req.user.role.code,
                name: req.user.role.name,
                description: req.user.role.description
            } : null
        }
    });
});

/**
 * @route   POST /api/users/simple-test
 * @desc    Simple user creation test
 * @access  Public
 */
router.post('/simple-test', async (req, res) => {
    try {
        console.log('Simple test route hit, body:', req.body);

        const User = require('../models/User');
        const { generateUUID } = require('../utils/helpers');

        // Create a simple user object
        const userData = {
            id: generateUUID(),
            institution_id: req.body.institution_id,
            username: req.body.username,
            email: req.body.email,
            first_name: req.body.first_name,
            last_name: req.body.last_name,
            status: 'ACTIVE',
            role_id: req.body.role_id || null
        };

        console.log('Creating user with data:', userData);

        const user = new User(userData);
        await user.hashPassword(req.body.password);

        console.log('Password hashed, saving user...');
        await user.save();

        console.log('User saved successfully');

        res.status(201).json({
            success: true,
            message: 'User created successfully',
            data: {
                id: user.id,
                username: user.username,
                email: user.email,
                first_name: user.first_name,
                last_name: user.last_name,
                institution_id: user.institution_id,
                role_id: user.role_id
            }
        });

    } catch (error) {
        console.error('Simple test error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create user',
            error: error.message
        });
    }
});

/**
 * @route   GET /api/users
 * @desc    Get all users with filtering and pagination
 * @access  Protected
 */
router.get('/',
    authenticate,
    [...queryValidation.pagination],
    getUsers
);

/**
 * @route   POST /api/users
 * @desc    Create new user
 * @access  Protected
 */
router.post('/',
    authenticate,
    userValidation.create,
    createUser
);

/**
 * @route   POST /api/users/test
 * @desc    Create new user (TEST ONLY - NO AUTH)
 * @access  Public (for testing)
 */
router.post('/test',
    (req, res, next) => {
        console.log('Test route hit, body:', req.body);
        next();
    },
    userValidation.create,
    createUser
);

/**
 * @route   GET /api/users/institution/:institution_id
 * @desc    Get users by institution
 * @access  Protected
 */
router.get('/institution/:institution_id',
    authenticate,
    paramValidation.uuid.map(rule => rule.withMessage('Invalid institution ID format')),
    [...queryValidation.pagination],
    getUsersByInstitution
);

/**
 * @route   GET /api/users/:id
 * @desc    Get user by ID
 * @access  Protected
 */
router.get('/:id',
    authenticate,
    paramValidation.uuid,
    getUserById
);

/**
 * @route   PUT /api/users/:id
 * @desc    Update user
 * @access  Protected
 */
router.put('/:id',
    authenticate,
    paramValidation.uuid,
    userValidation.update,
    updateUser
);

/**
 * @route   DELETE /api/users/:id
 * @desc    Delete user
 * @access  Protected
 */
router.delete('/:id',
    authenticate,
    paramValidation.uuid,
    deleteUser
);

module.exports = router;
