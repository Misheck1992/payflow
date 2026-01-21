const Position = require('../models/Position');
const { formatResponse } = require('../utils/helpers');

/**
 * Create a new position
 */
const createPosition = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const positionData = {
            ...req.body,
            institution_id,
            created_by: req.user.id
        };

        const position = new Position(positionData);
        await position.save();

        res.status(201).json(
            formatResponse(true, 'Position created successfully', position)
        );
    } catch (error) {
        console.error('Create position error:', error);
        
        if (error.message === 'Position code already exists for this institution') {
            return res.status(409).json(
                formatResponse(false, error.message)
            );
        }

        res.status(500).json(
            formatResponse(false, 'Failed to create position', null, [error.message])
        );
    }
};

/**
 * Get all positions for institution
 */
const getPositions = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const filters = {
            department_id: req.query.department_id,
            salary_grade: req.query.salary_grade,
            search: req.query.search,
            min_salary: req.query.min_salary,
            max_salary: req.query.max_salary,
            page: parseInt(req.query.page) || 1,
            limit: parseInt(req.query.limit) || 50
        };

        const positions = await Position.findByInstitution(institution_id, filters);

        res.json(
            formatResponse(true, 'Positions retrieved successfully', {
                positions,
                pagination: {
                    page: filters.page,
                    limit: filters.limit,
                    total: positions.length
                }
            })
        );
    } catch (error) {
        console.error('Get positions error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve positions', null, [error.message])
        );
    }
};

/**
 * Get positions by department
 */
const getPositionsByDepartment = async (req, res) => {
    try {
        const { departmentId } = req.params;
        const { institution_id } = req.user;

        const positions = await Position.findByDepartment(departmentId, institution_id);

        res.json(
            formatResponse(true, 'Positions retrieved successfully', positions)
        );
    } catch (error) {
        console.error('Get positions by department error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve positions', null, [error.message])
        );
    }
};

/**
 * Get position by ID
 */
const getPositionById = async (req, res) => {
    try {
        const { id } = req.params;
        const { institution_id } = req.user;

        const position = await Position.findById(id, institution_id);

        if (!position) {
            return res.status(404).json(
                formatResponse(false, 'Position not found')
            );
        }

        res.json(
            formatResponse(true, 'Position retrieved successfully', position)
        );
    } catch (error) {
        console.error('Get position error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve position', null, [error.message])
        );
    }
};

/**
 * Update position
 */
const updatePosition = async (req, res) => {
    try {
        const { id } = req.params;
        const { institution_id } = req.user;

        const position = await Position.findById(id, institution_id);

        if (!position) {
            return res.status(404).json(
                formatResponse(false, 'Position not found')
            );
        }

        // Update position properties
        Object.assign(position, req.body);
        position.updated_by = req.user.id;

        await position.update();

        res.json(
            formatResponse(true, 'Position updated successfully', position)
        );
    } catch (error) {
        console.error('Update position error:', error);
        
        if (error.message === 'Position code already exists for this institution') {
            return res.status(409).json(
                formatResponse(false, error.message)
            );
        }

        res.status(500).json(
            formatResponse(false, 'Failed to update position', null, [error.message])
        );
    }
};

/**
 * Delete position
 */
const deletePosition = async (req, res) => {
    try {
        const { id } = req.params;
        const { institution_id } = req.user;

        await Position.delete(id, institution_id);

        res.json(
            formatResponse(true, 'Position deleted successfully')
        );
    } catch (error) {
        console.error('Delete position error:', error);
        
        if (error.message.includes('Cannot delete position')) {
            return res.status(400).json(
                formatResponse(false, error.message)
            );
        }

        res.status(500).json(
            formatResponse(false, 'Failed to delete position', null, [error.message])
        );
    }
};

/**
 * Get salary grades
 */
const getSalaryGrades = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const salaryGrades = await Position.getSalaryGrades(institution_id);

        res.json(
            formatResponse(true, 'Salary grades retrieved successfully', salaryGrades)
        );
    } catch (error) {
        console.error('Get salary grades error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve salary grades', null, [error.message])
        );
    }
};

/**
 * Get position statistics
 */
const getPositionStats = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const stats = await Position.getStats(institution_id);

        res.json(
            formatResponse(true, 'Position statistics retrieved successfully', stats)
        );
    } catch (error) {
        console.error('Get position stats error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve position statistics', null, [error.message])
        );
    }
};

/**
 * Bulk create positions
 */
const bulkCreatePositions = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const { positions } = req.body;

        if (!Array.isArray(positions) || positions.length === 0) {
            return res.status(400).json(
                formatResponse(false, 'Positions array is required and cannot be empty')
            );
        }

        const createdPositions = await Position.bulkCreate(positions, institution_id, req.user.id);

        res.status(201).json(
            formatResponse(true, 'Positions created successfully', {
                created: createdPositions,
                summary: {
                    total: positions.length,
                    created: createdPositions.length
                }
            })
        );
    } catch (error) {
        console.error('Bulk create positions error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to create positions', null, [error.message])
        );
    }
};

module.exports = {
    createPosition,
    getPositions,
    getPositionsByDepartment,
    getPositionById,
    updatePosition,
    deletePosition,
    getSalaryGrades,
    getPositionStats,
    bulkCreatePositions
};
