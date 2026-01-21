const { validationResult } = require('express-validator');
const bcrypt = require('bcryptjs');
const Institution = require('../models/Institution');
const User = require('../models/User');
const { executeQuery } = require('../config/database');
const { formatResponse, formatValidationErrors, sanitizeInput, generateUsername } = require('../utils/helpers');
const { v4: uuidv4 } = require('uuid');

// Create institution (Super Admin only)
const createInstitution = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
            );
        }

        // Check if user is super admin
        if (!req.user.is_super_admin) {
            return res.status(403).json(
                formatResponse(false, 'Access denied. Super admin privileges required.')
            );
        }

        const sanitizedData = sanitizeInput(req.body);
        
        // Check if institution code already exists
        const existingInstitution = await Institution.findByCode(sanitizedData.institution_code);
        if (existingInstitution) {
            return res.status(409).json(
                formatResponse(false, 'Institution code already exists')
            );
        }

        // Create institution
        const institution = new Institution({
            ...sanitizedData,
            status: 'ACTIVE',
            created_by: req.user.id
        });

        await institution.save();

        // Create default roles for the institution
        await createDefaultRoles(institution.id);

        res.status(201).json(
            formatResponse(true, 'Institution created successfully', institution.toJSON())
        );

    } catch (error) {
        console.error('Create institution error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to create institution', null, [error.message])
        );
    }
};

// Create institution admin user (Super Admin only)
const createInstitutionAdmin = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
            );
        }

        // Check if user is super admin
        if (!req.user.is_super_admin) {
            return res.status(403).json(
                formatResponse(false, 'Access denied. Super admin privileges required.')
            );
        }

        const sanitizedData = sanitizeInput(req.body);
        const { first_name, last_name, email, password } = sanitizedData;
        const { institution_id } = req.params;

        // Verify institution exists
        const institution = await Institution.findById(institution_id);
        if (!institution) {
            return res.status(404).json(
                formatResponse(false, 'Institution not found')
            );
        }

        // Check if email already exists
        const existingUser = await User.findByEmail(email);
        if (existingUser) {
            return res.status(409).json(
                formatResponse(false, 'Email already exists')
            );
        }

        // Generate username
        const username = await generateUsername(first_name, last_name);

        // Get INSTITUTION_ADMIN role for this institution
        const adminRoleQuery = `
            SELECT id FROM roles 
            WHERE institution_id = ? AND role_code = 'INSTITUTION_ADMIN'
        `;
        const adminRoles = await executeQuery(adminRoleQuery, [institution_id]);
        
        if (adminRoles.length === 0) {
            return res.status(400).json(
                formatResponse(false, 'Institution admin role not found. Please contact system administrator.')
            );
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create user
        const user = new User({
            institution_id,
            username,
            email,
            password_hash: hashedPassword,
            first_name,
            last_name,
            role_id: adminRoles[0].id,
            status: 'ACTIVE',
            created_by: req.user.id
        });

        await user.save();

        // Return user data without password
        const userData = user.toJSON();
        delete userData.password_hash;

        res.status(201).json(
            formatResponse(true, 'Institution admin created successfully', {
                user: userData,
                institution: institution.toJSON(),
                generated_username: username
            })
        );

    } catch (error) {
        console.error('Create institution admin error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to create institution admin', null, [error.message])
        );
    }
};

// Get all institutions (Super Admin only)
const getAllInstitutions = async (req, res) => {
    try {
        // Check if user is super admin
        if (!req.user.is_super_admin) {
            return res.status(403).json(
                formatResponse(false, 'Access denied. Super admin privileges required.')
            );
        }

        const query = `
            SELECT i.*,
                   COUNT(u.id) as user_count
            FROM institutions i
            LEFT JOIN users u ON i.id = u.institution_id
            WHERE i.institution_type != 'HUB'
            GROUP BY i.id
            ORDER BY i.created_at DESC
            LIMIT 50
        `;

        const institutions = await executeQuery(query);

        res.json(
            formatResponse(true, 'Institutions retrieved successfully', {
                institutions,
                total: institutions.length
            })
        );

    } catch (error) {
        console.error('Get all institutions error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to get institutions', null, [error.message])
        );
    }
};

