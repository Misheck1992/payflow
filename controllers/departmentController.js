const Department = require('../models/Department');
const { formatResponse } = require('../utils/helpers');

/**
 * Create a new department
 */
const createDepartment = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const departmentData = {
            ...req.body,
            institution_id,
            created_by: req.user.id
        };

        const department = new Department(departmentData);
        await department.save();

        res.status(201).json(
            formatResponse(true, 'Department created successfully', department)
        );
    } catch (error) {
        console.error('Create department error:', error);
        
        if (error.message === 'Department code already exists for this institution') {
            return res.status(409).json(
                formatResponse(false, error.message)
            );
        }

        res.status(500).json(
            formatResponse(false, 'Failed to create department', null, [error.message])
        );
    }
};

/**
 * Get all departments for institution
 */
const getDepartments = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const filters = {
            parent_department_id: req.query.parent_department_id,
            search: req.query.search,
            page: parseInt(req.query.page) || 1,
            limit: parseInt(req.query.limit) || 50
        };

        const departments = await Department.findByInstitution(institution_id, filters);

        res.json(
            formatResponse(true, 'Departments retrieved successfully', {
                departments,
                pagination: {
                    page: filters.page,
                    limit: filters.limit,
                    total: departments.length
                }
            })
        );
    } catch (error) {
        console.error('Get departments error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve departments', null, [error.message])
        );
    }
};

/**
 * Get department hierarchy
 */
const getDepartmentHierarchy = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const hierarchy = await Department.getHierarchy(institution_id);

        res.json(
            formatResponse(true, 'Department hierarchy retrieved successfully', hierarchy)
        );
    } catch (error) {
        console.error('Get department hierarchy error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve department hierarchy', null, [error.message])
        );
    }
};

/**
 * Get department by ID
 */
const getDepartmentById = async (req, res) => {
    try {
        const { id } = req.params;
        const { institution_id } = req.user;

        const department = await Department.findById(id, institution_id);

        if (!department) {
            return res.status(404).json(
                formatResponse(false, 'Department not found')
            );
        }

        res.json(
            formatResponse(true, 'Department retrieved successfully', department)
        );
    } catch (error) {
        console.error('Get department error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve department', null, [error.message])
        );
    }
};

/**
 * Update department
 */
const updateDepartment = async (req, res) => {
    try {
        const { id } = req.params;
        const { institution_id } = req.user;

        const department = await Department.findById(id, institution_id);

        if (!department) {
            return res.status(404).json(
                formatResponse(false, 'Department not found')
            );
        }

        // Update department properties
        Object.assign(department, req.body);
        department.updated_by = req.user.id;

        await department.update();

        res.json(
            formatResponse(true, 'Department updated successfully', department)
        );
    } catch (error) {
        console.error('Update department error:', error);
        
        if (error.message === 'Department code already exists for this institution') {
            return res.status(409).json(
                formatResponse(false, error.message)
            );
        }

        res.status(500).json(
            formatResponse(false, 'Failed to update department', null, [error.message])
        );
    }
};

/**
 * Delete department
 */
const deleteDepartment = async (req, res) => {
    try {
        const { id } = req.params;
        const { institution_id } = req.user;

        await Department.delete(id, institution_id);

        res.json(
            formatResponse(true, 'Department deleted successfully')
        );
    } catch (error) {
        console.error('Delete department error:', error);
        
        if (error.message.includes('Cannot delete department')) {
            return res.status(400).json(
                formatResponse(false, error.message)
            );
        }

        res.status(500).json(
            formatResponse(false, 'Failed to delete department', null, [error.message])
        );
    }
};

/**
 * Get department statistics
 */
const getDepartmentStats = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const stats = await Department.getStats(institution_id);

        res.json(
            formatResponse(true, 'Department statistics retrieved successfully', stats)
        );
    } catch (error) {
        console.error('Get department stats error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve department statistics', null, [error.message])
        );
    }
};

/**
 * Bulk create departments
 */
const bulkCreateDepartments = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const { departments } = req.body;

        if (!Array.isArray(departments) || departments.length === 0) {
            return res.status(400).json(
                formatResponse(false, 'Departments array is required and cannot be empty')
            );
        }

        const createdDepartments = [];
        const errors = [];

        for (let i = 0; i < departments.length; i++) {
            try {
                const departmentData = {
                    ...departments[i],
                    institution_id,
                    created_by: req.user.id
                };

                const department = new Department(departmentData);
                await department.save();
                createdDepartments.push(department);
            } catch (error) {
                errors.push({
                    row: i + 1,
                    data: departments[i],
                    error: error.message
                });
            }
        }

        res.status(201).json(
            formatResponse(true, 'Bulk department creation completed', {
                created: createdDepartments,
                errors: errors,
                summary: {
                    total: departments.length,
                    created: createdDepartments.length,
                    failed: errors.length
                }
            })
        );
    } catch (error) {
        console.error('Bulk create departments error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to create departments', null, [error.message])
        );
    }
};

module.exports = {
    createDepartment,
    getDepartments,
    getDepartmentHierarchy,
    getDepartmentById,
    updateDepartment,
    deleteDepartment,
    getDepartmentStats,
    bulkCreateDepartments
};
