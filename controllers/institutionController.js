const { validationResult } = require('express-validator');
const Institution = require('../models/Institution');
const RoleSeederService = require('../services/roleSeederService');
const {
    formatResponse,
    formatValidationErrors,
    sanitizeInput,
    paginate,
    formatPaginationResponse
} = require('../utils/helpers');

// Create new institution
const createInstitution = async (req, res) => {
    try {
        // Check validation errors
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors.array()))
            );
        }

        // Sanitize input data
        const sanitizedData = sanitizeInput(req.body);

        // Create institution instance
        const institution = new Institution({
            ...sanitizedData,
            created_by: req.user?.id // Will be available after auth middleware
        });

        // Save to database
        await institution.save();

        // Auto-seed basic roles for the institution
        try {
            const rolesCreated = await RoleSeederService.seedRolesForInstitution(
                institution.id,
                institution.institution_type
            );
            console.log(`Auto-seeded ${rolesCreated} basic roles for institution ${institution.name}`);
        } catch (roleError) {
            console.error('Failed to auto-seed roles:', roleError);
            // Don't fail institution creation if role seeding fails
        }

        res.status(201).json(
            formatResponse(true, 'Institution created successfully', {
                ...institution.toJSON(),
                roles_auto_seeded: true
            })
        );
    } catch (error) {
        console.error('Create institution error:', error);
        
        if (error.message === 'Institution code already exists') {
            return res.status(409).json(
                formatResponse(false, 'Institution code already exists')
            );
        }

        res.status(500).json(
            formatResponse(false, 'Failed to create institution', null, [error.message])
        );
    }
};

// Get all institutions with filtering and pagination
const getInstitutions = async (req, res) => {
    try {
        const { 
            page = 1, 
            limit = 10, 
            institution_type, 
            status, 
            search 
        } = req.query;

        // Prepare filters
        const filters = {};
        if (institution_type) filters.institution_type = institution_type;
        if (status) filters.status = status;
        if (search) filters.search = search;

        // Prepare pagination
        const paginationParams = paginate(parseInt(page) || 1, parseInt(limit) || 10);

        // Get institutions and total count
        const [institutions, total] = await Promise.all([
            Institution.findAll(filters, paginationParams),
            Institution.count(filters)
        ]);

        // Format response with pagination
        const response = formatPaginationResponse(
            institutions.map(inst => inst.toJSON()),
            total,
            page,
            limit
        );

        res.json(formatResponse(true, 'Institutions retrieved successfully', response));
    } catch (error) {
        console.error('Get institutions error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve institutions', null, [error.message])
        );
    }
};

// Get institution by ID
const getInstitutionById = async (req, res) => {
    try {
        const { id } = req.params;

        const institution = await Institution.findById(id);
        
        if (!institution) {
            return res.status(404).json(
                formatResponse(false, 'Institution not found')
            );
        }

        res.json(
            formatResponse(true, 'Institution retrieved successfully', institution.toJSON())
        );
    } catch (error) {
        console.error('Get institution by ID error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve institution', null, [error.message])
        );
    }
};

// Get institution by code
const getInstitutionByCode = async (req, res) => {
    try {
        const { code } = req.params;

        const institution = await Institution.findByCode(code);
        
        if (!institution) {
            return res.status(404).json(
                formatResponse(false, 'Institution not found')
            );
        }

        res.json(
            formatResponse(true, 'Institution retrieved successfully', institution.toJSON())
        );
    } catch (error) {
        console.error('Get institution by code error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve institution', null, [error.message])
        );
    }
};

// Update institution
const updateInstitution = async (req, res) => {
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

        // Find institution
        const institution = await Institution.findById(id);
        if (!institution) {
            return res.status(404).json(
                formatResponse(false, 'Institution not found')
            );
        }

        // Update institution
        sanitizedData.updated_by = req.user?.id;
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

// Delete institution
const deleteInstitution = async (req, res) => {
    try {
        const { id } = req.params;

        // Check if institution exists
        const institution = await Institution.findById(id);
        if (!institution) {
            return res.status(404).json(
                formatResponse(false, 'Institution not found')
            );
        }

        // Delete institution
        const deleted = await Institution.delete(id);
        
        if (!deleted) {
            return res.status(500).json(
                formatResponse(false, 'Failed to delete institution')
            );
        }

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

// Get institution statistics
const getInstitutionStats = async (req, res) => {
    try {
        const [total, employers, saccos, financial, active, pending] = await Promise.all([
            Institution.count(),
            Institution.count({ institution_type: 'EMPLOYER' }),
            Institution.count({ institution_type: 'SACCO' }),
            Institution.count({ institution_type: 'FINANCIAL_INSTITUTION' }),
            Institution.count({ status: 'ACTIVE' }),
            Institution.count({ status: 'PENDING' })
        ]);

        const stats = {
            total,
            by_type: {
                employers,
                saccos,
                financial_institutions: financial,
                hybrid: total - employers - saccos - financial
            },
            by_status: {
                active,
                pending,
                others: total - active - pending
            }
        };

        res.json(
            formatResponse(true, 'Institution statistics retrieved successfully', stats)
        );
    } catch (error) {
        console.error('Get institution stats error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve institution statistics', null, [error.message])
        );
    }
};

module.exports = {
    createInstitution,
    getInstitutions,
    getInstitutionById,
    getInstitutionByCode,
    updateInstitution,
    deleteInstitution,
    getInstitutionStats
};