// Get institution details with users (Super Admin only)
const getInstitutionDetails = async (req, res) => {
    try {
        // Check if user is super admin
        if (!req.user.is_super_admin) {
            return res.status(403).json(
                formatResponse(false, 'Access denied. Super admin privileges required.')
            );
        }

        const { id } = req.params;
        
        const institution = await Institution.findById(id);
        if (!institution) {
            return res.status(404).json(
                formatResponse(false, 'Institution not found')
            );
        }

        // Get institution users
        const usersQuery = `
            SELECT u.id, u.username, u.email, u.first_name, u.last_name, 
                   u.status, u.created_at, r.role_name, r.role_code
            FROM users u
            LEFT JOIN roles r ON u.role_id = r.id
            WHERE u.institution_id = ?
            ORDER BY u.created_at DESC
        `;
        const users = await executeQuery(usersQuery, [id]);

        // Get institution statistics
        const statsQuery = `
            SELECT 
                COUNT(CASE WHEN u.status = 'ACTIVE' THEN 1 END) as active_users,
                COUNT(CASE WHEN u.status = 'SUSPENDED' THEN 1 END) as suspended_users,
                COUNT(e.id) as total_employees,
                COUNT(dr.id) as total_deduction_requests
            FROM institutions i
            LEFT JOIN users u ON i.id = u.institution_id
            LEFT JOIN employees e ON i.id = e.institution_id
            LEFT JOIN deduction_requests dr ON i.id = dr.institution_id OR i.id = dr.employer_institution_id
            WHERE i.id = ?
            GROUP BY i.id
        `;
        const stats = await executeQuery(statsQuery, [id]);

        res.json(
            formatResponse(true, 'Institution details retrieved successfully', {
                institution: institution.toJSON(),
                users,
                statistics: stats[0] || {
                    active_users: 0,
                    suspended_users: 0,
                    total_employees: 0,
                    total_deduction_requests: 0
                }
            })
        );

    } catch (error) {
        console.error('Get institution details error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to get institution details', null, [error.message])
        );
    }
};

// Helper function to create default roles for new institution
async function createDefaultRoles(institutionId) {
    const defaultRoles = [
        {
            role_name: 'Institution Administrator',
            role_code: 'INSTITUTION_ADMIN',
            description: 'Full administrative access to institution',
            permissions: {
                users: ["create", "read", "update", "delete"],
                employees: ["create", "read", "update", "delete"],
                deduction_requests: ["create", "read", "update", "delete"],
                reports: ["read", "export"],
                settings: ["read", "update"]
            }
        },
        {
            role_name: 'Manager',
            role_code: 'MANAGER',
            description: 'Management level access',
            permissions: {
                users: ["read", "update"],
                employees: ["create", "read", "update"],
                deduction_requests: ["create", "read", "update"],
                reports: ["read", "export"]
            }
        },
        {
            role_name: 'Officer',
            role_code: 'OFFICER',
            description: 'Officer level access',
            permissions: {
                employees: ["read", "update"],
                deduction_requests: ["create", "read", "update"],
                reports: ["read"]
            }
        },
        {
            role_name: 'Staff',
            role_code: 'STAFF',
            description: 'Basic staff access',
            permissions: {
                employees: ["read"],
                deduction_requests: ["read"],
                reports: ["read"]
            }
        }
    ];

    for (const roleData of defaultRoles) {
        const roleQuery = `
            INSERT IGNORE INTO roles (id, institution_id, role_name, role_code, description, permissions)
            VALUES (?, ?, ?, ?, ?, ?)
        `;

        await executeQuery(roleQuery, [
            uuidv4(),
            institutionId,
            roleData.role_name,
            roleData.role_code,
            roleData.description,
            JSON.stringify(roleData.permissions)
        ]);
    }
}

// Update institution (Super Admin only)
const updateInstitution = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
            );
        }

        if (!req.user.is_super_admin) {
            return res.status(403).json(
                formatResponse(false, 'Access denied. Super admin privileges required.')
            );
        }

        const { id } = req.params;
        const sanitizedData = sanitizeInput(req.body);

        const institution = await Institution.findById(id);
        if (!institution) {
            return res.status(404).json(
                formatResponse(false, 'Institution not found')
            );
        }

        // Update institution
        sanitizedData.updated_by = req.user.id;
        await institution.update(sanitizedData);

        res.json(
            formatResponse(true, 'Institution updated successfully', institution.toJSON())
        );

    } catch (error) {
        console.error('Update institution error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to update institution', null, [error.message])
        );
    }
};

// Delete institution (Super Admin only)
const deleteInstitution = async (req, res) => {
    try {
        if (!req.user.is_super_admin) {
            return res.status(403).json(
                formatResponse(false, 'Access denied. Super admin privileges required.')
            );
        }

        const { id } = req.params;

        const institution = await Institution.findById(id);
        if (!institution) {
            return res.status(404).json(
                formatResponse(false, 'Institution not found')
            );
        }

        // Check if institution has users
        const userCountQuery = 'SELECT COUNT(*) as count FROM users WHERE institution_id = ?';
        const userCount = await executeQuery(userCountQuery, [id]);

        if (userCount[0].count > 0) {
            return res.status(400).json(
                formatResponse(false, 'Cannot delete institution with existing users. Please remove all users first.')
            );
        }

        // Soft delete institution
        await institution.update({ status: 'DELETED', updated_by: req.user.id });

        res.json(
            formatResponse(true, 'Institution deleted successfully')
        );

    } catch (error) {
        console.error('Delete institution error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to delete institution', null, [error.message])
        );
    }
};

