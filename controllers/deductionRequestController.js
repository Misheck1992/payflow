const { validationResult } = require('express-validator');
const DeductionRequest = require('../models/DeductionRequest');
const EmployeeSearchService = require('../services/employeeSearchService');
const AffordabilityService = require('../services/affordabilityService');
const { 
    formatResponse, 
    formatValidationErrors, 
    sanitizeInput 
} = require('../utils/helpers');

// Search employees for deduction requests
const searchEmployees = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
            );
        }

        const searchCriteria = {
            query: req.query.q || req.query.search,
            employer_institution_id: req.query.employer_id,
            department_id: req.query.department_id,
            position_id: req.query.position_id,
            limit: parseInt(req.query.limit) || 20,
            page: parseInt(req.query.page) || 1
        };

        const employees = await EmployeeSearchService.searchEmployees(searchCriteria);
        const stats = await EmployeeSearchService.getSearchStats(searchCriteria);

        res.json(
            formatResponse(true, 'Employees retrieved successfully', {
                employees,
                pagination: {
                    page: searchCriteria.page,
                    limit: searchCriteria.limit,
                    total: stats.total_employees
                },
                stats
            })
        );
    } catch (error) {
        console.error('Search employees error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to search employees', null, [error.message])
        );
    }
};

// Get employee details for deduction request
const getEmployeeDetails = async (req, res) => {
    try {
        const { employeeId } = req.params;
        
        const employee = await EmployeeSearchService.getEmployeeDetails(employeeId);
        if (!employee) {
            return res.status(404).json(
                formatResponse(false, 'Employee not found')
            );
        }

        res.json(
            formatResponse(true, 'Employee details retrieved successfully', employee)
        );
    } catch (error) {
        console.error('Get employee details error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve employee details', null, [error.message])
        );
    }
};

// Create deduction request
const createDeductionRequest = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
            );
        }

        const sanitizedData = sanitizeInput(req.body);

        // Handle is_reservation field conversion
        if (sanitizedData.is_reservation !== undefined) {
            sanitizedData.is_reservation = DeductionRequest.booleanToYesNo(sanitizedData.is_reservation);
        }

        // Create deduction request
        const deductionRequest = new DeductionRequest({
            ...sanitizedData,
            institution_id: req.user.institution_id,
            requested_by: req.user.id,
            request_status: 'APPROVED' // Default to approved as requested
        });

        await deductionRequest.save();

        // Get the created request with full details
        const createdRequest = await DeductionRequest.findById(deductionRequest.id);

        res.status(201).json(
            formatResponse(true, 'Deduction request created successfully', createdRequest)
        );
    } catch (error) {
        console.error('Create deduction request error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to create deduction request', null, [error.message])
        );
    }
};

// Get deduction requests (requester view - for SACCOs)
const getDeductionRequests = async (req, res) => {
    try {
        const filters = {
            request_status: req.query.status,
            deduction_type: req.query.type,
            search: req.query.search,
            limit: parseInt(req.query.limit) || 50,
            page: parseInt(req.query.page) || 1
        };

        const requests = await DeductionRequest.findByRequester(req.user.institution_id, filters);
        const stats = await DeductionRequest.getStats(req.user.institution_id, true);

        res.json(
            formatResponse(true, 'Deduction requests retrieved successfully', {
                requests,
                pagination: {
                    page: filters.page,
                    limit: filters.limit,
                    total: stats.total_requests
                },
                stats
            })
        );
    } catch (error) {
        console.error('Get deduction requests error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve deduction requests', null, [error.message])
        );
    }
};

// Get received deduction requests (employer view)
const getReceivedDeductionRequests = async (req, res) => {
    try {
        const filters = {
            request_status: req.query.status,
            deduction_type: req.query.type,
            search: req.query.search,
            due_only: req.query.due_only === 'true', // Convert string to boolean
            limit: parseInt(req.query.limit) || 50,
            page: parseInt(req.query.page) || 1
        };

        const requests = await DeductionRequest.findByEmployer(req.user.institution_id, filters);
        const stats = await DeductionRequest.getStats(req.user.institution_id, false);

        res.json(
            formatResponse(true, 'Received deduction requests retrieved successfully', {
                requests,
                pagination: {
                    page: filters.page,
                    limit: filters.limit,
                    total: stats.total_requests
                },
                stats
            })
        );
    } catch (error) {
        console.error('Get received deduction requests error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve received deduction requests', null, [error.message])
        );
    }
};

