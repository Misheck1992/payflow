const express = require('express');
const router = express.Router();

// Import controllers
const {
    login,
    getProfile,
    updateProfile,
    changePassword,
    refreshToken,
    logout
} = require('../controllers/authController');

// Import middleware
const { authenticate } = require('../middleware/auth');
const { authValidation } = require('../middleware/validation');

/**
 * @route   POST /api/auth/login
 * @desc    User login
 * @access  Public
 */
router.post('/login',
    authValidation.login,
    login
);

/**
 * @route   GET /api/auth/profile
 * @desc    Get current user profile
 * @access  Protected
 */
router.get('/profile',
    authenticate,
    getProfile
);

/**
 * @route   PUT /api/auth/profile
 * @desc    Update current user profile
 * @access  Protected
 */
router.put('/profile',
    authenticate,
    authValidation.updateProfile,
    updateProfile
);

/**
 * @route   POST /api/auth/change-password
 * @desc    Change user password
 * @access  Protected
 */
router.post('/change-password',
    authenticate,
    authValidation.changePassword,
    changePassword
);

/**
 * @route   POST /api/auth/refresh-token
 * @desc    Refresh JWT token
 * @access  Protected
 */
router.post('/refresh-token',
    authenticate,
    refreshToken
);

/**
 * @route   POST /api/auth/logout
 * @desc    User logout
 * @access  Protected
 */
router.post('/logout',
    authenticate,
    logout
);

module.exports = router;