// Get institution users (Super Admin only)
const getInstitutionUsers = async (req, res) => {
    try {
        if (!req.user.is_super_admin) {
            return res.status(403).json(
                formatResponse(false, 'Access denied. Super admin privileges required.')
            );
        }

        const { institution_id } = req.params;
        const { limit = 50, page = 1, status, role_id } = req.query;

        // Build WHERE clause
        let whereClause = 'WHERE u.institution_id = ?';
        const params = [institution_id];

        if (status) {
            whereClause += ' AND u.status = ?';
            params.push(status);
        }

        if (role_id) {
            whereClause += ' AND u.role_id = ?';
            params.push(role_id);
        }

        const offset = (parseInt(page) - 1) * parseInt(limit);
        const limitInt = parseInt(limit);

        const query = `
            SELECT
                u.*,
                r.role_name,
                r.role_code,
                r.permissions
            FROM users u
            LEFT JOIN roles r ON u.role_id = r.id
            ${whereClause}
            ORDER BY u.created_at DESC
            LIMIT ${limitInt} OFFSET ${offset}
        `;

        const users = await executeQuery(query, params);

        // Get total count
        const countQuery = `SELECT COUNT(*) as total FROM users u ${whereClause}`;
        const countResult = await executeQuery(countQuery, params);
        const total = countResult[0].total;
        const pages = Math.ceil(total / limitInt);

        // Format users (remove password_hash)
        const formattedUsers = users.map(user => {
            const { password_hash, ...userWithoutPassword } = user;

            let permissions = {};
            try {
                if (user.permissions) {
                    // Skip permissions parsing for now to avoid JSON issues
                    permissions = {};
                }
            } catch (e) {
                console.error('Error parsing permissions for user:', user.id, e);
                permissions = {};
            }

            return {
                ...userWithoutPassword,
                role: {
                    id: user.role_id,
                    name: user.role_name,
                    code: user.role_code,
                    permissions
                }
            };
        });

        res.json(
            formatResponse(true, 'Institution users retrieved successfully', {
                users: formattedUsers,
                pagination: {
                    page: parseInt(page),
                    limit: limitInt,
                    total,
                    pages,
                    has_next: page < pages,
                    has_prev: page > 1
                }
            })
        );

    } catch (error) {
        console.error('Get institution users error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to get institution users', null, [error.message])
        );
    }
};

