const { validationResult } = require('express-validator');
const User = require('../models/User');
const Role = require('../models/Role');
const Institution = require('../models/Institution');
const { 
    formatResponse, 
    formatValidationErrors, 
    sanitizeInput 
} = require('../utils/helpers');

// User login
const login = async (req, res) => {
    try {
        // Check validation errors
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors.array()))
            );
        }

        const { username, password } = sanitizeInput(req.body);

        // Find user by username or email
        let user = await User.findByUsername(username);
        if (!user) {
            user = await User.findByEmail(username);
        }

        if (!user) {
            return res.status(401).json(
                formatResponse(false, 'Invalid credentials')
            );
        }

        // Account locking disabled for development
        // if (user.isLocked()) {
        //     return res.status(401).json(
        //         formatResponse(false, 'Account is temporarily locked due to multiple failed login attempts')
        //     );
        // }

        // Verify password
        const isValidPassword = await user.verifyPassword(password);
        
        if (!isValidPassword) {
            // Login tracking disabled for development
            // await user.updateLoginTracking(false);

            return res.status(401).json(
                formatResponse(false, 'Invalid credentials')
            );
        }

        // Check user status
        if (user.status !== 'ACTIVE') {
            return res.status(401).json(
                formatResponse(false, 'Account is not active')
            );
        }

        // Login tracking disabled for development
        // await user.updateLoginTracking(true);

        // Generate token
        const token = user.generateToken();

        // Return user data and token
        const userData = user.toJSON();
        delete userData.password_hash; // Remove sensitive data

        res.json(
            formatResponse(true, 'Login successful', {
                user: userData,
                token,
                expires_in: process.env.JWT_EXPIRES_IN || '24h'
            })
        );
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json(
            formatResponse(false, 'Login failed', null, [error.message])
        );
    }
};

// Get current user profile
const getProfile = async (req, res) => {
    try {
        const userData = req.user.toJSON();
        delete userData.password_hash; // Remove sensitive data

        res.json(
            formatResponse(true, 'Profile retrieved successfully', userData)
        );
    } catch (error) {
        console.error('Get profile error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve profile', null, [error.message])
        );
    }
};

// Update user profile
const updateProfile = async (req, res) => {
    try {
        // Check validation errors
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors.array()))
            );
        }

        const sanitizedData = sanitizeInput(req.body);
        
        // Remove fields that shouldn't be updated via profile
        delete sanitizedData.username;
        delete sanitizedData.email;
        delete sanitizedData.institution_id;
        delete sanitizedData.role_id;
        delete sanitizedData.is_super_admin;
        delete sanitizedData.status;

        // Update user
        sanitizedData.updated_by = req.user.id;
        await req.user.update(sanitizedData);

        const userData = req.user.toJSON();
        delete userData.password_hash;

        res.json(
            formatResponse(true, 'Profile updated successfully', userData)
        );
    } catch (error) {
        console.error('Update profile error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to update profile', null, [error.message])
        );
    }
};

// Change password
const changePassword = async (req, res) => {
    try {
        // Check validation errors
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors.array()))
            );
        }

        const { current_password, new_password } = sanitizeInput(req.body);

        // Verify current password
        const isValidPassword = await req.user.verifyPassword(current_password);
        
        if (!isValidPassword) {
            return res.status(400).json(
                formatResponse(false, 'Current password is incorrect')
            );
        }

        // Update password
        await req.user.update({ password: new_password });

        res.json(
            formatResponse(true, 'Password changed successfully')
        );
    } catch (error) {
        console.error('Change password error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to change password', null, [error.message])
        );
    }
};

// Refresh token
const refreshToken = async (req, res) => {
    try {
        // Generate new token
        const token = req.user.generateToken();

        res.json(
            formatResponse(true, 'Token refreshed successfully', {
                token,
                expires_in: process.env.JWT_EXPIRES_IN || '24h'
            })
        );
    } catch (error) {
        console.error('Refresh token error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to refresh token', null, [error.message])
        );
    }
};

// Logout (client-side token invalidation)
const logout = async (req, res) => {
    try {
        // In a more sophisticated system, you might want to blacklist the token
        // For now, we'll just return success and let the client handle token removal
        
        res.json(
            formatResponse(true, 'Logout successful')
        );
    } catch (error) {
        console.error('Logout error:', error);
        res.status(500).json(
            formatResponse(false, 'Logout failed', null, [error.message])
        );
    }
};

module.exports = {
    login,
    getProfile,
    updateProfile,
    changePassword,
    refreshToken,
    logout
};
