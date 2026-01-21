const { validationResult } = require('express-validator');
const User = require('../models/User');
const Role = require('../models/Role');
const Institution = require('../models/Institution');
const {
    formatResponse,
    formatValidationErrors,
    sanitizeInput,
    generateUsername,
    paginate,
    formatPaginationResponse
} = require('../utils/helpers');

// Create new user
const createUser = async (req, res) => {
    try {
        console.log('Create user request body:', req.body);

        // Check validation errors
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            console.log('Validation errors:', errors.array());
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors.array()))
            );
        }

        const sanitizedData = sanitizeInput(req.body);
        console.log('Sanitized data:', sanitizedData);

        // Auto-generate username if not provided
        if (!sanitizedData.username) {
            if (!sanitizedData.first_name || !sanitizedData.last_name) {
                return res.status(400).json(
                    formatResponse(false, 'First name and last name are required for username generation')
                );
            }

            // Generate username and ensure it's unique
            let generatedUsername;
            let isUnique = false;
            let attempts = 0;
            const maxAttempts = 10;

            while (!isUnique && attempts < maxAttempts) {
                generatedUsername = generateUsername(sanitizedData.first_name, sanitizedData.last_name);

                // Check if username already exists
                const existingUser = await User.findByUsername(generatedUsername);
                if (!existingUser) {
                    isUnique = true;
                } else {
                    attempts++;
                }
            }

            if (!isUnique) {
                return res.status(500).json(
                    formatResponse(false, 'Unable to generate unique username. Please try again.')
                );
            }

            sanitizedData.username = generatedUsername;
            console.log('Generated username:', generatedUsername);
        }

        // Verify institution exists
        const institution = await Institution.findById(sanitizedData.institution_id);
        if (!institution) {
            return res.status(404).json(
                formatResponse(false, 'Institution not found')
            );
        }

        // Verify role exists and belongs to the institution
        if (sanitizedData.role_id) {
            const role = await Role.findById(sanitizedData.role_id);
            if (!role) {
                return res.status(404).json(
                    formatResponse(false, 'Role not found')
                );
            }

            if (role.institution_id !== sanitizedData.institution_id) {
                return res.status(400).json(
                    formatResponse(false, 'Role does not belong to the specified institution')
                );
            }
        }

        // Create user instance
        const user = new User({
            ...sanitizedData,
            created_by: req.user?.id
        });

        // Hash password
        await user.hashPassword(sanitizedData.password);

        // Save to database
        await user.save();

        // Get user with role and institution info
        const savedUser = await User.findById(user.id);
        const userData = savedUser.toJSON();
        delete userData.password_hash; // Remove sensitive data

        res.status(201).json(
            formatResponse(true, 'User created successfully', userData)
        );
    } catch (error) {
        console.error('Create user error:', error);
        console.error('Error stack:', error.stack);
        console.error('Error type:', typeof error);
        console.error('Error message type:', typeof error.message);

        if (error.message === 'Username already exists' || error.message === 'Email already exists') {
            return res.status(409).json(
                formatResponse(false, error.message)
            );
        }

        // Ensure error message is a string
        const errorMessage = typeof error.message === 'string' ? error.message : String(error);

        res.status(500).json(
            formatResponse(false, 'Failed to create user', null, [errorMessage])
        );
    }
};

// Get all users with filtering and pagination
const getUsers = async (req, res) => {
    try {
        const { 
            page = 1, 
            limit = 10, 
            institution_id, 
            status, 
            role_id,
            search 
        } = req.query;

        // Prepare filters
        const filters = {};
        if (institution_id) filters.institution_id = institution_id;
        if (status) filters.status = status;
        if (role_id) filters.role_id = role_id;
        if (search) filters.search = search;

        // For non-super admins, restrict to their institution
        if (!req.user.is_super_admin) {
            filters.institution_id = req.user.institution_id;
        }

        // Prepare pagination
        const paginationParams = paginate(parseInt(page) || 1, parseInt(limit) || 10);

        // Get users and total count
        const [users, total] = await Promise.all([
            User.findAll(filters, paginationParams),
            User.count(filters)
        ]);

        // Remove sensitive data
        const userData = users.map(user => {
            const data = user.toJSON();
            delete data.password_hash;
            return data;
        });

        // Format response with pagination
        const response = formatPaginationResponse(userData, total, page, limit);

        res.json(formatResponse(true, 'Users retrieved successfully', response));
    } catch (error) {
        console.error('Get users error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve users', null, [error.message])
        );
    }
};