// Get single deduction request
const getDeductionRequestById = async (req, res) => {
    try {
        const { id } = req.params;
        
        const request = await DeductionRequest.findById(id);
        if (!request) {
            return res.status(404).json(
                formatResponse(false, 'Deduction request not found')
            );
        }

        // Check if user has access to this request
        const hasAccess = request.institution_id === req.user.institution_id || 
                         request.employer_institution_id === req.user.institution_id;
        
        if (!hasAccess) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        res.json(
            formatResponse(true, 'Deduction request retrieved successfully', request)
        );
    } catch (error) {
        console.error('Get deduction request error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve deduction request', null, [error.message])
        );
    }
};

// Update deduction request
const updateDeductionRequest = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
            );
        }

        const { id } = req.params;
        const sanitizedData = sanitizeInput(req.body);

        // Handle is_reservation field conversion
        if (sanitizedData.is_reservation !== undefined) {
            sanitizedData.is_reservation = DeductionRequest.booleanToYesNo(sanitizedData.is_reservation);
        }

        const request = await DeductionRequest.findById(id);
        if (!request) {
            return res.status(404).json(
                formatResponse(false, 'Deduction request not found')
            );
        }

        // Check if user has access to update this request
        const canUpdate = request.institution_id === req.user.institution_id || 
                         request.employer_institution_id === req.user.institution_id;
        
        if (!canUpdate) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        // Update the request
        await request.update(sanitizedData);
        
        // Get updated request with full details
        const updatedRequest = await DeductionRequest.findById(id);

        res.json(
            formatResponse(true, 'Deduction request updated successfully', updatedRequest)
        );
    } catch (error) {
        console.error('Update deduction request error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to update deduction request', null, [error.message])
        );
    }
};

// Delete/Cancel deduction request
const deleteDeductionRequest = async (req, res) => {
    try {
        const { id } = req.params;
        
        const request = await DeductionRequest.findById(id);
        if (!request) {
            return res.status(404).json(
                formatResponse(false, 'Deduction request not found')
            );
        }

        // Only requester can cancel their own requests
        if (request.institution_id !== req.user.institution_id) {
            return res.status(403).json(
                formatResponse(false, 'Access denied')
            );
        }

        await request.delete();

        res.json(
            formatResponse(true, 'Deduction request cancelled successfully')
        );
    } catch (error) {
        console.error('Delete deduction request error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to cancel deduction request', null, [error.message])
        );
    }
};

// Calculate affordability
const calculateAffordability = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(
                formatResponse(false, 'Validation failed', null, formatValidationErrors(errors))
            );
        }

        const { employee_id, requested_amount } = req.body;
        
        const affordability = await AffordabilityService.calculateAffordability(
            employee_id, 
            requested_amount
        );

        res.json(
            formatResponse(true, 'Affordability calculated successfully', affordability)
        );
    } catch (error) {
        console.error('Calculate affordability error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to calculate affordability', null, [error.message])
        );
    }
};

// Get all due requests across all employers (for hub users)
const getAllDueRequests = async (req, res) => {
    try {
        const filters = {
            employer_institution_id: req.query.employer_id,
            request_status: req.query.status,
            deduction_type: req.query.type,
            search: req.query.search,
            due_only: req.query.due_only === 'true', // Convert string to boolean
            limit: parseInt(req.query.limit) || 50,
            page: parseInt(req.query.page) || 1
        };

        const requests = await DeductionRequest.findAllDueRequests(filters);

        res.json(
            formatResponse(true, 'Due requests retrieved successfully', {
                requests,
                pagination: {
                    page: filters.page,
                    limit: filters.limit,
                    total: requests.length
                }
            })
        );
    } catch (error) {
        console.error('Get all due requests error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve due requests', null, [error.message])
        );
    }
};

// Get deduction request statistics
const getDeductionRequestStats = async (req, res) => {
    try {
        const isRequester = req.query.view === 'requester' || req.query.view !== 'employer';
        const stats = await DeductionRequest.getStats(req.user.institution_id, isRequester);
        const affordabilityStats = await AffordabilityService.getAffordabilityStats(
            req.user.institution_id,
            isRequester
        );

        res.json(
            formatResponse(true, 'Statistics retrieved successfully', {
                deduction_stats: stats,
                affordability_stats: affordabilityStats
            })
        );
    } catch (error) {
        console.error('Get stats error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve statistics', null, [error.message])
        );
    }
};

module.exports = {
    searchEmployees,
    getEmployeeDetails,
    createDeductionRequest,
    getDeductionRequests,
    getReceivedDeductionRequests,
    getAllDueRequests,
    getDeductionRequestById,
    updateDeductionRequest,
    deleteDeductionRequest,
    calculateAffordability,
    getDeductionRequestStats
};