module.exports = {
    createInstitution,
    createInstitutionAdmin,
    getAllInstitutions,
    getInstitutionDetails,
    updateInstitution,
    deleteInstitution,
    getInstitutionUsers,
    getInstitutionRoles: async (req, res) => {
        try {
            if (!req.user.is_super_admin) {
                return res.status(403).json(
                    formatResponse(false, 'Access denied. Super admin privileges required.')
                );
            }

            const { institution_id } = req.params;

            const query = `
                SELECT
                    r.*,
                    COUNT(u.id) as user_count
                FROM roles r
                LEFT JOIN users u ON r.id = u.role_id
                WHERE r.institution_id = ?
                GROUP BY r.id
                ORDER BY r.role_name
            `;

            const roles = await executeQuery(query, [institution_id]);

            // Parse permissions
            const formattedRoles = roles.map(role => {
                let permissions = {};
                try {
                    if (role.permissions) {
                        // Skip permissions parsing for now to avoid JSON issues
                        permissions = {};
                    }
                } catch (e) {
                    console.error('Error parsing permissions for role:', role.id, e);
                    permissions = {};
                }

                return {
                    ...role,
                    permissions
                };
            });

            res.json(
                formatResponse(true, 'Institution roles retrieved successfully', {
                    roles: formattedRoles
                })
            );

        } catch (error) {
            console.error('Get institution roles error:', error);
            res.status(500).json(
                formatResponse(false, 'Failed to get institution roles', null, [error.message])
            );
        }
    },
    createInstitutionUser: async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json(
                    formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
                );
            }

            if (!req.user.is_super_admin) {
                return res.status(403).json(
                    formatResponse(false, 'Access denied. Super admin privileges required.')
                );
            }

            const { institution_id } = req.params;
            const { first_name, last_name, email, role_id, password } = req.body;

            // Check if institution exists
            const institution = await Institution.findById(institution_id);
            if (!institution) {
                return res.status(404).json(
                    formatResponse(false, 'Institution not found')
                );
            }

            // Check if email already exists
            const existingUser = await User.findByEmail(email);
            if (existingUser) {
                return res.status(409).json(
                    formatResponse(false, 'Email already exists')
                );
            }

            // Generate username
            const username = await generateUsername(first_name, last_name);

            // Hash password
            const hashedPassword = await bcrypt.hash(password, 10);

            // Create user
            const user = new User({
                institution_id,
                username,
                email,
                password_hash: hashedPassword,
                first_name,
                last_name,
                role_id,
                status: 'ACTIVE',
                created_by: req.user.id
            });

            await user.save();

            // Return user data without password
            const userData = user.toJSON();
            delete userData.password_hash;

            res.status(201).json(
                formatResponse(true, 'User created successfully', {
                    user: userData,
                    generated_username: username
                })
            );

        } catch (error) {
            console.error('Create institution user error:', error);
            res.status(500).json(
                formatResponse(false, 'Failed to create user', null, [error.message])
            );
        }
    },
    updateInstitutionUser: async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json(
                    formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
                );
            }

            if (!req.user.is_super_admin) {
                return res.status(403).json(
                    formatResponse(false, 'Access denied. Super admin privileges required.')
                );
            }

            const { institution_id, user_id } = req.params;
            const sanitizedData = sanitizeInput(req.body);

            const user = await User.findById(user_id);
            if (!user || user.institution_id !== institution_id) {
                return res.status(404).json(
                    formatResponse(false, 'User not found')
                );
            }

            // Update user
            sanitizedData.updated_by = req.user.id;
            await user.update(sanitizedData);

            // Return updated user data without password
            const userData = user.toJSON();
            delete userData.password_hash;

            res.json(
                formatResponse(true, 'User updated successfully', userData)
            );

        } catch (error) {
            console.error('Update institution user error:', error);
            res.status(500).json(
                formatResponse(false, 'Failed to update user', null, [error.message])
            );
        }
    },
    deleteInstitutionUser: async (req, res) => {
        try {
            if (!req.user.is_super_admin) {
                return res.status(403).json(
                    formatResponse(false, 'Access denied. Super admin privileges required.')
                );
            }

            const { institution_id, user_id } = req.params;

            const user = await User.findById(user_id);
            if (!user || user.institution_id !== institution_id) {
                return res.status(404).json(
                    formatResponse(false, 'User not found')
                );
            }

            // Soft delete user
            await user.update({ status: 'DELETED', updated_by: req.user.id });

            res.json(
                formatResponse(true, 'User deleted successfully')
            );

        } catch (error) {
            console.error('Delete institution user error:', error);
            res.status(500).json(
                formatResponse(false, 'Failed to delete user', null, [error.message])
            );
        }
    },
    resetUserPassword: async (req, res) => {
        try {
            if (!req.user.is_super_admin) {
                return res.status(403).json(
                    formatResponse(false, 'Access denied. Super admin privileges required.')
                );
            }

            const { institution_id, user_id } = req.params;
            const { new_password } = req.body;

            const user = await User.findById(user_id);
            if (!user || user.institution_id !== institution_id) {
                return res.status(404).json(
                    formatResponse(false, 'User not found')
                );
            }

            // Generate new password if not provided
            const password = new_password || Math.random().toString(36).slice(-8) + 'A1!';
            const hashedPassword = await bcrypt.hash(password, 10);

            // Update password
            await user.update({
                password_hash: hashedPassword,
                password_changed_at: new Date(),
                updated_by: req.user.id
            });

            res.json(
                formatResponse(true, 'Password reset successfully', {
                    new_password: password,
                    message: 'Please share this password securely with the user'
                })
            );

        } catch (error) {
            console.error('Reset user password error:', error);
            res.status(500).json(
                formatResponse(false, 'Failed to reset password', null, [error.message])
            );
        }
    },
    toggleUserStatus: async (req, res) => {
        try {
            if (!req.user.is_super_admin) {
                return res.status(403).json(
                    formatResponse(false, 'Access denied. Super admin privileges required.')
                );
            }

            const { institution_id, user_id } = req.params;

            const user = await User.findById(user_id);
            if (!user || user.institution_id !== institution_id) {
                return res.status(404).json(
                    formatResponse(false, 'User not found')
                );
            }

            // Toggle status
            const newStatus = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
            await user.update({ status: newStatus, updated_by: req.user.id });

            res.json(
                formatResponse(true, `User ${newStatus.toLowerCase()} successfully`, {
                    user_id: user_id,
                    new_status: newStatus
                })
            );

        } catch (error) {
            console.error('Toggle user status error:', error);
            res.status(500).json(
                formatResponse(false, 'Failed to toggle user status', null, [error.message])
            );
        }
    }
};