// Get user by ID
const getUserById = async (req, res) => {
    try {
        const { id } = req.params;

        const user = await User.findById(id);
        
        if (!user) {
            return res.status(404).json(
                formatResponse(false, 'User not found')
            );
        }

        // Check if user can access this user's data
        if (!req.user.is_super_admin && req.user.institution_id !== user.institution_id) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        const userData = user.toJSON();
        delete userData.password_hash;

        res.json(
            formatResponse(true, 'User retrieved successfully', userData)
        );
    } catch (error) {
        console.error('Get user by ID error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve user', null, [error.message])
        );
    }
};

// Update user
const updateUser = async (req, res) => {
    try {
        // Check validation errors
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors.array()))
            );
        }

        const { id } = req.params;
        const sanitizedData = sanitizeInput(req.body);

        // Find user
        const user = await User.findById(id);
        if (!user) {
            return res.status(404).json(
                formatResponse(false, 'User not found')
            );
        }

        // Check if user can update this user
        if (!req.user.is_super_admin && req.user.institution_id !== user.institution_id) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        // Verify role if being updated
        if (sanitizedData.role_id) {
            const role = await Role.findById(sanitizedData.role_id);
            if (!role) {
                return res.status(404).json(
                    formatResponse(false, 'Role not found')
                );
            }
            
            if (role.institution_id !== user.institution_id) {
                return res.status(400).json(
                    formatResponse(false, 'Role does not belong to user\'s institution')
                );
            }
        }

        // Update user
        sanitizedData.updated_by = req.user.id;
        await user.update(sanitizedData);

        // Get updated user data
        const updatedUser = await User.findById(id);
        const userData = updatedUser.toJSON();
        delete userData.password_hash;

        res.json(
            formatResponse(true, 'User updated successfully', userData)
        );
    } catch (error) {
        console.error('Update user error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to update user', null, [error.message])
        );
    }
};

// Delete user
const deleteUser = async (req, res) => {
    try {
        const { id } = req.params;

        // Check if user exists
        const user = await User.findById(id);
        if (!user) {
            return res.status(404).json(
                formatResponse(false, 'User not found')
            );
        }

        // Check if user can delete this user
        if (!req.user.is_super_admin && req.user.institution_id !== user.institution_id) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        // Prevent self-deletion
        if (user.id === req.user.id) {
            return res.status(400).json(
                formatResponse(false, 'Cannot delete your own account')
            );
        }

        // Delete user
        const deleted = await User.delete(id);
        
        if (!deleted) {
            return res.status(500).json(
                formatResponse(false, 'Failed to delete user')
            );
        }

        res.json(
            formatResponse(true, 'User deleted successfully')
        );
    } catch (error) {
        console.error('Delete user error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to delete user', null, [error.message])
        );
    }
};

// Get users by institution
const getUsersByInstitution = async (req, res) => {
    try {
        const { institution_id } = req.params;
        const { page = 1, limit = 10, status, role_id, search } = req.query;

        // Check if user can access this institution's users
        if (!req.user.is_super_admin && req.user.institution_id !== institution_id) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        // Prepare filters
        const filters = { institution_id };
        if (status) filters.status = status;
        if (role_id) filters.role_id = role_id;
        if (search) filters.search = search;

        // Prepare pagination
        const paginationParams = paginate(parseInt(page) || 1, parseInt(limit) || 10);

        // Get users and total count
        const [users, total] = await Promise.all([
            User.findAll(filters, paginationParams),
            User.count(filters)
        ]);

        // Remove sensitive data
        const userData = users.map(user => {
            const data = user.toJSON();
            delete data.password_hash;
            return data;
        });

        // Format response with pagination
        const response = formatPaginationResponse(userData, total, page, limit);

        res.json(formatResponse(true, 'Institution users retrieved successfully', response));
    } catch (error) {
        console.error('Get users by institution error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve institution users', null, [error.message])
        );
    }
};

module.exports = {
    createUser,
    getUsers,
    getUserById,
    updateUser,
    deleteUser,
    getUsersByInstitution
};
