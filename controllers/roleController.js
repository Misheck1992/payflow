const { validationResult } = require('express-validator');
const Role = require('../models/Role');
const Institution = require('../models/Institution');
const { 
    formatResponse, 
    formatValidationErrors, 
    sanitizeInput 
} = require('../utils/helpers');

// Get all roles
const getRoles = async (req, res) => {
    try {
        const { institution_id, is_system_role } = req.query;

        // Prepare filters
        const filters = {};
        if (institution_id) filters.institution_id = institution_id;
        if (is_system_role !== undefined) filters.is_system_role = is_system_role === 'true';

        // For non-super admins, restrict to their institution
        if (!req.user.is_super_admin) {
            filters.institution_id = req.user.institution_id;
        }

        const roles = await Role.findAll(filters);

        res.json(
            formatResponse(true, 'Roles retrieved successfully', roles.map(role => role.toJSON()))
        );
    } catch (error) {
        console.error('Get roles error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve roles', null, [error.message])
        );
    }
};

// Get role by ID
const getRoleById = async (req, res) => {
    try {
        const { id } = req.params;

        const role = await Role.findById(id);
        
        if (!role) {
            return res.status(404).json(
                formatResponse(false, 'Role not found')
            );
        }

        // Check if user can access this role
        if (!req.user.is_super_admin && req.user.institution_id !== role.institution_id) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        res.json(
            formatResponse(true, 'Role retrieved successfully', role.toJSON())
        );
    } catch (error) {
        console.error('Get role by ID error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve role', null, [error.message])
        );
    }
};

// Get roles by institution
const getRolesByInstitution = async (req, res) => {
    try {
        const { institution_id } = req.params;

        // Check if user can access this institution's roles
        if (!req.user.is_super_admin && req.user.institution_id !== institution_id) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        const roles = await Role.findByInstitution(institution_id);

        res.json(
            formatResponse(true, 'Institution roles retrieved successfully', roles.map(role => role.toJSON()))
        );
    } catch (error) {
        console.error('Get roles by institution error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve institution roles', null, [error.message])
        );
    }
};

// Create new role
const createRole = async (req, res) => {
    try {
        // Check validation errors
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors.array()))
            );
        }

        const sanitizedData = sanitizeInput(req.body);

        // Verify institution exists
        const institution = await Institution.findById(sanitizedData.institution_id);
        if (!institution) {
            return res.status(404).json(
                formatResponse(false, 'Institution not found')
            );
        }

        // Check if user can create roles for this institution
        if (!req.user.is_super_admin && req.user.institution_id !== sanitizedData.institution_id) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        // Create role instance
        const role = new Role({
            ...sanitizedData,
            created_by: req.user.id
        });

        // Save to database
        await role.save();

        res.status(201).json(
            formatResponse(true, 'Role created successfully', role.toJSON())
        );
    } catch (error) {
        console.error('Create role error:', error);
        
        if (error.message === 'Role code already exists for this institution') {
            return res.status(409).json(
                formatResponse(false, error.message)
            );
        }

        res.status(500).json(
            formatResponse(false, 'Failed to create role', null, [error.message])
        );
    }
};

// Update role
const updateRole = async (req, res) => {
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

        // Find role
        const role = await Role.findById(id);
        if (!role) {
            return res.status(404).json(
                formatResponse(false, 'Role not found')
            );
        }

        // Check if user can update this role
        if (!req.user.is_super_admin && req.user.institution_id !== role.institution_id) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        // Prevent updating system roles
        if (role.is_system_role) {
            return res.status(400).json(
                formatResponse(false, 'Cannot update system roles')
            );
        }

        // Update role
        sanitizedData.updated_by = req.user.id;
        await role.update(sanitizedData);

        res.json(
            formatResponse(true, 'Role updated successfully', role.toJSON())
        );
    } catch (error) {
        console.error('Update role error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to update role', null, [error.message])
        );
    }
};

// Delete role
const deleteRole = async (req, res) => {
    try {
        const { id } = req.params;

        // Find role
        const role = await Role.findById(id);
        if (!role) {
            return res.status(404).json(
                formatResponse(false, 'Role not found')
            );
        }

        // Check if user can delete this role
        if (!req.user.is_super_admin && req.user.institution_id !== role.institution_id) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        // Delete role
        const deleted = await Role.delete(id);
        
        if (!deleted) {
            return res.status(500).json(
                formatResponse(false, 'Failed to delete role')
            );
        }

        res.json(
            formatResponse(true, 'Role deleted successfully')
        );
    } catch (error) {
        console.error('Delete role error:', error);
        
        if (error.message === 'Cannot delete role that is assigned to users') {
            return res.status(400).json(
                formatResponse(false, error.message)
            );
        }
        
        if (error.message === 'Role not found or is a system role') {
            return res.status(400).json(
                formatResponse(false, error.message)
            );
        }

        res.status(500).json(
            formatResponse(false, 'Failed to delete role', null, [error.message])
        );
    }
};

module.exports = {
    getRoles,
    getRoleById,
    getRolesByInstitution,
    createRole,
    updateRole,
    deleteRole
};
