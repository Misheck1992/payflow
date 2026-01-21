const { validationResult } = require('express-validator');
const RoleSeederService = require('../services/roleSeederService');
const PermissionService = require('../services/permissionService');
const Role = require('../models/Role');
const {
    formatResponse,
    formatValidationErrors
} = require('../utils/helpers');

// Seed roles for institution
const seedInstitutionRoles = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
            );
        }

        const { institution_id, institution_type } = req.body;
        
        // Check if user has permission to seed roles for this institution
        if (req.user.institution_id !== institution_id && !req.user.is_super_admin) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        const rolesCreated = await RoleSeederService.seedRolesForInstitution(
            institution_id, 
            institution_type
        );

        res.json(
            formatResponse(true, `Successfully seeded ${rolesCreated} roles for ${institution_type}`, {
                roles_created: rolesCreated,
                institution_id,
                institution_type
            })
        );
    } catch (error) {
        console.error('Seed institution roles error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to seed institution roles', null, [error.message])
        );
    }
};

// Get available permissions and suggestions by institution type
const getPermissionTemplates = async (req, res) => {
    try {
        const { institution_type } = req.params;

        const availablePermissions = PermissionService.getAvailablePermissions();
        const permissionSuggestions = PermissionService.getPermissionSuggestions(institution_type);
        const permissionCategories = PermissionService.getPermissionCategories();
        const basicRoles = RoleSeederService.getRolesByInstitutionType(institution_type);

        res.json(
            formatResponse(true, 'Permission templates retrieved successfully', {
                institution_type,
                available_permissions: availablePermissions,
                permission_suggestions: permissionSuggestions,
                permission_categories: permissionCategories,
                basic_roles: basicRoles,
                default_role: RoleSeederService.getDefaultRoleCode(institution_type),
                admin_role: RoleSeederService.getAdminRoleCode(institution_type)
            })
        );
    } catch (error) {
        console.error('Get permission templates error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve permission templates', null, [error.message])
        );
    }
};

// Get roles for current institution
const getInstitutionRoles = async (req, res) => {
    try {
        const roles = await Role.findByInstitution(req.user.institution_id);
        
        // Group roles by category for better organization
        const rolesByCategory = {
            admin: [],
            management: [],
            operations: [],
            support: []
        };

        roles.forEach(role => {
            if (role.role_code.includes('ADMIN')) {
                rolesByCategory.admin.push(role);
            } else if (role.role_code.includes('MANAGER')) {
                rolesByCategory.management.push(role);
            } else if (role.role_code.includes('OFFICER') || role.role_code.includes('CASHIER')) {
                rolesByCategory.operations.push(role);
            } else {
                rolesByCategory.support.push(role);
            }
        });

        res.json(
            formatResponse(true, 'Institution roles retrieved successfully', {
                roles,
                roles_by_category: rolesByCategory,
                total_roles: roles.length
            })
        );
    } catch (error) {
        console.error('Get institution roles error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve institution roles', null, [error.message])
        );
    }
};

// Create custom role
const createCustomRole = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
            );
        }

        // Validate permissions
        const permissionValidation = PermissionService.validatePermissions(req.body.permissions);
        if (!permissionValidation.valid) {
            return res.status(400).json(
                formatResponse(false, 'Invalid permissions', null, permissionValidation.errors)
            );
        }

        const roleData = {
            ...req.body,
            institution_id: req.user.institution_id,
            created_by: req.user.id
        };

        const role = new Role(roleData);
        await role.save();

        // Include validation warnings in response if any
        const responseData = {
            ...role,
            permission_warnings: permissionValidation.warnings
        };

        res.status(201).json(
            formatResponse(true, 'Custom role created successfully', responseData)
        );
    } catch (error) {
        console.error('Create custom role error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to create custom role', null, [error.message])
        );
    }
};

// Update role permissions
const updateRolePermissions = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
            );
        }

        const { roleId } = req.params;
        const { permissions, description } = req.body;

        // Validate permissions
        const permissionValidation = PermissionService.validatePermissions(permissions);
        if (!permissionValidation.valid) {
            return res.status(400).json(
                formatResponse(false, 'Invalid permissions', null, permissionValidation.errors)
            );
        }

        const role = await Role.findById(roleId);
        if (!role) {
            return res.status(404).json(
                formatResponse(false, 'Role not found')
            );
        }

        // Check if user has permission to update this role
        if (role.institution_id !== req.user.institution_id && !req.user.is_super_admin) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        await role.update({
            permissions,
            description,
            updated_by: req.user.id
        });

        const updatedRole = await Role.findById(roleId);

        // Include validation warnings in response if any
        const responseData = {
            ...updatedRole,
            permission_warnings: permissionValidation.warnings
        };

        res.json(
            formatResponse(true, 'Role permissions updated successfully', responseData)
        );
    } catch (error) {
        console.error('Update role permissions error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to update role permissions', null, [error.message])
        );
    }
};

// Get role permissions matrix
const getRolePermissionsMatrix = async (req, res) => {
    try {
        const roles = await Role.findByInstitution(req.user.institution_id);
        
        // Extract all unique permissions
        const allPermissions = new Set();
        const permissionMatrix = {};

        roles.forEach(role => {
            permissionMatrix[role.role_code] = {
                role_name: role.role_name,
                permissions: role.permissions || {}
            };

            // Collect all permission categories
            Object.keys(role.permissions || {}).forEach(category => {
                allPermissions.add(category);
            });
        });

        res.json(
            formatResponse(true, 'Role permissions matrix retrieved successfully', {
                matrix: permissionMatrix,
                permission_categories: Array.from(allPermissions).sort(),
                roles: roles.map(r => ({
                    id: r.id,
                    role_name: r.role_name,
                    role_code: r.role_code
                }))
            })
        );
    } catch (error) {
        console.error('Get role permissions matrix error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve role permissions matrix', null, [error.message])
        );
    }
};

// Check user permissions
const checkUserPermissions = async (req, res) => {
    try {
        const { resource, action } = req.params;
        
        const hasPermission = req.user.role && 
                             req.user.role.permissions && 
                             req.user.role.permissions[resource] && 
                             req.user.role.permissions[resource].includes(action);

        res.json(
            formatResponse(true, 'Permission check completed', {
                user_id: req.user.id,
                role_code: req.user.role?.code,
                resource,
                action,
                has_permission: hasPermission || req.user.is_super_admin,
                is_super_admin: req.user.is_super_admin
            })
        );
    } catch (error) {
        console.error('Check user permissions error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to check user permissions', null, [error.message])
        );
    }
};

// Get user's effective permissions
const getUserPermissions = async (req, res) => {
    try {
        const userPermissions = {
            user_id: req.user.id,
            role: req.user.role,
            is_super_admin: req.user.is_super_admin,
            effective_permissions: {}
        };

        if (req.user.is_super_admin) {
            userPermissions.effective_permissions = {
                all: ['create', 'read', 'update', 'delete', 'approve', 'export']
            };
        } else if (req.user.role && req.user.role.permissions) {
            userPermissions.effective_permissions = req.user.role.permissions;
        }

        res.json(
            formatResponse(true, 'User permissions retrieved successfully', userPermissions)
        );
    } catch (error) {
        console.error('Get user permissions error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve user permissions', null, [error.message])
        );
    }
};

// Validate permissions endpoint
const validatePermissions = async (req, res) => {
    try {
        const { permissions } = req.body;

        const validation = PermissionService.validatePermissions(permissions);

        res.json(
            formatResponse(true, 'Permission validation completed', {
                valid: validation.valid,
                errors: validation.errors,
                warnings: validation.warnings,
                permissions
            })
        );
    } catch (error) {
        console.error('Validate permissions error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to validate permissions', null, [error.message])
        );
    }
};

module.exports = {
    seedInstitutionRoles,
    getPermissionTemplates,
    getInstitutionRoles,
    createCustomRole,
    updateRolePermissions,
    getRolePermissionsMatrix,
    checkUserPermissions,
    getUserPermissions,
    validatePermissions
};
